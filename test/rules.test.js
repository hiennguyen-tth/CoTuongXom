// Kiểm thử luật: perft so với số chuẩn đã công bố, và vài thế cờ đặc biệt.
const assert = require('assert');
const X = require('../public/games/xiangqi.js');
function perft(b, side, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of X.legalMoves(b, side)) { const c = X.make(b, m); n += perft(b, side ^ 8, d - 1); X.undo(b, m, c); }
  return n;
}
const b = X.fromFen(X.START);
assert.strictEqual(perft(b, X.RED, 1), 44);
assert.strictEqual(perft(b, X.RED, 2), 1920);
assert.strictEqual(perft(b, X.RED, 3), 79666);
assert.strictEqual(perft(b, X.RED, 4), 3290240);
console.log('perft 1-4 OK');

const sq = (r, c) => r * 9 + c;
// Nước sai bị từ chối; sai lượt bị từ chối
let g = new X.Game();
assert.strictEqual(g.play(sq(9, 0), sq(5, 0)), false);   // xe nhảy qua tốt
assert.strictEqual(g.play(sq(0, 0), sq(1, 0)), false);   // đen đi khi tới lượt đỏ
assert.strictEqual(g.play(sq(9, 1), sq(7, 3)), false);   // mã đi sai hình
assert.strictEqual(g.play(sq(7, 1), sq(7, 4)), true);    // P2-5
assert.strictEqual(g.turn(), 'black');

// Lộ mặt tướng: không được rời quân che
let t = X.fromFen('4k4/9/9/9/9/9/9/9/4R4/4K4');
let ms = X.legalMoves(t, X.RED).filter(m => (m >> 7) === sq(8, 4));
assert.ok(ms.length > 0 && ms.every(m => (m & 127) % 9 === 4), 'xe che mặt tướng chỉ được đi dọc');

// Mã bị cản
t = X.fromFen('3k5/9/9/9/9/9/9/9/1P7/1N2K4');
assert.strictEqual(X.legalMoves(t, X.RED).filter(m => (m >> 7) === sq(9, 1)).length, 1); // chỉ còn N -> (8,3)

// Pháo cần đúng 1 ngòi để ăn
t = X.fromFen('3k5/9/9/9/4p4/9/4P4/9/9/4CK3');
assert.ok(X.legalMoves(t, X.RED).includes((sq(9, 4) << 7) | sq(4, 4)), 'pháo ăn qua 1 ngòi');
t = X.fromFen('3k5/9/9/9/4p4/4P4/4P4/9/9/4CK3');
assert.ok(!X.legalMoves(t, X.RED).includes((sq(9, 4) << 7) | sq(4, 4)), 'pháo không ăn qua 2 ngòi');

// Chiếu bí: đen hết nước -> đỏ thắng
g = new X.Game(); g.b = X.fromFen('3k5/9/9/9/9/9/9/9/4R4/R3K4'); g.side = X.RED;
assert.strictEqual(g.play(sq(9, 0), sq(9, 3)), true);
assert.deepStrictEqual(g.result, { winner: 'red', reason: 'checkmate' });

// Hết nước đi (không bị chiếu) cũng thua
g = new X.Game(); g.b = X.fromFen('3k5/9/9/9/9/9/9/9/2R6/4RK3'); g.side = X.RED;
assert.strictEqual(g.play(sq(8, 2), sq(1, 2)), true);
assert.deepStrictEqual(g.result, { winner: 'red', reason: 'stalemate' });

// Chiếu mãi thì thua
g = new X.Game(); g.b = X.fromFen('3k5/9/9/9/9/9/9/9/9/R3K4'); g.side = X.RED;
g.keyHist = [X.keyOf(g.b, g.side)]; g.count = new Map([[g.keyHist[0], 1]]);
const seq = [[sq(9,0),sq(0,0)],[sq(0,3),sq(1,3)],[sq(0,0),sq(1,0)],[sq(1,3),sq(0,3)],[sq(1,0),sq(0,0)],[sq(0,3),sq(1,3)],[sq(0,0),sq(1,0)],[sq(1,3),sq(0,3)],[sq(1,0),sq(0,0)]];
for (const [f, to] of seq) { if (g.result) break; assert.ok(g.play(f, to), 'nước lặp hợp lệ'); }
assert.deepStrictEqual(g.result, { winner: 'black', reason: 'perpetual' });

// Ký hiệu
g = new X.Game();
assert.strictEqual(X.notation(g.b, (sq(7, 7) << 7) | sq(7, 4)), 'P2-5');
assert.strictEqual(X.notation(g.b, (sq(9, 1) << 7) | sq(7, 2)), 'M8.7');
assert.strictEqual(X.notation(g.b, (sq(0, 7) << 7) | sq(2, 6)), 'M8.7');

// Máy: thấy chiếu bí 1 nước, và luôn trả về nước hợp lệ
t = X.fromFen('3k5/9/9/9/9/9/9/9/4R4/R3K4');
let r = X.search(t, X.RED, { timeMs: 500, maxDepth: 3 });
{ const gg = new X.Game(); gg.b = t.slice(); gg.side = X.RED; assert.ok(gg.play(r.from, r.to)); assert.strictEqual(gg.result && gg.result.reason, 'checkmate'); }
// Máy tự đấu 60 nước: mọi nước đều hợp lệ theo Game
g = new X.Game();
for (let i = 0; i < 60 && !g.result; i++) { r = X.search(g.b, g.side, { timeMs: 60, maxDepth: 3 }); assert.ok(g.play(r.from, r.to), 'máy đi nước hợp lệ'); }
r = X.search(new X.Game().b, X.RED, { timeMs: 2500, maxDepth: 8 });
console.log('máy mức khó: depth', r.depth, 'nodes', r.nodes);
console.log('rules OK');
