// Server cờ online: phục vụ trang + phòng chơi qua WebSocket.
// Mọi nước đi đều được server kiểm tra lại bằng cùng engine với trình duyệt (public/games/*.js qua registry.js).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const G = require('./public/games/registry.js');
const X = require('./public/games/xiangqi.js');

const PORT = process.env.PORT || 3000;
const GRACE_MS = +process.env.GRACE_MS || 60000;      // mất kết nối bao lâu thì xử thua
const EMPTY_ROOM_MS = +process.env.EMPTY_ROOM_MS || 30000;
const MINUTE_MS = +process.env.MINUTE_MS || 60000;      // chỉ đổi khi chạy test
const MAX_ROOMS = 300;
const TYPES = G.types();

/* ---------- cấu hình luật theo phòng (chỉ nhận giá trị trong danh sách) ---------- */
function normConfig(type, c) {
  c = c && typeof c === 'object' ? c : {};
  if (type === 'commander') return { advanced: c.advanced === true };
  if (type === 'go') {
    const size = [9, 13, 19].includes(c.size) ? c.size : 19;
    const scoring = c.scoring === 'japanese' ? 'japanese' : 'chinese';
    const ko = ['simple', 'positional', 'situational'].includes(c.ko) ? c.ko : 'situational';
    let komi = typeof c.komi === 'number' && isFinite(c.komi) && Math.abs(c.komi) <= 50 ? Math.round(c.komi * 2) / 2 : (scoring === 'japanese' ? 6.5 : 7.5);
    return { size, scoring, ko, komi };
  }
  if (type === 'gomoku') {
    const size = Number.isInteger(c.size) && c.size >= 9 && c.size <= 25 ? c.size : 15;
    const rule = ['freestyle', 'exact5', 'vietnam', 'renju'].includes(c.rule) ? c.rule : 'vietnam';
    return { size, rule };
  }
  return {};
}
function newGame(room) {
  room.secret = null;
  // Cờ úp: quân thật nằm trong room.secret, KHÔNG BAO GIỜ gửi cho người chơi trước khi lật.
  if (room.type === 'jieqi') room.secret = X.dealJieqi((n) => crypto.randomInt(n));
  return G.initialize(room.type, room.config);
}

/* ---------- trang cho từng trò (SEO): cùng một giao diện, tiêu đề/mô tả/đoạn giới thiệu riêng ---------- */
const PAGES = {
  '/': { type: '', title: 'Chơi cờ tướng, cờ úp, cờ vua, cờ tư lệnh, cờ vây, caro online miễn phí', h1: 'Chơi cờ online miễn phí',
    desc: 'Chơi cờ tướng, cờ úp, cờ vua, cờ tư lệnh, cờ vây và caro online miễn phí ngay trên trình duyệt, không cần đăng ký. Đấu với máy hoặc tạo phòng, gửi link mời bạn bè.' },
  '/co-tuong': { type: 'xiangqi', title: 'Chơi cờ tướng online miễn phí — đấu với máy hoặc với bạn', h1: 'Cờ tướng online',
    desc: 'Chơi cờ tướng online ngay trên trình duyệt, không cần đăng ký. Đấu với máy 3 cấp độ hoặc tạo phòng, gửi link mời bạn, có đồng hồ và trò chuyện.' },
  '/co-up': { type: 'jieqi', title: 'Chơi cờ úp online miễn phí — với máy hoặc mời bạn qua link', h1: 'Cờ úp online',
    desc: 'Cờ úp online không cần đăng ký: quân úp xáo ngẫu nhiên, đi nước đầu mới lật. Đấu với máy hoặc tạo phòng mời bạn bè; máy chủ giữ bài nên không ai xem trước được.' },
  '/co-vua': { type: 'chess', title: 'Chơi cờ vua online với máy hoặc với bạn — không cần đăng ký', h1: 'Cờ vua online',
    desc: 'Cờ vua online miễn phí theo luật FIDE: đấu với máy 3 cấp độ hoặc gửi link mời bạn vào phòng, có đồng hồ, yêu cầu hoà và trò chuyện.' },
  '/co-tu-lenh': { type: 'commander', title: 'Chơi cờ tư lệnh online miễn phí — với máy hoặc với bạn', h1: 'Cờ tư lệnh online',
    desc: 'Chơi cờ tư lệnh online ngay trên trình duyệt, không cần đăng ký: lục quân, không quân, hải quân, bắt Tư lệnh để thắng. Đấu với máy hoặc tạo phòng mời bạn.' },
  '/co-vay': { type: 'go', title: 'Chơi cờ vây online miễn phí — bàn 9×9, 13×13, 19×19', h1: 'Cờ vây online',
    desc: 'Chơi cờ vây (weiqi, baduk) online miễn phí: bàn 9×9, 13×13, 19×19, luật tính điểm Trung Quốc hoặc Nhật, komi tuỳ chỉnh. Tạo phòng mời bạn hoặc tập với máy.' },
  '/caro': { type: 'gomoku', title: 'Chơi caro online miễn phí — caro Việt Nam, Gomoku, Renju', h1: 'Cờ caro online',
    desc: 'Chơi cờ caro online miễn phí: luật caro Việt Nam (chặn hai đầu), tự do, đúng 5 và Renju. Đấu với máy hoặc gửi link mời bạn, không cần đăng ký.' },
};
/* ---------- quảng cáo Google AdSense ----------
   ADSENSE_CLIENT=ca-pub-... để đổi tài khoản, ADSENSE_CLIENT=off để tắt hẳn quảng cáo. */
const ADSENSE = (() => {
  const v = process.env.ADSENSE_CLIENT == null ? 'ca-pub-2330743593269954' : process.env.ADSENSE_CLIENT.trim();
  return /^ca-pub-\d{10,20}$/.test(v) ? v : '';
})();
const adsHead = () => ADSENSE
  ? '<meta name="google-adsense-account" content="' + ADSENSE + '">\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADSENSE + '" crossorigin="anonymous"></script>\n'
  : '';
const PRIVACY = '/chinh-sach-bao-mat';
const CONTACT_EMAIL = 'nguyenvanhien200895@gmail.com';

/* ---------- bài hướng dẫn luật cho từng trang (nội dung viết sẵn trong content/guides) ---------- */
const GUIDE_FILE = { '/': 'home', '/co-tuong': 'co-tuong', '/co-up': 'co-up', '/co-vua': 'co-vua', '/co-tu-lenh': 'co-tu-lenh', '/co-vay': 'co-vay', '/caro': 'caro' };
const CONTACT_HTML = '<h2>Liên hệ</h2>\n<p>Góp ý, báo lỗi luật, đề xuất tính năng hoặc liên hệ hợp tác: gửi email tới <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>. Mình đọc và trả lời mọi thư.</p>';
const guideCache = new Map();
function guideHtml(route) {
  if (!guideCache.has(route) || process.env.NODE_ENV !== 'production') {
    const body = fs.readFileSync(path.join(__dirname, 'content', 'guides', GUIDE_FILE[route] + '.html'), 'utf8');
    guideCache.set(route, '<article class="guide" id="huong-dan">\n' + body + '\n' + CONTACT_HTML + '\n</article>');
  }
  return guideCache.get(route);
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let indexTpl = null;
function renderPage(route, origin) {
  if (!indexTpl || process.env.NODE_ENV !== 'production') indexTpl = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const pg = PAGES[route], url = origin + (route === '/' ? '/' : route);
  const verify = /^[A-Za-z0-9_-]{10,100}$/.test(process.env.GOOGLE_SITE_VERIFICATION || '')
    ? '<meta name="google-site-verification" content="' + process.env.GOOGLE_SITE_VERIFICATION + '">\n' : '';
  return indexTpl
    .replace(/<title>[^<]*<\/title>/, '<title>' + esc(pg.title) + '</title>')
    .replace(/(<meta name="description" content=")[^"]*(")/, '$1' + esc(pg.desc) + '$2')
    .replace(/(<meta property="og:title" content=")[^"]*(")/, '$1' + esc(pg.title) + '$2')
    .replace(/(<meta property="og:description" content=")[^"]*(")/, '$1' + esc(pg.desc) + '$2')
    .replace('<!--SEO-->', verify + adsHead() + '<link rel="canonical" href="' + esc(url) + '">\n<meta property="og:url" content="' + esc(url) + '">\n<meta property="og:image" content="' + esc(origin + '/og.png') + '">')
    .replace(/(<h1 id="pageH1">)[^<]*(<\/h1>)/, '$1' + esc(pg.h1) + '$2')
    .replace('<body>', '<body data-type="' + pg.type + '">')
    .replace('<!--GUIDE-->', guideHtml(route));
}

/* ---------- file tĩnh ---------- */
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const REDIRECT_TO = /^https:\/\/[a-z0-9.-]+$/i.test(process.env.REDIRECT_TO_ORIGIN || '') ? process.env.REDIRECT_TO_ORIGIN.replace(/\/$/, '') : '';
const server = http.createServer((req, res) => {
  let p;
  const raw = req.url || '/', qs = raw.includes('?') ? raw.slice(raw.indexOf('?')) : '';
  try { p = decodeURIComponent(raw.split('?')[0]); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  if (p === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  // Service cũ: chuyển mọi trang sang địa chỉ mới (đặt REDIRECT_TO_ORIGIN trên Render)
  if (REDIRECT_TO) { res.writeHead(301, { location: REDIRECT_TO + p + qs, 'cache-control': 'no-cache' }); return res.end(); }
  // robots.txt và sitemap.xml tạo theo tên miền đang chạy (để công cụ tìm kiếm thấy trang)
  const host = /^[a-z0-9.-]+(:\d+)?$/i.test(req.headers.host || '') ? req.headers.host : '';
  const origin = (process.env.SITE_URL || (host ? 'https://' + host : '')).replace(/\/$/, '');
  if (p === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('User-agent: *\nAllow: /\n' + (origin ? 'Sitemap: ' + origin + '/sitemap.xml\n' : '')); }
  if (p === '/ads.txt') {
    if (!ADSENSE) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('google.com, ' + ADSENSE.replace('ca-', '') + ', DIRECT, f08c47fec0942fa0\n');
  }
  if (p === PRIVACY) {
    let html;
    try { html = fs.readFileSync(path.join(PUB, 'chinh-sach-bao-mat.html'), 'utf8').replace('<!--SEO-->', adsHead() + '<link rel="canonical" href="' + esc(origin + PRIVACY) + '">'); }
    catch (e) { res.writeHead(500); return res.end('Server error'); }
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    return res.end(html);
  }
  if (p === '/sitemap.xml') {
    const urls = Object.keys(PAGES).concat([PRIVACY]).map((r) => '<url><loc>' + esc(origin + r) + '</loc></url>').join('');
    res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8' });
    return res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls + '</urlset>\n');
  }
  if (p === '/index.html') { res.writeHead(301, { location: '/' + qs }); return res.end(); }
  if (PAGES[p]) {
    const headers = { 'content-type': MIME['.html'], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
    if (/[?&]room=/.test(qs)) headers['x-robots-tag'] = 'noindex'; // link mời vào phòng: không cho lập chỉ mục
    let html;
    try { html = renderPage(p, origin); } catch (e) { res.writeHead(500); return res.end('Server error'); }
    res.writeHead(200, headers);
    return res.end(html);
  }
  // Chỉ nhận "/tên-file" hoặc "/games/tên-file" gồm chữ, số, - _ . ; không cho đi ngược thư mục
  if (!/^\/(games\/)?[A-Za-z0-9_-]+\.[a-z]+$/.test(p)) { res.writeHead(404); return res.end('Not found'); }
  const name = p.slice(1);
  const file = path.join(PUB, name);
  if (!MIME[path.extname(name)]) { res.writeHead(404); return res.end('Not found'); }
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
const scoring = (room) => room.type === 'go' && room.game.phase === 'SCORING';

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
  if (room.status === 'playing' && !scoring(room)) {
    const t = room.game.turn();
    c[t] = Math.max(0, c[t] - (now() - room.turnAt));
    c.running = t;
  }
  return c;
}
function roomState(room, pid) {
  const seat = (c) => room.seats[c] && { name: room.seats[c].name, online: online(room, room.seats[c].pid) };
  const g = room.game, st = {
    t: 'room', id: room.id, name: room.name, type: room.type, config: room.config, status: room.status,
    minutes: room.minutes, seats: { red: seat('red'), black: seat('black') }, moves: g.moves, result: room.result,
    drawOffer: room.drawOffer, rematch: [...room.rematch], clock: clockOf(room),
    watchers: [...room.socks].filter((w) => !seatOf(room, w.c.pid)).length, you: seatOf(room, pid),
  };
  if (room.type === 'jieqi') { st.reveals = g.reveals; st.capReveals = g.capReveals; }
  if (room.type === 'go') {
    st.phase = g.phase; st.dead = g.dead ? [...g.dead] : []; st.scoreAccept = [...room.scoreAccept];
    if (g.phase === 'SCORING') st.score = g.score();
  }
  return st;
}
function pushRoom(room) { for (const ws of room.socks) send(ws, roomState(room, ws.c.pid)); lobbySoon(); }

let lobbyTimer = null;
function lobbyMsg() {
  const list = [];
  for (const r of rooms.values()) {
    if (r.socks.size === 0) continue; // phòng không còn ai thì không hiện
    list.push({ id: r.id, name: r.name, type: r.type, config: r.config, status: r.status, minutes: r.minutes,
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
  if (!room.baseMs || room.status !== 'playing' || scoring(room)) return;
  const t = room.game.turn();
  room.clockTimer = setTimeout(() => finish(room, { winner: other(t), reason: 'timeout' }), Math.max(0, room.remain[t]) + 50);
}
function stopClock(room) { // trừ thời gian của bên đang chạy đồng hồ, rồi dừng
  if (room.baseMs && room.status === 'playing' && !scoring(room)) { const t = room.game.turn(); room.remain[t] = Math.max(0, room.remain[t] - (now() - room.turnAt)); }
  room.turnAt = now();
  clearTimeout(room.clockTimer);
}
function startGame(room) {
  room.game = newGame(room);
  room.status = 'playing'; room.result = null; room.drawOffer = null; room.rematch.clear(); room.scoreAccept.clear();
  room.remain = { red: room.baseMs, black: room.baseMs };
  room.turnAt = now();
  armClock(room);
}
function finish(room, result) {
  if (room.status !== 'playing') return;
  stopClock(room);
  room.status = 'over'; room.result = result; room.drawOffer = null;
  if (room.game && !room.game.result) room.game.result = result; // ván dừng vì xin thua/hết giờ/hoà thoả thuận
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
// Nước đi từ tin nhắn -> đối tượng nước của registry. Không tin dữ liệu người chơi gửi ngoài from/to/extra/sq/pass.
function moveFrom(room, m) {
  const int = (v) => (Number.isInteger(v) ? v : -1);
  if (room.type === 'go') return m.pass === true ? { pass: true } : { sq: int(m.sq) };
  if (room.type === 'gomoku') return { sq: int(m.sq) };
  const mv = { from: int(m.from), to: int(m.to) };
  if (room.type === 'jieqi') {
    // server tự lật quân: người chơi không thể tự khai quân úp của mình là gì
    const g = room.game, ok = mv.from >= 0 && mv.from < 90 && mv.to >= 0 && mv.to < 90;
    mv.reveal = ok && (g.b[mv.from] & 16) ? room.secret[mv.from] : 0;
    mv.capReveal = ok && (g.b[mv.to] & 16) ? room.secret[mv.to] : 0;
  } else if (room.type === 'chess' || room.type === 'commander') mv.extra = Number.isInteger(m.extra) ? m.extra : 0;
  return mv;
}

const handlers = {
  create(ws, m) {
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', msg: 'Server đang đầy phòng, thử lại sau.' });
    for (const r of rooms.values()) if (r.status === 'waiting' && seatOf(r, ws.c.pid)) return joinRoom(ws, r);
    const minutes = [0, 5, 10, 20, 30].includes(m.minutes) ? m.minutes : 10;
    let side = m.side === 'red' || m.side === 'black' ? m.side : (Math.random() < 0.5 ? 'red' : 'black');
    const type = TYPES.includes(m.type) ? m.type : 'xiangqi';
    const room = {
      id: crypto.randomBytes(4).toString('hex'), name: clean(m.name, 30) || 'Phòng của ' + ws.c.name,
      type, config: normConfig(type, m.config), secret: null,
      createdAt: now(), seats: { red: null, black: null }, game: null, status: 'waiting', result: null,
      minutes, baseMs: minutes * MINUTE_MS, remain: { red: minutes * MINUTE_MS, black: minutes * MINUTE_MS }, turnAt: 0, clockTimer: null, drawOffer: null,
      rematch: new Set(), scoreAccept: new Set(), socks: new Set(), chat: [], dcTimers: { red: null, black: null }, emptySince: 0,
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
    const room = ws.c.room; if (!room || room.status !== 'playing' || scoring(room)) return;
    const color = seatOf(room, ws.c.pid);
    if (color !== room.game.turn()) return send(ws, roomState(room, ws.c.pid));
    if (room.baseMs && room.remain[color] - (now() - room.turnAt) <= 0) return finish(room, { winner: other(color), reason: 'timeout' });
    const mv = moveFrom(room, m);
    if (!G.validateMove(room.game, mv).ok) return send(ws, roomState(room, ws.c.pid)); // nước sai: gửi lại thế cờ đúng
    G.applyMove(room.game, mv);
    if (room.baseMs) room.remain[color] -= now() - room.turnAt;
    room.turnAt = now();
    if (room.drawOffer === other(color)) room.drawOffer = null; // đi tiếp = từ chối hoà
    if (room.game.result) return finish(room, room.game.result);
    if (scoring(room)) { room.scoreAccept.clear(); clearTimeout(room.clockTimer); say(room, '', 'Hai bên đã bỏ lượt: đánh dấu quân chết rồi bấm "Đồng ý kết quả".', true); }
    else armClock(room);
    pushRoom(room);
  },
  // Cờ vua: yêu cầu hoà khi có quyền (lặp 3 lần, 50 nước) — chỉ trong lượt của mình (FIDE 9.2, 9.3)
  claimDraw(ws) {
    const room = ws.c.room; if (!room || room.status !== 'playing' || room.type !== 'chess') return;
    const color = seatOf(room, ws.c.pid); if (!color || color !== room.game.turn()) return;
    if (room.game.claimDraw()) finish(room, room.game.result);
  },
  // Cờ vây, giai đoạn đếm điểm: đánh dấu nhóm chết, đồng ý kết quả, hoặc chơi tiếp
  markDead(ws, m) {
    const room = ws.c.room; if (!room || room.status !== 'playing' || !scoring(room)) return;
    if (!seatOf(room, ws.c.pid) || !Number.isInteger(m.sq)) return;
    if (room.game.toggleDead(m.sq)) { room.scoreAccept.clear(); pushRoom(room); }
  },
  acceptScore(ws) {
    const room = ws.c.room; if (!room || room.status !== 'playing' || !scoring(room)) return;
    const color = seatOf(room, ws.c.pid); if (!color) return;
    room.scoreAccept.add(color);
    if (room.scoreAccept.has('red') && room.scoreAccept.has('black')) { room.game.finish(); return finish(room, room.game.result); }
    pushRoom(room);
  },
  resumePlay(ws) {
    const room = ws.c.room; if (!room || room.status !== 'playing' || !scoring(room)) return;
    const color = seatOf(room, ws.c.pid); if (!color) return;
    room.game.resume(); room.scoreAccept.clear(); room.turnAt = now(); armClock(room);
    say(room, '', room.seats[color].name + ' muốn chơi tiếp để phân định quân sống/chết.', true);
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

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048, verifyClient: () => !REDIRECT_TO });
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
    if (h) { try { h(ws, m); } catch (e) { console.error('handler', m.t, e && e.message); } }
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

server.listen(PORT, () => console.log('Cờ online chạy ở cổng ' + PORT));
module.exports = { ADSENSE, CONTACT_EMAIL, GUIDE_FILE, server, normConfig, PAGES };
