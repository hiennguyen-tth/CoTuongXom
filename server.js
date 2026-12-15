// Server cờ tướng online: phục vụ file tĩnh + phòng chơi qua WebSocket.
// Mọi nước đi đều được server kiểm tra lại bằng cùng bộ luật với trình duyệt.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const X = require('./public/xiangqi.js');
const C = require('./public/chess.js');
let CM = null;
try { CM = require('./public/commander.js'); } catch (e) { /* chưa có cờ tư lệnh thì bỏ qua */ }
// Các loại cờ. Cờ úp: quân thật nằm trong room.secret, KHÔNG BAO GIỜ gửi cho người chơi trước khi lật.
const TYPES = ['xiangqi', 'jieqi', 'chess'].concat(CM ? ['commander'] : []);
function newGame(room) {
  room.secret = null;
  if (room.type === 'chess') return new C.Game();
  if (room.type === 'commander') return new CM.Game();
  if (room.type === 'jieqi') { room.secret = X.dealJieqi((n) => crypto.randomInt(n)); return new X.Game({ jieqi: true }); }
  return new X.Game();
}

const PORT = process.env.PORT || 3000;
const GRACE_MS = +process.env.GRACE_MS || 60000;      // mất kết nối bao lâu thì xử thua
const EMPTY_ROOM_MS = +process.env.EMPTY_ROOM_MS || 30000;
const MINUTE_MS = +process.env.MINUTE_MS || 60000;      // chỉ đổi khi chạy test
const MAX_ROOMS = 300;

/* ---------- file tĩnh ---------- */
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  if (p === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  // robots.txt và sitemap.xml tạo theo tên miền đang chạy (để công cụ tìm kiếm thấy trang)
  const host = /^[a-z0-9.-]+(:\d+)?$/i.test(req.headers.host || '') ? req.headers.host : '';
  const origin = (process.env.SITE_URL || (host ? 'https://' + host : '')).replace(/\/$/, '');
  if (p === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('User-agent: *\nAllow: /\n' + (origin ? 'Sitemap: ' + origin + '/sitemap.xml\n' : '')); }
  if (p === '/sitemap.xml') { res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8' }); return res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + origin + '/</loc></url></urlset>\n'); }
  if (p === '/') p = '/index.html';
  const name = path.basename(p); // thư mục public phẳng: chỉ nhận tên file, không cho đi ngược thư mục
  const file = path.join(PUB, name);
  if (p !== '/' + name || !MIME[path.extname(name)]) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(name)], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(data);
  });
});

/* ---------- trạng thái ---------- */
const rooms = new Map();   // id -> room
const conns = new Set();   // mọi kết nối
const now = () => Date.now();
const pidOf = (token) => crypto.createHash('sha256').update(token).digest('hex').slice(0, 12);
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const other = (c) => (c === 'red' ? 'black' : 'red');

function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }

function seatOf(room, pid) {
  if (room.seats.red && room.seats.red.pid === pid) return 'red';
  if (room.seats.black && room.seats.black.pid === pid) return 'black';
  return null;
}
function online(room, pid) { for (const ws of room.socks) if (ws.c.pid === pid) return true; return false; }

function clockOf(room) {
  if (!room.baseMs) return null;
  const c = { red: room.remain.red, black: room.remain.black, running: null };
  if (room.status === 'playing') {
    const t = room.game.turn();
    c[t] = Math.max(0, c[t] - (now() - room.turnAt));
    c.running = t;
  }
  return c;
}
function roomState(room, pid) {
  const seat = (c) => room.seats[c] && { name: room.seats[c].name, online: online(room, room.seats[c].pid) };
  return {
    t: 'room', id: room.id, name: room.name, type: room.type, status: room.status,
    reveals: room.type === 'jieqi' ? room.game.reveals : undefined, capReveals: room.type === 'jieqi' ? room.game.capReveals : undefined, minutes: room.minutes,
    seats: { red: seat('red'), black: seat('black') }, moves: room.game.moves, result: room.result,
    drawOffer: room.drawOffer, rematch: [...room.rematch], clock: clockOf(room),
    watchers: [...room.socks].filter((w) => !seatOf(room, w.c.pid)).length, you: seatOf(room, pid),
  };
}
function pushRoom(room) { for (const ws of room.socks) send(ws, roomState(room, ws.c.pid)); lobbySoon(); }

let lobbyTimer = null;
function lobbyMsg() {
  const list = [];
  for (const r of rooms.values()) {
    if (r.socks.size === 0) continue; // phòng không còn ai thì không hiện
    list.push({ id: r.id, name: r.name, type: r.type, status: r.status, minutes: r.minutes,
      red: r.seats.red && r.seats.red.name, black: r.seats.black && r.seats.black.name, watchers: r.socks.size });
  }
  list.sort((a, b) => (a.status === 'waiting' ? 0 : 1) - (b.status === 'waiting' ? 0 : 1));
  return { t: 'lobby', rooms: list.slice(0, 100), online: conns.size, types: TYPES };
}
function lobbySoon() {
  if (lobbyTimer) return;
  lobbyTimer = setTimeout(() => {
    lobbyTimer = null;
    const msg = JSON.stringify(lobbyMsg());
    for (const ws of conns) if (ws.c.pid && ws.readyState === 1) ws.send(msg);
  }, 150);
}

function armClock(room) {
  clearTimeout(room.clockTimer);
  if (!room.baseMs || room.status !== 'playing') return;
  const t = room.game.turn();
  room.clockTimer = setTimeout(() => finish(room, { winner: other(t), reason: 'timeout' }), Math.max(0, room.remain[t]) + 50);
}
function startGame(room) {
  room.game = newGame(room);
  room.status = 'playing'; room.result = null; room.drawOffer = null; room.rematch.clear();
  room.remain = { red: room.baseMs, black: room.baseMs };
  room.turnAt = now();
  armClock(room);
}
function finish(room, result) {
  if (room.status !== 'playing') return;
  if (room.baseMs) { const t = room.game.turn(); room.remain[t] = Math.max(0, room.remain[t] - (now() - room.turnAt)); }
  room.status = 'over'; room.result = result; room.drawOffer = null;
  clearTimeout(room.clockTimer);
  for (const c of ['red', 'black']) { clearTimeout(room.dcTimers[c]); room.dcTimers[c] = null; }
  pushRoom(room);
}
function say(room, from, text, sys) {
  const m = { t: 'chat', from, text, sys: !!sys, at: now() };
  room.chat.push(m); if (room.chat.length > 50) room.chat.shift();
  for (const ws of room.socks) send(ws, m);
}

function leaveRoom(ws, explicit) {
  const room = ws.c.room;
  if (!room) return;
  room.socks.delete(ws); ws.c.room = null;
  const color = seatOf(room, ws.c.pid);
  if (color && !online(room, ws.c.pid)) {
    if (room.status === 'playing') {
      if (explicit) finish(room, { winner: other(color), reason: 'resign' });
      else {
        say(room, '', room.seats[color].name + ' mất kết nối, chờ ' + Math.round(GRACE_MS / 1000) + ' giây…', true);
        room.dcTimers[color] = setTimeout(() => finish(room, { winner: other(color), reason: 'abandon' }), GRACE_MS);
      }
    }
    if (room.status !== 'playing' && (explicit || room.status === 'waiting')) {
      room.seats[color] = null; room.rematch.delete(color);
      if (room.status === 'over') say(room, '', 'Đối thủ đã rời phòng.', true);
    }
  }
  if (room.socks.size === 0) room.emptySince = now();
  pushRoom(room);
}

function joinRoom(ws, room) {
  if (ws.c.room === room) return send(ws, roomState(room, ws.c.pid));
  if (ws.c.room) leaveRoom(ws, true);
  ws.c.room = room; room.socks.add(ws); room.emptySince = 0;
  let color = seatOf(room, ws.c.pid);
  if (color) {
    room.seats[color].name = ws.c.name;
    if (room.dcTimers[color]) { clearTimeout(room.dcTimers[color]); room.dcTimers[color] = null; say(room, '', ws.c.name + ' đã quay lại.', true); }
  } else if (room.status === 'waiting') {
    color = !room.seats.red ? 'red' : !room.seats.black ? 'black' : null;
    if (color) {
      room.seats[color] = { pid: ws.c.pid, name: ws.c.name };
      if (room.seats.red && room.seats.black) startGame(room);
    }
  }
  send(ws, { t: 'chatlog', items: room.chat });
  pushRoom(room);
}

const handlers = {
  create(ws, m) {
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', msg: 'Server đang đầy phòng, thử lại sau.' });
    for (const r of rooms.values()) if (r.status === 'waiting' && seatOf(r, ws.c.pid)) return joinRoom(ws, r);
    const minutes = [0, 5, 10, 20, 30].includes(m.minutes) ? m.minutes : 10;
    let side = m.side === 'red' || m.side === 'black' ? m.side : (Math.random() < 0.5 ? 'red' : 'black');
    const room = {
      id: crypto.randomBytes(4).toString('hex'), name: clean(m.name, 30) || 'Phòng của ' + ws.c.name,
      type: TYPES.includes(m.type) ? m.type : 'xiangqi', secret: null,
      createdAt: now(), seats: { red: null, black: null }, game: null, status: 'waiting', result: null,
      minutes, baseMs: minutes * MINUTE_MS, remain: { red: minutes * MINUTE_MS, black: minutes * MINUTE_MS }, turnAt: 0, clockTimer: null, drawOffer: null,
      rematch: new Set(), socks: new Set(), chat: [], dcTimers: { red: null, black: null }, emptySince: 0,
    };
    room.game = newGame(room);
    room.seats[side] = { pid: ws.c.pid, name: ws.c.name };
    rooms.set(room.id, room);
    joinRoom(ws, room);
  },
  join(ws, m) {
    const room = rooms.get(String(m.roomId));
    if (!room) { send(ws, { t: 'error', msg: 'Phòng không còn tồn tại.', gone: true }); return send(ws, lobbyMsg()); }
    joinRoom(ws, room);
  },
  leave(ws) { leaveRoom(ws, true); send(ws, lobbyMsg()); },
  move(ws, m) {
    const room = ws.c.room; if (!room || room.status !== 'playing') return;
    const color = seatOf(room, ws.c.pid);
    if (color !== room.game.turn()) return send(ws, roomState(room, ws.c.pid));
    if (room.baseMs && room.remain[color] - (now() - room.turnAt) <= 0) return finish(room, { winner: other(color), reason: 'timeout' });
    const g = room.game;
    let ok;
    if (room.type === 'jieqi') {
      // server tự lật quân: người chơi không thể tự khai quân úp của mình là gì
      const inb = Number.isInteger(m.from) && Number.isInteger(m.to) && m.from >= 0 && m.from < 90 && m.to >= 0 && m.to < 90;
      ok = inb && g.play(m.from, m.to, (g.b[m.from] & 16) ? room.secret[m.from] : 0, (g.b[m.to] & 16) ? room.secret[m.to] : 0);
    } else ok = g.play(m.from, m.to, Number.isInteger(m.extra) ? m.extra : 0);
    if (!ok) return send(ws, roomState(room, ws.c.pid)); // nước sai: gửi lại thế cờ đúng
    if (room.baseMs) room.remain[color] -= now() - room.turnAt;
    room.turnAt = now();
    if (room.drawOffer === other(color)) room.drawOffer = null; // đi tiếp = từ chối hoà
    if (room.game.result) return finish(room, room.game.result);
    armClock(room);
    pushRoom(room);
  },
  resign(ws) {
    const room = ws.c.room; if (!room || room.status !== 'playing') return;
    const color = seatOf(room, ws.c.pid); if (!color) return;
    finish(room, { winner: other(color), reason: 'resign' });
  },
  draw(ws) {
    const room = ws.c.room; if (!room || room.status !== 'playing') return;
    const color = seatOf(room, ws.c.pid); if (!color) return;
    if (room.drawOffer === other(color)) return finish(room, { winner: null, reason: 'agreed' });
    room.drawOffer = color; pushRoom(room);
  },
  drawAnswer(ws, m) {
    const room = ws.c.room; if (!room || room.status !== 'playing') return;
    const color = seatOf(room, ws.c.pid); if (!color || room.drawOffer !== other(color)) return;
    if (m.accept === true) return finish(room, { winner: null, reason: 'agreed' });
    room.drawOffer = null; pushRoom(room);
  },
  rematch(ws) {
    const room = ws.c.room; if (!room || room.status !== 'over') return;
    const color = seatOf(room, ws.c.pid); if (!color) return;
    room.rematch.add(color);
    if (room.rematch.has('red') && room.rematch.has('black') && room.seats.red && room.seats.black) {
      const s = room.seats; room.seats = { red: s.black, black: s.red }; // đổi bên
      startGame(room);
    }
    pushRoom(room);
  },
  chat(ws, m) {
    const room = ws.c.room; if (!room) return;
    const text = clean(m.text, 200); if (!text) return;
    if (now() - ws.c.lastChat < 700) return;
    ws.c.lastChat = now();
    say(room, ws.c.name, text, false);
  },
  lobby(ws) { send(ws, lobbyMsg()); },
};

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
wss.on('connection', (ws) => {
  ws.c = { token: null, pid: null, name: 'Khách', room: null, tokens: 20, last: now(), lastChat: 0, alive: true };
  conns.add(ws);
  ws.on('pong', () => { ws.c.alive = true; });
  ws.on('message', (raw, isBinary) => {
    if (isBinary) return ws.close();
    const c = ws.c, t = now();
    c.tokens = Math.min(20, c.tokens + (t - c.last) / 200); c.last = t; // tối đa ~5 tin/giây
    if ((c.tokens -= 1) < 0) return ws.close(1008, 'rate');
    let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'hello') {
      if (c.pid) return;
      c.token = typeof m.token === 'string' && /^[0-9a-f]{32}$/.test(m.token) ? m.token : crypto.randomBytes(16).toString('hex');
      c.pid = pidOf(c.token);
      c.name = clean(m.name, 20) || 'Khách ' + c.pid.slice(0, 4);
      send(ws, { t: 'welcome', token: c.token, name: c.name });
      send(ws, lobbyMsg()); lobbySoon();
      return;
    }
    if (!c.pid) return;
    if (m.t === 'rename') { c.name = clean(m.name, 20) || c.name; return; }
    const h = Object.prototype.hasOwnProperty.call(handlers, m.t) && handlers[m.t];
    if (h) h(ws, m);
  });
  ws.on('close', () => { conns.delete(ws); leaveRoom(ws, false); lobbySoon(); });
  ws.on('error', () => {});
});

// dọn phòng trống + ping giữ kết nối
const sweep = setInterval(() => {
  const t = now();
  for (const r of rooms.values()) {
    if (r.socks.size === 0 && r.status !== 'playing' && t - (r.emptySince || r.createdAt) > EMPTY_ROOM_MS) {
      clearTimeout(r.clockTimer); rooms.delete(r.id); lobbySoon();
    }
  }
  for (const ws of conns) { if (!ws.c.alive) { ws.terminate(); continue; } ws.c.alive = false; ws.ping(); }
}, Math.min(25000, EMPTY_ROOM_MS));
sweep.unref();

server.listen(PORT, () => console.log('Cờ tướng online chạy ở cổng ' + PORT));
module.exports = { server };
