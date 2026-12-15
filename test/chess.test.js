// Kiểm thử luật cờ vua: perft so với số chuẩn (chessprogramming.org), và các kết cục.
const assert = require('assert');
const C = require('../public/games/chess.js');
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
// Lặp 3 lần: chỉ cho QUYỀN yêu cầu hoà (FIDE 9.2), ván chưa kết thúc
g = new C.Game();
for (const m of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']) assert.ok(play(g, m));
assert.strictEqual(g.canClaimDraw(), null, 'mới lặp 2 lần');
assert.ok(play(g, 'f6g8'));
assert.strictEqual(g.result, null, 'lặp 3 lần không tự hoà');
assert.strictEqual(g.canClaimDraw(), 'repetition');
// Lặp 5 lần: tự động hoà (FIDE 9.6.1)
for (const m of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']) { assert.ok(play(g, m)); assert.strictEqual(g.result, null); }
assert.ok(play(g, 'f6g8'));
assert.deepStrictEqual(g.result, { winner: null, reason: 'repetition5' });
assert.strictEqual(g.getGameStatus(), 'DRAW');
// Yêu cầu hoà khi có quyền
g = new C.Game();
for (const m of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']) play(g, m);
assert.ok(g.claimDraw()); assert.deepStrictEqual(g.result, { winner: null, reason: 'repetition' });
g = new C.Game(); assert.strictEqual(g.claimDraw(), false, 'không có quyền thì không hoà được'); assert.strictEqual(g.result, null);
// Ô bắt qua đường chỉ tính vào thế cờ khi bắt được thật (FIDE 9.2.2): thế sau 1.e4 và sau 3.Ng1 là một
g = new C.Game();
for (const m of ['e2e4', 'g8f6', 'g1f3', 'f6g8', 'f3g1', 'g8f6', 'g1f3', 'f6g8', 'f3g1']) assert.ok(play(g, m));
assert.strictEqual(g.canClaimDraw(), 'repetition', 'lặp lần 3 tại 5.Ng1');
// Có nước bắt qua đường hợp lệ thì thế cờ KHÁC thế không có quyền bắt
{
  const a = C.fromFen('4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1'), b2 = C.fromFen('4k3/8/8/8/3pP3/8/8/4K3 b - - 0 1');
  assert.notStrictEqual(C.keyOf(a), C.keyOf(b2));
  const c = C.fromFen('4k3/8/8/8/4P3/8/8/4K3 b - e3 0 1'), d = C.fromFen('4k3/8/8/8/4P3/8/8/4K3 b - - 0 1');
  assert.strictEqual(C.keyOf(c), C.keyOf(d), 'không có tốt đen nào bắt được thì ô e3 không tính');
}
// 50 nước: quyền yêu cầu hoà; 75 nước: tự hoà (FIDE 9.3, 9.6.2)
g = new C.Game('4k3/8/8/8/8/8/8/R3K3 w - - 99 1'); assert.ok(play(g, 'a1a2'));
assert.strictEqual(g.result, null, '50 nước không tự hoà'); assert.strictEqual(g.canClaimDraw(), 'fifty_chess');
g = new C.Game('4k3/8/8/8/8/8/8/R3K3 w - - 149 1'); assert.ok(play(g, 'a1a2'));
assert.deepStrictEqual(g.result, { winner: null, reason: 'fifty75' });
// Nước thứ 75 là chiếu hết: chiếu hết thắng
g = new C.Game('k7/8/1K6/8/8/8/8/7R w - - 149 1'); assert.ok(play(g, 'h1h8'));
assert.deepStrictEqual(g.result, { winner: 'red', reason: 'checkmate' });
assert.strictEqual(g.getGameStatus(), 'CHECKMATE'); assert.strictEqual(g.getWinner(), 'red');
// Thế chết: Tượng hai bên cùng màu ô; khác màu ô thì chưa hoà
g = new C.Game('4k3/8/3b4/8/8/8/8/2B1K3 w - - 0 1'); assert.ok(play(g, 'e1e2'));
assert.deepStrictEqual(g.result, { winner: null, reason: 'material' }, 'c1 và d6 đều là ô tối: thế chết');
g = new C.Game('4k3/8/4b3/8/8/8/8/2B1K3 w - - 0 1'); assert.ok(play(g, 'e1e2'));
assert.strictEqual(g.result, null, 'c1 tối, e6 sáng: vẫn có thể chiếu hết, chưa hoà');
g = new C.Game('4k3/8/8/8/8/8/8/1NB1K3 w - - 0 1'); assert.ok(play(g, 'e1e2'));
assert.strictEqual(g.result, null, 'Mã + Tượng: chưa phải thế chết');
// Phong cấp đủ 4 lựa chọn
for (const [ch, want] of [['q', C.Q], ['r', C.R], ['b', C.B], ['n', C.N]]) {
  g = new C.Game('7k/P7/8/8/8/8/8/K7 w - - 0 1');
  assert.strictEqual(g.legal().filter((m) => C.mfrom(m) === sq('a7') && C.mto(m) === sq('a8')).length, 4);
  assert.ok(play(g, 'a7a8' + ch)); assert.strictEqual(g.b[sq('a8')], want | C.WHITE, 'phong ' + ch);
}
// Xin thua, đồng ý hoà, trạng thái
g = new C.Game(); assert.ok(g.resign('black')); assert.deepStrictEqual(g.result, { winner: 'red', reason: 'resign' }); assert.strictEqual(g.getGameStatus(), 'RESIGNED');
g = new C.Game(); assert.strictEqual(g.getGameStatus(), 'PLAYING');
g = new C.Game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'); assert.ok(play(g, 'a1a8')); assert.strictEqual(g.getGameStatus(), 'CHECK');
g = new C.Game('7k/8/6Q1/8/8/8/8/K7 w - -'); assert.ok(play(g, 'g6f7')); assert.strictEqual(g.getGameStatus(), 'STALEMATE');
// Đi lại / đi tiếp khôi phục chính xác (nhập thành, bắt qua đường, đếm lặp, đếm 50 nước)
g = new C.Game();
const snap = (x) => JSON.stringify([C.keyOf(x.pos), x.pos.castle, x.pos.ep, x.pos.half, x.moves, x.captured, x.result, [...x.count]]);
const seq = ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6', 'a6a5', 'g1f3', 'a5a4', 'f1e2', 'a4a3', 'e1g1', 'a3b2', 'c1b2'];
const snaps = [snap(g)];
for (const m of seq) { assert.ok(play(g, m)); snaps.push(snap(g)); }
for (let i = seq.length - 1; i >= 0; i--) { assert.ok(g.undo()); assert.strictEqual(snap(g), snaps[i], 'đi lại về thế ' + i); }
assert.strictEqual(g.undo(), false);
for (let i = 1; i <= seq.length; i++) { assert.ok(g.redo()); assert.strictEqual(snap(g), snaps[i], 'đi tiếp tới thế ' + i); }
assert.ok(g.undo()); assert.ok(play(g, 'd1e1') || play(g, 'b1c3')); assert.strictEqual(g.canRedo(), false);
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
