// Kiểm thử luật Cờ caro / Gomoku (4 biến thể, nước cấm Renju theo luật RIF) và máy tìm nước đi.
const assert = require('assert');
const G = require('../public/games/gomoku.js');

const N = 15;
// Ký hiệu kiểu Renju: 'H8' = tâm bàn 15×15 (cột chữ cái, hàng đếm từ dưới lên)
const P = (name, n = N) => (n - +name.slice(1)) * n + (name.charCodeAt(0) - 65);
const rc = (r, c, n = N) => r * n + c;

// Ô đệm xa vùng thử (hàng 0 và hàng 14, cách nhau 3 ô) — không tạo thế gì
const FILL_X = [], FILL_O = [];
for (let c = 0; c < 15; c += 3) { FILL_X.push(rc(0, c)); FILL_O.push(rc(14, c)); }
for (let c = 1; c < 15; c += 3) { FILL_X.push(rc(1, c)); FILL_O.push(rc(13, c)); }
/* Dựng thế cờ: xs = quân X, os = quân O, `toMove` = bên sẽ đi tiếp ('red' cho X, 'black' cho O).
 * Đi xen kẽ (X trước), dùng ô đệm khi một bên thiếu quân. */
function setup(rule, xs, os, toMove = 'red', size = N) {
  const g = new G.Game({ size, rule });
  xs = xs.slice(); os = os.slice();
  const fx = FILL_X.slice(), fo = FILL_O.slice();
  const wantO = toMove === 'red' ? xs.length : xs.length - 1;
  while (os.length < wantO) os.push(fo.shift());
  while (xs.length < (toMove === 'red' ? os.length : os.length + 1)) xs.push(fx.shift());
  for (let i = 0; i < xs.length; i++) {
    assert.ok(g.play(xs[i]), 'setup X ' + G.notation(g, xs[i]) + ' ' + rule);
    if (i < os.length) assert.ok(g.play(os[i]), 'setup O ' + G.notation(g, os[i]) + ' ' + rule);
  }
  assert.strictEqual(g.result, null, 'setup chưa được kết thúc ván');
  assert.strictEqual(g.turn(), toMove);
  return g;
}
const line = (r, c, dr, dc, k) => Array.from({ length: k }, (_, i) => rc(r + i * dr, c + i * dc));

/* ---------- Giao diện cơ bản ---------- */
let g = new G.Game();
assert.strictEqual(g.size, 15);
assert.deepStrictEqual(g.config, { size: 15, rule: 'vietnam' });
assert.strictEqual(g.board.length, 225);
assert.strictEqual(g.turn(), 'red');
assert.strictEqual(g.legal().length, 225);
assert.strictEqual(g.getGameStatus(), 'PLAYING');
assert.strictEqual(g.lastMove, null);
assert.strictEqual(G.notation(g, P('H8')), 'H8');
assert.strictEqual(P('H8'), 7 * 15 + 7);
assert.strictEqual(G.notation(g, 0), 'A15');
assert.strictEqual(G.notation(g, 224), 'O1');
assert.strictEqual(new G.Game({ size: 19 }).size, 19);
assert.strictEqual(new G.Game({ size: 9 }).board.length, 81);
assert.strictEqual(new G.Game({ size: 25 }).size, 25);
assert.strictEqual(new G.Game({ size: 30 }).size, 15, 'kích thước ngoài 9..25 → mặc định');
for (const bad of [-1, 225, 1.5, '3', null, undefined, NaN, {}]) assert.strictEqual(g.play(bad), false);
assert.ok(g.play(P('H8')));
assert.strictEqual(g.board[P('H8')], 1);
assert.strictEqual(g.lastMove, P('H8'));
assert.strictEqual(g.turn(), 'black');
assert.strictEqual(g.play(P('H8')), false, 'không đè quân');
assert.ok(g.play(P('H9')));
assert.strictEqual(g.board[P('H9')], 2);
assert.deepStrictEqual(g.moves, [P('H8'), P('H9')]);
assert.ok(!g.legal().includes(P('H8')));
assert.strictEqual(g.forbidden(P('A1')), null, 'không phải renju → không có nước cấm');

/* ---------- Thắng theo 4 hướng, mọi biến thể ---------- */
for (const rule of G.RULES) {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    const cells = line(5, 7, dr, dc, 5); // giữa bàn, hai đầu trống
    const gg = setup(rule, cells.slice(0, 4), [], 'red');
    assert.ok(gg.play(cells[4]), rule);
    assert.deepStrictEqual(gg.result.winner, 'red', rule + ' hướng ' + dr + ',' + dc);
    assert.strictEqual(gg.result.reason, 'five');
    assert.deepStrictEqual(gg.result.line.slice().sort((a, b) => a - b), cells.slice().sort((a, b) => a - b));
    assert.strictEqual(gg.getGameStatus(), 'FINISHED');
    assert.strictEqual(gg.getWinner(), 'red');
    assert.deepStrictEqual(gg.legal(), []);
    assert.strictEqual(gg.play(rc(9, 9)), false, 'ván đã xong');
    // O cũng thắng theo hướng này
    const go = setup(rule, [rc(10, 0), rc(10, 3), rc(10, 6), rc(10, 9), rc(10, 12)], cells.slice(0, 4), 'black');
    assert.ok(go.play(cells[4]));
    assert.strictEqual(go.getWinner(), 'black', rule + ' O thắng');
  }
}

/* ---------- Năm chạm mép bàn (một đầu là mép, đầu kia trống) ---------- */
for (const rule of G.RULES) {
  const edges = [line(7, 0, 0, 1, 5), line(0, 7, 1, 0, 5), line(10, 10, 1, 1, 5), line(2, 4, 1, -1, 5)];
  for (const cells of edges) {
    const gg = setup(rule, cells.slice(1), [], 'red');
    assert.ok(gg.play(cells[0]));
    assert.strictEqual(gg.getWinner(), 'red', rule + ' năm chạm mép (một đầu trống) phải thắng');
  }
}

/* ---------- Caro Việt Nam: chặn hai đầu ---------- */
{
  // O X X X X X O  (chặn bởi đối phương cả hai đầu) → không thắng
  const cells = line(7, 3, 0, 1, 5);
  let gg = setup('vietnam', cells.slice(0, 4), [rc(7, 2), rc(7, 8)], 'red');
  assert.ok(gg.play(cells[4]));
  assert.strictEqual(gg.result, null, 'vietnam: chặn hai đầu bởi O → không thắng');
  // Cùng thế với freestyle → thắng
  gg = setup('freestyle', cells.slice(0, 4), [rc(7, 2), rc(7, 8)], 'red');
  assert.ok(gg.play(cells[4]));
  assert.strictEqual(gg.getWinner(), 'red');
  // Mép | X X X X X O → không thắng (vietnam)
  const e = line(7, 0, 0, 1, 5);
  gg = setup('vietnam', e.slice(0, 4), [rc(7, 5)], 'red');
  assert.ok(gg.play(e[4]));
  assert.strictEqual(gg.result, null, 'vietnam: mép + O → không thắng');
  // Chéo: mép trên + O → không thắng
  const d = line(0, 3, 1, 1, 5);
  gg = setup('vietnam', d.slice(1), [rc(5, 8)], 'red');
  assert.ok(gg.play(d[0]));
  assert.strictEqual(gg.result, null, 'vietnam: chéo mép + O → không thắng');
  // Một đầu O, một đầu trống → thắng
  gg = setup('vietnam', cells.slice(0, 4), [rc(7, 2)], 'red');
  assert.ok(gg.play(cells[4]));
  assert.strictEqual(gg.getWinner(), 'red', 'vietnam: một đầu trống → thắng');
  // O thắng cũng theo luật đó: X . O O O O O X → không thắng
  gg = setup('vietnam', [rc(4, 2), rc(4, 8), rc(10, 0)], line(4, 3, 0, 1, 4), 'black');
  assert.ok(gg.play(rc(4, 7)));
  assert.strictEqual(gg.result, null, 'vietnam: O bị chặn hai đầu → không thắng');
  // Sáu quân bị chặn hai đầu → không thắng; sáu quân một đầu trống → thắng
  const six = line(7, 3, 0, 1, 6);
  gg = setup('vietnam', six.slice(0, 5).filter((s) => s !== six[2]).concat([six[5]]), [rc(7, 2), rc(7, 9)], 'red');
  assert.ok(gg.play(six[2]));
  assert.strictEqual(gg.result, null, 'vietnam: 6 quân bị chặn hai đầu → không thắng');
}

/* ---------- Sáu quân liền (overline) ---------- */
{
  const six = line(7, 3, 0, 1, 6), gap = six[2];
  const xs = six.filter((s) => s !== gap);
  let gg = setup('freestyle', xs, [], 'red'); assert.ok(gg.play(gap)); assert.strictEqual(gg.getWinner(), 'red', 'freestyle: 6 thắng');
  assert.strictEqual(gg.result.line.length, 6);
  gg = setup('vietnam', xs, [], 'red'); assert.ok(gg.play(gap)); assert.strictEqual(gg.getWinner(), 'red', 'vietnam: 6 (không bị chặn) thắng');
  gg = setup('exact5', xs, [], 'red'); assert.ok(gg.play(gap), 'exact5: 6 vẫn hợp lệ'); assert.strictEqual(gg.result, null, 'exact5: 6 không thắng');
  // exact5: đúng 5 thắng (đầu kề là O không ảnh hưởng)
  gg = setup('exact5', six.slice(0, 4), [six[5]], 'red'); assert.ok(gg.play(six[4])); assert.strictEqual(gg.getWinner(), 'red', 'exact5: đúng 5 thắng');
  // renju: X tạo 6 → nước cấm overline
  gg = setup('renju', xs, [], 'red');
  assert.strictEqual(gg.forbidden(gap), 'overline');
  assert.strictEqual(gg.isLegal(gap), false);
  assert.strictEqual(gg.play(gap), false);
  assert.ok(!gg.legal().includes(gap));
  // renju: O tạo 6 → thắng
  gg = setup('renju', [rc(10, 0), rc(10, 3), rc(10, 6), rc(10, 9), rc(10, 12), rc(12, 1)], xs, 'black');
  assert.ok(gg.play(gap)); assert.strictEqual(gg.getWinner(), 'black', 'renju: Trắng 6 quân thắng');
  // renju: Đen đúng 5 thắng
  gg = setup('renju', six.slice(0, 4), [], 'red'); assert.ok(gg.play(six[4])); assert.strictEqual(gg.getWinner(), 'red');
}

/* ---------- Hòa: bàn 9×9 đầy mà không có năm ---------- */
{
  // Mẫu màu theo (c + 2r) mod 4: hàng ngang/chéo dài nhất 2, cột xen kẽ → không bao giờ có 5
  const n = 9, A = [], B = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) (((c + 2 * r) % 4) < 2 ? A : B).push(rc(r, c, n));
  const [xs, os] = A.length > B.length ? [A, B] : [B, A];
  assert.strictEqual(xs.length, os.length + 1);
  for (const rule of ['freestyle', 'exact5', 'vietnam', 'renju']) {
    const gg = new G.Game({ size: 9, rule });
    for (let i = 0; i < xs.length; i++) {
      assert.ok(gg.play(xs[i]), rule + ' hòa: nước X');
      if (i < os.length) assert.ok(gg.play(os[i]), rule + ' hòa: nước O');
    }
    assert.deepStrictEqual(gg.result, { winner: null, reason: 'draw' }, rule);
    assert.strictEqual(gg.getGameStatus(), 'FINISHED');
    assert.strictEqual(gg.getWinner(), null);
  }
}

/* ---------- Renju: nước cấm của Đen (RIF mục 3, 9.2, 9.3) ---------- */
{
  // 3-3 kinh điển: ngang .X?X. + dọc .X?X.  (H8 là giao điểm)
  const xs = [P('G8'), P('I8'), P('H7'), P('H9')];
  let gg = setup('renju', xs, [], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), 'double-three');
  assert.strictEqual(gg.play(P('H8')), false, 'play từ chối nước cấm');
  assert.ok(!gg.legal().includes(P('H8')), 'legal() không chứa nước cấm');
  assert.strictEqual(gg.turn(), 'red', 'nước bị từ chối không làm đổi lượt');
  // Cùng thế ở freestyle/vietnam: hợp lệ
  for (const rule of ['freestyle', 'vietnam', 'exact5']) {
    const h = setup(rule, xs, [], 'red'); assert.strictEqual(h.forbidden(P('H8')), null); assert.ok(h.play(P('H8')));
  }
  // 3-3 với ba "gãy" (split three) X.X? theo chéo + ba liền ngang
  gg = setup('renju', [P('F6'), P('E5'), P('G8'), P('I8')], [], 'red');
  // chéo: E5 F6 . H8 → sau H8: E5 F6 _ H8 = ba gãy (G7 trống) ; ngang G8 H8 J8
  assert.strictEqual(gg.forbidden(P('H8')), 'double-three', 'ba gãy X X . X');
  // 3-3 kiểu X.?X hai hướng
  gg = setup('renju', [P('F8'), P('I8'), P('H6'), P('H9')], [], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), 'double-three', 'ba gãy X.XX ngang + XX.X dọc');
  // Một ba bị chặn (O ở đầu) → chỉ còn một ba → được phép (RIF: ba phải thành được straight four)
  gg = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9')], [P('F8'), P('J8')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), null, '"ba" bị chặn hai đầu không phải ba');
  // Chặn một đầu sát và đầu kia ở khoảng cách 2: O . X X X O → không thành straight four
  gg = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9')], [P('F8'), P('K8')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), null, 'O F8 + O L8: ngang không thành straight four');
  // Chỉ O ở F8: O X X X . . → thêm J8 chỉ thành bốn bị chặn một đầu, không phải straight four → không phải ba
  gg = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9')], [P('F8')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), null, 'ba bị chặn một đầu sát không phải ba');
  // O ở E8 (cách một ô): . O . X X X . . → J8 cho G8..J8 hai đầu F8, K8 trống → straight four → ba thật → 3-3
  gg = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9')], [P('E8')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), 'double-three');
}

/* RIF 9.3: ba giả vì điểm biến nó thành straight four là chính nước cấm (đệ quy).
 * Ngang hàng 8: F8 trống, G8 X, H8 ?, J8 X, K8 trống, L8 O.
 *   - K8: G8 H8 J8 K8 liền 4, đầu L8 = O → không phải straight four.
 *   - F8: F8 G8 H8 J8 liền 4, hai đầu E8, K8 trống, lấp mỗi đầu ra đúng 5 → straight four,
 *         NHƯNG cột F: F11 X, F10 ., F9 X, F8 ?, F7 X, F6 ., F5 X → F8 tạo X.XXX.X = 4-4 trên một đường → cấm.
 *   ⇒ "ba" ngang là ba giả. Dọc H7 H8 H9 là ba thật. H8 chỉ tạo MỘT ba → được phép. */
{
  const vert = [P('F11'), P('F9'), P('F7'), P('F5')];
  const xs = [P('G8'), P('I8'), P('H7'), P('H9')].concat(vert);
  let gg = setup('renju', xs, [P('K8')], 'red');
  assert.strictEqual(gg.forbidden(P('F8')), 'double-four', 'X.XXX.X trên một đường là 4-4');
  assert.strictEqual(gg.forbidden(P('H8')), null, '3-3 có một ba giả (điểm straight four là nước cấm) được phép');
  { const bb = gg.board.slice(); bb[P('H8')] = 1; assert.strictEqual(G.forbiddenAt(bb, 15, P('F8')), 'double-four', 'sau H8, F8 vẫn cấm'); }
  assert.ok(gg.play(P('H8')));
  // Đối chứng: chỉ còn F9, F7 → F8 (sau H8) là 4-3, không cấm → ba ngang là ba thật → H8 là 3-3 cấm
  gg = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9'), P('F9'), P('F7')], [P('K8')], 'red');
  const bb = gg.board.slice(); bb[P('H8')] = 1;
  assert.strictEqual(G.forbiddenAt(bb, 15, P('F8')), null, 'sau H8, F8 là 4-3 (hợp lệ)');
  assert.strictEqual(gg.forbidden(P('H8')), 'double-three', 'đối chứng: ba thật + ba thật → cấm');
}
/* Ba giả mức hai: điểm straight four duy nhất là 3-3 thật (đệ quy qua một tầng ba). */
{
  // Ngang: G8 X, H8 ?, J8 X, L8 O → straight four chỉ qua F8.
  // F8 là 3-3: dọc F7 F9 (ba F7 F8 F9) + chéo E7 G9? — G9 không cản gì; dùng chéo E9 D10 (D10 E9 F8 → chéo phụ)
  const xs = [P('G8'), P('I8'), P('H7'), P('H9'), P('F7'), P('F9'), P('E9'), P('D10')];
  const gg = setup('renju', xs, [P('K8')], 'red');
  assert.strictEqual(gg.forbidden(P('F8')), 'double-three');
  assert.strictEqual(gg.forbidden(P('H8')), null, 'ba giả vì điểm straight four là 3-3 → H8 được phép');
}
{
  // 4-4 hai đường: ngang E8 F8 G8 + ? (H8) và dọc H5 H6 H7 + ? — mỗi hướng 4 quân, một đầu bị chặn
  const gg = setup('renju', [P('E8'), P('F8'), P('G8'), P('H5'), P('H6'), P('H7')], [P('D8'), P('H4')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), 'double-four');
  assert.strictEqual(gg.play(P('H8')), false);
  // Trắng cùng hình: hợp lệ
  const w = setup('renju', [P('A1'), P('C1'), P('E1'), P('G1'), P('I1'), P('K1'), P('B3')],
    [P('E8'), P('F8'), P('G8'), P('H5'), P('H6'), P('H7')], 'black');
  assert.strictEqual(w.forbidden(P('H8')), null);
  assert.ok(w.play(P('H8')));
  // 4-3 được phép: ngang 4 (E8 F8 G8 + H8) và dọc ba H7 H9
  const f3 = setup('renju', [P('E8'), P('F8'), P('G8'), P('H7'), P('H9')], [P('D8')], 'red');
  assert.strictEqual(f3.forbidden(P('H8')), null, '4-3 không cấm');
}
{
  // 4-4 trên một đường: X.XXX.X (D8 . F8 G8 ? J8 . L8) → H8? dùng D8 F8 G8 J8? Chuẩn: X . X ? X . X
  const gg = setup('renju', [P('E8'), P('G8'), P('I8'), P('K8')], [], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), 'double-four', 'X.X?X.X → X.XXX.X');
  // XX.?X.XX → XX.XX.XX cũng là 4-4 một đường
  const g2 = setup('renju', [P('D8'), P('E8'), P('H8'), P('J8'), P('K8')], [], 'red');
  assert.strictEqual(g2.forbidden(P('G8')), 'double-four', 'XX.XX.XX');
  // Straight four .XXXX. chỉ là MỘT bốn → không cấm
  const g3 = setup('renju', [P('E8'), P('F8'), P('G8')], [], 'red');
  assert.strictEqual(g3.forbidden(P('H8')), null);
}
{
  // Năm + 4-4 cùng lúc → thắng, không cấm (RIF 9.2 "without at the same time attaining five")
  const xs = [P('D8'), P('E8'), P('F8'), P('G8'), P('H11'), P('H10'), P('H9'), P('E11'), P('F10'), P('G9')];
  const gg = setup('renju', xs, [P('C8'), P('H12'), P('D12')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), null);
  assert.ok(gg.play(P('H8')));
  assert.strictEqual(gg.getWinner(), 'red');
  assert.strictEqual(gg.result.line.length, 5);
}
{
  // Năm ngang D8..H8 + overline dọc H4..H9 cùng lúc → thắng (năm được ưu tiên)
  const gg = setup('renju', [P('D8'), P('E8'), P('F8'), P('G8'), P('H4'), P('H5'), P('H6'), P('H7'), P('H9')], [P('C8'), P('H3')], 'red');
  assert.strictEqual(gg.forbidden(P('H8')), null);
  assert.ok(gg.play(P('H8')));
  assert.strictEqual(gg.getWinner(), 'red');
  assert.deepStrictEqual(gg.result.line, [P('D8'), P('E8'), P('F8'), P('G8'), P('H8')]);
  // Chỉ overline (không có năm) → cấm
  const g2 = setup('renju', [P('H4'), P('H5'), P('H6'), P('H7'), P('H9')], [P('H3')], 'red');
  assert.strictEqual(g2.forbidden(P('H8')), 'overline');
}
{
  // Trắng 3-3 được phép
  const gg = setup('renju', [P('A1'), P('C1'), P('E1'), P('G1'), P('B3')], [P('G8'), P('I8'), P('H7'), P('H9')], 'black');
  assert.strictEqual(gg.forbidden(P('H8')), null);
  assert.ok(gg.legal().includes(P('H8')));
  assert.ok(gg.play(P('H8')));
  assert.strictEqual(gg.result, null);
}
{
  // forbidden() chỉ có nghĩa khi Đen (X) đi trong renju
  const gg = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9')], [P('A15')], 'black');
  assert.strictEqual(gg.forbidden(P('H8')), null);
}

/* ---------- Đầu hàng ---------- */
g = new G.Game();
g.play(P('H8'));
assert.strictEqual(g.resign('green'), false);
assert.ok(g.resign('black'));
assert.deepStrictEqual(g.result, { winner: 'red', reason: 'resign' });
assert.strictEqual(g.getGameStatus(), 'RESIGNED');
assert.strictEqual(g.resign('red'), false);
assert.strictEqual(g.play(P('A1')), false);

/* ---------- Undo / redo / replay ---------- */
{
  const seq = [P('H8'), P('H9'), P('I8'), P('I9'), P('J8'), P('J9'), P('K8'), P('K9'), P('G8')];
  const gg = new G.Game({ rule: 'freestyle' });
  const snaps = [JSON.stringify([gg.board, gg.moves, gg.result, gg.lastMove])];
  for (const s of seq) { assert.ok(gg.play(s)); snaps.push(JSON.stringify([gg.board, gg.moves, gg.result, gg.lastMove])); }
  assert.strictEqual(gg.getWinner(), 'red');
  assert.ok(!gg.canRedo());
  for (let i = seq.length - 1; i >= 0; i--) {
    assert.ok(gg.canUndo()); assert.ok(gg.undo());
    assert.strictEqual(JSON.stringify([gg.board, gg.moves, gg.result, gg.lastMove]), snaps[i]);
  }
  assert.ok(!gg.canUndo()); assert.strictEqual(gg.undo(), false);
  for (let i = 1; i <= seq.length; i++) {
    assert.ok(gg.canRedo()); assert.ok(gg.redo());
    assert.strictEqual(JSON.stringify([gg.board, gg.moves, gg.result, gg.lastMove]), snaps[i]);
  }
  assert.strictEqual(gg.redo(), false);
  // Nước mới xoá redo
  gg.undo(); gg.undo(); assert.ok(gg.canRedo());
  assert.ok(gg.play(P('A1'))); assert.ok(!gg.canRedo()); assert.strictEqual(gg.redo(), false);
  // replay
  const rp = G.Game.replay(seq, { rule: 'freestyle' });
  assert.strictEqual(rp.getWinner(), 'red');
  assert.deepStrictEqual(rp.moves, seq);
  assert.strictEqual(G.keyOf(rp), G.keyOf(G.Game.replay(seq, { rule: 'freestyle' })));
  assert.notStrictEqual(G.keyOf(rp), G.keyOf(G.Game.replay(seq.slice(0, 8), { rule: 'freestyle' })));
  const part = G.Game.replay([P('H8'), P('H8'), P('I9')]);
  assert.deepStrictEqual(part.moves, [P('H8')], 'replay dừng ở nước sai');
  assert.strictEqual(G.Game.replay(seq, { rule: 'vietnam', size: 19 }).size, 19);
}

/* ---------- Máy ---------- */
const snapshot = (gg) => JSON.stringify([gg.board, gg.moves, gg.result, gg.lastMove, gg.config, gg.canRedo()]);
for (const rule of G.RULES) {
  // Thắng trong 1 nước
  let gg = setup(rule, [P('E8'), P('F8'), P('G8'), P('H8')], [P('D8'), P('E9'), P('F9')], 'red');
  for (const level of ['easy', 'medium', 'hard']) {
    const before = snapshot(gg);
    const r = G.search(gg, { timeMs: 300, level });
    assert.strictEqual(snapshot(gg), before, 'search không được thay đổi ván');
    assert.strictEqual(r.move, P('I8'), rule + ' ' + level + ' thắng ngay');
  }
  // Chặn bốn của đối phương (X có 4, O đi)
  gg = setup(rule, [P('E8'), P('F8'), P('G8'), P('H8'), P('C3')], [P('D8'), P('K12'), P('L12')], 'black');
  for (const level of ['easy', 'medium', 'hard']) assert.strictEqual(G.search(gg, { timeMs: 300, level }).move, P('I8'), rule + ' ' + level + ' chặn bốn');
  // Chặn ba mở (.XXX.) — trừ easy (có ngẫu nhiên)
  gg = setup(rule, [P('F8'), P('G8'), P('H8'), P('C3')], [P('L13'), P('B13'), P('M2')], 'black');
  for (const level of ['medium', 'hard']) {
    const m = G.search(gg, { timeMs: 400, level }).move;
    assert.ok([P('E8'), P('I8'), P('D8'), P('J8')].includes(m), rule + ' ' + level + ' chặn ba mở, đi ' + G.notation(gg, m));
  }
  // Có bốn mở của đối phương: vẫn trả về nước hợp lệ (chặn một đầu)
  gg = setup(rule, [P('E8'), P('F8'), P('G8'), P('H8')], [P('L13'), P('B13'), P('M2'), P('A5')], 'black');
  const r4 = G.search(gg, { timeMs: 200, level: 'hard' });
  assert.ok([P('D8'), P('I8')].includes(r4.move), rule + ' chặn bốn mở');
}
{
  // Caro VN: "năm" bị chặn hai đầu không phải thắng → máy chọn năm thật
  const gg = setup('vietnam', [P('D8'), P('E8'), P('F8'), P('G8'), P('D3'), P('E3'), P('F3'), P('G3')],
    [P('C8'), P('I8'), P('C3')], 'red');
  const r = G.search(gg, { timeMs: 300, level: 'hard' });
  assert.strictEqual(r.move, P('H3'), 'vietnam: H8 bị chặn hai đầu, H3 mới thắng');
  assert.ok(gg.play(r.move)); assert.strictEqual(gg.getWinner(), 'red');
  // Không cần chặn "năm" giả của đối phương: O đi, X có D8..G8 bị chặn C8 & J8 → máy không coi H8 là ô buộc chặn
  const g2 = setup('vietnam', [P('D8'), P('E8'), P('F8'), P('G8'), P('A1')], [P('C8'), P('I8'), P('K3'), P('K4'), P('K5')], 'red');
  g2.play(P('A3'));
  const r2 = G.search(g2, { timeMs: 300, level: 'hard' });
  assert.ok([P('K2'), P('K6')].includes(r2.move), 'O nên tự đi bốn/thắng thế thay vì chặn năm giả, đi ' + G.notation(g2, r2.move));
}
{
  // exact5: điểm tạo 6 không thắng → máy chọn năm đúng
  const gg = setup('exact5', [P('C8'), P('D8'), P('E8'), P('F8'), P('H8'), P('D3'), P('E3'), P('F3'), P('G3')],
    [P('C3'), P('B8')], 'red');
  const r = G.search(gg, { timeMs: 300, level: 'hard' });
  assert.strictEqual(r.move, P('H3'), 'exact5: G8 tạo 6 không thắng');
  // freestyle cùng thế: G8 hoặc H3 đều thắng
  const g2 = setup('freestyle', [P('C8'), P('D8'), P('E8'), P('F8'), P('H8'), P('D3'), P('E3'), P('F3'), P('G3')],
    [P('C3'), P('B8')], 'red');
  const m = G.search(g2, { timeMs: 300 }).move; assert.ok(g2.play(m)); assert.strictEqual(g2.getWinner(), 'red');
}
{
  // Renju: Đen không bao giờ đi nước cấm, kể cả khi nó trông như thắng (overline) hay chặn bắt buộc
  const gg = setup('renju', [P('C8'), P('D8'), P('E8'), P('G8'), P('H8')], [P('C9'), P('L2'), P('M3'), P('B12')], 'red');
  assert.strictEqual(gg.forbidden(P('F8')), 'overline');
  for (const level of ['easy', 'medium', 'hard']) {
    const r = G.search(gg, { timeMs: 200, level });
    assert.notStrictEqual(r.move, P('F8')); assert.ok(gg.isLegal(r.move));
  }
  // Ô chặn duy nhất của Đen (H8) là nước cấm 3-3: máy không đi H8 mà trả nước hợp lệ khác
  const g2 = setup('renju', [P('G8'), P('I8'), P('H7'), P('H9'), P('C13')], [P('D12'), P('E11'), P('F10'), P('G9')], 'red');
  assert.strictEqual(g2.forbidden(P('H8')), 'double-three');
  for (const level of ['easy', 'medium', 'hard']) {
    const r2 = G.search(g2, { timeMs: 150, level });
    assert.ok(r2 && r2.move !== P('H8') && g2.isLegal(r2.move));
  }
}
{
  // search trên ván đã xong → null; bàn trống → tâm
  const done = G.Game.replay([P('H8'), P('H9'), P('I8'), P('I9'), P('J8'), P('J9'), P('K8'), P('K9'), P('G8')], { rule: 'freestyle' });
  assert.strictEqual(G.search(done, { timeMs: 50 }), null);
  assert.strictEqual(G.search(new G.Game(), { timeMs: 50 }).move, P('H8'));
  assert.strictEqual(G.search(new G.Game({ size: 9 }), { timeMs: 50 }).move, 40);
}
{
  // Tôn trọng timeMs
  const gg = G.Game.replay(['H8', 'I9', 'G9', 'G7', 'I7', 'H6', 'F8'].map((x) => P(x)), { rule: 'vietnam' });
  const before = snapshot(gg);
  for (const t of [50, 300]) {
    const t0 = Date.now(), r = G.search(gg, { timeMs: t, level: 'hard' }), dt = Date.now() - t0;
    assert.ok(dt < t + 250, 'timeMs ' + t + ' nhưng mất ' + dt + 'ms');
    assert.ok(gg.isLegal(r.move) && r.depth >= 0 && r.nodes >= 0);
  }
  assert.strictEqual(snapshot(gg), before);
  const r = G.search(gg, { timeMs: 1500, level: 'hard' });
  console.log('máy caro mức khó 1.5s: depth', r.depth, 'nodes', r.nodes);
}

/* ---------- Tự đấu 200 nước trên 15×15 cho mỗi luật: luôn hợp lệ ---------- */
for (const rule of G.RULES) {
  let total = 0, games = 0, wins = { red: 0, black: 0, draw: 0 };
  const levels = ['easy', 'medium', 'hard'];
  while (total < 200) {
    const gg = new G.Game({ rule });
    games++;
    while (!gg.result && total < 200) {
      const lv = levels[(total + games) % 3];
      const before = snapshot(gg);
      const r = G.search(gg, { timeMs: 25, level: lv });
      assert.strictEqual(snapshot(gg), before);
      assert.ok(r && gg.isLegal(r.move), rule + ' nước máy hợp lệ');
      if (rule === 'renju' && gg.turn() === 'red') assert.strictEqual(gg.forbidden(r.move), null);
      assert.ok(gg.play(r.move));
      total++;
    }
    if (gg.result) wins[gg.result.winner || 'draw']++;
    if (gg.result && gg.result.line) {
      // Kiểm tra lại hàng thắng đúng luật
      const L = gg.result.line;
      assert.ok(L.length >= 5);
      if (rule === 'exact5' || (rule === 'renju' && gg.result.winner === 'red')) assert.strictEqual(L.length, 5);
    }
  }
  console.log('tự đấu', rule, '200 nước,', games, 'ván', JSON.stringify(wins));
}

console.log('gomoku OK');
