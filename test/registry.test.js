// Kiểm thử API chung: mọi trò đi qua cùng 7 hàm, đi lại/đi tiếp khôi phục đúng thế cờ, nước sai bị từ chối.
const assert = require('assert');
const G = require('../public/games/registry.js');
const X = require('../public/games/xiangqi.js'), C = require('../public/games/chess.js'), CM = require('../public/games/commander.js');
let GO = null, GM = null;
try { GO = require('../public/games/go.js'); } catch (e) { /* chưa có */ }
try { GM = require('../public/games/gomoku.js'); } catch (e) { /* chưa có */ }
function key(type, g) {
  if (type === 'xiangqi' || type === 'jieqi') return X.keyOf(g.b, g.side) + JSON.stringify([g.reveals, g.capReveals, g.result]);
  if (type === 'chess') return C.keyOf(g.pos) + g.pos.half + JSON.stringify(g.result);
  if (type === 'commander') return CM.keyOf(g.pos) + g.pos.half + JSON.stringify(g.result);
  if (type === 'go') return GO.keyOf(g) + JSON.stringify([g.captures, g.phase, g.result]);
  if (type === 'gomoku') return GM.keyOf(g) + JSON.stringify(g.result);
  throw new Error(type);
}
// Bộ chia bài cố định cho cờ úp (người giữ bài cung cấp quân thật khi lật)
const secret = X.dealJieqi((n) => 0);
let rng = 12345;
const rand = (n) => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng % n; };

const expected = ['xiangqi', 'jieqi', 'chess', 'commander'].concat(GO ? ['go'] : []).concat(GM ? ['gomoku'] : []);
assert.deepStrictEqual(G.types().sort(), expected.sort());
for (const type of G.types()) {
  const cfg = type === 'go' ? { size: 9 } : type === 'gomoku' ? { size: 15 } : undefined;
  const g = G.initialize(type, cfg);
  assert.ok(['PLAYING'].includes(G.getGameStatus(g)), type + ' bắt đầu PLAYING');
  assert.strictEqual(G.getWinner(g), null);
  assert.strictEqual(G.getLegalMoves(g, 'black').length, 0, type + ': không phải lượt thì không có nước');
  assert.ok(G.getLegalMoves(g, 'red').length > 0);
  for (const bad of [null, 5, {}, { from: -1, to: 999 }, { sq: -3 }, { from: 0, to: 0 }]) {
    assert.strictEqual(G.validateMove(g, bad).ok, false, type + ' từ chối ' + JSON.stringify(bad));
    assert.throws(() => G.applyMove(g, bad));
  }
  const keys = [key(type, g)];
  for (let i = 0; i < 24 && !g.result && (!g.phase || g.phase === 'PLAYING'); i++) {
    let L = G.getLegalMoves(g);
    if (type === 'go') L = L.filter((m) => !m.pass); // tránh hai lần bỏ lượt làm dừng ván sớm
    const mv = Object.assign({}, L[rand(L.length)]);
    if (type === 'jieqi') { mv.reveal = (g.b[mv.from] & 16) ? secret[mv.from] : 0; mv.capReveal = (g.b[mv.to] & 16) ? secret[mv.to] : 0; }
    assert.ok(G.validateMove(g, mv).ok, type + ' nước hợp lệ được chấp nhận');
    G.applyMove(g, mv);
    keys.push(key(type, g));
  }
  const n = keys.length - 1;
  assert.ok(n > 0);
  for (let i = n - 1; i >= 0; i--) { G.undoMove(g); assert.strictEqual(key(type, g), keys[i], type + ' đi lại về thế ' + i); }
  for (let i = 1; i <= n; i++) { G.redoMove(g); assert.strictEqual(key(type, g), keys[i], type + ' đi tiếp tới thế ' + i); }
  // replay cho ra cùng thế
  const extra = type === 'jieqi' ? { reveals: g.reveals, capReveals: g.capReveals } : undefined;
  assert.strictEqual(key(type, G.replay(type, g.moves, cfg, extra)), key(type, g), type + ' replay');
  console.log(type, 'OK', n, 'nước');
}
// Cờ tư lệnh nhận cấu hình nâng cao qua registry
assert.deepStrictEqual(G.initialize('commander', { advanced: true }).config, { advanced: true, airExtras: false });
console.log('registry OK');
