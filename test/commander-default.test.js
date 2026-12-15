// Kiểm thử Cờ tư lệnh với BỘ LUẬT MẶC ĐỊNH theo tài liệu dự án (bản đầu):
// không chở quân / xếp chồng / anh hùng; phòng không chỉ cấm hạ cánh trong vùng; hoà 60 nước mỗi bên và 200 nước mỗi bên.
const assert = require('assert');
const C = require('../public/games/commander.js');
const S = C.sqOf, N = C.sqName;
const AB = { TL: C.COMMANDER, B: C.INFANTRY, T: C.TANK, D: C.MILITIA, C: C.ENGINEER, P: C.ARTILLERY, CX: C.ANTI_AIR, L: C.MISSILE, K: C.AIR_FORCE, H: C.NAVY, S: C.HEADQUARTERS };
function setup(side, items) {
  return C.Game.fromSetup(items.map((it) => {
    const [col, what, sq] = it.split(' ');
    return { sq, piece: AB[what] | (col === 'R' ? C.RED : C.BLUE) };
  }), side);
}
const sorted = (a) => a.slice().sort();
const dests = (g, from) => sorted([...new Set(g.legal().filter((m) => C.mfrom(m) === S(from)).map((m) => N(C.mto(m))))]);
const exs = (g, from, to) => C.extras(g, S(from), S(to)).map((e) => e.extra);
const play = (g, from, to, extra) => g.play(S(from), S(to), extra);
// hai Tư lệnh đặt lệch hàng lệch cột để không lộ mặt nhau
const KINGS = ['R TL c1', 'X TL k12'];

/* ---------- cấu hình mặc định ---------- */
let g = new C.Game();
assert.deepStrictEqual(g.config, { advanced: false, airExtras: false });
assert.strictEqual(g.cells().length, 38, '19 quân mỗi bên');
assert.throws(() => C.Game.fromSetup([{ sq: 'e4', stack: [C.TANK, C.INFANTRY] }], 'red'), /advanced/, 'không dựng chồng quân khi chưa bật nâng cao');

/* ---------- không chở quân / xếp chồng ---------- */
g = setup('red', KINGS.concat(['R T e4', 'R B e5', 'R H b5', 'R K d5']));
assert.ok(!dests(g, 'e4').includes('e5'), 'xe tăng không lên ô có quân mình');
assert.ok(!dests(g, 'e5').includes('e4'), 'bộ binh không lên xe tăng');
assert.ok(!dests(g, 'd5').includes('b5'), 'máy bay không đáp lên tàu mình');
assert.ok(g.legal().every((m) => (C.mextra(m) & 7) === 0), 'không có nước tách chồng');

/* ---------- không phong anh hùng ---------- */
g = setup('red', KINGS.concat(['R T k8']));
assert.ok(play(g, 'k8', 'k10'), 'xe tăng tiến lên chiếu');
assert.ok(g.cells().every((c) => c.heroic.every((h) => !h)), 'quân chiếu không thành anh hùng');

/* ---------- Không quân và phòng không theo tài liệu ---------- */
// Bay XUYÊN qua vùng phòng không được phép, miễn là ô hạ cánh ngoài vùng.
g = setup('red', KINGS.concat(['R K d4', 'X CX d6']));
assert.ok(dests(g, 'd4').includes('d8'), 'bay xuyên vùng cao xạ d6 (phủ d5–d7) để hạ cánh d8');
assert.ok(!dests(g, 'd4').includes('d5') && !dests(g, 'd4').includes('e7'), 'không hạ cánh trong vùng phòng không');
// Ăn mục tiêu nằm trong vùng phòng không = đổi 1 lấy 1 (cảm tử)
g = setup('red', KINGS.concat(['R K d4', 'X CX d6', 'X B d7']));
assert.deepStrictEqual(exs(g, 'd4', 'd7'), [C.KAMIKAZE]);
assert.ok(play(g, 'd4', 'd7'));
assert.ok(!g.cells().some((c) => c.sq === S('d7') || c.sq === S('d4')), 'cả máy bay và mục tiêu đều mất');
// Ăn quân trên bộ (ngoài vùng): chỉ được ăn và chiếm chỗ, không có lựa chọn ném bom về chỗ cũ
g = setup('red', KINGS.concat(['R K d4', 'X B d8']));
assert.deepStrictEqual(exs(g, 'd4', 'd8'), [0], 'chỉ một lựa chọn: chiếm chỗ');
// Ăn tàu ngoài biển: ném bom rồi quay về chỗ cũ
g = setup('red', KINGS.concat(['R K d4', 'X H b6']));
assert.deepStrictEqual(exs(g, 'd4', 'b6'), [C.STAY]);
assert.ok(play(g, 'd4', 'b6'));
assert.ok(g.cells().some((c) => c.sq === S('d4') && c.stack[0] === C.AIR_FORCE), 'máy bay vẫn ở d4');
assert.ok(!g.cells().some((c) => c.sq === S('b6')), 'tàu bị đánh chìm');
// Không có luật "máy bay cháy": máy bay địch tiến vào vùng phòng không của mình không bị huỷ
g = setup('black', ['R K e9', 'X CX e11', 'R TL c1', 'X TL k12', 'R B j2']);
assert.ok(play(g, 'k12', 'k11'));
assert.ok(g.cells().some((c) => c.sq === S('e9')), 'máy bay đứng trong vùng phòng không vẫn còn');

/* ---------- Hải quân bắn quân trên bộ không di chuyển ---------- */
g = setup('red', KINGS.concat(['R H b5', 'X B e5']));
assert.deepStrictEqual(exs(g, 'b5', 'e5'), [C.STAY], 'tàu bắn quân trong đất liền, tầm 3, đứng yên');

/* ---------- qua sông ---------- */
g = setup('red', KINGS.concat(['R P e5', 'R T i5']));
assert.ok(!dests(g, 'e5').includes('e7'), 'pháo binh không qua sông ngoài bến cạn');
assert.ok(dests(g, 'i5').includes('i7'), 'xe tăng lội sông ở mọi chỗ');
g = setup('red', KINGS.concat(['R P f5']));
assert.ok(dests(g, 'f5').includes('f7'), 'pháo binh qua sông ở bến cạn cột f');

/* ---------- lộ mặt Tư lệnh ---------- */
g = setup('red', ['R TL e1', 'X TL e12', 'R B e5']);
assert.ok(!dests(g, 'e5').includes('d5') && !dests(g, 'e5').includes('f5'), 'quân chắn giữa hai Tư lệnh không được rời cột');

/* ---------- chiếu hết ---------- */
// Tư lệnh Xanh ở k12, hai Sở chỉ huy chắn j12 và j11; xe tăng Đỏ tiến k8→k10 chiếu, k11 bị khống chế.
g = setup('red', ['R TL c1', 'X TL k12', 'X S j12', 'X S j11', 'R T k8']);
assert.ok(play(g, 'k8', 'k10'));
assert.deepStrictEqual(g.result, { winner: 'red', reason: 'checkmate' });
assert.strictEqual(g.getGameStatus(), 'CHECKMATE'); assert.strictEqual(g.getWinner(), 'red');
// đang bị chiếu nhưng còn nước chạy: chưa kết thúc
g = setup('red', ['R TL c1', 'X TL k12', 'X S j11', 'R T k8']); // hàng 12 bỏ trống: Tư lệnh chạy ngang được
assert.ok(play(g, 'k8', 'k10'));
assert.strictEqual(g.result, null); assert.strictEqual(g.getGameStatus(), 'CHECK');

/* ---------- hoà: 60 nước mỗi bên, 200 nước mỗi bên, lặp 3 lần ---------- */
assert.strictEqual(C.NO_PROGRESS_PLIES, 120); assert.strictEqual(C.MAX_PLIES, 400);
g = new C.Game(); g.pos.half = 118;
assert.ok(play(g, 'g5', 'g6')); assert.strictEqual(g.result, null, '119 nước-đơn: chưa hoà');
assert.ok(play(g, 'g8', 'g7')); assert.deepStrictEqual(g.result, { winner: null, reason: 'fifty' }, '120 nước-đơn (60 mỗi bên): hoà');
g = new C.Game(); g.moves = new Array(398).fill(0);
assert.ok(play(g, 'g5', 'g6')); assert.strictEqual(g.result, null);
assert.ok(play(g, 'g8', 'g7')); assert.deepStrictEqual(g.result, { winner: null, reason: 'move_limit' }, '400 nước-đơn (200 mỗi bên): hoà');
assert.strictEqual(g.getGameStatus(), 'DRAW');
g = new C.Game();
for (const [a, b] of [['g5', 'g6'], ['g8', 'g7'], ['g6', 'g5'], ['g7', 'g8'], ['g5', 'g6'], ['g8', 'g7'], ['g6', 'g5']]) { assert.ok(play(g, a, b)); assert.strictEqual(g.result, null); }
assert.ok(play(g, 'g7', 'g8')); assert.deepStrictEqual(g.result, { winner: null, reason: 'repetition' });

/* ---------- xin thua ---------- */
g = new C.Game(); assert.ok(g.resign('red'));
assert.deepStrictEqual(g.result, { winner: 'black', reason: 'resign' }); assert.strictEqual(g.getGameStatus(), 'RESIGNED');

/* ---------- đi lại / đi tiếp khôi phục chính xác ---------- */
g = new C.Game();
const snaps = [];
const snap = (x) => JSON.stringify([C.keyOf(x.pos), x.pos.half, x.moves, x.captured, x.result, [...x.count]]);
snaps.push(snap(g));
for (let i = 0; i < 12; i++) {
  const r = C.search(g, { timeMs: 30, maxDepth: 2 });
  assert.ok(g.play(r.from, r.to, r.extra)); snaps.push(snap(g));
}
for (let i = 11; i >= 0; i--) { assert.ok(g.undo()); assert.strictEqual(snap(g), snaps[i], 'đi lại về đúng thế ' + i); }
assert.strictEqual(g.undo(), false);
for (let i = 1; i <= 12; i++) { assert.ok(g.redo()); assert.strictEqual(snap(g), snaps[i], 'đi tiếp tới đúng thế ' + i); }
assert.strictEqual(g.redo(), false);
assert.ok(g.undo()); const L = g.legal(); assert.ok(g.play(C.mfrom(L[0]), C.mto(L[0]), C.mextra(L[0])));
assert.strictEqual(g.canRedo(), false, 'nước mới xoá danh sách đi tiếp');
// thế dựng tay cũng đi lại đúng
g = setup('red', KINGS.concat(['R T e4']));
const k0 = C.keyOf(g.pos); assert.ok(play(g, 'e4', 'e6')); assert.ok(g.undo()); assert.strictEqual(C.keyOf(g.pos), k0);

/* ---------- make/undo trên cây 2 lớp ---------- */
g = new C.Game();
const root = C.keyOf(g.pos);
let leaves = 0;
for (const m of C.legalMoves(g.pos)) {
  const u = C.make(g.pos, m);
  for (const m2 of C.legalMoves(g.pos)) { const u2 = C.make(g.pos, m2); leaves++; C.undo(g.pos, m2, u2); }
  C.undo(g.pos, m, u);
}
assert.strictEqual(C.keyOf(g.pos), root);
console.log('commander default perft-walk: depth1', C.legalMoves(g.pos).length, 'depth2', leaves);

/* ---------- máy tự đấu với luật mặc định ---------- */
g = new C.Game();
for (let i = 0; i < 80 && !g.result; i++) {
  const before = C.keyOf(g.pos), r = C.search(g, { timeMs: 30, maxDepth: 2, noise: i % 2 ? 40 : 0 });
  assert.strictEqual(C.keyOf(g.pos), before);
  assert.ok(g.play(r.from, r.to, r.extra), 'máy đi nước hợp lệ ' + i);
  assert.ok(g.cells().every((c) => c.stack.length === 1), 'không bao giờ có chồng quân');
}
assert.strictEqual(C.keyOf(C.Game.replay(g.moves).pos), C.keyOf(g.pos));
console.log('commander default OK');
