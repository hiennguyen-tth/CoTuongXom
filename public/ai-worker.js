/* Máy chạy trong Web Worker để không làm đứng giao diện. */
importScripts('xiangqi.js');
const LEVELS = {
  easy: { maxDepth: 2, timeMs: 400, noise: 70 },
  medium: { maxDepth: 4, timeMs: 1200, noise: 0 },
  hard: { maxDepth: 12, timeMs: 3000, noise: 0 },
};
onmessage = (e) => {
  const { moves, level, id } = e.data;
  const g = Xiangqi.Game.replay(moves);
  // tránh tự đi vào thế cờ đã lặp (dễ phạm luật chiếu mãi)
  const avoid = new Set();
  for (const [k, n] of g.count) if (n >= 2) avoid.add(k);
  const opt = Object.assign({ avoid }, LEVELS[level] || LEVELS.medium);
  const r = Xiangqi.search(g.b, g.side, opt);
  postMessage({ id, n: moves.length, from: r ? r.from : -1, to: r ? r.to : -1, depth: r ? r.depth : 0 });
};
