/* API chung cho mọi trò (theo tài liệu "AUDIT & IMPLEMENT GAME RULE ENGINES", mục 8).
 * Mỗi trò có engine riêng trong public/games/<trò>.js; file này chỉ bọc chúng theo cùng một giao diện,
 * KHÔNG chứa luật. Mọi nước đi đều do engine kiểm tra.
 *
 *   initialize(type, config)           -> state (đối tượng ván của engine)
 *   getLegalMoves(state, player?)      -> [move]   (player 'red'|'black'; khác lượt -> [])
 *   validateMove(state, move)          -> {ok, reason}
 *   applyMove(state, move)             -> state    (ném lỗi nếu nước sai; dùng validateMove trước)
 *   undoMove(state) / redoMove(state)  -> state
 *   getGameStatus(state)               -> chuỗi trạng thái của trò đó
 *   getWinner(state)                   -> 'red'|'black'|null  ('red' luôn là bên đi trước)
 *
 * move là đối tượng: {from, to, extra?} cho cờ có quân di chuyển; {sq} cho cờ đặt quân (Caro, Cờ vây);
 * {pass: true} cho Cờ vây. Cờ úp: {from, to, reveal?, capReveal?} (quân thật do người giữ bài cung cấp).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./xiangqi.js'), require('./chess.js'), require('./commander.js'), tryReq('./go.js'), tryReq('./gomoku.js'));
  } else root.Games = factory(root.Xiangqi, root.Chess, root.Commander, root.Go, root.Gomoku);
  function tryReq(p) { try { return require(p); } catch (e) { return null; } }
})(typeof self !== 'undefined' ? self : this, function (X, C, CM, GO, GM) {
  'use strict';
  const XQ_STATUS = (g) => {
    if (!g.result) return g.inCheck() ? 'CHECK' : 'PLAYING';
    const r = g.result.reason;
    if (r === 'checkmate') return 'CHECKMATE';
    if (r === 'stalemate') return 'STALEMATE';
    if (r === 'resign') return 'RESIGNED';
    return g.result.winner ? 'FINISHED' : 'DRAW';
  };
  // Cờ tướng / cờ úp chưa có đi lại trong engine: bọc bằng dựng lại ván (giữ cả thông tin lật quân).
  function xqUndo(g) {
    if (!g.moves.length) return false;
    const n = g.moves.length - 1;
    const last = { m: g.moves[n], rv: g.reveals[n], cr: g.capReveals[n] };
    const ng = X.Game.replay(g.moves.slice(0, n), g.jieqi ? { jieqi: true } : undefined, g.reveals.slice(0, n), g.capReveals.slice(0, n));
    const redo = (g.redoStack || []).concat([last]);
    Object.assign(g, ng); g.redoStack = redo;
    return true;
  }
  function xqRedo(g) {
    const st = g.redoStack || [];
    if (!st.length) return false;
    const it = st[st.length - 1];
    if (!g.play(it.m >> 7, it.m & 127, it.rv, it.cr)) return false;
    g.redoStack = st.slice(0, -1);
    return true;
  }

  const TYPES = {
    xiangqi: {
      label: 'Cờ tướng', engine: X,
      create: () => new X.Game(),
      replay: (moves, cfg, extra) => X.Game.replay(moves || [], undefined),
      moves: (g) => g.legal().map((m) => ({ from: m >> 7, to: m & 127 })),
      apply: (g, mv) => g.play(mv.from, mv.to) && (g.redoStack = [], true),
      undo: xqUndo, redo: xqRedo, status: XQ_STATUS,
    },
    jieqi: {
      label: 'Cờ úp', engine: X,
      create: () => new X.Game({ jieqi: true }),
      replay: (moves, cfg, extra) => X.Game.replay(moves || [], { jieqi: true }, extra && extra.reveals, extra && extra.capReveals),
      moves: (g) => g.legal().map((m) => ({ from: m >> 7, to: m & 127 })),
      apply: (g, mv) => g.play(mv.from, mv.to, mv.reveal, mv.capReveal) && (g.redoStack = [], true),
      undo: xqUndo, redo: xqRedo, status: XQ_STATUS,
    },
    chess: {
      label: 'Cờ vua', engine: C,
      create: () => new C.Game(),
      replay: (moves) => C.Game.replay(moves || []),
      moves: (g) => g.legal().map((m) => ({ from: C.mfrom(m), to: C.mto(m), extra: C.mpromo(m) })),
      apply: (g, mv) => g.play(mv.from, mv.to, mv.extra),
      undo: (g) => g.undo(), redo: (g) => g.redo(), status: (g) => g.getGameStatus(),
    },
    commander: {
      label: 'Cờ tư lệnh', engine: CM,
      create: (cfg) => new CM.Game(cfg),
      replay: (moves, cfg) => CM.Game.replay(moves || [], cfg),
      moves: (g) => g.legal().map((m) => ({ from: CM.mfrom(m), to: CM.mto(m), extra: CM.mextra(m) })),
      apply: (g, mv) => g.play(mv.from, mv.to, mv.extra || 0),
      undo: (g) => g.undo(), redo: (g) => g.redo(), status: (g) => g.getGameStatus(),
    },
  };
  if (GO) TYPES.go = {
    label: 'Cờ vây', engine: GO,
    create: (cfg) => new GO.Game(cfg),
    replay: (moves, cfg) => GO.Game.replay(moves || [], cfg),
    moves: (g) => g.legal().map((m) => (m === g.size * g.size ? { pass: true } : { sq: m })),
    apply: (g, mv) => g.play(mv.pass ? g.size * g.size : mv.sq),
    undo: (g) => g.undo(), redo: (g) => g.redo(), status: (g) => g.getGameStatus(),
  };
  if (GM) TYPES.gomoku = {
    label: 'Caro', engine: GM,
    create: (cfg) => new GM.Game(cfg),
    replay: (moves, cfg) => GM.Game.replay(moves || [], cfg),
    moves: (g) => g.legal().map((m) => ({ sq: m })),
    apply: (g, mv) => g.play(mv.sq),
    undo: (g) => g.undo(), redo: (g) => g.redo(), status: (g) => g.getGameStatus(),
  };

  const typeOf = (state) => state && state.__type;
  function spec(state) { const t = TYPES[typeOf(state)]; if (!t) throw new Error('không phải ván cờ của registry'); return t; }
  function tag(g, type, config) { Object.defineProperty(g, '__type', { value: type, writable: true, enumerable: false }); g.__config = config || {}; return g; }
  const same = (a, b) => ['from', 'to', 'sq'].every((k) => a[k] === b[k]) && !!a.pass === !!b.pass &&
    ((a.extra || 0) === (b.extra || 0) || b.extra === undefined);

  function initialize(type, config) {
    const t = TYPES[type];
    if (!t) throw new Error('loại cờ không hỗ trợ: ' + type);
    return tag(t.create(config), type, config);
  }
  function replay(type, moves, config, extra) {
    const t = TYPES[type];
    if (!t) throw new Error('loại cờ không hỗ trợ: ' + type);
    return tag(t.replay(moves, config, extra), type, config);
  }
  function getLegalMoves(state, player) {
    if (player && player !== state.turn()) return [];
    return spec(state).moves(state);
  }
  function validateMove(state, move) {
    if (!move || typeof move !== 'object') return { ok: false, reason: 'bad_input' };
    if (state.result || (state.phase && state.phase !== 'PLAYING')) return { ok: false, reason: 'game_over' };
    const t = spec(state);
    // Cờ tư lệnh: extra 0 = lựa chọn mặc định; chỉ cần có nước cùng from/to
    const list = t.moves(state);
    const ok = list.some((m) => same(move, m) || (typeOf(state) === 'commander' && !move.extra && m.from === move.from && m.to === move.to));
    return ok ? { ok: true } : { ok: false, reason: 'illegal' };
  }
  function applyMove(state, move) {
    const v = validateMove(state, move);
    if (!v.ok) throw new Error('nước đi không hợp lệ: ' + v.reason);
    if (!spec(state).apply(state, move)) throw new Error('engine từ chối nước đi');
    return state;
  }
  function undoMove(state) { spec(state).undo(state); return state; }
  function redoMove(state) { spec(state).redo(state); return state; }
  function getGameStatus(state) { return spec(state).status(state); }
  function getWinner(state) { return state.result ? state.result.winner : null; }
  const types = () => Object.keys(TYPES);
  const label = (type) => (TYPES[type] ? TYPES[type].label : type);
  return { types, label, initialize, replay, getLegalMoves, validateMove, applyMove, undoMove, redoMove, getGameStatus, getWinner };
});
