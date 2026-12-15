// Kiểm thử server thật qua WebSocket: 2 người chơi + 1 khán giả.
process.env.PORT = 3977; process.env.GRACE_MS = 400; process.env.EMPTY_ROOM_MS = 300; process.env.MINUTE_MS = 300;
const assert = require('assert');
const http = require('http');
const WebSocket = require('ws');
const { server } = require('../server.js');
const sq = (r, c) => r * 9 + c;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(name, token) {
  return new Promise((res) => {
    const ws = new WebSocket('ws://localhost:3977/ws');
    const c = { ws, room: null, lobby: null, chat: [], errors: [], send: (o) => ws.send(JSON.stringify(o)) };
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      if (m.t === 'welcome') { c.token = m.token; res(c); }
      if (m.t === 'room') c.room = m;
      if (m.t === 'lobby') c.lobby = m;
      if (m.t === 'chat') c.chat.push(m);
      if (m.t === 'error') c.errors.push(m);
    });
    ws.on('open', () => c.send({ t: 'hello', name, token }));
  });
}
const get = (p) => new Promise((res) => http.get('http://localhost:3977' + p, (r) => { let b = ''; r.on('data', (d) => b += d); r.on('end', () => res({ status: r.statusCode, body: b })); }));
(async () => {
  await sleep(100);
  assert.strictEqual((await get('/healthz')).status, 200);
  assert.strictEqual((await get('/games/xiangqi.js')).status, 200);
  assert.strictEqual((await get('/../server.js')).status, 404);
  assert.strictEqual((await get('/%2e%2e/package.json')).status, 404);
  assert.strictEqual((await get('/games/../server.js')).status, 404);
  assert.strictEqual((await get('/games/%2e%2e%2fserver.js')).status, 404);
  assert.strictEqual((await get('/app.js')).status, 200);
  assert.strictEqual((await get('/%E0%A4%A')).status, 400);

  const a = await client('An'), b = await client('Bình'), w = await client('Khán giả');
  a.send({ t: 'create', name: '<b>Phòng</b> test', minutes: 0, side: 'red' });
  await sleep(300);
  assert.strictEqual(a.room.status, 'waiting'); assert.strictEqual(a.room.minutes, 0); assert.strictEqual(a.room.clock, null); assert.strictEqual(a.room.you, 'red');
  assert.strictEqual(b.lobby.rooms.length, 1);
  const id = a.room.id;
  b.send({ t: 'join', roomId: id }); await sleep(100);
  assert.strictEqual(b.room.you, 'black'); assert.strictEqual(a.room.status, 'playing');
  w.send({ t: 'join', roomId: id }); await sleep(100);
  assert.strictEqual(w.room.you, null); assert.strictEqual(a.room.watchers, 1);

  // Đen đi trước lượt -> bị từ chối
  b.send({ t: 'move', from: sq(2, 1), to: sq(2, 4) }); await sleep(80);
  assert.strictEqual(a.room.moves.length, 0);
  // Khán giả đi hộ -> bị từ chối
  w.send({ t: 'move', from: sq(7, 1), to: sq(7, 4) }); await sleep(80);
  assert.strictEqual(a.room.moves.length, 0);
  // Nước sai luật -> bị từ chối
  a.send({ t: 'move', from: sq(9, 0), to: sq(4, 0) }); await sleep(80);
  assert.strictEqual(a.room.moves.length, 0);
  a.send({ t: 'move', from: 'x', to: 9999 }); await sleep(80);
  assert.strictEqual(a.room.moves.length, 0);
  // Nước đúng
  a.send({ t: 'move', from: sq(7, 1), to: sq(7, 4) }); await sleep(80);
  assert.strictEqual(w.room.moves.length, 1);
  b.send({ t: 'move', from: sq(0, 1), to: sq(2, 2) }); await sleep(80);
  assert.strictEqual(a.room.moves.length, 2);

  // Chat
  b.send({ t: 'chat', text: 'chào <script>' }); await sleep(80);
  assert.ok(a.chat.some((m) => m.text === 'chào <script>' && m.from === 'Bình'));

  // Xin hoà -> từ chối -> xin lại -> đồng ý
  a.send({ t: 'draw' }); await sleep(80); assert.strictEqual(b.room.drawOffer, 'red');
  b.send({ t: 'drawAnswer', accept: false }); await sleep(80); assert.strictEqual(a.room.drawOffer, null);
  // Mất kết nối rồi quay lại trong thời gian chờ (cùng token) -> vẫn giữ ghế
  b.ws.close(); await sleep(150);
  assert.strictEqual(a.room.seats.black.online, false); assert.strictEqual(a.room.status, 'playing');
  const b2 = await client('Bình', b.token); b2.send({ t: 'join', roomId: id }); await sleep(150);
  assert.strictEqual(b2.room.you, 'black'); assert.strictEqual(b2.room.moves.length, 2);
  await sleep(450); assert.strictEqual(a.room.status, 'playing', 'quay lại kịp thì không bị xử thua');
  // Người lạ không cướp được ghế
  const x = await client('Lạ'); x.send({ t: 'join', roomId: id }); await sleep(80);
  assert.strictEqual(x.room.you, null);
  a.send({ t: 'draw' }); await sleep(60); b2.send({ t: 'drawAnswer', accept: true }); await sleep(80);
  assert.deepStrictEqual(a.room.result, { winner: null, reason: 'agreed' });

  // Đấu lại: đổi bên
  a.send({ t: 'rematch' }); b2.send({ t: 'rematch' }); await sleep(100);
  assert.strictEqual(a.room.status, 'playing'); assert.strictEqual(a.room.you, 'black'); assert.strictEqual(b2.room.you, 'red');
  // Xin thua
  b2.send({ t: 'resign' }); await sleep(80);
  assert.deepStrictEqual(a.room.result, { winner: 'black', reason: 'resign' });
  // Đấu lại rồi bỏ đi luôn -> xử thua sau thời gian chờ
  a.send({ t: 'rematch' }); b2.send({ t: 'rematch' }); await sleep(100);
  assert.strictEqual(a.room.status, 'playing');
  b2.ws.close(); await sleep(700);
  assert.strictEqual(a.room.result.reason, 'abandon'); assert.strictEqual(a.room.result.winner, a.room.you);

  // Hết giờ (1 "phút" trong test = 300ms): bên tới lượt không đi thì thua
  const p1 = await client('P1'), p2 = await client('P2');
  p1.send({ t: 'create', minutes: 5, side: 'red' }); await sleep(100);
  p2.send({ t: 'join', roomId: p1.room.id }); await sleep(100);
  p1.send({ t: 'move', from: sq(7, 1), to: sq(7, 4) }); await sleep(100);
  assert.strictEqual(p2.room.clock.running, 'black'); await sleep(1700);
  assert.deepStrictEqual(p1.room.result, { winner: 'red', reason: 'timeout' });
  p1.ws.close(); p2.ws.close();
  // Phòng trống phải bị dọn
  for (const c of [a, w, x]) c.ws.close();
  await sleep(1000);
  const z = await client('Z'); await sleep(100);
  assert.strictEqual(z.lobby.rooms.length, 0, 'phòng trống phải được dọn');
  // Chống spam: gửi dồn dập bị ngắt
  let closed = false; z.ws.on('close', () => closed = true);
  for (let i = 0; i < 60; i++) z.send({ t: 'lobby' });
  await sleep(200); assert.ok(closed, 'spam bị ngắt kết nối');
  console.log('server OK');
  server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
