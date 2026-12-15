/* Máy chạy trong Web Worker để không làm đứng giao diện. */
importScripts('games/xiangqi.js', 'games/chess.js', 'games/commander.js', 'games/go.js', 'games/gomoku.js');
const LEVELS = {
  easy: { maxDepth: 2, timeMs: 400, noise: 70 },
  medium: { maxDepth: 4, timeMs: 1200, noise: 0 },
  hard: { maxDepth: 12, timeMs: 3000, noise: 0 },
};
onmessage = (e) => {
  const { type, config, moves, reveals, capReveals, level, id } = e.data;
  const opt = Object.assign({}, LEVELS[level] || LEVELS.medium);
  const out = { id, n: moves.length, from: -1, to: -1, extra: 0 };
  if (type === 'go') {
    const g = Go.Game.replay(moves, config);
    const r = Go.search(g, { timeMs: opt.timeMs, level: level || 'medium' });
    out.move = r ? r.move : g.size * g.size; // không tìm được nước thì bỏ lượt
  } else if (type === 'gomoku') {
    const g = Gomoku.Game.replay(moves, config);
    const r = Gomoku.search(g, { timeMs: opt.timeMs, level: level || 'medium' });
    out.move = r ? r.move : -1;
  } else if (type === 'chess') {
    const g = Chess.Game.replay(moves);
    opt.avoid = new Set(); for (const [k, n] of g.count) if (n >= 2) opt.avoid.add(k);
    const r = Chess.search(g, opt);
    // Có quyền yêu cầu hoà (engine xác nhận) và thế cờ không có lợi cho máy thì yêu cầu hoà
    if (g.canClaimDraw() && (!r || r.score <= 0)) out.claim = true;
    if (r) { out.from = r.from; out.to = r.to; out.extra = r.promo || 0; }
  } else if (type === 'commander') {
    const r = Commander.search(Commander.Game.replay(moves, config), opt);
    if (r) { out.from = r.from; out.to = r.to; out.extra = r.extra || 0; }
  } else {
    // Cờ úp: chỉ dựng lại từ thông tin công khai (quân đã lật). Quân còn úp máy không biết là gì.
    const jieqi = type === 'jieqi';
    const g = Xiangqi.Game.replay(moves, jieqi ? { jieqi: true } : undefined, reveals, capReveals);
    opt.avoid = new Set(); for (const [k, n] of g.count) if (n >= 2) opt.avoid.add(k); // tránh tự lặp thế cờ
    opt.free = jieqi;
    const r = Xiangqi.search(g.b, g.side, opt);
    if (r) { out.from = r.from; out.to = r.to; }
  }
  postMessage(out);
};
