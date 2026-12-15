// Kiểm thử luật cờ vua: perft so với số chuẩn (chessprogramming.org), và các kết cục.
const assert = require('assert');
const C = require('../public/chess.js');
function perft(pos, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of C.legalMoves(pos)) { const u = C.make(pos, m); n += perft(pos, d - 1); C.undo(pos, m, u); }
  return n;
}
const cases = [
  [C.START, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862, 4085603]], // Kiwipete
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238, 674624]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', [44, 1486, 62379, 2103487]],
];
for (const [fen, want] of cases) {
  const pos = C.fromFen(fen), before = C.keyOf(pos);
  want.forEach((w, i) => assert.strictEqual(perft(pos, i + 1), w, fen + ' depth ' + (i + 1)));
  assert.strictEqual(C.keyOf(pos), before, 'make/undo phải trả lại đúng thế cờ');
}
console.log('chess perft OK');
const sq = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
const play = (g, s) => g.play(sq(s.slice(0, 2)), sq(s.slice(2, 4)), { q: C.Q, r: C.R, b: C.B, n: C.N }[s[4]]);
// Chiếu hết kiểu "fool's mate"
let g = new C.Game();
for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) assert.ok(play(g, m), m);
assert.deepStrictEqual(g.result, { winner: 'black', reason: 'checkmate' });
// Nước sai
g = new C.Game();
assert.strictEqual(play(g, 'e2e5'), false); assert.strictEqual(play(g, 'e7e5'), false); assert.strictEqual(play(g, 'e1g1'), false);
// Nhập thành, bắt tốt qua đường, phong cấp
g = new C.Game();
for (const m of ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6', 'a6a5', 'g1f3', 'a5a4', 'f1e2', 'a4a3', 'e1g1']) assert.ok(play(g, m), m);
assert.strictEqual(g.b[sq('d5')], 0, 'tốt bị bắt qua đường phải biến mất');
assert.strictEqual(g.b[sq('f1')], C.R | C.WHITE); assert.strictEqual(g.b[sq('g1')], C.K | C.WHITE);
g = new C.Game('7k/P7/8/8/8/8/8/K7 w - -');
assert.ok(play(g, 'a7a8n')); assert.strictEqual(g.b[sq('a8')], C.N | C.WHITE);
assert.deepStrictEqual(g.result, { winner: null, reason: 'material' });
// Hết nước đi không bị chiếu = hoà
g = new C.Game('7k/8/6Q1/8/8/8/8/K7 w - -'); assert.ok(play(g, 'g6f7'));
assert.deepStrictEqual(g.result, { winner: null, reason: 'stalemate_draw' });
// Lặp 3 lần = hoà
g = new C.Game();
for (const m of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']) assert.ok(play(g, m));
assert.deepStrictEqual(g.result, { winner: null, reason: 'repetition' });
// replay cho ra cùng thế cờ
g = new C.Game(); for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1']) play(g, m);
assert.strictEqual(C.keyOf(C.Game.replay(g.moves).pos), C.keyOf(g.pos));
assert.strictEqual(C.notation(new C.Game().pos, C.legalMoves(new C.Game().pos).find((m) => C.mfrom(m) === sq('g1') && C.mto(m) === sq('f3'))), 'Ng1-f3');
// Máy: tìm chiếu hết 1 nước; tự đấu toàn nước hợp lệ
g = new C.Game('6k1/5ppp/8/8/8/8/8/R3K3 w - -');
let r = C.search(g, { timeMs: 500, maxDepth: 3 }); assert.ok(g.play(r.from, r.to, r.promo)); assert.strictEqual(g.result.reason, 'checkmate');
g = new C.Game();
for (let i = 0; i < 80 && !g.result; i++) { r = C.search(g, { timeMs: 50, maxDepth: 3 }); assert.ok(g.play(r.from, r.to, r.promo), 'máy đi nước hợp lệ'); }
r = C.search(new C.Game(), { timeMs: 2500, maxDepth: 10 });
console.log('máy cờ vua mức khó: depth', r.depth, 'nodes', r.nodes);
console.log('chess OK');
