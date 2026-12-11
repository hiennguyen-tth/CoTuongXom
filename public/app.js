/* Giao diện: sảnh, bàn cờ, chơi với máy, chơi online. */
(function () {
  'use strict';
  const X = Xiangqi;
  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } },
  };
  const CH = { 1: '帥', 2: '仕', 3: '相', 4: '傌', 5: '俥', 6: '炮', 7: '兵', 9: '將', 10: '士', 11: '象', 12: '馬', 13: '車', 14: '砲', 15: '卒' };
  const REASON = {
    checkmate: 'chiếu bí', stalemate: 'hết nước đi', perpetual: 'chiếu mãi (phạm luật)', repetition: 'lặp thế cờ 3 lần',
    fifty: '60 nước không ăn quân', resign: 'xin thua', timeout: 'hết giờ', abandon: 'bỏ cuộc (mất kết nối)', agreed: 'hai bên đồng ý hoà',
  };
  const LEVEL_NAME = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };
  const other = (c) => (c === 'red' ? 'black' : 'red');
  const colorName = (c) => (c === 'red' ? 'Đỏ' : 'Đen');

  const S = {
    mode: null,            // 'ai' | 'online' | null (ở sảnh)
    game: null, my: 'red', sel: -1, targets: [],
    level: 'medium', aiSide: 'red', thinking: false, aiId: 0,
    room: null, lobby: { rooms: [], online: 0 }, clock: null, clockAt: 0,
    ws: null, connected: false, retry: 0, wantRoom: null, shownResult: null,
    name: store.get('ct_name') || '', token: store.get('ct_token') || '',
  };

  /* ---------- tiện ích giao diện ---------- */
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
  }
  function dialog(title, body, buttons, copyText) {
    $('#msgTitle').textContent = title; $('#msgBody').textContent = body;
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
  const flipped = () => S.my === 'black';
  const px = (sq) => { let r = (sq / 9) | 0, c = sq % 9; if (flipped()) { r = 9 - r; c = 8 - c; } return [50 + c * 100, 50 + r * 100]; };
  function buildBoard() {
    let h = '<g class="grid"><rect x="50" y="50" width="800" height="900"/>';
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
    h += '<g id="marks"></g><g id="pieces"></g>';
    board.innerHTML = h;
  }
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e); return e;
  }
  function drawBoard() {
    const g = S.game, pieces = $('#pieces'), marks = $('#marks');
    pieces.textContent = ''; marks.textContent = '';
    if (!g) return;
    if (g.moves.length) {
      const m = g.moves[g.moves.length - 1];
      for (const sq of [m >> 7, m & 127]) {
        const [x, y] = px(sq), a = 46, b = 22;
        el('path', { class: 'mark-last', d: `M${x - a} ${y - a + b}V${y - a}H${x - a + b}M${x + a - b} ${y - a}H${x + a}V${y - a + b}M${x + a} ${y + a - b}V${y + a}H${x + a - b}M${x - a + b} ${y + a}H${x - a}V${y + a - b}` }, marks);
      }
    }
    const chk = !g.result || g.result.reason === 'checkmate' ? g.inCheck() : false;
    for (let sq = 0; sq < 90; sq++) {
      const p = g.b[sq]; if (!p) continue;
      const [x, y] = px(sq), red = !(p & 8);
      let cls = 'pc ' + (red ? 'red' : 'black');
      if (sq === S.sel) cls += ' sel';
      if (chk && (p & 7) === X.K && (p & 8) === g.side) cls += ' check';
      const grp = el('g', { class: cls, transform: `translate(${x} ${y})` }, pieces);
      el('circle', { class: 'body', r: 43 }, grp);
      el('circle', { class: 'ring', r: 35 }, grp);
      el('text', { y: 2 }, grp).textContent = CH[p];
    }
    for (const t of S.targets) {
      const [x, y] = px(t);
      if (g.b[t]) el('circle', { class: 'mark-cap', cx: x, cy: y, r: 48 }, pieces);
      else el('circle', { class: 'mark-dot', cx: x, cy: y, r: 15 }, pieces);
    }
  }
  function canMove() {
    const g = S.game; if (!g || g.result) return false;
    if (S.mode === 'ai') return !S.thinking && g.turn() === S.my;
    return !!S.room && S.room.status === 'playing' && S.room.you === g.turn();
  }
  board.addEventListener('click', (e) => {
    const r = board.getBoundingClientRect();
    let c = Math.round(((e.clientX - r.left) / r.width * 900 - 50) / 100), row = Math.round(((e.clientY - r.top) / r.height * 1000 - 50) / 100);
    if (c < 0 || c > 8 || row < 0 || row > 9) return;
    if (flipped()) { c = 8 - c; row = 9 - row; }
    onSquare(row * 9 + c);
  });
  function onSquare(sq) {
    if (!canMove()) return;
    const g = S.game, p = g.b[sq];
    if (p && (p & 8) === g.side) {
      S.sel = sq; S.targets = g.legal().filter((m) => (m >> 7) === sq).map((m) => m & 127);
    } else if (S.sel >= 0 && S.targets.includes(sq)) {
      const from = S.sel; S.sel = -1; S.targets = [];
      playLocal(from, sq);
      if (S.mode === 'online') wsSend({ t: 'move', from, to: sq });
      else if (!g.result) aiTurn(); else showResult();
    } else { S.sel = -1; S.targets = []; }
    render();
  }
  function playLocal(from, to) {
    const cap = S.game.b[to];
    if (S.game.play(from, to)) click(cap);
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
    const id = ++S.aiId, started = Date.now();
    S.aiStart = started;
    worker.postMessage({ id, moves: S.game.moves, level: S.level });
  }
  function onAiMove(e) {
    const d = e.data;
    if (S.mode !== 'ai' || d.id !== S.aiId || d.n !== S.game.moves.length) return; // kết quả cũ
    const wait = Math.max(0, 450 - (Date.now() - S.aiStart));
    setTimeout(() => {
      if (S.mode !== 'ai' || d.id !== S.aiId || d.n !== S.game.moves.length) return;
      S.thinking = false;
      if (d.from >= 0) playLocal(d.from, d.to);
      render();
      if (S.game.result) showResult();
    }, wait);
  }
  function startAi() {
    S.mode = 'ai'; S.room = null; S.clock = null; S.my = S.aiSide; S.game = new X.Game();
    S.sel = -1; S.targets = []; S.thinking = false; S.aiId++; S.shownResult = null;
    show('game'); render();
    if (S.my === 'black') aiTurn();
  }
  function undoAi() {
    if (S.thinking || !S.game.moves.length) return;
    const n = S.game.turn() === S.my ? 2 : 1;
    if (S.game.moves.length < n) return;
    S.game = X.Game.replay(S.game.moves.slice(0, -n)); S.sel = -1; S.targets = []; S.shownResult = null; S.aiId++;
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
      const prevN = S.mode === 'online' && S.game ? S.game.moves.length : -1;
      const prevId = S.room && S.room.id;
      S.mode = 'online'; S.room = m; S.my = m.you || 'red';
      if (prevId !== m.id) { S.shownResult = null; history.replaceState(null, '', '?room=' + m.id); }
      const same = S.game && prevN === m.moves.length && m.moves.every((x, i) => x === S.game.moves[i]);
      if (!same) {
        const capSound = m.moves.length === prevN + 1;
        S.game = X.Game.replay(m.moves); S.sel = -1; S.targets = [];
        if (capSound) click(S.game.lastCapture);
      }
      S.clock = m.clock; S.clockAt = performance.now();
      if (m.status === 'playing') { S.shownResult = null; $('#msgModal').hidden = true; }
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
      const li = document.createElement('li'), info = document.createElement('div');
      info.className = 'info';
      const n = document.createElement('div'); n.className = 'rname'; n.textContent = r.name;
      const sub = document.createElement('div'); sub.className = 'rsub';
      sub.textContent = (r.red || '—') + ' (Đỏ) vs ' + (r.black || '—') + ' (Đen) · ' + (r.minutes ? r.minutes + ' phút' : 'không giới hạn');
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
  function fmt(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function renderBars() {
    const g = S.game, top = other(S.my), bars = [[$('#pTop'), top], [$('#pBot'), S.my]];
    for (const [bar, c] of bars) {
      let name, off = false;
      if (S.mode === 'ai') name = c === S.my ? (S.name || 'Bạn') : 'Máy (' + LEVEL_NAME[S.level] + ')';
      else { const st = S.room.seats[c]; name = st ? st.name + (st.online ? '' : ' (mất kết nối)') : 'Đang chờ đối thủ…'; off = !st || !st.online; }
      bar.className = 'pbar ' + c + (g && !g.result && g.turn() === c && (S.mode === 'ai' || S.room.status === 'playing') ? ' turn' : '') + (off ? ' off' : '');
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
    const g = S.game;
    if (S.mode === 'online') {
      const r = S.room;
      if (r.status === 'waiting') return 'Đang chờ đối thủ vào phòng…';
      if (r.status === 'over') return resultText(r.result);
      if (!r.you) return 'Bạn đang xem · lượt ' + colorName(g.turn());
      return (g.turn() === r.you ? 'Tới lượt bạn' : 'Đối thủ đang nghĩ…') + (g.inCheck() ? ' · Chiếu tướng!' : '');
    }
    if (g.result) return resultText(g.result);
    return (S.thinking ? 'Máy đang nghĩ…' : 'Tới lượt bạn') + (g.inCheck() ? ' · Chiếu tướng!' : '');
  }
  function resultText(res) {
    if (!res) return '';
    if (!res.winner) return 'Hoà — ' + REASON[res.reason];
    return colorName(res.winner) + ' thắng — ' + REASON[res.reason];
  }
  function btn(label, fn, primary, disabled) {
    const b = document.createElement('button');
    b.className = 'btn small' + (primary ? ' primary' : ''); b.textContent = label; b.disabled = !!disabled; b.onclick = fn;
    $('#actions').appendChild(b);
  }
  function renderActions() {
    $('#actions').textContent = '';
    if (S.mode === 'ai') {
      btn('Đi lại', undoAi, false, S.thinking || !S.game.moves.length);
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
    const b = X.fromFen(X.START), ms = S.game.moves;
    ms.forEach((m, i) => {
      if (i % 2 === 0) { const n = document.createElement('li'); n.className = 'n'; n.textContent = (i / 2 + 1) + '.'; ol.appendChild(n); }
      const li = document.createElement('li'); li.textContent = X.notation(b, m);
      if (i === ms.length - 1) li.className = 'last';
      ol.appendChild(li); X.make(b, m);
    });
    ol.scrollTop = ol.scrollHeight;
  }
  function render() {
    if (!S.mode || !S.game) return;
    drawBoard(); renderBars(); renderActions(); renderMoves();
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
  buildBoard();
  seg('#levelSeg', (v) => { S.level = v; });
  seg('#sideSeg', (v) => { S.aiSide = v; });
  const getTime = seg('#timeSeg'), getRoomSide = seg('#roomSideSeg');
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
    wsSend({ t: 'create', name: $('#roomName').value, minutes: +getTime(), side: getRoomSide() });
  });
  $('#quick').onclick = () => {
    const r = S.connected && S.lobby.rooms.find((x) => x.status === 'waiting');
    if (r) return wsSend({ t: 'join', roomId: r.id });
    toast(S.connected ? 'Chưa có ai đang chờ — bạn đấu với máy trước nhé. Muốn chờ người thật thì bấm "Tạo phòng".' : 'Chưa kết nối được máy chủ — bạn đấu với máy trước nhé.');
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
