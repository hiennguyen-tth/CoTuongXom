// Kiểm thử luật cờ vây (public/games/go.js). Mọi số điểm mong đợi đều được đếm tay — xem chú thích từng thế cờ.
const assert = require('assert');
const Go = require('../public/games/go.js');

const P = (r, c, size = 9) => r * size + c;
// Dựng thế cờ từ sơ đồ: 'X' Đen, 'O' Trắng, '.' trống. Đặt xen kẽ Đen/Trắng, bên hết quân thì bỏ lượt
// (không bao giờ hai lần bỏ lượt liên tiếp). Mọi tập con của một thế hợp lệ đều có khí nên không có quân bị bắt.
function build(rows, cfg) {
  const size = rows.length, g = new Go.Game(Object.assign({ size }, cfg || {}));
  const bl = [], wh = [];
  rows.forEach((row, r) => row.replace(/ /g, '').split('').forEach((ch, c) => {
    if (ch === 'X') bl.push(P(r, c, size)); else if (ch === 'O') wh.push(P(r, c, size));
  }));
  while (bl.length || wh.length) {
    const list = g.side === Go.BLACK ? bl : wh;
    assert.ok(g.play(list.length ? list.shift() : g.PASS), 'dựng thế cờ');
  }
  assert.strictEqual(g.captures.black + g.captures.white, 0);
  return g;
}
const asBlack = (g) => { if (g.side !== Go.BLACK) assert.ok(g.play(g.PASS)); return g; };
const toScoring = (g) => { assert.ok(g.play(g.PASS)); assert.ok(g.play(g.PASS)); assert.strictEqual(g.phase, 'SCORING'); };
const state = (g) => ({ key: Go.keyOf(g), cap: JSON.stringify(g.captures), phase: g.phase, dead: [...g.dead].sort().join(','), passes: g.passes, moves: g.moves.join(',') });

/* ---------- Khởi tạo, toạ độ ---------- */
{
  const g = new Go.Game();
  assert.strictEqual(g.size, 19); assert.strictEqual(g.board.length, 361); assert.strictEqual(g.PASS, 361);
  assert.deepStrictEqual(g.config, { size: 19, komi: 7.5, scoring: 'chinese', ko: 'situational', suicide: false });
  assert.strictEqual(new Go.Game({ scoring: 'japanese' }).config.komi, 6.5);
  assert.strictEqual(new Go.Game({ size: 13, komi: 0.5 }).config.komi, 0.5);
  assert.strictEqual(g.turn(), 'red'); assert.strictEqual(g.getGameStatus(), 'PLAYING');
  assert.strictEqual(g.legal().length, 362); // 361 điểm + bỏ lượt
  assert.strictEqual(Go.notation(g, P(15, 3, 19)), 'D4');
  assert.strictEqual(Go.notation(g, P(0, 8, 19)), 'J19'); // bỏ chữ I
  assert.strictEqual(Go.notation(g, 361), 'pass');
  for (const bad of [-1, 362, 1.5, '3', null, undefined, NaN]) assert.strictEqual(g.play(bad), false);
  assert.ok(g.play(P(3, 3, 19))); assert.strictEqual(g.turn(), 'black');
  assert.strictEqual(g.play(P(3, 3, 19)), false, 'điểm đã có quân');
  assert.strictEqual(Go.passMove(9), 81);
}

/* ---------- Khí ---------- */
{
  const g = build(['.........', '.........', '.........', '.........', '....X....', '.........', '.........', '.........', 'X.......X']);
  assert.strictEqual(Go.group(g, P(4, 4)).liberties.length, 4);
  assert.strictEqual(Go.group(g, P(8, 0)).liberties.length, 2);
  const h = build(['....X....', '.........', '.........', '...XX....', '...O.....', '.........', '.........', '.........', '.........']);
  assert.strictEqual(Go.group(h, P(0, 4)).liberties.length, 3);
  assert.deepStrictEqual(Go.group(h, P(3, 3)).stones, [P(3, 3), P(3, 4)]);
  assert.strictEqual(Go.group(h, P(3, 4)).liberties.length, 5); // 6 trừ ô (4,3) có quân Trắng
  assert.strictEqual(Go.group(h, P(4, 3)).liberties.length, 3);
  assert.strictEqual(Go.group(h, P(5, 5)), null);
}

/* ---------- Bắt quân ---------- */
{ // bắt 1 quân
  const g = asBlack(build(['.........', '.........', '.........', '....X....', '...XO....', '....X....', '.........', '.........', '.........']));
  assert.strictEqual(g.turn(), 'red');
  assert.ok(g.play(P(4, 5)));
  assert.strictEqual(g.board[P(4, 4)], 0); assert.deepStrictEqual(g.captures, { black: 1, white: 0 });
}
{ // bắt nhóm 2 quân
  const g = asBlack(build(['.........', '.........', '.........', '....XX...', '...XOO...', '....XX...', '.........', '.........', '.........']));
  assert.ok(g.play(P(4, 6)));
  assert.strictEqual(g.board[P(4, 4)] + g.board[P(4, 5)], 0); assert.strictEqual(g.captures.black, 2);
}
{ // một nước bắt hai nhóm, và nước đó chỉ có khí NHỜ bắt quân (bắt trước, xét tự sát sau)
  const g = asBlack(build(['.OX......', 'OX.......', 'X........', '.........', '.........', '.........', '.........', '.........', '.........']));
  assert.strictEqual(g.turn(), 'red');
  assert.strictEqual(Go.group(g, P(0, 1)).liberties.length, 1);
  assert.strictEqual(Go.group(g, P(1, 0)).liberties.length, 1);
  assert.ok(g.isLegal(P(0, 0)));
  assert.ok(g.play(P(0, 0)));
  assert.strictEqual(g.board[P(0, 1)], 0); assert.strictEqual(g.board[P(1, 0)], 0);
  assert.strictEqual(g.captures.black, 2);
  assert.strictEqual(Go.group(g, P(0, 0)).liberties.length, 2);
}
{ // tự sát bị cấm: 1 quân và nhóm 2 quân
  const g = build(['.........', '.........', '.........', '....X....', '...X.X...', '....X....', '.........', '.........', '.........']);
  if (g.side !== Go.WHITE) g.play(g.PASS);
  assert.strictEqual(g.isLegal(P(4, 4)), false); assert.strictEqual(g.play(P(4, 4)), false);
  assert.ok(!g.legal().includes(P(4, 4)));
  const h = build(['.OX......', 'XX.......', '.........', '.........', '.........', '.........', '.........', '.........', '.........']);
  // Trắng (0,1) chỉ còn khí (0,0); Trắng đặt (0,0) => nhóm 2 quân hết khí, không bắt được gì
  if (h.side !== Go.WHITE) h.play(h.PASS);
  assert.strictEqual(h.isLegal(P(0, 0)), false);
  assert.strictEqual(h.play(P(0, 0)), false);
}

/* ---------- Cướp đơn (ko) ---------- */
const KO = ['.........', '.........', '....XO...', '...XO.O..', '....XO...', '.........', '.........', '.........', '.........'];
for (const ko of ['simple', 'positional', 'situational']) {
  const g = build(KO, { ko });
  assert.strictEqual(g.turn(), 'red');
  assert.ok(g.play(P(3, 5)), 'Đen bắt cướp');
  assert.strictEqual(g.board[P(3, 4)], 0); assert.strictEqual(g.captures.black, 1);
  assert.strictEqual(g.isLegal(P(3, 4)), false, ko + ': Trắng không được bắt lại ngay');
  assert.strictEqual(g.play(P(3, 4)), false);
  assert.ok(g.play(P(7, 7)), 'Trắng đánh nước dọa (ko threat)');
  assert.ok(g.play(P(7, 6)), 'Đen đỡ');
  assert.ok(g.isLegal(P(3, 4)), ko + ': sau nước dọa thì được bắt lại');
  assert.ok(g.play(P(3, 4)));
  assert.strictEqual(g.board[P(3, 5)], 0); assert.strictEqual(g.captures.white, 1);
  assert.strictEqual(g.isLegal(P(3, 5)), false, 'Đen cũng không được bắt lại ngay');
}

/* ---------- Siêu cướp: positional khác situational ("gửi hai trả một") ----------
   Z: Đen (0,1),(1,2),(0,3); Trắng (1,3),(1,4),(0,5); do Trắng tạo ra => (Z, Đen đi).
   Đen (0,4) [nhóm (0,3)-(0,4) còn 1 khí (0,2)], Trắng (0,2) bắt 2 quân, Đen (0,3) bắt lại 1 quân => bàn cờ = Z
   nhưng lần này Trắng đi tiếp. positional: Z đã có => cấm. situational: (Z, Trắng đi) chưa có => được.
   simple: thế trước nước Trắng vừa đi là Z+(0,4) ≠ Z => được. */
for (const [ko, ok] of [['positional', false], ['situational', true], ['simple', true]]) {
  const g = new Go.Game({ size: 9, ko });
  for (const m of [P(0, 1), P(1, 3), P(1, 2), P(1, 4), P(0, 3), P(0, 5)]) assert.ok(g.play(m));
  const z = Go.keyOf(g);
  assert.ok(g.play(P(0, 4)));
  assert.ok(g.play(P(0, 2)));
  assert.strictEqual(g.captures.white, 2);
  assert.strictEqual(g.isLegal(P(0, 3)), ok, ko);
  assert.strictEqual(g.play(P(0, 3)), ok, ko);
  if (ok) {
    assert.strictEqual(Go.keyOf(g).slice(0, -1), z.slice(0, -1), 'bàn cờ trở lại Z');
    assert.notStrictEqual(Go.keyOf(g), z, 'nhưng khác bên đi');
    assert.strictEqual(g.captures.black, 1);
  } else assert.ok(!g.legal().includes(P(0, 3)));
}
{ // situational vẫn cấm lặp đúng cặp (bàn cờ, bên đi): cướp đơn bị cấm như trên; ngoài ra bỏ lượt luôn hợp lệ
  const g = build(KO);
  g.play(P(3, 5));
  assert.ok(g.isLegal(g.PASS));
}

/* ---------- Bỏ lượt, SCORING, resume ---------- */
{
  const g = new Go.Game({ size: 9 });
  assert.ok(g.play(P(4, 4)));
  assert.ok(g.play(81)); assert.strictEqual(g.phase, 'PLAYING');
  assert.ok(g.play(P(2, 2))); // bỏ lượt rồi đi tiếp: đếm lại
  assert.ok(g.play(81)); assert.ok(g.play(81));
  assert.strictEqual(g.getGameStatus(), 'SCORING');
  assert.deepStrictEqual(g.legal(), []); assert.strictEqual(g.play(P(0, 0)), false); assert.strictEqual(g.play(81), false);
  assert.ok(g.toggleDead(P(4, 4))); assert.ok(g.dead.has(P(4, 4)));
  assert.strictEqual(g.toggleDead(P(0, 0)), false, 'điểm trống');
  assert.ok(g.resume());
  assert.strictEqual(g.phase, 'PLAYING'); assert.strictEqual(g.dead.size, 0); assert.strictEqual(g.passes, 0);
  assert.strictEqual(g.toggleDead(P(4, 4)), false, 'chỉ đánh dấu chết trong SCORING');
  assert.strictEqual(g.turn(), 'black'); // 5 nước đã đi => Trắng
  assert.ok(g.play(81)); assert.strictEqual(g.phase, 'PLAYING', 'một lần bỏ lượt sau resume chưa kết thúc');
  assert.ok(g.play(81)); assert.strictEqual(g.phase, 'SCORING');
  assert.strictEqual(g.resume(), true); assert.strictEqual(g.resume(), false);
}

/* ---------- Lãnh thổ, dame, Trung Quốc vs Nhật, quân chết ----------
   Tường Đen cột 2, tường Trắng cột 4, cột 3 trống = dame (giáp cả hai màu) 9 điểm.
   Nhóm Trắng chết (4,0)-(5,0) trong vùng Đen; quân Đen chết (6,6) trong vùng Trắng.
   Đen thêm (0,8), Trắng (1,8); sau khi dựng Trắng đi (0,7) bắt (0,8) => captures.white = 1. */
const Q = [
  '..X.O....',
  '..X.O...O',
  '..X.O....',
  '..X.O....',
  'O.X.O....',
  'O.X.O....',
  '..X.O.X..',
  '..X.O....',
  '..X.O....',
];
function buildQ(cfg) {
  const rows = Q.slice(); rows[0] = '..X.O...X';
  const g = build(rows, cfg);
  assert.strictEqual(g.turn(), 'red');
  assert.ok(g.play(g.PASS)); assert.ok(g.play(P(0, 7)));
  assert.strictEqual(g.captures.white, 1); assert.strictEqual(g.board[P(0, 8)], 0);
  toScoring(g);
  return g;
}
{
  const g = buildQ();
  // Chưa đánh dấu: vùng cột 0-1 giáp cả Đen lẫn Trắng => dame; vùng Trắng chứa quân Đen (6,6) => dame,
  // chỉ (0,8) (giáp (0,7),(1,8) Trắng) là lãnh thổ Trắng.
  let s = g.score();
  assert.deepStrictEqual(s.territory.black, []);
  assert.deepStrictEqual(s.territory.white, [P(0, 8)]);
  assert.strictEqual(s.dame.length, 16 + 9 + 32);
  assert.strictEqual(s.black, 10); assert.strictEqual(s.white, 13 + 1 + 7.5);
  // Đánh dấu nhóm Trắng chết bằng một quân => cả nhóm
  assert.ok(g.toggleDead(P(4, 0)));
  assert.deepStrictEqual([...g.dead].sort((a, b) => a - b), [P(4, 0), P(5, 0)]);
  s = g.score();
  assert.strictEqual(s.territory.black.length, 18); assert.strictEqual(s.black, 10 + 18); assert.strictEqual(s.white, 11 + 1 + 7.5);
  assert.ok(g.toggleDead(P(6, 6)));
  s = g.score();
  // Trung Quốc: Đen 9 quân + 18 = 27; Trắng 11 quân + 34 lãnh thổ (36 - 2 quân, gồm cả (0,8) và (6,6)) + 7.5 = 52.5
  assert.deepStrictEqual(s.dame, [3, 12, 21, 30, 39, 48, 57, 66, 75]);
  assert.strictEqual(s.territory.white.length, 34);
  assert.ok(s.territory.black.includes(P(4, 0)) && s.territory.white.includes(P(6, 6)));
  assert.strictEqual(s.black, 27); assert.strictEqual(s.white, 52.5); assert.strictEqual(s.diff, -25.5); assert.strictEqual(s.winner, 'black');
  assert.deepStrictEqual(s.seki, [], 'dame giữa hai tường sống không phải seki');
  // bỏ đánh dấu bằng quân còn lại của nhóm
  assert.ok(g.toggleDead(P(5, 0))); assert.deepStrictEqual([...g.dead], [P(6, 6)]);
  assert.ok(g.toggleDead(P(5, 0)));
  assert.ok(g.finish());
  assert.strictEqual(g.phase, 'FINISHED'); assert.strictEqual(g.getWinner(), 'black');
  assert.deepStrictEqual(g.result.score, { black: 27, white: 52.5, diff: -25.5, detail: g.result.score.detail });
  assert.strictEqual(g.result.reason, 'score');
}
{
  // Nhật (komi 6.5): Đen 18 lãnh thổ + 2 tù binh (nhóm Trắng chết) = 20;
  // Trắng 34 lãnh thổ + 1 quân bắt trong ván + 1 quân Đen chết + 6.5 = 42.5
  const g = buildQ({ scoring: 'japanese' });
  g.toggleDead(P(4, 0)); g.toggleDead(P(6, 6));
  const s = g.score();
  assert.strictEqual(s.black, 20); assert.strictEqual(s.white, 42.5); assert.strictEqual(s.diff, -22.5);
  assert.deepStrictEqual(s.detail.prisoners, { black: 2, white: 2 });
  // komi tuỳ chỉnh
  const h = buildQ({ scoring: 'japanese', komi: 0 });
  h.toggleDead(P(4, 0)); h.toggleDead(P(6, 6));
  assert.strictEqual(h.score().white, 36);
  const c = buildQ({ komi: 0.5 });
  c.toggleDead(P(4, 0)); c.toggleDead(P(6, 6));
  assert.strictEqual(c.score().white, 45.5);
}

/* ---------- Seki ----------
   IW = Trắng (0,1),(1,1),(1,2),(1,3),(0,3),(1,4) có mắt (0,2); IB = Đen (0,5),(1,5),(1,6),(1,7),(0,7) có mắt (0,6);
   khí chung duy nhất (0,4): ai lấp thì tự còn 1 khí => seki. Đen bên ngoài + vùng hàng 3-8 cột 0-3 (24 điểm);
   Trắng bên ngoài + vùng hàng 3-8 cột 6-8 (18 điểm). Đen 18 quân, Trắng 18 quân. */
const SEKI = [
  'XO.O.X.XO',
  'XOOOOXXXO',
  'XXXXXOOOO',
  '....XO...',
  '....XO...',
  '....XO...',
  '....XO...',
  '....XO...',
  '....XO...',
];
{
  const g = build(SEKI);
  toScoring(g);
  const s = g.score();
  // Trung Quốc: quân seki tính là quân sống; khí chung (0,4) là dame; mắt seki tính cho chủ.
  assert.deepStrictEqual(s.dame, [P(0, 4)]);
  assert.strictEqual(s.territory.black.length, 25); assert.strictEqual(s.territory.white.length, 19);
  assert.strictEqual(s.black, 18 + 24 + 1); assert.strictEqual(s.white, 18 + 18 + 1 + 7.5);
  assert.deepStrictEqual(s.seki, [P(0, 1), P(0, 3), P(0, 5), P(0, 7), P(1, 1), P(1, 2), P(1, 3), P(1, 4), P(1, 5), P(1, 6), P(1, 7)]);
  assert.deepStrictEqual(s.sekiEyes, [P(0, 2), P(0, 6)]);
  // Nhật: mắt của nhóm seki không phải lãnh thổ
  const j = build(SEKI, { scoring: 'japanese' });
  toScoring(j);
  const t = j.score();
  assert.ok(!t.territory.black.includes(P(0, 6)) && !t.territory.white.includes(P(0, 2)));
  assert.strictEqual(t.black, 24); assert.strictEqual(t.white, 18 + 6.5); assert.strictEqual(t.winner, 'black');
}
{
  // Seki không mắt (sơ đồ thuần):
  //   IW = Trắng (0,2),(1,2),(2,2),(2,3) ; IB = Đen (0,4),(1,4),(2,4) ; khí chung (0,3),(1,3).
  //   Đen ngoài: (0,1),(1,1),(2,1),(3,1),(3,2),(3,3) + cột 3..; Trắng ngoài: (0,5),(1,5),(2,5),(3,5),(3,4)...
  const rows = [
    '.XO.XO...',
    '.XO.XO...',
    '.XOOXO...',
    '.XXXOO...',
    '...XO....',
    '...XO....',
    '...XO....',
    '...XO....',
    '...XO....',
  ];
  const g = build(rows);
  toScoring(g);
  const s = g.score();
  assert.deepStrictEqual(s.dame, [P(0, 3), P(1, 3)]);
  assert.deepStrictEqual(s.seki, [P(0, 2), P(0, 4), P(1, 2), P(1, 4), P(2, 2), P(2, 3), P(2, 4)]);
  assert.deepStrictEqual(s.sekiEyes, []);
  // Đen: (0,1),(1,1),(2,1),(3,1),(3,2),(3,3),(4..8,3) = 11 quân + IB 3 = 14; lãnh thổ cột 0 hàng 0-3 (4) + hàng 4-8 cột 0-2 (15) = 19
  // Trắng: IW 4 + (0,5),(1,5),(2,5),(3,4),(3,5),(4..8,4) = 10 => 14; lãnh thổ cột 6-8 hàng 0-3 (12) + hàng 4-8 cột 5-8 (20) = 32
  assert.strictEqual(s.territory.black.length, 19); assert.strictEqual(s.territory.white.length, 32);
  assert.strictEqual(s.black, 33); assert.strictEqual(s.white, 14 + 32 + 7.5);
}

/* ---------- Xin thua ---------- */
{
  const g = new Go.Game({ size: 9 });
  assert.strictEqual(g.resign('blue'), false);
  assert.ok(g.resign('red'));
  assert.strictEqual(g.getGameStatus(), 'RESIGNED');
  assert.deepStrictEqual(g.result, { winner: 'black', reason: 'resign' });
  assert.strictEqual(g.play(P(0, 0)), false); assert.deepStrictEqual(g.legal(), []);
  const h = buildQ(); assert.ok(h.resign('black')); assert.strictEqual(h.getWinner(), 'red');
}

/* ---------- Hoàn tác / làm lại: chính xác qua bắt quân, cướp, bỏ lượt, đánh dấu ---------- */
{
  const g = build(KO);
  const states = [state(g)];
  const acts = [
    () => g.play(P(3, 5)), // Đen bắt cướp
    () => g.play(P(7, 7)), () => g.play(P(7, 6)),
    () => g.play(P(3, 4)), // Trắng bắt lại
    () => g.play(g.PASS), () => g.play(g.PASS),
    () => g.toggleDead(P(7, 7)), () => g.resume(),
    () => g.play(P(8, 8)),
  ];
  for (const a of acts) { assert.ok(a()); states.push(state(g)); }
  assert.ok(g.canUndo()); assert.ok(!g.canRedo());
  for (let i = states.length - 2; i >= 0; i--) { assert.ok(g.undo()); assert.deepStrictEqual(state(g), states[i], 'undo ' + i); }
  // về đúng thế trước khi bắt cướp => cướp vẫn bị cấm sau khi Đen bắt
  for (let i = 1; i < states.length; i++) { assert.ok(g.redo()); assert.deepStrictEqual(state(g), states[i], 'redo ' + i); }
  assert.ok(!g.canRedo());
  // undo về ngay sau khi Đen bắt cướp: Trắng lại không được bắt lại
  for (let i = 0; i < 8; i++) g.undo();
  assert.deepStrictEqual(state(g), states[1]);
  assert.strictEqual(g.isLegal(P(3, 4)), false);
  assert.ok(g.canRedo());
  assert.ok(g.play(P(6, 6))); assert.ok(!g.canRedo(), 'nước mới xoá chồng redo');
  // undo khi đã xong ván
  const q = buildQ(); q.toggleDead(P(4, 0)); const before = q.score().black; q.finish();
  assert.ok(q.undo()); assert.strictEqual(q.phase, 'SCORING'); assert.strictEqual(q.result, null); assert.strictEqual(q.score().black, before);
  assert.ok(q.undo()); assert.strictEqual(q.dead.size, 0);
}

/* ---------- Dựng lại ván ---------- */
{
  const g = build(KO);
  g.play(P(3, 5)); g.play(P(7, 7)); g.play(P(7, 6)); g.play(P(3, 4)); g.play(81); g.play(81); g.resume(); g.play(P(0, 0));
  const r = Go.Game.replay(g.moves, { size: 9 });
  assert.strictEqual(Go.keyOf(r), Go.keyOf(g)); assert.deepStrictEqual(r.captures, g.captures); assert.deepStrictEqual(r.moves, g.moves);
  const bad = Go.Game.replay([P(0, 0), P(0, 0), P(1, 1)], { size: 9 });
  assert.deepStrictEqual(bad.moves, [P(0, 0)]);
}

/* ---------- Tự chơi 9×9: ngẫu nhiên + máy, mọi nước máy chọn đều hợp lệ, ván kết thúc bằng hai lần bỏ lượt ---------- */
for (let game = 0; game < 3; game++) {
  const g = new Go.Game({ size: 9, scoring: game === 2 ? 'japanese' : 'chinese' });
  for (let i = 0; i < 300 && g.phase === 'PLAYING'; i++) {
    const ls = g.legal(), pts = ls.filter((m) => m !== 81);
    const m = pts.length && Math.random() < 0.97 ? pts[(Math.random() * pts.length) | 0] : 81;
    assert.ok(g.play(m), 'nước ngẫu nhiên hợp lệ');
  }
  if (g.phase === 'SCORING') g.resume();
  let n = 0;
  while (g.phase === 'PLAYING' && n < 400) {
    const r = Go.search(g, { timeMs: 30, level: ['easy', 'medium', 'hard'][n % 3] });
    assert.ok(r && Number.isInteger(r.move));
    assert.ok(g.isLegal(r.move), 'máy không đi nước sai');
    assert.ok(g.play(r.move));
    n++;
  }
  assert.strictEqual(g.phase, 'SCORING', 'ván tự chơi phải kết thúc bằng bỏ lượt');
  assert.ok(g.finish()); assert.strictEqual(g.result.reason, 'score');
  assert.strictEqual(Go.search(g, { timeMs: 10 }), null);
}
{ // máy chơi từ đầu đến hết trên 9×9 (cả hai bên là máy)
  const g = new Go.Game({ size: 9 });
  let n = 0;
  while (g.phase === 'PLAYING' && n < 300) { const r = Go.search(g, { timeMs: 15, level: 'medium' }); assert.ok(g.play(r.move)); n++; }
  assert.strictEqual(g.phase, 'SCORING');
}

/* ---------- Máy: bắt quân, cứu quân, bỏ lượt khi thế cờ đã xong ---------- */
{
  const g = asBlack(build(['.........', '.........', '.........', '....X....', '...XO....', '....X....', '.........', '.........', '.........']));
  const r = Go.search(g, { timeMs: 100, level: 'hard' });
  assert.strictEqual(r.move, P(4, 5), 'bắt quân đang bị atari');
  // seki + lãnh thổ đã xong: đối phương bỏ lượt => máy bỏ lượt
  const s = build(SEKI);
  s.play(s.PASS);
  assert.strictEqual(Go.search(s, { timeMs: 100 }).move, s.PASS);
}

/* ---------- Máy trên 19×19: không sửa ván, tôn trọng thời gian ---------- */
{
  const g = new Go.Game();
  for (const m of [P(3, 3, 19), P(15, 15, 19), P(3, 15, 19), P(15, 3, 19), P(2, 5, 19), P(16, 13, 19)]) g.play(m);
  const before = { key: Go.keyOf(g), moves: g.moves.slice(), cap: JSON.stringify(g.captures), board: Array.from(g.board), u: g.canUndo(), r: g.canRedo() };
  for (const level of ['easy', 'medium', 'hard']) {
    const t = Date.now(), r = Go.search(g, { timeMs: 400, level }), el = Date.now() - t;
    assert.ok(el <= 400 + 150, level + ' tốn ' + el + 'ms');
    assert.ok(g.isLegal(r.move) && r.move !== g.PASS, level);
    assert.deepStrictEqual({ key: Go.keyOf(g), moves: g.moves.slice(), cap: JSON.stringify(g.captures), board: Array.from(g.board), u: g.canUndo(), r: g.canRedo() }, before);
  }
}

console.log('go OK');
