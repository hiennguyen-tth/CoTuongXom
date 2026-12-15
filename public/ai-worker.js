/* Máy chạy trong Web Worker để không làm đứng giao diện. */
importScripts('xiangqi.js', 'chess.js');
try { importScripts('commander.js'); } catch (e) { /* chưa có cờ tư lệnh */ }
const LEVELS = {
  easy: { maxDepth: 2, timeMs: 400, noise: 70 },
  medium: { maxDepth: 4, timeMs: 1200, noise: 0 },
  hard: { maxDepth: 12, timeMs: 3000, noise: 0 },
};
onmessage = (e) => {
  const { type, moves, reveals, capReveals, level, id } = e.data;
  const opt = Object.assign({}, LEVELS[level] || LEVELS.medium);
  let r = null;
  if (type === 'chess') {
    const g = Chess.Game.replay(moves);
    opt.avoid = new Set(); for (const [k, n] of g.count) if (n >= 2) opt.avoid.add(k);
    r = Chess.search(g, opt);
  } else if (type === 'commander') {
    r = Commander.search(Commander.Game.replay(moves), opt);
  } else {
    // Cờ úp: chỉ dựng lại từ thông tin công khai (quân đã lật). Quân còn úp máy không biết là gì.
    const jieqi = type === 'jieqi';
    const g = Xiangqi.Game.replay(moves, jieqi ? { jieqi: true } : undefined, reveals, capReveals);
    opt.avoid = new Set(); for (const [k, n] of g.count) if (n >= 2) opt.avoid.add(k); // tránh tự lặp thế cờ
    opt.free = jieqi;
    r = Xiangqi.search(g.b, g.side, opt);
  }
  postMessage({ id, n: moves.length, from: r ? r.from : -1, to: r ? r.to : -1, extra: r ? (r.promo || r.extra || 0) : 0, depth: r ? r.depth : 0 });
};
