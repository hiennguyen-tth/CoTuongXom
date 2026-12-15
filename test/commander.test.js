// Kiểm thử luật Cờ tư lệnh. Các kết quả mong đợi được tính tay từ luật (xem đầu public/commander.js),
// trong đó nhiều ví dụ lấy thẳng từ trang hướng dẫn https://commanderchess.app/cach-choi.
const assert = require('assert');
const C = require('../public/games/commander.js');
// File này kiểm thử bộ luật NÂNG CAO (chở quân, anh hùng, luật phòng không mở rộng), bật bằng cấu hình.
// Bộ luật mặc định theo tài liệu dự án được kiểm thử trong test/commander-default.test.js.
const FULL = { advanced: true, airExtras: true };
const S = C.sqOf, N = C.sqName;
const AB = { TL: C.COMMANDER, B: C.INFANTRY, T: C.TANK, D: C.MILITIA, C: C.ENGINEER, P: C.ARTILLERY, CX: C.ANTI_AIR, L: C.MISSILE, K: C.AIR_FORCE, H: C.NAVY, S: C.HEADQUARTERS };
// Dựng thế cờ: 'R T e4' (Đỏ, Xe tăng, e4), 'X K* d4' (Xanh, Không quân anh hùng), 'R T+B e4' (xe tăng chở bộ binh).
function setup(side, items, cfg) {
  return C.Game.fromSetup(items.map((it) => {
    const [col, what, sq] = it.split(' ');
    const ps = what.split('+');
    return { sq, stack: ps.map((p) => AB[p.replace('*', '')] | (col === 'R' ? C.RED : C.BLUE)), heroic: ps.map((p) => p.endsWith('*')) };
  }), side, cfg || FULL);
}
const sorted = (a) => a.slice().sort();
// Tên các ô đến của quân ở `from` (mọi extra, hoặc chỉ các nước có extra cho trước).
function dests(g, from, extra) {
  const set = new Set();
  for (const m of g.legal()) if (C.mfrom(m) === S(from) && (extra === undefined || C.mextra(m) === extra)) set.add(N(C.mto(m)));
  return sorted([...set]);
}
const exs = (g, from, to) => C.extras(g, S(from), S(to)).map((e) => e.extra);
const at = (g, name) => { const c = g.cells().find((x) => x.sq === S(name)); return c || null; };
const play = (g, from, to, extra) => g.play(S(from), S(to), extra);
const eq = (a, b, msg) => assert.deepStrictEqual(sorted(a), sorted(b), msg);

/* ---------- Hằng số, toạ độ, địa hình ---------- */
assert.strictEqual(C.COLS, 11); assert.strictEqual(C.ROWS, 12);
assert.strictEqual(C.RED, 0); assert.strictEqual(C.BLUE, 8);
assert.strictEqual(S('a12'), 0); assert.strictEqual(S('k12'), 10); assert.strictEqual(S('a1'), 121); assert.strictEqual(S('k1'), 131);
assert.strictEqual(S('g1'), 11 * 11 + 6); assert.strictEqual(N(S('e4')), 'e4');
assert.strictEqual(new Set(C.TYPES).size, 11);
assert.strictEqual(new Set(C.TYPES.map((t) => C.TYPE_ABBR[t])).size, 11, 'chữ viết tắt phải khác nhau');
for (const t of C.TYPES) {
  assert.ok(C.TYPE_NAMES_VI[t] && C.TYPE_ABBR[t].length <= 2);
  assert.strictEqual(C.ptype(t | C.BLUE), t); assert.strictEqual(C.pcolor(t | C.BLUE), C.BLUE); assert.strictEqual(C.pcolor(t | C.RED), C.RED);
}
assert.strictEqual(C.TYPE_NAMES_VI[C.COMMANDER], 'Tư lệnh'); assert.strictEqual(C.TYPE_NAMES_VI[C.NAVY], 'Hải quân');
for (let r = 1; r <= 12; r++) {
  assert.strictEqual(C.terrain(S('a' + r)), 'sea'); assert.strictEqual(C.terrain(S('b' + r)), 'sea');
  assert.strictEqual(C.terrain(S('c' + r)), 'land'); assert.ok(C.navyOk(S('c' + r)) && C.landOk(S('c' + r)), 'cột c là bờ biển');
  assert.ok(C.navyOk(S('a' + r)) && !C.landOk(S('a' + r)));
  assert.strictEqual(C.terrain(S('f' + r)), 'land'); assert.ok(!C.navyOk(S('f' + r)));
}
eq(['d6', 'e6', 'd7', 'e7'], Array.from({ length: 132 }, (_, s) => s).filter((s) => C.terrain(s) === 'river').map(N), 'bốn điểm cửa sông');
assert.ok(C.navyOk(S('d6')) && C.landOk(S('d6')) && !C.navyOk(S('d5')) && !C.navyOk(S('f6')));
assert.deepStrictEqual(C.RIVER_ROWS, [5, 6]); // sông giữa hàng 7 (hàng lưới 5) và hàng 6 (hàng lưới 6)
assert.deepStrictEqual(C.bridges.map((x) => [N(x.a), N(x.b)]), [['f7', 'f6'], ['h7', 'h6']]);
assert.strictEqual(C.terrain(-1), null); assert.strictEqual(C.terrain(132), null);

/* ---------- Thế xuất phát ---------- */
let g = new C.Game(FULL);
assert.strictEqual(g.turn(), 'red'); assert.strictEqual(g.result, null); assert.deepStrictEqual(g.moves, []); assert.deepStrictEqual(g.captured, []);
assert.strictEqual(g.inCheck(), false);
let cells = g.cells();
assert.strictEqual(cells.length, 38);
const WANT = { TL: 'g1', H: 'b2 c4', K: 'e2 i2', S: 'f2 h2', P: 'd3 j3', L: 'g3', CX: 'e4 i4', T: 'f4 h4', B: 'c5 k5', C: 'd5 j5', D: 'g5' };
let seen = 0;
for (const k in WANT) for (const nm of WANT[k].split(' ')) {
  const mirror = nm[0] + (13 - +nm.slice(1));
  assert.deepStrictEqual(at(g, nm), { sq: S(nm), stack: [AB[k] | C.RED], heroic: [false] }, 'Đỏ ' + k + ' ở ' + nm);
  assert.deepStrictEqual(at(g, mirror), { sq: S(mirror), stack: [AB[k] | C.BLUE], heroic: [false] }, 'Xanh ' + k + ' ở ' + mirror);
  seen += 2;
}
assert.strictEqual(seen, 38);
for (const col of [C.RED, C.BLUE]) {
  const cnt = {};
  for (const c of cells) if (C.pcolor(c.stack[0]) === col) cnt[C.ptype(c.stack[0])] = (cnt[C.ptype(c.stack[0])] || 0) + 1;
  const want = { [C.COMMANDER]: 1, [C.INFANTRY]: 2, [C.TANK]: 2, [C.MILITIA]: 1, [C.ENGINEER]: 2, [C.ARTILLERY]: 2, [C.ANTI_AIR]: 2, [C.MISSILE]: 1, [C.AIR_FORCE]: 2, [C.NAVY]: 2, [C.HEADQUARTERS]: 2 };
  assert.deepStrictEqual(cnt, want);
}
{
  const L = g.legal();
  assert.ok(L.length > 50);
  assert.strictEqual(new Set(L).size, L.length, 'nước đi không trùng nhau');
  for (const m of L) { const x = at(g, N(C.mto(m))); assert.ok(!x || C.pcolor(x.stack[0]) === C.RED, 'nước đầu không ăn được quân nào'); }
  for (const m of L) assert.strictEqual(C.pcolor(at(g, N(C.mfrom(m))).stack[0]), C.RED);
  eq(dests(g, 'f2'), [], 'Sở chỉ huy không đi');
  eq(dests(g, 'c5'), ['c6', 'c4'], 'Bộ binh c5: lên c6 hoặc lên tàu ở c4, không xuống biển b5, d5 có quân mình');
  eq(dests(g, 'g1'), ['g2', 'f1', 'e1', 'd1', 'c1', 'h1', 'i1', 'j1', 'k1']);
  eq(dests(g, 'f4'), ['f5', 'f6', 'f3', 'g4']);
}

/* ---------- Cách đi từng quân trên bàn trống ---------- */
eq(dests(setup('red', ['R B f5']), 'f5'), ['f6', 'f4', 'e5', 'g5'], 'Bộ binh');
eq(dests(setup('red', ['R C h3']), 'h3'), ['h4', 'h2', 'g3', 'i3'], 'Công binh');
eq(dests(setup('red', ['R CX h3']), 'h3'), ['h4', 'h2', 'g3', 'i3'], 'Cao xạ');
eq(dests(setup('red', ['R D g5']), 'g5'), ['f6', 'g6', 'h6', 'f5', 'h5', 'f4', 'g4', 'h4'], 'Dân quân');
eq(dests(setup('red', ['R T e4']), 'e4'), ['e5', 'e6', 'e3', 'e2', 'd4', 'c4', 'f4', 'g4'], 'Xe tăng');
eq(dests(setup('red', ['R L g3']), 'g3'), ['g4', 'g5', 'g2', 'g1', 'f3', 'e3', 'h3', 'i3', 'f4', 'h4', 'f2', 'h2'], 'Tên lửa');
eq(dests(setup('red', ['R P f3']), 'f3'), ['f4', 'f5', 'f6', 'f2', 'f1', 'e3', 'd3', 'c3', 'g3', 'h3', 'i3', 'e4', 'd5', 'c6', 'g4', 'h5', 'i6', 'e2', 'd1', 'g2', 'h1'], 'Pháo binh');
eq(dests(setup('red', ['R K f3']), 'f3'), ['f4', 'f5', 'f6', 'f7', 'f2', 'f1', 'e3', 'd3', 'c3', 'g3', 'h3', 'i3', 'j3', 'e4', 'd5', 'c6', 'g4', 'h5', 'i6', 'j7', 'e2', 'd1', 'g2', 'h1'], 'Không quân (không đáp xuống biển)');
eq(dests(setup('red', ['R H b5']), 'b5'), ['b6', 'b7', 'b8', 'b9', 'b4', 'b3', 'b2', 'b1', 'a5', 'c5', 'a6', 'c6', 'd7', 'a4', 'c4'], 'Hải quân chỉ đi trên nước');
eq(dests(setup('red', ['R H c6']), 'c6').filter((x) => 'defg'.includes(x[0])), ['d6', 'e6', 'd7'], 'Hải quân vào cửa sông, không tới ngầm');
eq(dests(setup('red', ['R S f2']), 'f2'), [], 'Sở chỉ huy');
{
  const want = [];
  for (let r = 1; r <= 12; r++) if (r !== 5) want.push('e' + r);
  for (const c of 'cdfghijk') want.push(c + '5');
  eq(dests(setup('red', ['R TL e5']), 'e5'), want, 'Tư lệnh đi dọc ngang xa tuỳ ý, không xuống biển');
}
// Xe tăng bị cản (ví dụ của nguồn: Bộ binh e5 chắn Xe tăng e4, không lên được e6) – nhưng bộ binh lên xe được
g = setup('red', ['R T e4', 'R B e5']);
eq(dests(g, 'e4'), ['e5', 'e3', 'e2', 'd4', 'c4', 'f4', 'g4']);
g = setup('red', ['R T e4', 'X B e5', 'X D e6']);
assert.ok(dests(g, 'e4').includes('e5') && !dests(g, 'e4').includes('e6'), 'Xe tăng không ăn vượt quân chắn');
// Bộ binh ăn sát cạnh, không ăn chéo
g = setup('red', ['R B f5', 'X B f6', 'X B g6']);
assert.ok(dests(g, 'f5').includes('f6') && !dests(g, 'f5').includes('g6'));
assert.ok(play(g, 'f5', 'f6')); assert.deepStrictEqual(g.captured, [C.INFANTRY | C.BLUE]); assert.strictEqual(g.lastCapture, C.INFANTRY | C.BLUE);
assert.deepStrictEqual(at(g, 'f6').stack, [C.INFANTRY | C.RED]); assert.strictEqual(at(g, 'f5'), null); assert.strictEqual(g.turn(), 'black');
// Pháo binh bắn vượt quân (ví dụ nguồn: Pháo d3 bắn qua Bộ binh d4 ăn Xe tăng d6), nhưng đi thì bị cản
g = setup('red', ['R P d3', 'R B d4', 'X T d6']);
assert.ok(dests(g, 'd3').includes('d6')); assert.ok(!dests(g, 'd3').includes('d5') && !dests(g, 'd3').includes('d4'));
assert.ok(play(g, 'd3', 'd6')); assert.deepStrictEqual(at(g, 'd6').stack, [C.ARTILLERY | C.RED]);
// Tên lửa: chéo chỉ 1 bước, bị cản
g = setup('red', ['R L g3', 'X B i5', 'X B h4', 'X B g4', 'X D g5']);
assert.ok(dests(g, 'g3').includes('h4') && dests(g, 'g3').includes('g4') && !dests(g, 'g3').includes('i5') && !dests(g, 'g3').includes('g5'));
// Tư lệnh chỉ ăn quân sát cạnh
g = setup('red', ['R TL e5', 'X B e6', 'X S g5']);
assert.ok(dests(g, 'e5').includes('e6') && dests(g, 'e5').includes('f5') && !dests(g, 'e5').includes('g5') && !dests(g, 'e5').includes('e7'));

/* ---------- Địa hình và ăn tại chỗ ---------- */
eq(dests(setup('red', ['R B c5']), 'c5'), ['c6', 'c4', 'd5'], 'quân bộ không xuống biển');
eq(dests(setup('red', ['R T c5']), 'c5').filter((x) => x[0] < 'c'), []);
// Ví dụ nguồn: Xe tăng c6 bắn tàu Xanh ở a6 rồi đứng yên
g = setup('red', ['R T c6', 'X H a6']);
assert.deepStrictEqual(exs(g, 'c6', 'a6'), [C.STAY]);
assert.strictEqual(C.extras(g, S('c6'), S('a6')).length, 1); assert.ok(/tại chỗ/.test(C.extras(g, S('c6'), S('a6'))[0].label));
assert.ok(play(g, 'c6', 'a6'), 'play không truyền extra lấy lựa chọn mặc định (ở đây là ăn tại chỗ)');
assert.deepStrictEqual(at(g, 'c6').stack, [C.TANK | C.RED]); assert.strictEqual(at(g, 'a6'), null); assert.deepStrictEqual(g.captured, [C.NAVY | C.BLUE]);
assert.strictEqual(C.mextra(g.moves[0]), C.STAY);
// tàu ở bờ biển (cột c) thì quân bộ ăn và chiếm chỗ
g = setup('red', ['R T e6', 'X H c6']);
assert.deepStrictEqual(exs(g, 'e6', 'c6'), [0]); assert.ok(play(g, 'e6', 'c6')); assert.deepStrictEqual(at(g, 'c6').stack, [C.TANK | C.RED]);
// Ví dụ nguồn: tàu b5 bắn Bộ binh d5 và đứng yên; hoặc bắn chìm tàu Xanh ở b9 (4 bước, chiếm chỗ)
g = setup('red', ['R H b5', 'X B d5', 'X H b9', 'X B c5', 'X B e5', 'X H b10']);
assert.deepStrictEqual(exs(g, 'b5', 'd5'), [C.STAY]);
assert.deepStrictEqual(exs(g, 'b5', 'b9'), [0]);
assert.deepStrictEqual(exs(g, 'b5', 'c5'), [0], 'quân trên bờ biển: tàu ăn và chiếm chỗ');
assert.deepStrictEqual(exs(g, 'b5', 'e5'), [C.STAY], 'pháo hạm 3 bước');
assert.deepStrictEqual(exs(g, 'b5', 'b10'), [], 'tàu cách 5 bước: ngoài tầm');
{ const h = setup('red', ['R H b5', 'X B f5']); assert.deepStrictEqual(exs(h, 'b5', 'f5'), [], 'quân bộ cách 4 bước: ngoài tầm pháo hạm'); }
assert.ok(play(g, 'b5', 'd5')); assert.deepStrictEqual(at(g, 'b5').stack, [C.NAVY | C.RED]); assert.strictEqual(at(g, 'd5'), null);
// Không quân: không đáp xuống biển trống, đáp được lên tàu mình; ăn tàu ngoài biển thì chỉ ném bom rồi về
g = setup('red', ['R K d5', 'R H b5', 'X H a5']);
assert.ok(!dests(g, 'd5').includes('a8') && !dests(g, 'd5').includes('b7'));
assert.deepStrictEqual(exs(g, 'd5', 'b5'), [], 'b5 nằm trong vùng phòng không của tàu địch a5 nên không đáp được');
assert.deepStrictEqual(exs(setup('red', ['R K d5', 'R H b5']), 'd5', 'b5'), [0], 'đáp lên tàu mình');
assert.deepStrictEqual(exs(g, 'd5', 'a5'), [C.KAMIKAZE], 'tàu địch tự có phòng không bán kính 1: máy bay thường ăn tàu là một đổi một');
g = setup('red', ['R K* d5', 'X H a5']);
assert.deepStrictEqual(exs(g, 'd5', 'a5'), [C.STAY], 'máy bay (tàng hình) ăn tàu ngoài biển: không chiếm chỗ được');
g = setup('red', ['R K d5', 'R H b5']);
assert.ok(play(g, 'd5', 'b5')); assert.deepStrictEqual(at(g, 'b5').stack, [C.NAVY | C.RED, C.AIR_FORCE | C.RED], 'tàu sân bay');

/* ---------- Quân nặng qua sông ---------- */
// Ví dụ nguồn: Pháo f5 qua ngầm tới f7, f8; Xe tăng i6 lội sang i7, i8
g = setup('red', ['R P f5', 'R T i6', 'R P e5', 'R CX g6', 'R CX h6', 'R L j6', 'X B e7', 'X B k7']);
assert.ok(dests(g, 'f5').includes('f7') && dests(g, 'f5').includes('f8'));
assert.ok(dests(g, 'i6').includes('i7') && dests(g, 'i6').includes('i8'));
eq(dests(g, 'e5').filter((x) => +x.slice(1) >= 7), ['e7'], 'Pháo e5: chỉ sang sông khi ăn quân (e7); không qua chéo, không qua ngoài ngầm');
assert.deepStrictEqual(exs(g, 'e5', 'e7'), [0]);
eq(dests(g, 'g6'), ['g5', 'f6'], 'Cao xạ g6 không lội sông');
eq(dests(g, 'h6'), ['h7', 'h5'], 'Cao xạ h6 qua ngầm h (i6, g6 có quân mình)');
assert.ok(!dests(g, 'j6').some((x) => +x.slice(1) >= 7 && x !== 'k7'), 'Tên lửa j6 không lội sông');
assert.ok(dests(g, 'j6').includes('k7'), 'nhưng ăn quân bên kia sông thì được');
// Công binh chở quân nặng qua sông ở bất kỳ đâu; quân nặng tự tách ra thì không
g = setup('red', ['R C+P e6']);
assert.deepStrictEqual(exs(g, 'e6', 'e7'), [0, 1], 'cả chồng Công binh + Pháo qua sông, hoặc Công binh đi một mình');
assert.ok(dests(g, 'e6', 0).includes('e7')); assert.ok(dests(g, 'e6', 1).includes('e7'), 'Công binh tách ra');
assert.ok(!dests(g, 'e6', 2).includes('e7') && dests(g, 'e6', 2).includes('e5'), 'Pháo tự đi thì không lội sông');

/* ---------- Phòng không ---------- */
g = setup('red', ['R K d4', 'X CX d6', 'X B d8']);
for (const n of ['d6', 'd5', 'd7', 'c6', 'e6']) assert.ok(C.airZone(g, S(n), 'black'), 'vùng Cao xạ: ' + n);
for (const n of ['d4', 'd8', 'c5', 'e5', 'c7', 'e7', 'b6', 'f6']) assert.ok(!C.airZone(g, S(n), 'black'), 'ngoài vùng Cao xạ: ' + n);
assert.ok(!C.airZone(g, S('d5'), 'red'));
{
  const d = dests(g, 'd4');
  for (const n of ['d5', 'd7', 'd8']) assert.ok(!d.includes(n), 'máy bay không bay vào/qua vùng phòng không: ' + n);
  for (const n of ['e5', 'f6', 'g7', 'h8', 'c5', 'd3', 'e4']) assert.ok(d.includes(n), n);
  assert.deepStrictEqual(exs(g, 'd4', 'd6'), [C.KAMIKAZE], 'ăn Cao xạ = một đổi một');
  assert.ok(/một đổi một/.test(C.extras(g, S('d4'), S('d6'))[0].label));
}
assert.ok(play(g, 'd4', 'd6'));
assert.strictEqual(at(g, 'd4'), null); assert.strictEqual(at(g, 'd6'), null);
eq(g.captured, [C.ANTI_AIR | C.BLUE, C.AIR_FORCE | C.RED]); assert.strictEqual(g.lastCapture, C.ANTI_AIR | C.BLUE);
// không có phòng không: ăn Bộ binh d8 an toàn, được chọn chiếm chỗ hoặc ném bom rồi về (ví dụ nguồn: d4 ăn d8)
g = setup('red', ['R K d4', 'X B d8', 'X K h8']);
assert.deepStrictEqual(exs(g, 'd4', 'd8'), [0, C.STAY]);
assert.deepStrictEqual(exs(g, 'd4', 'h8'), [0], 'ăn Không quân địch phải chiếm chỗ');
assert.ok(play(g, 'd4', 'd8', C.STAY)); assert.deepStrictEqual(at(g, 'd4').stack, [C.AIR_FORCE | C.RED]); assert.strictEqual(at(g, 'd8'), null);
// Tên lửa: bán kính 2 (2 bước thẳng, 1 bước chéo). Tàu: bán kính 1.
g = setup('red', ['R K d2', 'X L h5', 'X H b8', 'X B h7', 'X B j6']);
for (const n of ['h5', 'h6', 'h7', 'h4', 'h3', 'g5', 'f5', 'i5', 'j5', 'g6', 'i6', 'g4', 'i4', 'b8', 'b9', 'b7', 'a8', 'c8']) assert.ok(C.airZone(g, S(n), 'black'), n);
for (const n of ['h8', 'h2', 'e5', 'k5', 'g7', 'i7', 'j6', 'f6', 'g3', 'c9', 'c7', 'a9']) assert.ok(!C.airZone(g, S(n), 'black'), n);
// đường bay cắt qua một vùng rồi ra khỏi vùng trước khi tới mục tiêu: không ăn được
g = setup('red', ['R K d4', 'X CX d6', 'X B d8', 'X B d7', 'X CX g6', 'X B g7']);
assert.deepStrictEqual(exs(g, 'd4', 'd8'), [], 'mục tiêu nằm ngoài vùng mà đường bay đi qua');
assert.deepStrictEqual(exs(g, 'd4', 'd7'), [C.KAMIKAZE], 'mục tiêu nằm trong vùng: cảm tử');
assert.deepStrictEqual(exs(g, 'd4', 'g7'), [C.KAMIKAZE], 'đường chéo d4-e5-f6-g7: f6 và g7 cùng thuộc vùng của Cao xạ g6');
// Không quân anh hùng (tàng hình) không bị phòng không
g = setup('red', ['R K* d4', 'X CX d6', 'X B d8']);
assert.ok(['d5', 'd7'].every((n) => dests(g, 'd4').includes(n)));
assert.deepStrictEqual(exs(g, 'd4', 'd6'), [0, C.STAY]); assert.deepStrictEqual(exs(g, 'd4', 'd8'), [0, C.STAY]);
assert.deepStrictEqual(at(g, 'd4').heroic, [true]);
// Cao xạ được Công binh chở vẫn có vùng phòng không
g = setup('red', ['R K d4', 'X C+CX d6']);
assert.ok(C.airZone(g, S('d5'), 'black') && !dests(g, 'd4').includes('d5'));
// Địch tiến Cao xạ tới sát máy bay: máy bay phải bay ra ngay trong lượt mình, nếu không thì cháy
const burn = () => setup('black', ['R K e9', 'X CX e11', 'R TL c1', 'X TL k12', 'R B j2']);
g = burn();
assert.ok(play(g, 'e11', 'e10')); assert.ok(C.airZone(g, S('e9'), 'black'));
assert.ok(play(g, 'j2', 'j3'));
assert.strictEqual(at(g, 'e9'), null, 'máy bay không rời vùng phòng không thì cháy'); assert.deepStrictEqual(g.captured, [C.AIR_FORCE | C.RED]);
g = burn(); play(g, 'e11', 'e10');
assert.ok(dests(g, 'e9').includes('e5') && dests(g, 'e9').includes('f9') && !dests(g, 'e9').includes('e11'), 'bay ra khỏi vùng được, bay xuyên qua thì không');
assert.deepStrictEqual(exs(g, 'e9', 'e10'), [C.KAMIKAZE]);
assert.ok(play(g, 'e9', 'e5')); assert.deepStrictEqual(at(g, 'e5').stack, [C.AIR_FORCE | C.RED]); assert.deepStrictEqual(g.captured, []);

/* ---------- Tư lệnh: lộ mặt, chiếu, Sở chỉ huy ---------- */
// Ví dụ nguồn: Bộ binh g6 chắn giữa hai Tư lệnh nên chỉ đi dọc cột g
g = setup('red', ['R TL g1', 'X TL g12', 'R B g6']);
eq(dests(g, 'g6'), ['g7', 'g5']);
assert.strictEqual(g.inCheck(), false);
// Tư lệnh không được bước vào hay trượt ngang qua tầm nhìn Tư lệnh địch
g = setup('red', ['R TL e1', 'X TL g12']);
eq(dests(g, 'e1').filter((x) => x.slice(1) === '1' && x[0] > 'e'), ['f1']);
// Tư lệnh đứng trong xe tăng thì không tính lộ mặt
g = setup('red', ['R T+TL g1', 'X TL g12', 'R B c1']);
assert.strictEqual(g.inCheck(), false); assert.ok(dests(g, 'c1').length > 0);
// Thế dựng tay có hai Tư lệnh lộ mặt: bên đến lượt ăn Tư lệnh, ván kết thúc
g = setup('red', ['R TL g1', 'X TL g12']);
assert.strictEqual(g.inCheck(), true);
assert.ok(play(g, 'g1', 'g12')); assert.deepStrictEqual(g.result, { winner: 'red', reason: 'commander_captured' });
assert.deepStrictEqual(g.legal(), []); assert.strictEqual(play(g, 'g12', 'g11'), false, 'ván đã xong');
// Ăn Tư lệnh: đúng bên thắng (cả hai màu)
g = setup('red', ['R T e4', 'X TL e6', 'R TL c1']);
assert.ok(play(g, 'e4', 'e6')); assert.deepStrictEqual(g.result, { winner: 'red', reason: 'commander_captured' });
assert.ok(g.captured.includes(C.COMMANDER | C.BLUE));
g = setup('black', ['X T e9', 'R TL e7', 'X TL k12']);
assert.ok(play(g, 'e9', 'e7')); assert.deepStrictEqual(g.result, { winner: 'black', reason: 'commander_captured' });
// Phải chống chiếu (ví dụ nguồn: Xe tăng Xanh f3 chiếu Tư lệnh f1, Bộ binh e3 ăn nó để gỡ)
g = setup('red', ['R TL f1', 'X T f3', 'R B e3', 'R B k5', 'X TL k12']);
assert.strictEqual(g.inCheck(), true);
assert.strictEqual(play(g, 'k5', 'k6'), false, 'đang bị chiếu không được đi nước khác');
assert.ok(dests(g, 'e3').includes('f3')); eq(dests(g, 'e3'), ['f3']);
assert.ok(!dests(g, 'f1').includes('f2'), 'Tư lệnh không đi vào ô bị chiếu');
assert.ok(play(g, 'e3', 'f3')); assert.strictEqual(g.result, null);
// Tư lệnh vào Sở chỉ huy; Bộ binh không ăn được Sở chỉ huy có Tư lệnh, Xe tăng thì được
g = setup('red', ['R TL g2', 'R S f2', 'X TL k12']);
assert.ok(play(g, 'g2', 'f2')); assert.deepStrictEqual(at(g, 'f2').stack, [C.HEADQUARTERS | C.RED, C.COMMANDER | C.RED]);
g = setup('red', ['X S+TL f11', 'R B f10', 'R D e10', 'R T d11', 'R TL c1']);
assert.deepStrictEqual(exs(g, 'f10', 'f11'), []); assert.deepStrictEqual(exs(g, 'e10', 'f11'), []);
assert.deepStrictEqual(exs(g, 'd11', 'f11'), [0]);
assert.ok(play(g, 'd11', 'f11')); assert.deepStrictEqual(g.result, { winner: 'red', reason: 'commander_captured' });
g = setup('red', ['X S f11', 'R B f10']);
assert.deepStrictEqual(exs(g, 'f10', 'f11'), [0], 'Sở chỉ huy trống thì quân nào cũng ăn được');

/* ---------- Anh hùng ---------- */
// Ví dụ nguồn: Xe tăng i10 lên i12 chiếu Tư lệnh k12 thành anh hùng, rồi ăn chéo Bộ binh h11
g = setup('red', ['R T i10', 'X TL k12', 'X B h11', 'R TL c1']);
assert.ok(!dests(g, 'i10').includes('h11'), 'xe tăng thường không đi chéo');
assert.ok(play(g, 'i10', 'i12'));
assert.deepStrictEqual(at(g, 'i12'), { sq: S('i12'), stack: [C.TANK | C.RED], heroic: [true] });
assert.strictEqual(g.inCheck(), true); assert.strictEqual(g.result, null);
assert.ok(play(g, 'k12', 'k11'));
assert.ok(dests(g, 'i12').includes('h11') && dests(g, 'i12').includes('i9') && !dests(g, 'i12').includes('i8'), 'anh hùng: +1 tầm và đi chéo');
assert.ok(play(g, 'i12', 'h11')); assert.deepStrictEqual(at(g, 'h11').heroic, [true], 'anh hùng đến hết ván');
// nước không chiếu thì không thành anh hùng
g = setup('red', ['R T i10', 'X TL k12', 'R TL c1']);
play(g, 'i10', 'i11'); assert.deepStrictEqual(at(g, 'i11').heroic, [false]);

/* ---------- Chở quân, kết hợp, triển khai ---------- */
const R = C.RED, B = C.BLUE;
assert.deepStrictEqual(C.validStack([C.INFANTRY | R, C.TANK | R]), [C.TANK | R, C.INFANTRY | R]);
assert.deepStrictEqual(C.validStack([C.TANK | R, C.AIR_FORCE | R, C.NAVY | R]), [C.NAVY | R, C.AIR_FORCE | R, C.TANK | R]);
assert.deepStrictEqual(C.validStack([C.ARTILLERY | R, C.ENGINEER | R]), [C.ENGINEER | R, C.ARTILLERY | R]);
assert.deepStrictEqual(C.validStack([C.COMMANDER | R, C.HEADQUARTERS | R]), [C.HEADQUARTERS | R, C.COMMANDER | R]);
for (const bad of [[C.INFANTRY, C.MILITIA], [C.TANK, C.TANK], [C.TANK, C.INFANTRY, C.MILITIA], [C.AIR_FORCE, C.TANK, C.TANK], [C.NAVY, C.AIR_FORCE, C.AIR_FORCE],
  [C.NAVY, C.NAVY], [C.ENGINEER, C.INFANTRY], [C.TANK, C.ENGINEER], [C.AIR_FORCE, C.ARTILLERY], [C.HEADQUARTERS, C.INFANTRY], [C.NAVY, C.TANK, C.INFANTRY, C.MILITIA], [C.ENGINEER, C.ARTILLERY, C.ANTI_AIR]]) {
  assert.strictEqual(C.validStack(bad.map((t) => t | R)), null, bad.map((t) => C.TYPE_ABBR[t]).join('+'));
}
assert.strictEqual(C.validStack([C.TANK | R, C.INFANTRY | B]), null);
assert.throws(() => setup('red', ['R B+D e4'])); assert.throws(() => setup('red', ['R T a4'])); assert.throws(() => setup('red', ['R H e4']));
// lên xe mất một lượt; sau đó cả chồng đi theo cách đi của xe
g = setup('red', ['R T e4', 'R B e5', 'X B e9', 'X TL k12', 'R TL c1']);
assert.ok(play(g, 'e5', 'e4')); assert.deepStrictEqual(at(g, 'e4').stack, [C.TANK | R, C.INFANTRY | R]); assert.strictEqual(at(g, 'e5'), null);
play(g, 'e9', 'e8');
assert.ok(play(g, 'e4', 'e6')); assert.deepStrictEqual(at(g, 'e6').stack, [C.TANK | R, C.INFANTRY | R]);
// Ví dụ nguồn: Xe tăng (chở Bộ binh) ở e4 ăn Bộ binh e6; Bộ binh xuống ăn Dân quân f4. (Ở đây mỗi lượt một nhóm rời chồng.)
const stk = () => setup('red', ['R T+B e4', 'X B e6', 'X D f4', 'X P e1', 'X TL k12', 'R TL j2']);
g = stk();
assert.deepStrictEqual(exs(g, 'e4', 'e6'), [0, 1], 'cả chồng, hoặc xe tăng đi một mình');
assert.deepStrictEqual(exs(g, 'e4', 'f4'), [0, 1, 2], 'cả chồng, xe tăng, hoặc bộ binh');
assert.deepStrictEqual(exs(g, 'e4', 'e5'), [0, 1, 2]);
assert.deepStrictEqual(exs(g, 'e4', 'e2'), [0, 1]);
{
  const ex = C.extras(g, S('e4'), S('f4'));
  assert.ok(ex.every((e) => typeof e.label === 'string' && e.label.length > 0)); assert.strictEqual(new Set(ex.map((e) => e.label)).size, 3);
}
assert.ok(play(g, 'e4', 'f4', 2));
assert.deepStrictEqual(at(g, 'e4').stack, [C.TANK | R]); assert.deepStrictEqual(at(g, 'f4').stack, [C.INFANTRY | R]); assert.deepStrictEqual(g.captured, [C.MILITIA | B]);
g = stk(); assert.ok(play(g, 'e4', 'e6', 1));
assert.deepStrictEqual(at(g, 'e4').stack, [C.INFANTRY | R]); assert.deepStrictEqual(at(g, 'e6').stack, [C.TANK | R]);
g = stk(); assert.ok(play(g, 'e4', 'e6'));
assert.strictEqual(at(g, 'e4'), null); assert.deepStrictEqual(at(g, 'e6').stack, [C.TANK | R, C.INFANTRY | R]);
assert.strictEqual(play(stk(), 'e4', 'e6', 2), false, 'bộ binh không tự đi được 2 bước');
assert.strictEqual(play(stk(), 'e4', 'e6', 4), false); assert.strictEqual(play(stk(), 'e4', 'e6', C.STAY), false);
// ăn quân chở là ăn cả chồng
g = stk(); play(g, 'e4', 'e5');
assert.strictEqual(play(g, 'e1', 'e5'), false, 'pháo e1 cách e5 4 bước: ngoài tầm');
g = setup('black', ['R T+B e4', 'X P e1', 'X TL k12', 'R TL c1']);
assert.ok(play(g, 'e1', 'e4')); eq(g.captured, [C.TANK | R, C.INFANTRY | R]); assert.strictEqual(g.lastCapture, C.TANK | R);
// tàu chở xe tăng ngoài biển: tàu không được bỏ xe tăng lại giữa biển; xe tăng đổ bộ lên bờ được
g = setup('red', ['R H+T b5']);
assert.deepStrictEqual(dests(g, 'b5', 1), [], 'tàu không tách khỏi xe tăng ở ô biển');
eq(dests(g, 'b5', 2), ['c5', 'd5'], 'xe tăng đổ bộ');
assert.ok(dests(g, 'b5', 0).includes('b9'));
// Bộ binh ở bờ lên tàu ngoài biển
g = setup('red', ['R B c5', 'R H b5']);
assert.ok(dests(g, 'c5').includes('b5')); play(g, 'c5', 'b5'); assert.deepStrictEqual(at(g, 'b5').stack, [C.NAVY | R, C.INFANTRY | R]);
// Không quân chở xe tăng bay 4 bước; Tư lệnh đi nhờ
g = setup('red', ['R K+T+TL e3', 'X TL k12']);
assert.ok(dests(g, 'e3', 0).includes('e7')); assert.deepStrictEqual(at(g, 'e3').stack, [C.AIR_FORCE | R, C.TANK | R, C.COMMANDER | R]);
assert.ok(dests(g, 'e3', 6).includes('e5') && !dests(g, 'e3', 6).includes('e6'), 'xe tăng chở Tư lệnh rời máy bay');
assert.ok(dests(g, 'e3', 4).includes('e12') === false && dests(g, 'e3', 4).includes('e11'), 'Tư lệnh tự rời chồng');

/* ---------- Chiếu hết, hết nước, hoà ---------- */
g = setup('red', ['R T k8', 'X TL k12', 'X B j12', 'R TL e1']);
assert.ok(play(g, 'k8', 'k10'));
assert.deepStrictEqual(g.result, { winner: 'red', reason: 'checkmate' }); assert.strictEqual(g.inCheck(), true); assert.deepStrictEqual(g.legal(), []);
g = setup('black', ['X T k5', 'R TL k1', 'R B j1', 'X TL e12']);
assert.ok(play(g, 'k5', 'k3')); assert.deepStrictEqual(g.result, { winner: 'black', reason: 'checkmate' });
// hết nước mà không bị chiếu: bên hết nước thua
g = setup('red', ['R T j10', 'R B k10', 'X TL k12', 'X S j12', 'R TL e1']);
assert.ok(play(g, 'e1', 'd1'));
assert.strictEqual(g.inCheck(), false); assert.deepStrictEqual(g.result, { winner: 'red', reason: 'stalemate' });
// lặp thế 3 lần
g = new C.Game(FULL);
for (const [a, b] of [['g1', 'g2'], ['g12', 'g11'], ['g2', 'g1'], ['g11', 'g12'], ['g1', 'g2'], ['g12', 'g11'], ['g2', 'g1']]) { assert.ok(play(g, a, b)); assert.strictEqual(g.result, null); }
assert.ok(play(g, 'g11', 'g12')); assert.deepStrictEqual(g.result, { winner: null, reason: 'repetition' });
// 60 nước mỗi bên = 120 nước-đơn không ăn quân (đặt sẵn bộ đếm ở 119 rồi đi một nước thường)
g = new C.Game(FULL); g.pos.half = 119;
assert.ok(play(g, 'g1', 'g2')); assert.deepStrictEqual(g.result, { winner: null, reason: 'fifty' });
g = setup('red', ['R B f5', 'X B f6', 'R TL c1', 'X TL k12']); g.pos.half = 119;
assert.ok(play(g, 'f5', 'f6')); assert.strictEqual(g.result, null, 'ăn quân thì đếm lại từ đầu'); assert.strictEqual(g.pos.half, 0);

/* ---------- Nước sai và dữ liệu hỏng ---------- */
g = new C.Game(FULL);
const k0 = C.keyOf(g.pos);
for (const bad of [[S('g1'), S('g3')], [S('g12'), S('g11')], [S('f2'), S('f3')], [S('c5'), S('b5')], [S('e5'), S('e6')], [-1, 5], [5, 132], [0, 0],
  [1.5, 2], ['115', '104'], [NaN, 3], [null, null], [undefined, undefined], [{}, []], [Infinity, 1], [S('g1'), S('g2'), 1], [S('g1'), S('g2'), -1],
  [S('g1'), S('g2'), 99], [S('g1'), S('g2'), 0.5], [S('g1'), S('g2'), 'x']]) {
  assert.doesNotThrow(() => assert.strictEqual(g.play(bad[0], bad[1], bad[2]), false, JSON.stringify(bad)));
}
assert.doesNotThrow(() => assert.strictEqual(g.play(), false));
assert.strictEqual(C.keyOf(g.pos), k0); assert.deepStrictEqual(g.moves, []);
assert.deepStrictEqual(C.extras(g, -1, 5), []); assert.deepStrictEqual(C.extras(g, S('g1'), S('g3')), []);
assert.deepStrictEqual(C.extras(g, S('g1'), S('g2')).map((e) => e.extra), [0]);
assert.ok(g.play(S('g1'), S('g2'), 0)); assert.ok(g.play(S('g12'), S('g11'), null));
assert.strictEqual(C.Game.replay([1, 2, 3]).moves.length, 0); assert.strictEqual(C.Game.replay('abc').moves.length, 0);
assert.strictEqual(C.Game.replay([g.moves[0], -5, 'x']).moves.length, 1);

/* ---------- Ký hiệu ---------- */
g = new C.Game(FULL);
const find = (gm, a, b, ex) => gm.legal().find((m) => C.mfrom(m) === S(a) && C.mto(m) === S(b) && C.mextra(m) === (ex || 0));
assert.strictEqual(C.notation(g, find(g, 'f4', 'f6')), 'T f4-f6');
assert.strictEqual(C.notation(g, find(g, 'g5', 'f4')), 'D g5+f4');
g = stk();
assert.strictEqual(C.notation(g, find(g, 'e4', 'e6')), 'T(B) e4xe6'); assert.strictEqual(C.notation(g, find(g, 'e4', 'f4', 2)), 'B~ e4xf4');
g = setup('red', ['R T c6', 'X H a6']); assert.strictEqual(C.notation(g, find(g, 'c6', 'a6', C.STAY)), 'T c6*a6');
g = setup('red', ['R K d4', 'X CX d6']); assert.strictEqual(C.notation(g, find(g, 'd4', 'd6', C.KAMIKAZE)), 'K d4x!d6');
assert.strictEqual(C.mfrom(C.mk(5, 7, 9)), 5); assert.strictEqual(C.mto(C.mk(5, 131, 9)), 131); assert.strictEqual(C.mextra(C.mk(130, 131, 9)), 9); assert.strictEqual(C.mextra(C.mk(130, 131)), 0);

/* ---------- make/undo: duyệt kiểu perft, thế cờ phải y nguyên sau khi hoàn nước ---------- */
function snap(pos) { return C.keyOf(pos) + '|' + pos.half; }
function walk(pos, d, legalOnly) {
  if (d === 0) return 1;
  const before = snap(pos);
  let n = 0;
  for (const m of legalOnly ? C.legalMoves(pos) : C.gen(pos)) {
    const u = C.make(pos, m);
    n += walk(pos, d - 1, legalOnly);
    C.undo(pos, m, u);
    if (snap(pos) !== before) assert.fail('make/undo lệch sau nước ' + m);
  }
  return n;
}
g = new C.Game(FULL);
const n1 = walk(g.pos, 1, true), n2 = walk(g.pos, 2, true), n3 = walk(g.pos, 3, false);
assert.strictEqual(n1, g.legal().length);
// Đếm tay nước đầu của Đỏ: Bộ binh c5 2, k5 2; Công binh d5 3, j5 3; Dân quân 8; Hải quân c4 10, b2 11; Cao xạ 3 + 3;
// Xe tăng 4 + 4; Pháo d3 8, j3 9; Tên lửa 6; Không quân e2 15, i2 14; Tư lệnh 9; Sở chỉ huy 0  => 114.
assert.strictEqual(n1, 114);
// Thế đầu đối xứng nên Xanh cũng có 114 nước sau mỗi nước của Đỏ, cộng đúng 4 nước ăn mới của tàu Xanh c9 khi Đỏ
// bước vào tầm bắn của nó: B c5-c6 (pháo hạm 3 bước dọc bờ), D g5-f6 và T f4-f6 (pháo hạm 3 bước chéo), H c4+c5 (tàu cách 4 bước).
assert.strictEqual(n2, 114 * 114 + 4);
assert.ok(n3 > n2);
assert.strictEqual(C.keyOf(g.pos), C.keyOf(new C.Game(FULL).pos));
// cả trên thế cờ có chồng quân, phòng không, anh hùng, cảm tử, cháy máy bay
g = setup('red', ['R TL c1', 'X TL k12', 'R H+K+T b5', 'R K* d4', 'R K g4', 'X CX d6', 'X L h7', 'X C+P e8', 'X H b9', 'X T+B i10', 'R P f5', 'R T i9', 'X K j6', 'R CX i5', 'X S j12', 'R D j9']);
// độ sâu 2 trên nước hợp lệ + độ sâu 3 trên mọi nước giả-hợp-lệ (tập lớn hơn: gồm cả nước để mất Tư lệnh)
assert.ok(walk(g.pos, 2, true) > 5000); assert.ok(walk(g.pos, 3, false) > 1000000);
assert.strictEqual(g.legal().length, 120);
console.log('commander perft-walk OK:', n1, n2, n3);

/* ---------- replay và máy ---------- */
// máy không sửa ván truyền vào, luôn trả nước hợp lệ; tìm được chiếu hết 1 nước và nước ăn Tư lệnh
g = setup('red', ['R T k8', 'X TL k12', 'X B j12', 'R TL e1']);
let key = C.keyOf(g.pos), r = C.search(g, { timeMs: 1000, maxDepth: 3 });
assert.strictEqual(C.keyOf(g.pos), key); assert.deepStrictEqual(g.moves, []);
assert.ok(g.play(r.from, r.to, r.extra)); assert.deepStrictEqual(g.result, { winner: 'red', reason: 'checkmate' });
assert.strictEqual(C.search(g, { timeMs: 50 }), null, 'ván đã xong thì không còn nước');
g = setup('black', ['X T e9', 'R TL e7', 'X TL k12', 'R T k10']);
r = C.search(g, { timeMs: 500, maxDepth: 2 }); assert.ok(g.play(r.from, r.to, r.extra)); assert.strictEqual(g.result.reason, 'commander_captured');
r = C.search(new C.Game(FULL), { timeMs: 1, maxDepth: 9 }); // gần như hết giờ ngay vẫn phải ra nước hợp lệ
assert.ok(new C.Game(FULL).play(r.from, r.to, r.extra));
for (const k of ['from', 'to', 'extra', 'score', 'depth', 'nodes']) assert.strictEqual(typeof r[k], 'number', k);
// tự đấu 100 nước-đơn: mọi nước máy trả về đều được play() chấp nhận; replay cho ra đúng thế cờ
g = new C.Game(FULL);
let plies = 0;
const legalSeen = new Set();
for (let i = 0; i < 100 && !g.result; i++) {
  const L = g.legal();
  assert.strictEqual(new Set(L).size, L.length);
  for (const m of L) legalSeen.add(C.mextra(m));
  const before = C.keyOf(g.pos);
  r = C.search(g, i % 3 === 2 ? { timeMs: 40, maxDepth: 2, noise: 60 } : { timeMs: 40, maxDepth: 3 });
  assert.ok(r, 'còn nước thì máy phải trả về một nước');
  assert.strictEqual(C.keyOf(g.pos), before, 'search không được sửa ván');
  assert.ok(L.includes(r.from | r.to << 8 | r.extra << 16), 'nước của máy nằm trong legal()');
  assert.ok(typeof C.notation(g, r.from | r.to << 8 | r.extra << 16) === 'string');
  assert.ok(g.play(r.from, r.to, r.extra), 'máy đi nước hợp lệ (nước ' + i + ')');
  plies++;
}
assert.ok(plies === 100 || g.result);
let g2 = C.Game.replay(g.moves, FULL);
assert.strictEqual(C.keyOf(g2.pos), C.keyOf(g.pos)); assert.deepStrictEqual(g2.cells(), g.cells());
assert.deepStrictEqual(g2.moves, g.moves); assert.deepStrictEqual(g2.captured, g.captured); assert.deepStrictEqual(g2.result, g.result);
assert.strictEqual(g2.turn(), g.turn());
// ván ngẫu nhiên (đi cả các nước tách chồng/ăn tại chỗ/cảm tử): replay vẫn khớp, số quân bảo toàn
let rnd = 12345; const rand = (n) => { rnd = (rnd * 1103515245 + 12345) & 0x7fffffff; return rnd % n; };
for (let game = 0; game < 6; game++) {
  g = new C.Game(FULL);
  for (let i = 0; i < 150 && !g.result; i++) {
    const L = g.legal(), caps = L.filter((m) => C.mextra(m) !== 0);
    const m = caps.length && rand(3) === 0 ? caps[rand(caps.length)] : L[rand(L.length)];
    for (const mm of L) legalSeen.add(C.mextra(mm));
    assert.ok(g.play(C.mfrom(m), C.mto(m), C.mextra(m)), C.notation(g, m));
    assert.strictEqual(g.moves[g.moves.length - 1], m);
    const onBoard = g.cells().reduce((a, c) => a + c.stack.length, 0);
    assert.strictEqual(onBoard + g.captured.length, 38, 'quân trên bàn + quân bị loại = 38');
    for (const c of g.cells()) {
      assert.ok(C.validStack(c.stack), 'chồng hợp lệ'); assert.strictEqual(c.stack.length, c.heroic.length);
      assert.ok(C.ptype(c.stack[0]) === C.NAVY ? C.navyOk(c.sq) : C.landOk(c.sq), 'đúng địa hình');
    }
  }
  g2 = C.Game.replay(g.moves, FULL);
  assert.strictEqual(C.keyOf(g2.pos), C.keyOf(g.pos)); assert.deepStrictEqual(g2.result, g.result); assert.deepStrictEqual(g2.captured, g.captured);
}
assert.ok(legalSeen.has(0) && legalSeen.has(C.STAY) && [1, 2, 4].some((x) => legalSeen.has(x)), 'các ván thử có đủ loại nước');
r = C.search(new C.Game(FULL), { timeMs: 1500, maxDepth: 6 });
console.log('máy cờ tư lệnh: depth', r.depth, 'nodes', r.nodes);
console.log('commander OK');
