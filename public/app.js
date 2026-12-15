/* Giao diện: sảnh, bàn cờ, chơi với máy, chơi online. Dùng chung cho cờ tướng, cờ úp, cờ vua, cờ tư lệnh. */
(function () {
  'use strict';
  const X = window.Xiangqi, C = window.Chess, CM = window.Commander || null;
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
  };
  const XQ = { 1: '帥', 2: '仕', 3: '相', 4: '傌', 5: '俥', 6: '炮', 7: '兵', 9: '將', 10: '士', 11: '象', 12: '馬', 13: '車', 14: '砲', 15: '卒' };
  const XQ_NAME = ['', 'Tg', 'S', 'T', 'M', 'X', 'P', 'B'];
  const CH = ['', '♚', '♛', '♜', '♝', '♞', '♟'].map((g) => g && g + '︎');
  const REASON = {
    checkmate: 'chiếu hết', stalemate: 'hết nước đi', perpetual: 'chiếu mãi (phạm luật)', repetition: 'lặp thế cờ 3 lần',
    fifty: 'quá lâu không ăn quân', resign: 'xin thua', timeout: 'hết giờ', abandon: 'bỏ cuộc (mất kết nối)', agreed: 'hai bên đồng ý hoà',
    stalemate_draw: 'hết nước đi (pat)', fifty_chess: '50 nước không ăn quân, không đi tốt', material: 'không đủ quân để chiếu hết',
    commander_captured: 'bắt được Tư lệnh',
  };
  const LEVEL_NAME = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
  const other = (c) => (c === 'red' ? 'black' : 'red');

  const S = {
    mode: null,            // 'ai' | 'online' | null (ở sảnh)
    type: 'xiangqi', pickType: store.get('ct_type') || 'xiangqi',
    game: null, my: 'red', sel: -1, targets: [], secret: null,
    level: 'medium', aiSide: 'red', thinking: false, aiId: 0, aiStart: 0,
    room: null, lobby: { rooms: [], online: 0 }, clock: null, clockAt: 0,
    ws: null, connected: false, retry: 0, wantRoom: null, shownResult: null,
    name: store.get('ct_name') || '', token: store.get('ct_token') || '',
  };
  if (!KIND[S.pickType] || !KIND[S.pickType].eng) S.pickType = 'xiangqi';
  const kind = () => KIND[S.type];
  const eng = () => KIND[S.type].eng;
  const colorName = (c) => (c === 'red' ? kind().first : kind().second);

  function newGame(type) {
    if (type === 'chess') return new C.Game();
    if (type === 'commander') return new CM.Game();
    return new X.Game(type === 'jieqi' ? { jieqi: true } : undefined);
  }
  function replayGame(type, moves, reveals, capReveals) {
    if (type === 'chess') return C.Game.replay(moves);
    if (type === 'commander') return CM.Game.replay(moves);
    return X.Game.replay(moves, type === 'jieqi' ? { jieqi: true } : undefined, reveals, capReveals);
  }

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
  const flipped = () => S.my === 'black';
  // Mọi loại bàn đều quy về lưới ô 100x100; tâm ô (c, r) = (50 + 100c, 50 + 100r)
  const px = (sq) => {
    const k = kind(); let r = (sq / k.cols) | 0, c = sq % k.cols;
    if (flipped()) { r = k.rows - 1 - r; c = k.cols - 1 - c; }
    return [50 + c * 100, 50 + r * 100];
  };
  function buildBoard() {
    const k = kind(), key = S.type === 'jieqi' ? 'xiangqi' : S.type;
    if (builtFor === key) return;
    builtFor = key;
    const W = k.cols * 100, H = k.rows * 100;
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    $('.board-col').style.setProperty('--ratio', (W / H).toFixed(4));
    $('.board-wrap').className = 'board-wrap b-' + key;
    let h = '';
    if (key === 'xiangqi') {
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
    } else if (key === 'chess') {
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) h += `<rect class="${(r + c) % 2 ? 'sq-d' : 'sq-l'}" x="${c * 100}" y="${r * 100}" width="100" height="100"/>`;
      h += '<g id="coords"></g>';
    } else if (key === 'commander') {
      // nền địa hình: biển / sông / đất; quân đứng trên giao điểm
      for (let r = 0; r < k.rows; r++) for (let c = 0; c < k.cols; c++) {
        const t = CM.terrain(r * k.cols + c);
        h += `<rect class="tr-${t}" data-sq="${r * k.cols + c}" x="${c * 100}" y="${r * 100}" width="100" height="100"/>`;
      }
      // sông chảy giữa hai hàng lưới RIVER_ROWS; ngầm (bridges) là chỗ quân nặng qua được
      const ry = 100 * CM.RIVER_ROWS[0] + 100;
      h += `<rect class="tr-band" x="250" y="${ry - 20}" width="${W - 250}" height="40"/>`;
      for (const br of CM.bridges || []) h += `<rect class="tr-bridge" x="${br.col * 100 + 28}" y="${ry - 24}" width="44" height="48" rx="6"/>`;
      h += '<g class="grid">';
      for (let r = 0; r < k.rows; r++) h += `<line x1="50" y1="${50 + r * 100}" x2="${W - 50}" y2="${50 + r * 100}"/>`;
      for (let c = 0; c < k.cols; c++) h += `<line x1="${50 + c * 100}" y1="50" x2="${50 + c * 100}" y2="${H - 50}"/>`;
      h += '</g>';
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
  function drawBoard() {
    buildBoard();
    const g = S.game, k = kind(), E = eng(), pieces = $('#pieces'), marks = $('#marks'), dots = $('#dots');
    pieces.textContent = ''; marks.textContent = ''; dots.textContent = '';
    if (!g) return;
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
        let cls = 'pc cm ' + (red ? 'red' : 'blue') + (cell.sq === S.sel ? ' sel' : '') + (cell.heroic && cell.heroic[0] ? ' hero' : '');
        const grp = drawDisc(pieces, x, y, cls, CM.TYPE_ABBR[top & 0xF0] || '?', true);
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
          let cls = 'pc ' + (first ? 'red' : 'black') + (sq === S.sel ? ' sel' : '') + (inChk ? ' check' : '');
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
  function canMove() {
    const g = S.game; if (!g || g.result) return false;
    if (S.mode === 'ai') return !S.thinking && g.turn() === S.my;
    return !!S.room && S.room.status === 'playing' && S.room.you === g.turn();
  }
  board.addEventListener('click', (e) => {
    const k = kind(), r = board.getBoundingClientRect();
    let c = Math.floor((e.clientX - r.left) / r.width * k.cols), row = Math.floor((e.clientY - r.top) / r.height * k.rows);
    if (c < 0 || c >= k.cols || row < 0 || row >= k.rows) return;
    if (flipped()) { c = k.cols - 1 - c; row = k.rows - 1 - row; }
    onSquare(row * k.cols + c);
  });
  function onSquare(sq) {
    if (!canMove()) return;
    const g = S.game, E = eng();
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
    if (opts.length === 1) return commit(from, to, opts[0].extra);
    dialog(S.type === 'chess' ? 'Phong cấp thành' : 'Chọn cách đi', '', opts.map((o) => ({ label: o.label, fn: () => { commit(from, to, o.extra); render(); } })).concat([{ label: 'Huỷ' }]));
  }
  function commit(from, to, extra) {
    if (S.mode === 'online') {
      if (S.type !== 'jieqi') playLocal(from, to, extra); // cờ úp: phải chờ server lật quân
      wsSend({ t: 'move', from, to, extra });
    } else {
      playLocal(from, to, extra);
      if (!S.game.result) aiTurn(); else showResult();
    }
  }
  function playLocal(from, to, extra) {
    const g = S.game, n = g.captured.length;
    const ok = S.type === 'jieqi'
      ? g.play(from, to, (g.b[from] & 16) ? S.secret[from] : 0, (g.b[to] & 16) ? S.secret[to] : 0)
      : g.play(from, to, extra || 0);
    if (ok) click(g.captured.length > n);
    return ok;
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
    worker.postMessage({ id: ++S.aiId, type: S.type, moves: g.moves, reveals: g.reveals, capReveals: g.capReveals, level: S.level });
  }
  function onAiMove(e) {
    const d = e.data, fresh = () => S.mode === 'ai' && d.id === S.aiId && S.game && d.n === S.game.moves.length;
    if (!fresh()) return; // kết quả cũ
    setTimeout(() => {
      if (!fresh()) return;
      S.thinking = false;
      if (d.from >= 0) playLocal(d.from, d.to, d.extra);
      render();
      if (S.game.result) showResult();
    }, Math.max(0, 450 - (Date.now() - S.aiStart)));
  }
  function startAi() {
    S.mode = 'ai'; S.type = S.pickType; S.room = null; S.clock = null; S.my = S.aiSide; S.game = newGame(S.type);
    S.secret = S.type === 'jieqi' ? X.dealJieqi((n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }) : null;
    S.sel = -1; S.targets = []; S.thinking = false; S.aiId++; S.shownResult = null;
    show('game'); render();
    if (S.my === 'black') aiTurn();
  }
  function undoAi() {
    const g = S.game;
    if (S.thinking || !g.moves.length || S.type === 'jieqi') return;
    const n = g.turn() === S.my ? 2 : 1;
    if (g.moves.length < n) return;
    S.game = replayGame(S.type, g.moves.slice(0, -n)); S.sel = -1; S.targets = []; S.shownResult = null; S.aiId++;
    render();
    if (S.game.turn() !== S.my) aiTurn();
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
      if (!S.room || S.room.id !== m.id) { S.shownResult = null; history.replaceState(null, '', '?room=' + m.id); }
      S.mode = 'online'; S.room = m; S.type = m.type; S.my = m.you || 'red';
      const same = prev && prev.moves.length === m.moves.length && m.moves.every((x, i) => x === prev.moves[i]);
      if (!same) {
        S.game = replayGame(m.type, m.moves, m.reveals, m.capReveals); S.sel = -1; S.targets = [];
        if (prev && m.moves.length === prev.moves.length + 1) click(S.game.captured.length > prev.captured.length);
      }
      S.clock = m.clock; S.clockAt = performance.now();
      if (m.status === 'playing') { S.shownResult = null; if (!same) $('#msgModal').hidden = true; }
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
  function renderLobby() {
    const ul = $('#rooms'); ul.textContent = '';
    $('#roomsEmpty').hidden = S.lobby.rooms.length > 0;
    for (const r of S.lobby.rooms) {
      const k = KIND[r.type] || KIND.xiangqi;
      const li = document.createElement('li'), info = document.createElement('div');
      info.className = 'info';
      const n = document.createElement('div'); n.className = 'rname'; n.textContent = r.name;
      const sub = document.createElement('div'); sub.className = 'rsub';
      sub.textContent = k.label + ' · ' + (r.red || '—') + ' vs ' + (r.black || '—') + ' · ' + (r.minutes ? r.minutes + ' phút' : 'không giới hạn');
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
  function renderPick() {
    const k = KIND[S.pickType];
    const [a, b] = $('#sideSeg').children; a.textContent = k.first + ' (đi trước)'; b.textContent = k.second;
    const rs = $('#roomSideSeg').children; rs[1].textContent = k.first; rs[2].textContent = k.second;
    $('#aiTitle').textContent = k.label + ' với máy';
    $('#createTitle').textContent = 'Tạo phòng ' + k.label.toLowerCase();
    $('#typeNote').textContent = {
      xiangqi: 'Cờ tướng truyền thống.',
      jieqi: 'Cờ úp: trừ Tướng, mọi quân bị úp và xáo ngẫu nhiên. Quân úp đi theo vị trí xuất phát, đi nước đầu thì lật. Sĩ, Tượng đã lật được đi khắp bàn.',
      chess: 'Cờ vua quốc tế: đủ nhập thành, bắt tốt qua đường, phong cấp.',
      commander: 'Cờ tư lệnh: bộ binh, xe tăng, pháo, không quân, hải quân… bắt Tư lệnh đối phương để thắng.',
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
    const g = S.game, chk = !g.result && g.inCheck() ? ' · Chiếu!' : '';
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
    return res.winner ? colorName(res.winner) + ' thắng — ' + why : 'Hoà — ' + why;
  }
  function btn(label, fn, primary, disabled) {
    const b = document.createElement('button');
    b.className = 'btn small' + (primary ? ' primary' : ''); b.textContent = label; b.disabled = !!disabled; b.onclick = fn;
    $('#actions').appendChild(b);
  }
  function renderActions() {
    $('#actions').textContent = '';
    if (S.mode === 'ai') {
      if (S.type !== 'jieqi') btn('Đi lại', undoAi, false, S.thinking || !S.game.moves.length);
      btn('Ván mới', startAi);
      btn('Về sảnh', () => goHome());
    } else {
      const r = S.room, seated = !!r.you;
      if (r.status === 'waiting') btn('Sao chép link mời', invite, true);
      if (r.status === 'playing' && seated) {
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
    const url = location.origin + '/?room=' + S.room.id;
    const fallback = () => dialog('Link mời', 'Sao chép link này và gửi cho bạn bè:', [{ label: 'Đóng', primary: true }], url);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => toast('Đã sao chép link mời.'), fallback);
    else fallback();
  }
  function renderMoves() {
    const ol = $('#moves'); ol.textContent = '';
    const g = S.game, ms = g.moves, g2 = newGame(S.type);
    ms.forEach((m, i) => {
      let txt;
      if (S.type === 'chess') { txt = C.notation(g2.pos, m); g2.play(C.mfrom(m), C.mto(m), C.mpromo(m)); }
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
    const cap = S.game.captured;
    for (const c of ['red', 'black']) { // quân mà bên c đã ăn = quân của bên kia
      const row = document.createElement('div'); row.className = 'caprow';
      const lab = document.createElement('span'); lab.className = 'muted'; lab.textContent = colorName(c) + ' ăn: ';
      row.appendChild(lab);
      const mine = cap.filter((p) => (c === 'red') === !!(p & 8));
      const out = document.createElement('span'); out.className = 'capglyph ' + (c === 'red' ? 'second' : 'first') + ' k-' + S.type;
      out.textContent = mine.length ? mine.map(glyph).join(S.type === 'commander' ? ' ' : '') : '—';
      row.appendChild(out); box.appendChild(row);
    }
  }
  function render() {
    if (!S.mode || !S.game) return;
    drawBoard(); renderBars(); renderActions(); renderMoves(); renderCaptured();
    $('#gameKind').textContent = kind().label;
    const lg = $('#legend'); lg.hidden = S.type !== 'commander';
    if (S.type === 'commander' && !lg.textContent) lg.textContent = CM.TYPES.map((t) => CM.TYPE_ABBR[t] + ' ' + CM.TYPE_NAMES_VI[t]).join(' · ') + '. Số +1, +2 trên quân: đang chở thêm quân. Nền vàng: quân anh hùng.';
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
    if (!KIND[b.dataset.v].eng) b.remove(); // loại cờ chưa tải được thì ẩn
    else b.classList.toggle('on', b.dataset.v === S.pickType);
  }
  seg('#typeSeg', (v) => { S.pickType = v; store.set('ct_type', v); renderPick(); });
  seg('#levelSeg', (v) => { S.level = v; });
  seg('#sideSeg', (v) => { S.aiSide = v; });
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
    wsSend({ t: 'create', type: S.pickType, name: $('#roomName').value, minutes: +getTime(), side: getRoomSide() });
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
