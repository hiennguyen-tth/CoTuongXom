// Kiểm thử cờ úp: luật riêng + server không để lộ quân úp.
process.env.PORT = 3978;
const assert = require('assert');
const WebSocket = require('ws');
const X = require('../public/games/xiangqi.js');
const sq = (r, c) => r * 9 + c;
// Chia bài: mỗi bên đúng 15 quân úp, đủ bộ 2S 2T 2M 2X 2P 5B, Tướng không úp
let n = 0;
const secret = X.dealJieqi((k) => (n = (n * 7 + 3) % 1000) % k);
for (const rows of [[0, 1, 2, 3], [6, 7, 8, 9]]) {
  const types = []; for (let s = 0; s < 90; s++) if (rows.includes((s / 9) | 0) && secret[s]) types.push(secret[s]);
  assert.deepStrictEqual(types.sort().join(''), '223344556677777');
}
let g = new X.Game({ jieqi: true });
assert.strictEqual(g.b[sq(9, 4)], X.K); assert.ok(g.b[sq(9, 0)] & 16); assert.strictEqual(g.legal().length, 44);
// Quân úp phải kèm quân thật khi đi; đi xong thì lật
assert.strictEqual(g.play(sq(7, 1), sq(7, 4)), false, 'thiếu thông tin lật thì từ chối');
assert.strictEqual(g.play(sq(7, 1), sq(7, 4), X.A), true);       // ô pháo đi kiểu pháo, lật ra Sĩ
assert.strictEqual(g.b[sq(7, 4)], X.A); assert.deepStrictEqual(g.reveals, [X.A]);
assert.ok(g.play(sq(3, 0), sq(4, 0), X.R));                      // đen: ô tốt tiến 1, lật ra Xe
// Sĩ đã lật đi chéo tự do ngoài cung
assert.ok(g.legal().includes((sq(7, 4) << 7) | sq(6, 3)), 'sĩ lật đi tự do');
assert.ok(g.play(sq(7, 4), sq(6, 3)));
// Xe đen vừa lật đi như xe thật (lùi được, tốt thì không)
assert.ok(g.legal().includes((sq(4, 0) << 7) | sq(3, 0)));
// Tượng đã lật qua sông được
let t = new X.Game({ jieqi: true }); t.b = new Array(90).fill(0); t.b[sq(9, 4)] = X.K; t.b[sq(0, 3)] = X.K | 8; t.b[sq(5, 2)] = X.B;
assert.ok(X.legalMoves(t.b, X.RED, true).includes((sq(5, 2) << 7) | sq(3, 4)), 'tượng lật qua sông');
assert.ok(!X.legalMoves(t.b, X.RED, false).includes((sq(5, 2) << 7) | sq(3, 4)), 'cờ tướng thường thì không');
// Quân úp ở ô xe vẫn chiếu như xe
t.b = new Array(90).fill(0); t.b[sq(9, 4)] = X.K; t.b[sq(0, 3)] = X.K | 8; t.b[sq(5, 3)] = X.R | 16;
assert.strictEqual(X.inCheck(t.b, X.BLACK), true);
// Ăn quân úp: phải kèm quân thật, ghi vào danh sách quân bị ăn
g = new X.Game({ jieqi: true });
assert.ok(g.play(sq(7, 1), sq(7, 4), X.C)); assert.ok(g.play(sq(0, 0), sq(1, 0), X.P));
assert.strictEqual(g.play(sq(7, 4), sq(3, 4)), false);
assert.ok(g.play(sq(7, 4), sq(3, 4), 0, X.N)); assert.deepStrictEqual(g.captured, [X.N | 8]);
// replay với thông tin lật cho ra đúng thế cờ
assert.strictEqual(X.keyOf(X.Game.replay(g.moves, { jieqi: true }, g.reveals, g.capReveals).b, g.side), X.keyOf(g.b, g.side));
// Máy đấu cờ úp 80 nước, chỉ nhìn bàn công khai; mọi nước hợp lệ
g = new X.Game({ jieqi: true }); const sec = X.dealJieqi((k) => Math.floor(Math.random() * k));
for (let i = 0; i < 80 && !g.result; i++) {
  const r = X.search(g.b, g.side, { timeMs: 40, maxDepth: 3, free: true });
  assert.ok(g.play(r.from, r.to, (g.b[r.from] & 16) ? sec[r.from] : 0, (g.b[r.to] & 16) ? sec[r.to] : 0), 'máy đi nước hợp lệ');
}
console.log('jieqi rules OK');

// ---- server: không lộ quân úp, người chơi không tự khai được quân ----
const { server } = require('../server.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(name) {
  return new Promise((res) => {
    const ws = new WebSocket('ws://localhost:3978/ws'); const c = { ws, raw: [], room: null, send: (o) => ws.send(JSON.stringify(o)) };
    ws.on('message', (d) => { const m = JSON.parse(d); c.raw.push(String(d)); if (m.t === 'room') c.room = m; if (m.t === 'welcome') res(c); });
    ws.on('open', () => c.send({ t: 'hello', name }));
  });
}
(async () => {
  await sleep(100);
  const a = await client('A'), b = await client('B');
  a.send({ t: 'create', type: 'jieqi', minutes: 0, side: 'red' }); await sleep(100);
  b.send({ t: 'join', roomId: a.room.id }); await sleep(100);
  assert.strictEqual(a.room.type, 'jieqi'); assert.strictEqual(a.room.status, 'playing');
  assert.ok(!a.raw.some((x) => x.includes('secret')), 'không gửi bảng quân úp');
  // A cố tự khai quân úp là Xe -> server bỏ qua, tự lật theo bài đã chia
  a.send({ t: 'move', from: sq(7, 1), to: sq(7, 4), extra: X.R, rv: X.R }); await sleep(100);
  assert.strictEqual(b.room.moves.length, 1); assert.strictEqual(b.room.reveals.length, 1);
  const rv = b.room.reveals[0]; assert.ok(rv >= 2 && rv <= 7);
  const cg = X.Game.replay(b.room.moves, { jieqi: true }, b.room.reveals, b.room.capReveals);
  assert.strictEqual(cg.b[sq(7, 4)], rv, 'client dựng lại đúng quân vừa lật');
  assert.strictEqual(cg.b.filter((p) => p & 16).length, 29, 'các quân còn lại vẫn úp');
  // chơi tiếp 30 nước ngẫu nhiên hợp lệ qua server, 2 client luôn thấy cùng thế cờ; tổng quân lật ra đúng bộ bài
  for (let i = 0; i < 30; i++) {
    const me = i % 2 === 0 ? b : a, g2 = X.Game.replay(me.room.moves, { jieqi: true }, me.room.reveals, me.room.capReveals);
    if (g2.result) break;
    const ms = g2.legal(), m = ms[(i * 37) % ms.length];
    me.send({ t: 'move', from: m >> 7, to: m & 127 }); await sleep(60);
    assert.strictEqual(a.room.moves.length, i + 2); assert.deepStrictEqual(a.room.reveals, b.room.reveals);
  }
  const all = a.room.reveals.concat(a.room.capReveals).filter(Boolean);
  assert.ok(all.length > 10 && all.every((x) => x >= 2 && x <= 7));
  // cờ vua qua server: phong cấp sai/đúng, nước sai bị từ chối
  const c = await client('C'), d = await client('D');
  c.send({ t: 'create', type: 'chess', minutes: 0, side: 'red' }); await sleep(100);
  d.send({ t: 'join', roomId: c.room.id }); await sleep(100);
  const s8 = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
  c.send({ t: 'move', from: s8('e2'), to: s8('e5') }); await sleep(60); assert.strictEqual(d.room.moves.length, 0);
  c.send({ t: 'move', from: s8('e2'), to: s8('e4') }); await sleep(60); assert.strictEqual(d.room.moves.length, 1);
  d.send({ t: 'move', from: s8('e7'), to: s8('e5'), extra: 'x' }); await sleep(60); assert.strictEqual(c.room.moves.length, 2);
  assert.strictEqual(c.room.type, 'chess');
  const bad = await client('E'); bad.send({ t: 'create', type: 'khong-co', minutes: 0 }); await sleep(100);
  assert.strictEqual(bad.room.type, 'xiangqi');
  console.log('jieqi/chess server OK');
  server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
