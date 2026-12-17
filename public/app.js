/* Giao diện: sảnh, bàn cờ, chơi với máy, chơi online. Dùng chung cho cờ tướng, cờ úp, cờ vua, cờ tư lệnh, cờ vây, caro.
 * Giao diện KHÔNG tự quyết nước nào hợp lệ: mọi danh sách nước, kết quả, trạng thái đều lấy từ engine (public/games/*). */
(function () {
  'use strict';
  const X = window.Xiangqi, C = window.Chess, CM = window.Commander || null, GO = window.Go || null, GM = window.Gomoku || null;
  const Games = window.Games;
  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } },
  };
  const KIND = {
    xiangqi: { label: 'Cờ tướng', eng: X, cols: 9, rows: 10, first: 'Đỏ', second: 'Đen' },
    jieqi: { label: 'Cờ úp', eng: X, cols: 9, rows: 10, first: 'Đỏ', second: 'Đen' },
    chess: { label: 'Cờ vua', eng: C, cols: 8, rows: 8, first: 'Trắng', second: 'Đen' },
    commander: { label: 'Cờ tư lệnh', eng: CM, cols: 11, rows: 12, first: 'Đỏ', second: 'Xanh' },
    go: { label: 'Cờ vây', eng: GO, cols: 19, rows: 19, first: 'Đen', second: 'Trắng', place: true },
    gomoku: { label: 'Caro', eng: GM, cols: 15, rows: 15, first: 'X', second: 'O', place: true },
  };
  const PATH_TYPE = { '/co-tuong': 'xiangqi', '/co-up': 'jieqi', '/co-vua': 'chess', '/co-tu-lenh': 'commander', '/co-vay': 'go', '/caro': 'gomoku' };
  const TYPE_PATH = Object.fromEntries(Object.entries(PATH_TYPE).map(([p, t]) => [t, p]));
  const XQ = { 1: '帥', 2: '仕', 3: '相', 4: '傌', 5: '俥', 6: '炮', 7: '兵', 9: '將', 10: '士', 11: '象', 12: '馬', 13: '車', 14: '砲', 15: '卒' };
  const XQ_NAME = ['', 'Tg', 'S', 'T', 'M', 'X', 'P', 'B'];
  const CH = ['', '♚', '♛', '♜', '♝', '♞', '♟'].map((g) => g && g + '︎');
  const REASON = {
    checkmate: 'chiếu hết', stalemate: 'hết nước đi', perpetual: 'chiếu mãi (phạm luật)', repetition: 'lặp thế cờ 3 lần',
    fifty: 'quá lâu không ăn quân', resign: 'xin thua', timeout: 'hết giờ', abandon: 'bỏ cuộc (mất kết nối)', agreed: 'hai bên đồng ý hoà',
    stalemate_draw: 'hết nước đi (pat)', fifty_chess: '50 nước không ăn quân, không đi tốt', material: 'không còn khả năng chiếu hết',
    repetition5: 'lặp thế cờ 5 lần', fifty75: '75 nước không ăn quân, không đi tốt', move_limit: 'quá 200 nước mỗi bên',
    commander_captured: 'bắt được Tư lệnh', five: 'đủ 5 quân liên tiếp', draw: 'kín bàn', score: 'tính điểm',
  };
  const LEVEL_NAME = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
  const other = (c) => (c === 'red' ? 'black' : 'red');

  const S = {
    mode: null,            // 'ai' | 'online' | null (ở sảnh)
    type: 'xiangqi', pickType: store.get('ct_type') || 'xiangqi', config: {},
    game: null, my: 'red', sel: -1, targets: [], secret: null,
    level: 'medium', aiSide: 'red', thinking: false, aiId: 0, aiStart: 0,
    room: null, lobby: { rooms: [], online: 0 }, clock: null, clockAt: 0,
    ws: null, connected: false, retry: 0, wantRoom: null, shownResult: null,
    name: store.get('ct_name') || '', token: store.get('ct_token') || '',
  };
  const pageType = document.body.dataset.type || PATH_TYPE[location.pathname] || '';
  if (pageType) S.pickType = pageType;
  if (!KIND[S.pickType] || !KIND[S.pickType].eng) S.pickType = 'xiangqi';
  const kind = () => {
    const k = KIND[S.type];
    if (k.place && S.game) return Object.assign({}, k, { cols: S.game.size, rows: S.game.size, first: S.type === 'gomoku' && S.game.config.rule === 'renju' ? 'Đen' : k.first, second: S.type === 'gomoku' && S.game.config.rule === 'renju' ? 'Trắng' : k.second });
    return k;
  };
  const eng = () => KIND[S.type].eng;
  const colorName = (c) => (c === 'red' ? kind().first : kind().second);
  const isPlace = () => !!KIND[S.type].place;

  function newGame(type, config) { return Games.initialize(type, config); }
  function replayGame(type, moves, config, reveals, capReveals) { return Games.replay(type, moves, config, { reveals, capReveals }); }

  /* ---------- tiện ích giao diện ---------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
  }
  function dialog(title, body, buttons, copyText) {
    $('#msgTitle').textContent = title; $('#msgBody').textContent = body; $('#msgBody').hidden = !body;
    const cp = $('#msgCopy'); cp.hidden = !copyText; cp.value = copyText || '';
    const box = $('#msgBtns'); box.textContent = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn' + (b.primary ? ' primary' : ''); el.textContent = b.label;
      el.onclick = () => { $('#msgModal').hidden = true; if (b.fn) b.fn(); };
      box.appendChild(el);
    }
    $('#msgModal').hidden = false;
    if (copyText) { cp.focus(); cp.select(); }
  }
  function seg(id, onPick) {
    const el = $(id);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      for (const x of el.children) x.classList.toggle('on', x === b);
      if (onPick) onPick(b.dataset.v);
    });
    return () => el.querySelector('.on').dataset.v;
  }
  let audio = null;
  function click(cap) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = 'triangle'; o.frequency.setValueAtTime(cap ? 190 : 320, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.09);
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.13);
    } catch (e) { /* không có âm thanh cũng không sao */ }
  }

  /* ---------- bàn cờ ---------- */
  const board = $('#board');
  let builtFor = null;
  const flipped = () => S.my === 'black' && !isPlace();
  // Mọi loại bàn đều quy về lưới ô 100x100; tâm ô (c, r) = (50 + 100c, 50 + 100r)
  const px = (sq) => {
    const k = kind(); let r = (sq / k.cols) | 0, c = sq % k.cols;
    if (flipped()) { r = k.rows - 1 - r; c = k.cols - 1 - c; }
    return [50 + c * 100, 50 + r * 100];
  };
  function buildBoard() {
    const k = kind(), key = (S.type === 'jieqi' ? 'xiangqi' : S.type) + ':' + k.cols + ':' + (S.game && S.game.config ? S.game.config.rule : '');
    if (builtFor === key) return;
    builtFor = key;
    const W = k.cols * 100, H = k.rows * 100, base = key.split(':')[0];
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.setAttribute('aria-label', 'Bàn ' + KIND[S.type].label.toLowerCase());
    $('.board-col').style.setProperty('--ratio', (W / H).toFixed(4));
    $('.board-wrap').className = 'board-wrap b-' + base + (S.type === 'gomoku' && S.game.config.rule === 'renju' ? ' renju' : '');
    let h = '';
    if (base === 'xiangqi') {
      h = '<g class="grid"><rect x="50" y="50" width="800" height="900"/>';
      for (let r = 1; r < 9; r++) h += `<line x1="50" y1="${50 + r * 100}" x2="850" y2="${50 + r * 100}"/>`;
      for (let c = 1; c < 8; c++) { const x = 50 + c * 100; h += `<line x1="${x}" y1="50" x2="${x}" y2="450"/><line x1="${x}" y1="550" x2="${x}" y2="950"/>`; }
      h += '<path d="M350 50L550 250M550 50L350 250M350 750L550 950M550 750L350 950"/>';
      const tick = (x, y) => {
        let s = '';
        for (const dx of [-1, 1]) { const bx = x + dx * 12; if (bx < 50 || bx > 850) continue; for (const dy of [-1, 1]) s += `M${bx + dx * 22} ${y + dy * 12}H${bx}V${y + dy * 34}`; }
        return s;
      };
      let t = '';
      for (const [r, c] of [[2, 1], [2, 7], [7, 1], [7, 7], [3, 0], [3, 2], [3, 4], [3, 6], [3, 8], [6, 0], [6, 2], [6, 4], [6, 6], [6, 8]]) t += tick(50 + c * 100, 50 + r * 100);
      h += `<path d="${t}" style="stroke-width:2.5"/></g>`;
      h += '<text class="river" x="265" y="500">楚河</text><text class="river" x="665" y="500">漢界</text>';
    } else if (base === 'chess') {
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) h += `<rect class="${(r + c) % 2 ? 'sq-d' : 'sq-l'}" x="${c * 100}" y="${r * 100}" width="100" height="100"/>`;
      h += '<g id="coords"></g>';
    } else if (base === 'commander') {
      for (let r = 0; r < k.rows; r++) for (let c = 0; c < k.cols; c++) {
        const t = CM.terrain(r * k.cols + c);
        h += `<rect class="tr-${t}" x="${c * 100}" y="${r * 100}" width="100" height="100"/>`;
      }
      const ry = 100 * CM.RIVER_ROWS[0] + 100;
      h += `<rect class="tr-band" x="250" y="${ry - 20}" width="${W - 250}" height="40"/>`;
      for (const br of CM.bridges || []) h += `<rect class="tr-bridge" x="${br.col * 100 + 28}" y="${ry - 24}" width="44" height="48" rx="6"/>`;
      h += '<g class="grid">';
      for (let r = 0; r < k.rows; r++) h += `<line x1="50" y1="${50 + r * 100}" x2="${W - 50}" y2="${50 + r * 100}"/>`;
      for (let c = 0; c < k.cols; c++) h += `<line x1="${50 + c * 100}" y1="50" x2="${50 + c * 100}" y2="${H - 50}"/>`;
      h += '</g>';
    } else if (base === 'go' || base === 'gomoku') {
      // Cờ vây: quân trên giao điểm. Caro: ô vuông (quân giữa ô), vẽ lưới ô.
      h += '<g class="grid">';
      if (base === 'go') {
        for (let i = 0; i < k.cols; i++) h += `<line x1="50" y1="${50 + i * 100}" x2="${W - 50}" y2="${50 + i * 100}"/><line x1="${50 + i * 100}" y1="50" x2="${50 + i * 100}" y2="${H - 50}"/>`;
      } else {
        for (let i = 0; i <= k.cols; i++) h += `<line x1="0" y1="${i * 100}" x2="${W}" y2="${i * 100}"/><line x1="${i * 100}" y1="0" x2="${i * 100}" y2="${H}"/>`;
      }
      h += '</g>';
      if (base === 'go') {
        const n = k.cols, e = n >= 13 ? 3 : 2, mid = (n - 1) / 2, pts = n === 9 ? [[e, e], [e, n - 1 - e], [n - 1 - e, e], [n - 1 - e, n - 1 - e], [mid, mid]] : [e, mid, n - 1 - e].flatMap((r) => [e, mid, n - 1 - e].map((c) => [r, c]));
        for (const [r, c] of pts) h += `<circle class="star" cx="${50 + c * 100}" cy="${50 + r * 100}" r="13"/>`;
      }
    }
    h += '<g id="marks"></g><g id="pieces"></g><g id="dots"></g>';
    board.innerHTML = h;
  }
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e); return e;
  }
  function cornerMark(x, y, parent) {
    const a = 46, b = 22;
    el('path', { class: 'mark-last', d: `M${x - a} ${y - a + b}V${y - a}H${x - a + b}M${x + a - b} ${y - a}H${x + a}V${y - a + b}M${x + a} ${y + a - b}V${y + a}H${x + a - b}M${x - a + b} ${y + a}H${x - a}V${y + a - b}` }, parent);
  }
  function drawDisc(parent, x, y, cls, text, small) {
    const grp = el('g', { class: cls, transform: `translate(${x} ${y})` }, parent);
    el('circle', { class: 'body', r: 43 }, grp);
    el('circle', { class: 'ring', r: 35 }, grp);
    if (text) { const t = el('text', { y: 2 }, grp); t.textContent = text; if (small) t.setAttribute('class', 'small'); }
    return grp;
  }
  function drawGo(g, pieces, marks) {
    const sc = g.phase === 'SCORING' ? g.score() : null;
    if (sc) {
      for (const [who, list] of [['b', sc.territory.black], ['w', sc.territory.white]]) for (const sq of list) { const [x, y] = px(sq); el('rect', { class: 'terr ' + who, x: x - 14, y: y - 14, width: 28, height: 28 }, marks); }
    }
    for (let sq = 0; sq < g.board.length; sq++) {
      const v = g.board[sq]; if (!v) continue;
      const [x, y] = px(sq);
      el('circle', { class: 'stone ' + (v === GO.BLACK ? 'b' : 'w') + (g.dead && g.dead.has(sq) ? ' dead' : ''), cx: x, cy: y, r: 46 }, pieces);
    }
    const last = g.moves.length ? g.moves[g.moves.length - 1] : -1;
    if (last >= 0 && last < g.size * g.size && g.board[last]) { const [x, y] = px(last); el('circle', { class: 'last-dot', cx: x, cy: y, r: 12 }, pieces); }
  }
  function drawGomoku(g, pieces, marks) {
    const renju = g.config.rule === 'renju';
    if (g.result && g.result.line) for (const sq of g.result.line) { const [x, y] = px(sq); el('rect', { class: 'win-cell', x: x - 50, y: y - 50, width: 100, height: 100 }, marks); }
    if (g.lastMove !== null && g.lastMove !== undefined && g.lastMove >= 0) { const [x, y] = px(g.lastMove); el('rect', { class: 'cell-last', x: x - 50, y: y - 50, width: 100, height: 100 }, marks); }
    for (let sq = 0; sq < g.board.length; sq++) {
      const v = g.board[sq]; if (!v) continue;
      const [x, y] = px(sq);
      if (renju) el('circle', { class: v === GM.X ? 'stoneX' : 'stoneO', cx: x, cy: y, r: 40 }, pieces);
      else if (v === GM.X) el('path', { class: 'mark-x', d: `M${x - 28} ${y - 28}L${x + 28} ${y + 28}M${x + 28} ${y - 28}L${x - 28} ${y + 28}` }, pieces);
      else el('circle', { class: 'mark-o', cx: x, cy: y, r: 30 }, pieces);
    }
    // Renju: đánh dấu nước cấm của bên đi trước khi tới lượt (engine quyết định)
    if (renju && !g.result && g.turn() === 'red' && canMove()) {
      for (let sq = 0; sq < g.board.length; sq++) if (!g.board[sq] && g.forbidden(sq)) { const [x, y] = px(sq); el('path', { class: 'forbid', d: `M${x - 16} ${y - 16}L${x + 16} ${y + 16}M${x + 16} ${y - 16}L${x - 16} ${y + 16}` }, marks); }
    }
  }
  function drawBoard() {
    buildBoard();
    const g = S.game, k = kind(), E = eng(), pieces = $('#pieces'), marks = $('#marks'), dots = $('#dots');
    pieces.textContent = ''; marks.textContent = ''; dots.textContent = '';
    if (!g) return;
    if (S.type === 'go') return drawGo(g, pieces, marks);
    if (S.type === 'gomoku') return drawGomoku(g, pieces, marks);
    const isChess = S.type === 'chess';
    if (isChess) { // toạ độ theo hướng nhìn
      const co = $('#coords'); co.textContent = '';
      for (let i = 0; i < 8; i++) {
        const f = flipped() ? 7 - i : i, r = flipped() ? i + 1 : 8 - i;
        el('text', { class: 'coord', x: i * 100 + 88, y: 792 }, co).textContent = 'abcdefgh'[f];
        el('text', { class: 'coord', x: 8, y: i * 100 + 22 }, co).textContent = r;
      }
    }
    const sqMark = (sq, cls) => { const [x, y] = px(sq); el('rect', { class: cls, x: x - 50, y: y - 50, width: 100, height: 100 }, marks); };
    if (g.moves.length) {
      const m = g.moves[g.moves.length - 1];
      for (const sq of new Set([E.mfrom(m), E.mto(m)])) { if (isChess) sqMark(sq, 'sq-last'); else { const [x, y] = px(sq); cornerMark(x, y, marks); } }
    }
    if (isChess && S.sel >= 0) sqMark(S.sel, 'sq-sel');
    const chk = (!g.result || g.result.reason === 'checkmate') && g.inCheck();
    if (S.type === 'commander') {
      for (const cell of g.cells()) {
        const [x, y] = px(cell.sq), top = cell.stack[0], red = !(top & 8);
        const cls = 'pc cm ' + (red ? 'red' : 'blue') + (cell.sq === S.sel ? ' sel' : '') + (cell.heroic && cell.heroic[0] ? ' hero' : '');
        const name = CM.TYPE_NAMES_VI[top & 0xF0] || '';
        const grp = drawDisc(pieces, x, y, cls, window.CMIcons ? '' : (CM.TYPE_ABBR[top & 0xF0] || '?'), true);
        if (window.CMIcons) {
          el('title', {}, grp).textContent = name + (cell.stack.length > 1 ? ' chở ' + cell.stack.slice(1).map((q) => CM.TYPE_NAMES_VI[q & 0xF0]).join(', ') : '');
          el('g', { class: 'ico', transform: 'scale(.9)' }, grp).innerHTML = CMIcons.svg(name);
        }
        if (cell.stack.length > 1) {
          el('circle', { class: 'badge', cx: 30, cy: -30, r: 17 }, grp);
          el('text', { class: 'badge-t', x: 30, y: -29 }, grp).textContent = '+' + (cell.stack.length - 1);
        }
      }
    } else {
      for (let sq = 0; sq < k.cols * k.rows; sq++) {
        const p = g.b[sq]; if (!p) continue;
        const [x, y] = px(sq), first = !(p & 8), inChk = chk && (p & 7) === 1 && (p & 8) === g.side;
        if (isChess) {
          if (inChk) sqMark(sq, 'sq-check');
          el('text', { class: 'cp ' + (first ? 'white' : 'black'), x, y: y + 4 }, pieces).textContent = CH[p & 7];
        } else {
          const cls = 'pc ' + (first ? 'red' : 'black') + (sq === S.sel ? ' sel' : '') + (inChk ? ' check' : '');
          if (p & 16) drawDisc(pieces, x, y, cls + ' hid', '');
          else drawDisc(pieces, x, y, cls, XQ[p & 15]);
        }
      }
    }
    for (const t of S.targets) {
      const [x, y] = px(t), occupied = S.type === 'commander' ? g.cells().some((c) => c.sq === t) : g.b[t];
      if (occupied) el('circle', { class: 'mark-cap', cx: x, cy: y, r: 46 }, dots);
      else el('circle', { class: 'mark-dot', cx: x, cy: y, r: 15 }, dots);
    }
  }
  function myTurn() {
    const g = S.game; if (!g || g.result) return false;
    if (S.mode === 'ai') return !S.thinking && g.turn() === S.my;
    return !!S.room && S.room.status === 'playing' && S.room.you === g.turn();
  }
  function canMove() { return myTurn() && !(S.type === 'go' && S.game.phase !== 'PLAYING'); }
  board.addEventListener('click', (e) => {
    const k = kind(), r = board.getBoundingClientRect();
    let c = Math.floor((e.clientX - r.left) / r.width * k.cols), row = Math.floor((e.clientY - r.top) / r.height * k.rows);
    if (c < 0 || c >= k.cols || row < 0 || row >= k.rows) return;
    if (flipped()) { c = k.cols - 1 - c; row = k.rows - 1 - row; }
    onSquare(row * k.cols + c);
  });
  function onSquare(sq) {
    const g = S.game; if (!g) return;
    if (S.type === 'go' && g.phase === 'SCORING') return markDead(sq);
    if (!canMove()) return;
    if (isPlace()) {
      const mv = { sq };
      const v = Games.validateMove(g, mv);
      if (!v.ok) { if (S.type === 'gomoku' && g.forbidden && g.forbidden(sq)) toast('Nước cấm Renju: ' + ({ 'double-three': 'ba – ba', 'double-four': 'bốn – bốn', overline: 'quá năm' }[g.forbidden(sq)] || '')); return; }
      return commit(mv);
    }
    const E = eng();
    if (S.sel >= 0 && S.targets.includes(sq)) {
      const from = S.sel; S.sel = -1; S.targets = [];
      chooseMove(from, sq);
    } else {
      const ts = [...new Set(g.legal().filter((m) => E.mfrom(m) === sq).map((m) => E.mto(m)))];
      if (ts.length && sq !== S.sel) { S.sel = sq; S.targets = ts; } else { S.sel = -1; S.targets = []; }
    }
    render();
  }
  // Nếu một cặp ô đi/đến có nhiều lựa chọn (phong cấp, cờ tư lệnh…) thì hỏi người chơi
  function chooseMove(from, to) {
    const g = S.game;
    let opts = [{ extra: 0 }];
    if (S.type === 'chess') {
      const n = g.legal().filter((m) => C.mfrom(m) === from && C.mto(m) === to).length;
      if (n > 1) opts = [[C.Q, 'Hậu'], [C.R, 'Xe'], [C.B, 'Tượng'], [C.N, 'Mã']].map(([extra, label]) => ({ extra, label }));
    } else if (S.type === 'commander') {
      const ex = CM.extras(g, from, to);
      if (ex && ex.length) opts = ex;
    }
    if (opts.length === 1) return commit({ from, to, extra: opts[0].extra });
    dialog(S.type === 'chess' ? 'Phong cấp thành' : 'Chọn cách đi', '', opts.map((o) => ({ label: o.label, fn: () => { commit({ from, to, extra: o.extra }); render(); } })).concat([{ label: 'Huỷ' }]));
  }
  function commit(mv) {
    if (S.mode === 'online') {
      if (S.type !== 'jieqi') playLocal(mv); // cờ úp: phải chờ server lật quân
      wsSend(Object.assign({ t: 'move' }, mv));
      render();
    } else {
      if (!playLocal(mv)) return render();
      render();
      afterHumanMove();
    }
  }
  function playLocal(mv) {
    const g = S.game, n = g.captured ? g.captured.length : 0, caps = g.captures ? g.captures.black + g.captures.white : 0;
    if (S.type === 'jieqi') { mv = Object.assign({}, mv, { reveal: (g.b[mv.from] & 16) ? S.secret[mv.from] : 0, capReveal: (g.b[mv.to] & 16) ? S.secret[mv.to] : 0 }); }
    if (!Games.validateMove(g, mv).ok) return false;
    Games.applyMove(g, mv);
    click((g.captured && g.captured.length > n) || (g.captures && g.captures.black + g.captures.white > caps));
    return true;
  }
  function afterHumanMove() {
    const g = S.game;
    if (g.result) return showResult();
    if (S.type === 'go' && g.phase === 'SCORING') { render(); return toast('Hai bên đã bỏ lượt. Bấm vào nhóm quân chết để đánh dấu, rồi bấm "Tính điểm".'); }
    aiTurn();
  }

  /* ---------- máy ---------- */
  let worker = null;
  function aiTurn() {
    S.thinking = true; render();
    try {
      if (!worker) {
        worker = new Worker('ai-worker.js');
        worker.onmessage = onAiMove;
        worker.onerror = () => { worker = null; S.thinking = false; toast('Máy gặp lỗi, bạn thử bấm "Ván mới".'); render(); };
      }
    } catch (e) { S.thinking = false; toast('Trình duyệt không hỗ trợ chạy máy.'); return; }
    const g = S.game;
    S.aiStart = Date.now();
    // Cờ úp: máy chỉ nhận thế cờ công khai (các quân đã lật), không nhận bảng quân úp
    worker.postMessage({ id: ++S.aiId, type: S.type, config: S.config, moves: g.moves, reveals: g.reveals, capReveals: g.capReveals, level: S.level });
  }
  function onAiMove(e) {
    const d = e.data, fresh = () => S.mode === 'ai' && d.id === S.aiId && S.game && d.n === S.game.moves.length;
    if (!fresh()) return; // kết quả cũ
    setTimeout(() => {
      if (!fresh()) return;
      S.thinking = false;
      const g = S.game;
      // Cờ vua: máy yêu cầu hoà khi có quyền và thế cờ không có lợi cho máy (engine quyết định quyền)
      if (S.type === 'chess' && d.claim && g.canClaimDraw()) { g.claimDraw(); render(); return showResult(); }
      let mv = null;
      if (S.type === 'go') mv = d.move === g.size * g.size ? { pass: true } : { sq: d.move };
      else if (S.type === 'gomoku') mv = { sq: d.move };
      else if (d.from >= 0) mv = { from: d.from, to: d.to, extra: d.extra };
      if (mv && (d.move === undefined || d.move >= 0)) playLocal(mv);
      if (S.type === 'go' && mv && mv.pass) toast('Máy bỏ lượt.');
      render();
      if (g.result) showResult();
      else if (S.type === 'go' && g.phase === 'SCORING') toast('Hai bên đã bỏ lượt. Bấm vào nhóm quân chết để đánh dấu, rồi bấm "Tính điểm".');
    }, Math.max(0, 450 - (Date.now() - S.aiStart)));
  }
  function startAi() {
    S.mode = 'ai'; S.type = S.pickType; S.config = readConfig(S.type); S.room = null; S.clock = null; S.my = S.aiSide;
    S.game = newGame(S.type, S.config); builtFor = null;
    S.secret = S.type === 'jieqi' ? X.dealJieqi((n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }) : null;
    S.sel = -1; S.targets = []; S.thinking = false; S.aiId++; S.shownResult = null;
    show('game'); render();
    if (S.my === 'black') aiTurn();
  }
  // Đi lại / đi tiếp khi chơi với máy: dùng undoMove/redoMove của engine. Lùi đến khi lại tới lượt mình.
  // Cờ úp không cho đi lại vì đã biết quân úp vừa lật.
  function undoAi() {
    const g = S.game;
    if (S.thinking || S.type === 'jieqi' || !g.moves.length) return;
    S.aiId++;
    Games.undoMove(g);
    while (g.moves.length && g.turn() !== S.my) Games.undoMove(g);
    S.sel = -1; S.targets = []; S.shownResult = null;
    render();
    if (g.turn() !== S.my) aiTurn();
  }
  function redoAi() {
    const g = S.game;
    if (S.thinking || S.type === 'jieqi' || !g.canRedo || !g.canRedo()) return;
    S.aiId++;
    Games.redoMove(g);
    while (g.canRedo() && g.turn() !== S.my) Games.redoMove(g);
    S.sel = -1; S.targets = []; S.shownResult = null;
    render();
    if (g.result) showResult();
    else if (g.turn() !== S.my) aiTurn();
  }
  function markDead(sq) {
    const g = S.game;
    if (S.mode === 'online') { if (S.room.you) wsSend({ t: 'markDead', sq }); return; }
    if (g.toggleDead(sq)) render();
  }

  /* ---------- mạng ---------- */
  function wsSend(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); else toast('Chưa kết nối được máy chủ, thử lại sau giây lát.'); }
  function connect() {
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); }
    catch (e) { return; }
    S.ws = ws;
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', name: S.name, token: S.token })); };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
    ws.onclose = () => {
      S.connected = false; S.ws = null; renderNet();
      S.retry = Math.min(S.retry + 1, 6);
      if (S.mode === 'online' && S.room) S.wantRoom = S.room.id;
      setTimeout(connect, 600 * S.retry);
    };
    ws.onerror = () => {};
  }
  function onMsg(m) {
    if (m.t === 'welcome') {
      S.connected = true; S.retry = 0; S.token = m.token; store.set('ct_token', m.token);
      if (!S.name) { S.name = m.name; $('#nameInput').value = m.name; }
      renderNet();
      if (S.wantRoom) { wsSend({ t: 'join', roomId: S.wantRoom }); S.wantRoom = null; }
    } else if (m.t === 'lobby') {
      S.lobby = m; renderLobby(); renderNet();
    } else if (m.t === 'room') {
      if (!KIND[m.type] || !KIND[m.type].eng) { toast('Trình duyệt chưa tải được loại cờ này, hãy tải lại trang.'); return; }
      const prev = S.mode === 'online' && S.room && S.room.id === m.id ? S.game : null;
      if (!S.room || S.room.id !== m.id) { S.shownResult = null; builtFor = null; history.replaceState(null, '', (TYPE_PATH[m.type] || '/') + '?room=' + m.id); }
      S.mode = 'online'; S.room = m; S.type = m.type; S.config = m.config || {}; S.my = m.you || 'red';
      // Dựng lại ván từ danh sách nước của server (server là nguồn đúng duy nhất)
      const g = replayGame(m.type, m.moves, S.config, m.reveals, m.capReveals);
      if (m.type === 'go' && g.phase === 'SCORING' && m.dead) for (const sq of m.dead) if (!g.dead.has(sq)) g.toggleDead(sq);
      if (m.result && !g.result) g.result = m.result;
      if (prev && m.moves.length === prev.moves.length + 1) {
        const capNow = g.captured ? g.captured.length : g.captures ? g.captures.black + g.captures.white : 0;
        const capPrev = prev.captured ? prev.captured.length : prev.captures ? prev.captures.black + prev.captures.white : 0;
        click(capNow > capPrev);
      }
      if (!prev || prev.moves.length !== m.moves.length) { S.sel = -1; S.targets = []; }
      S.game = g;
      S.clock = m.clock; S.clockAt = performance.now();
      if (m.status === 'playing') { S.shownResult = null; }
      show('game'); render();
      if (m.status === 'over') showResult();
    } else if (m.t === 'chatlog') {
      $('#chat').textContent = ''; for (const c of m.items) addChat(c);
    } else if (m.t === 'chat') {
      addChat(m);
    } else if (m.t === 'error') {
      toast(m.msg);
      if (m.gone) goHome(true);
    }
  }
  function addChat(c) {
    const box = $('#chat'), line = document.createElement('div');
    if (c.sys) { line.className = 'sys'; line.textContent = c.text; }
    else {
      const who = document.createElement('span'); who.className = 'who'; who.textContent = c.from + ': ';
      line.appendChild(who); line.appendChild(document.createTextNode(c.text));
    }
    box.appendChild(line); box.scrollTop = box.scrollHeight;
  }

  /* ---------- vẽ ---------- */
  function show(view) { $('#home').hidden = view !== 'home'; $('#game').hidden = view !== 'game'; }
  function renderNet() {
    $('#net').classList.toggle('on', S.connected);
    $('#netText').textContent = S.connected ? S.lobby.online + ' người đang online' : 'Đang kết nối máy chủ…';
    $('#onlineCount').textContent = S.connected ? S.lobby.rooms.length + ' phòng' : 'đang kết nối…';
  }
  function configText(type, c) {
    if (!c) return '';
    if (type === 'go') return c.size + '×' + c.size + ', ' + (c.scoring === 'japanese' ? 'Nhật' : 'Trung Quốc') + ', komi ' + c.komi;
    if (type === 'gomoku') return ({ vietnam: 'Caro VN', freestyle: 'tự do', exact5: 'đúng 5', renju: 'Renju' }[c.rule] || '') + ', ' + c.size + '×' + c.size;
    if (type === 'commander' && c.advanced) return 'luật nâng cao';
    return '';
  }
  function renderLobby() {
    const ul = $('#rooms'); ul.textContent = '';
    $('#roomsEmpty').hidden = S.lobby.rooms.length > 0;
    for (const r of S.lobby.rooms) {
      const k = KIND[r.type] || KIND.xiangqi;
      const li = document.createElement('li'), info = document.createElement('div');
      info.className = 'info';
      const n = document.createElement('div'); n.className = 'rname'; n.textContent = r.name;
      const sub = document.createElement('div'); sub.className = 'rsub';
      const ct = configText(r.type, r.config);
      sub.textContent = k.label + (ct ? ' (' + ct + ')' : '') + ' · ' + (r.red || '—') + ' vs ' + (r.black || '—') + ' · ' + (r.minutes ? r.minutes + ' phút' : 'không giới hạn');
      info.appendChild(n); info.appendChild(sub);
      const tag = document.createElement('span');
      tag.className = 'tag' + (r.status === 'waiting' ? ' wait' : '');
      tag.textContent = r.status === 'waiting' ? 'Đang chờ' : r.status === 'playing' ? 'Đang đấu' : 'Đã xong';
      const btn = document.createElement('button');
      btn.className = 'btn small' + (r.status === 'waiting' ? ' primary' : '');
      btn.textContent = r.status === 'waiting' ? 'Vào chơi' : 'Xem';
      btn.onclick = () => wsSend({ t: 'join', roomId: r.id });
      li.appendChild(info); li.appendChild(tag); li.appendChild(btn); ul.appendChild(li);
    }
  }
  function readConfig(type) {
    if (type === 'commander') return { advanced: $('#cmAdvanced').checked };
    if (type === 'go') {
      const scoring = $('#goScoreSeg .on').dataset.v; let komi = parseFloat($('#goKomi').value);
      if (!isFinite(komi)) komi = scoring === 'japanese' ? 6.5 : 7.5;
      return { size: +$('#goSizeSeg .on').dataset.v, scoring, komi: Math.max(-50, Math.min(50, Math.round(komi * 2) / 2)), ko: $('#goKoSeg .on').dataset.v };
    }
    if (type === 'gomoku') return { size: +$('#gmSizeSeg .on').dataset.v, rule: $('#gmRuleSeg .on').dataset.v };
    return {};
  }
  function renderPick() {
    const k = KIND[S.pickType];
    let first = k.first, second = k.second;
    if (S.pickType === 'gomoku' && $('#gmRuleSeg .on').dataset.v === 'renju') { first = 'Đen'; second = 'Trắng'; }
    const [a, b] = $('#sideSeg').children; a.textContent = first + ' (đi trước)'; b.textContent = second;
    const rs = $('#roomSideSeg').children; rs[1].textContent = first; rs[2].textContent = second;
    $('#aiTitle').textContent = k.label + ' với máy';
    $('#createTitle').textContent = 'Tạo phòng ' + k.label.toLowerCase();
    $('#optsCommander').hidden = S.pickType !== 'commander';
    $('#optsGo').hidden = S.pickType !== 'go';
    $('#optsGomoku').hidden = S.pickType !== 'gomoku';
    $('#typeNote').textContent = {
      xiangqi: 'Cờ tướng truyền thống.',
      jieqi: 'Cờ úp: trừ Tướng, mọi quân bị úp và xáo ngẫu nhiên. Quân úp đi theo vị trí xuất phát, đi nước đầu thì lật. Sĩ, Tượng đã lật được đi khắp bàn.',
      chess: 'Cờ vua theo luật FIDE: nhập thành, bắt tốt qua đường, phong cấp, yêu cầu hoà khi lặp 3 lần hoặc 50 nước.',
      commander: 'Cờ tư lệnh: bộ binh, xe tăng, pháo, không quân, hải quân… bắt Tư lệnh đối phương để thắng.',
      go: 'Cờ vây: vây đất, bắt quân. Hai bên cùng bỏ lượt thì đánh dấu quân chết và tính điểm. Máy chơi cờ vây còn yếu, hợp để tập.',
      gomoku: 'Caro: xếp 5 quân liên tiếp theo hàng ngang, dọc hoặc chéo. Luật Việt Nam: năm quân bị chặn cả hai đầu không tính thắng.',
    }[S.pickType];
  }
  function fmt(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function renderBars() {
    const g = S.game, top = other(S.my), bars = [[$('#pTop'), top], [$('#pBot'), S.my]];
    for (const [bar, c] of bars) {
      let name, off = false;
      if (S.mode === 'ai') name = c === S.my ? (S.name || 'Bạn') : 'Máy (' + LEVEL_NAME[S.level] + ')';
      else { const st = S.room.seats[c]; name = st ? st.name + (st.online ? '' : ' (mất kết nối)') : 'Đang chờ đối thủ…'; off = !st || !st.online; }
      const first = c === 'red';
      bar.className = 'pbar ' + (first ? 'first' : 'second') + ' k-' + S.type + (g && !g.result && g.turn() === c && (S.mode === 'ai' || S.room.status === 'playing') ? ' turn' : '') + (off ? ' off' : '');
      bar.querySelector('.pname').textContent = colorName(c) + ' · ' + name;
    }
    renderClock();
  }
  function renderClock() {
    for (const [bar, c] of [[$('#pTop'), other(S.my)], [$('#pBot'), S.my]]) {
      const out = bar.querySelector('.pclock');
      if (S.mode !== 'online' || !S.clock) { out.textContent = ''; bar.classList.remove('low'); continue; }
      let ms = S.clock[c];
      if (S.clock.running === c) ms -= performance.now() - S.clockAt;
      out.textContent = fmt(ms); bar.classList.toggle('low', ms < 30000);
    }
  }
  setInterval(() => { if (S.mode === 'online' && S.clock && S.clock.running) renderClock(); }, 250);

  function statusText() {
    const g = S.game, st = Games.getGameStatus(g), chk = st === 'CHECK' ? ' · Chiếu!' : '';
    if (S.type === 'go' && g.phase === 'SCORING' && !g.result) {
      const sc = g.score();
      return 'Đếm điểm: Đen ' + sc.black + ' – Trắng ' + sc.white + ' · bấm nhóm quân để đánh dấu chết/sống';
    }
    if (S.mode === 'online') {
      const r = S.room;
      if (r.status === 'waiting') return 'Đang chờ đối thủ vào phòng…';
      if (r.status === 'over') return resultText(r.result);
      if (!r.you) return 'Bạn đang xem · lượt ' + colorName(g.turn());
      return (g.turn() === r.you ? 'Tới lượt bạn' : 'Đối thủ đang nghĩ…') + chk;
    }
    if (g.result) return resultText(g.result);
    return (S.thinking ? 'Máy đang nghĩ…' : 'Tới lượt bạn') + chk;
  }
  function resultText(res) {
    if (!res) return '';
    const why = REASON[res.reason] || res.reason;
    let s = res.winner ? colorName(res.winner) + ' thắng — ' + why : 'Hoà — ' + why;
    if (res.score) s += ' (Đen ' + res.score.black + ', Trắng ' + res.score.white + ')';
    return s;
  }
  function btn(label, fn, primary, disabled) {
    const b = document.createElement('button');
    b.className = 'btn small' + (primary ? ' primary' : ''); b.textContent = label; b.disabled = !!disabled; b.onclick = fn;
    $('#actions').appendChild(b);
  }
  function renderActions() {
    $('#actions').textContent = '';
    const g = S.game, scoringNow = S.type === 'go' && g.phase === 'SCORING' && !g.result;
    // Cờ vua: chỉ hiện "Yêu cầu hoà" khi engine xác nhận có quyền (lặp 3 lần / 50 nước), trong lượt của mình
    const claim = S.type === 'chess' && myTurn() && g.canClaimDraw() ? g.canClaimDraw() : null;
    if (S.mode === 'ai') {
      if (S.type === 'go' && !scoringNow && !g.result) btn('Bỏ lượt', () => { if (canMove()) commit({ pass: true }); }, false, !canMove());
      if (scoringNow) {
        btn('Tính điểm', () => { g.finish(); render(); showResult(); }, true);
        btn('Chơi tiếp', () => { g.resume(); render(); if (g.turn() !== S.my) aiTurn(); });
      }
      if (claim) btn('Yêu cầu hoà (' + (claim === 'repetition' ? 'lặp 3 lần' : '50 nước') + ')', () => { g.claimDraw(); render(); showResult(); }, true);
      if (S.type !== 'jieqi') {
        btn('Đi lại', undoAi, false, S.thinking || !g.moves.length);
        btn('Đi tiếp', redoAi, false, S.thinking || !(g.canRedo && g.canRedo()));
      }
      btn('Ván mới', startAi);
      btn('Về sảnh', () => goHome());
    } else {
      const r = S.room, seated = !!r.you;
      if (r.status === 'waiting') btn('Sao chép link mời', invite, true);
      if (r.status === 'playing' && seated) {
        if (S.type === 'go' && !scoringNow) btn('Bỏ lượt', () => wsSend({ t: 'move', pass: true }), false, !canMove());
        if (scoringNow) {
          const acc = (r.scoreAccept || []).includes(r.you);
          btn(acc ? 'Đã đồng ý, chờ đối thủ…' : 'Đồng ý kết quả', () => wsSend({ t: 'acceptScore' }), true, acc);
          btn('Chơi tiếp', () => wsSend({ t: 'resumePlay' }));
        }
        if (claim) btn('Yêu cầu hoà (' + (claim === 'repetition' ? 'lặp 3 lần' : '50 nước') + ')', () => wsSend({ t: 'claimDraw' }), true);
        btn(r.drawOffer === r.you ? 'Đã xin hoà…' : 'Xin hoà', () => wsSend({ t: 'draw' }), false, r.drawOffer === r.you);
        btn('Xin thua', () => dialog('Xin thua?', 'Bạn chắc chắn muốn chịu thua ván này?', [{ label: 'Không' }, { label: 'Xin thua', primary: true, fn: () => wsSend({ t: 'resign' }) }]));
      }
      if (r.status === 'over' && seated) btn(r.rematch.includes(r.you) ? 'Đang chờ đối thủ…' : 'Đấu lại', () => wsSend({ t: 'rematch' }), true, r.rematch.includes(r.you));
      if (r.status !== 'waiting') btn('Link phòng', invite);
      btn('Rời phòng', () => {
        if (r.status === 'playing' && seated) dialog('Rời phòng?', 'Rời phòng khi đang đấu sẽ bị xử thua.', [{ label: 'Ở lại' }, { label: 'Rời phòng', primary: true, fn: () => goHome() }]);
        else goHome();
      });
    }
  }
  function invite() {
    const url = location.origin + (TYPE_PATH[S.type] || '/') + '?room=' + S.room.id;
    const fallback = () => dialog('Link mời', 'Sao chép link này và gửi cho bạn bè:', [{ label: 'Đóng', primary: true }], url);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => toast('Đã sao chép link mời.'), fallback);
    else fallback();
  }
  function renderMoves() {
    const ol = $('#moves'); ol.textContent = '';
    const g = S.game, ms = g.moves;
    let g2 = null;
    if (!isPlace()) g2 = newGame(S.type, S.config);
    ms.forEach((m, i) => {
      let txt;
      if (S.type === 'go') txt = GO.notation(g, m);
      else if (S.type === 'gomoku') txt = GM.notation(g, m);
      else if (S.type === 'chess') { txt = C.notation(g2.pos, m); g2.play(C.mfrom(m), C.mto(m), C.mpromo(m)); }
      else if (S.type === 'commander') { txt = CM.notation(g2, m); g2.play(CM.mfrom(m), CM.mto(m), CM.mextra(m)); }
      else {
        txt = X.notation(g2.b, m) + (g.reveals[i] ? '=' + XQ_NAME[g.reveals[i]] : '');
        g2.play(m >> 7, m & 127, g.reveals[i], g.capReveals[i]);
      }
      if (i % 2 === 0) { const n = document.createElement('li'); n.className = 'n'; n.textContent = (i / 2 + 1) + '.'; ol.appendChild(n); }
      const li = document.createElement('li'); li.textContent = txt;
      if (i === ms.length - 1) li.className = 'last';
      ol.appendChild(li);
    });
    ol.scrollTop = ol.scrollHeight;
  }
  function glyph(p) {
    if (S.type === 'chess') return CH[p & 7];
    if (S.type === 'commander') return CM.TYPE_ABBR[p & 0xF0] || '?';
    return XQ[p & 15];
  }
  function renderCaptured() {
    const box = $('#captured'); box.textContent = '';
    const g = S.game;
    if (S.type === 'gomoku') return;
    if (S.type === 'go') {
      const row = document.createElement('div'); row.className = 'caprow muted';
      row.textContent = 'Tù binh — Đen bắt: ' + g.captures.black + ' · Trắng bắt: ' + g.captures.white + ' · Komi ' + g.config.komi + ' · ' + (g.config.scoring === 'japanese' ? 'luật Nhật' : 'luật Trung Quốc');
      box.appendChild(row); return;
    }
    const cap = g.captured;
    for (const c of ['red', 'black']) { // quân mà bên c đã ăn = quân của bên kia
      const row = document.createElement('div'); row.className = 'caprow';
      const lab = document.createElement('span'); lab.className = 'muted'; lab.textContent = colorName(c) + ' ăn: ';
      row.appendChild(lab);
      const mine = cap.filter((p) => (c === 'red') === !!(p & 8));
      const out = document.createElement('span'); out.className = 'capglyph ' + (c === 'red' ? 'second' : 'first') + ' k-' + S.type;
      if (S.type === 'commander' && window.CMIcons && mine.length) {
        const col = c === 'red' ? '#4f8cf0' : '#ff7a66'; // quân bị ăn thuộc phe kia
        out.innerHTML = mine.map((p) => { const n = CM.TYPE_NAMES_VI[p & 0xF0]; return '<span title="' + n + '">' + CMIcons.html(n, col, 20) + '</span>'; }).join('');
      } else out.textContent = mine.length ? mine.map(glyph).join(S.type === 'commander' ? ' ' : '') : '—';
      row.appendChild(out); box.appendChild(row);
    }
  }
  function render() {
    if (!S.mode || !S.game) return;
    drawBoard(); renderBars(); renderActions(); renderMoves(); renderCaptured();
    const ct = configText(S.type, S.game.config || S.config);
    $('#gameKind').textContent = KIND[S.type].label + (ct ? ' · ' + ct : '');
    const lg = $('#legend'); lg.hidden = S.type !== 'commander';
    if (S.type === 'commander') {
      const note = S.game.config.advanced ? ' Số +1, +2 trên quân: đang chở thêm quân. Nền vàng: quân anh hùng.' : '';
      if (window.CMIcons) lg.innerHTML = CM.TYPES.map((t) => '<span class="lgi">' + CMIcons.html(CM.TYPE_NAMES_VI[t], '#e9dcc3', 20) + CM.TYPE_NAMES_VI[t] + '</span>').join('') + (note ? '<span class="lgn">' + note + '</span>' : '');
      else lg.textContent = CM.TYPES.map((t) => CM.TYPE_ABBR[t] + ' ' + CM.TYPE_NAMES_VI[t]).join(' · ') + '.' + note;
    }
    $('#status').textContent = statusText();
    const r = S.room, on = S.mode === 'online';
    $('#chatBox').hidden = !on;
    $('#offer').hidden = !(on && r.status === 'playing' && r.you && r.drawOffer === other(r.you));
  }
  function showResult() {
    const res = S.mode === 'online' ? S.room.result : S.game.result;
    if (!res) return;
    const key = (S.mode === 'online' ? S.room.id : 'ai') + ':' + S.game.moves.length + ':' + res.reason;
    if (S.shownResult === key) return;
    S.shownResult = key;
    const seated = S.mode === 'ai' || !!S.room.you;
    const title = !res.winner ? 'Hoà cờ' : !seated ? colorName(res.winner) + ' thắng' : res.winner === S.my ? 'Bạn thắng!' : 'Bạn thua';
    const btns = [{ label: 'Xem lại bàn cờ' }];
    if (S.mode === 'ai') btns.push({ label: 'Ván mới', primary: true, fn: startAi });
    else if (seated) btns.push({ label: 'Đấu lại', primary: true, fn: () => wsSend({ t: 'rematch' }) });
    dialog(title, resultText(res) + '.', btns);
  }
  function goHome(skipLeave) {
    if (S.mode === 'online' && !skipLeave && S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ t: 'leave' }));
    S.mode = null; S.room = null; S.game = null; S.clock = null; S.thinking = false; S.aiId++; S.wantRoom = null;
    history.replaceState(null, '', location.pathname);
    $('#msgModal').hidden = true;
    show('home');
    if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ t: 'lobby' }));
  }

  /* ---------- nối sự kiện ---------- */
  const typeSeg = $('#typeSeg');
  for (const b of [...typeSeg.children]) {
    if (!KIND[b.dataset.v] || !KIND[b.dataset.v].eng) b.remove(); // loại cờ chưa tải được thì ẩn
    else b.classList.toggle('on', b.dataset.v === S.pickType);
  }
  seg('#typeSeg', (v) => { S.pickType = v; store.set('ct_type', v); renderPick(); if (!S.mode && TYPE_PATH[v]) history.replaceState(null, '', TYPE_PATH[v]); });
  seg('#levelSeg', (v) => { S.level = v; });
  seg('#sideSeg', (v) => { S.aiSide = v; });
  seg('#goSizeSeg'); seg('#goKoSeg'); seg('#gmSizeSeg');
  seg('#goScoreSeg', (v) => { $('#goKomi').value = v === 'japanese' ? '6.5' : '7.5'; });
  seg('#gmRuleSeg', () => renderPick());
  const getTime = seg('#timeSeg'), getRoomSide = seg('#roomSideSeg');
  renderPick();
  $('#playAi').onclick = startAi;
  $('#brand').onclick = (e) => { if (S.mode === 'online' && S.room && S.room.status === 'playing' && S.room.you) return; e.preventDefault(); goHome(); };
  $('#nameInput').value = S.name;
  $('#nameInput').addEventListener('change', (e) => {
    S.name = e.target.value.trim().slice(0, 20); store.set('ct_name', S.name);
    if (S.name && S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ t: 'rename', name: S.name }));
  });
  $('#openCreate').onclick = () => { if (!S.connected) return toast('Chưa kết nối được máy chủ. Bạn có thể đấu với máy trước.'); $('#createModal').hidden = false; $('#roomName').focus(); };
  $('#createModal').addEventListener('click', (e) => { if (e.target.id === 'createModal' || e.target.hasAttribute('data-close')) $('#createModal').hidden = true; });
  $('#createForm').addEventListener('submit', (e) => {
    e.preventDefault(); $('#createModal').hidden = true;
    wsSend({ t: 'create', type: S.pickType, config: readConfig(S.pickType), name: $('#roomName').value, minutes: +getTime(), side: getRoomSide() });
  });
  $('#quick').onclick = () => {
    const r = S.connected && S.lobby.rooms.find((x) => x.status === 'waiting' && x.type === S.pickType);
    if (r) return wsSend({ t: 'join', roomId: r.id });
    const what = KIND[S.pickType].label.toLowerCase();
    toast(S.connected ? 'Chưa có phòng ' + what + ' nào đang chờ — bạn đấu với máy trước nhé. Muốn chờ người thật thì bấm "Tạo phòng".' : 'Chưa kết nối được máy chủ — bạn đấu với máy trước nhé.');
    startAi();
  };
  $('#drawYes').onclick = () => wsSend({ t: 'drawAnswer', accept: true });
  $('#drawNo').onclick = () => wsSend({ t: 'drawAnswer', accept: false });
  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault(); const inp = $('#chatInput'), text = inp.value.trim();
    if (text) { wsSend({ t: 'chat', text }); inp.value = ''; }
  });
  // Khi đang ở trong phòng, thỉnh thoảng báo "còn sống" để máy chủ miễn phí không ngủ giữa lúc chờ/đấu
  setInterval(() => { if (S.mode === 'online' && S.ws && S.ws.readyState === 1) S.ws.send('{"t":"ping"}'); }, 240000);
  const q = new URLSearchParams(location.search).get('room');
  if (q && /^[0-9a-f]{8}$/.test(q)) S.wantRoom = q;
  renderNet(); renderLobby();
  connect();
})();
