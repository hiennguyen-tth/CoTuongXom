/* Luật cờ vây (Go / weiqi / baduk) + máy chơi yếu. Dùng chung cho trình duyệt, Web Worker và server Node.
 *
 * QUY ƯỚC
 *  - Điểm (giao điểm) = hàng*size + cột, hàng 0 ở trên cùng. Bàn 19×19 mặc định, hỗ trợ 9×9, 13×13
 *    (thực tế nhận mọi cỡ 2..25 — 25 là số chữ cái A..Z bỏ I).
 *  - Màu: Go.BLACK = 1 (Đen, đi trước), Go.WHITE = 2 (Trắng), 0 = trống.
 *    Tên bên theo quy ước của site: 'red' = Đen (bên đi trước), 'black' = Trắng.
 *    Riêng captures / score dùng tên màu cờ vây thật: {black: Đen, white: Trắng}.
 *  - Nước đi là số nguyên không âm: 0..size*size-1 là đặt quân, size*size là "bỏ lượt" (pass).
 *    Không có hằng Go.PASS = -1; dùng game.PASS hoặc Go.passMove(size).
 *
 * LUẬT (theo đặc tả của chủ dự án; chỗ đặc tả không nói thì theo luật đã công bố, nguồn ghi bên dưới)
 *  1. Một lượt = đặt một quân vào giao điểm trống, hoặc bỏ lượt. Quân không bao giờ di chuyển.
 *  2. Nhóm = các quân cùng màu nối nhau theo chiều ngang/dọc (không tính chéo). Khí = giao điểm trống kề nhóm.
 *  3. Sau khi đặt: bỏ trước MỌI nhóm đối phương hết khí (có thể nhiều nhóm cùng lúc), SAU ĐÓ mới xét nhóm
 *     của quân vừa đặt; nếu nhóm đó hết khí thì là tự sát => nước KHÔNG hợp lệ (config.suicide luôn false).
 *     Nguồn: luật Nhật 1989, Trung Quốc, AGA đều cấm tự sát — https://en.wikipedia.org/wiki/Rules_of_Go
 *     (mục "Suicide"); luật Trung Quốc mục 5/19 — https://www.cs.cmu.edu/~wjh/go/rules/Chinese.html
 *  4. Cướp (ko), config.ko:
 *     - 'simple'      : không được tạo lại thế bàn cờ ngay trước nước đi vừa rồi của đối phương
 *                       ("may not recreate the board position following one's previous move").
 *     - 'positional'  : (positional superko) thế bàn cờ sau nước đi không được trùng BẤT KỲ thế bàn cờ nào
 *                       đã có trong ván (kể cả bàn trống ban đầu).
 *     - 'situational' : (situational superko, MẶC ĐỊNH) cặp (thế bàn cờ, bên sẽ đi tiếp) không được trùng cặp nào
 *                       đã có. Các thế sau một nước bỏ lượt cũng được ghi vào lịch sử (đó cũng là một "thế"
 *                       với bên đi tiếp khác), nhưng bản thân nước bỏ lượt LUÔN hợp lệ.
 *     Nguồn: https://en.wikipedia.org/wiki/Rules_of_Go (mục "Ko" và "Superko": positional superko xét thế bàn
 *     cờ; situational superko "includes knowledge of whose turn it is"; luật siêu cướp không bao giờ cấm bỏ lượt);
 *     Sensei's Library https://senseis.xmp.net/?Superko , https://senseis.xmp.net/?SituationalSuperko ;
 *     luật Trung Quốc mục 6 cấm lặp lại thế bàn cờ: https://www.cs.cmu.edu/~wjh/go/rules/Chinese.html
 *     Thế bàn cờ được so bằng mã Zobrist 53 bit (xác suất trùng mã ~ 1e-11 cho một ván dài; chấp nhận được).
 *  5. Hai lần bỏ lượt liên tiếp => phase 'SCORING'. Trong SCORING hai bên đánh dấu nhóm chết (toggleDead bật/tắt
 *     cả nhóm chứa điểm). Không đồng ý thì resume(): quay lại 'PLAYING', xoá đánh dấu, đếm bỏ lượt về 0;
 *     lượt đi tiếp theo thứ tự luân phiên (Đen/Trắng xen kẽ theo số nước đã đi). Luật Nhật 1989 điều 9 cho bên kia
 *     đi trước khi tiếp tục — ở đây resume() không có tham số người yêu cầu nên giữ thứ tự luân phiên.
 *     Nguồn: https://www.cs.cmu.edu/~wjh/go/rules/Japanese.html (điều 9).
 *     Xin thua bất cứ lúc nào (PLAYING hoặc SCORING) => 'RESIGNED'.
 *  6. Tính điểm, config.scoring ('chinese' mặc định | 'japanese'); komi mặc định 7.5 (Trung Quốc) / 6.5 (Nhật),
 *     cộng cho Trắng. Nguồn komi: https://en.wikipedia.org/wiki/Komi_(Go)
 *     - Lãnh thổ = một vùng giao điểm trống liên thông (sau khi nhấc các quân bị đánh dấu chết — các quân này tính
 *       là tù binh của đối phương) mà CHỈ giáp quân sống của một màu. Vùng giáp cả hai màu (hoặc không giáp màu
 *       nào) là dame (trung lập). Không bao giờ chia điểm trống cho một bên chỉ vì nằm "giữa" quân.
 *     - Trung Quốc (đếm diện tích): quân sống trên bàn + lãnh thổ. Khí chung trong seki là dame, quân seki
 *       vẫn tính là quân sống, mắt của nhóm seki là lãnh thổ của chủ (tự suy ra từ định nghĩa trên).
 *       (Luật 1988 chia đôi điểm dame; ở đây theo đặc tả: dame không tính cho ai.)
 *     - Nhật (đếm lãnh thổ): lãnh thổ + tù binh (quân bắt trong ván + quân bị đánh dấu chết lúc cuối).
 *       Điều 8 luật Nhật 1989: "giao điểm trống chỉ bị bao bởi quân sống của một bên là mắt"; quân sống mà có
 *       dame là quân ở seki; mắt của quân seki KHÔNG phải lãnh thổ (lời bình: lãnh thổ phải được bao bởi các nhóm
 *       sống hoàn toàn độc lập). https://www.cs.cmu.edu/~wjh/go/rules/Japanese.html (điều 7, 8, 10).
 *
 *  CÁCH NHẬN BIẾT SEKI (heuristic, dùng cho score().seki và cho luật Nhật):
 *     Trên bàn cờ đã nhấc quân chết, xét mỗi vùng dame R (vùng trống giáp cả hai màu). R là "vùng khí chung seki"
 *     khi KHÔNG bên nào lấp được bất kỳ điểm nào của R một cách an toàn: với mọi điểm p ∈ R và mỗi màu c,
 *     đặt c vào p hoặc là tự sát, hoặc không bắt được quân nào VÀ nhóm chứa p chỉ còn đúng 1 khí (tự vào thế
 *     atari). Nếu có một nước lấp R mà bắt được quân, hoặc để lại >= 2 khí, thì R chỉ là dame thường (ví dụ dame
 *     chưa lấp giữa hai bức tường sống — nước lấp nối vào tường nên còn nhiều khí). Đây đúng là tính chất của seki
 *     trong lời bình điều 7–8: hai bên cùng sống nhưng "không độc lập", ai lấp khí chung trước thì bị bắt.
 *     Nhóm seki = mọi chuỗi quân sống kề một vùng khí chung seki (+ các chuỗi cùng màu kề mắt của chúng, một mức).
 *     Mắt seki = vùng trống một màu có ÍT NHẤT MỘT chuỗi biên là nhóm seki. Luật Nhật bỏ mắt seki khỏi lãnh thổ;
 *     luật Trung Quốc vẫn tính.
 *     Giới hạn: không phát hiện seki "có quân chết bên trong" kiểu phức tạp (vd. seki có hai mắt giả, seki chứa quân
 *     đối phương chưa đánh dấu chết…), cũng không lan truyền tình trạng seki quá một mức qua các mắt.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Go = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EMPTY = 0, BLACK = 1, WHITE = 2;
  const LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
  const PHASES = ['PLAYING', 'SCORING', 'FINISHED', 'RESIGNED'];
  const sideName = (c) => (c === BLACK ? 'red' : 'black');
  const colName = (c) => (c === BLACK ? 'black' : 'white');

  /* ---------------- Bộ đệm theo cỡ bàn: láng giềng, Zobrist, mảng đánh dấu ---------------- */
  // PRNG cố định để mã Zobrist giống nhau ở mọi môi trường.
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
  }
  const CTX = {};
  function ctxOf(size) {
    if (CTX[size]) return CTX[size];
    const N = size * size, nb = new Int16Array(N * 4).fill(-1), dg = new Int16Array(N * 4).fill(-1);
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      const p = r * size + c;
      if (r > 0) nb[p * 4] = p - size;
      if (r < size - 1) nb[p * 4 + 1] = p + size;
      if (c > 0) nb[p * 4 + 2] = p - 1;
      if (c < size - 1) nb[p * 4 + 3] = p + 1;
      if (r > 0 && c > 0) dg[p * 4] = p - size - 1;
      if (r > 0 && c < size - 1) dg[p * 4 + 1] = p - size + 1;
      if (r < size - 1 && c > 0) dg[p * 4 + 2] = p + size - 1;
      if (r < size - 1 && c < size - 1) dg[p * 4 + 3] = p + size + 1;
    }
    const rnd = mulberry32(0x60D0 + size);
    const Z1 = new Uint32Array(3 * N), Z2 = new Uint32Array(3 * N);
    for (let i = N; i < 3 * N; i++) { Z1[i] = rnd(); Z2[i] = rnd(); }
    const ctx = { size, N, nb, dg, Z1, Z2, S1: rnd(), S2: rnd(), mark: new Int32Array(N), lmark: new Int32Array(N), stamp: 0 };
    CTX[size] = ctx;
    return ctx;
  }
  // Ghép hai nửa 32 bit thành một số nguyên 53 bit (an toàn với Number).
  const key53 = (h1, h2) => (h1 & 0x1fffff) * 4294967296 + (h2 >>> 0);
  function boardHash(ctx, b) {
    let h1 = 0, h2 = 0;
    for (let p = 0; p < ctx.N; p++) if (b[p]) { h1 ^= ctx.Z1[b[p] * ctx.N + p]; h2 ^= ctx.Z2[b[p] * ctx.N + p]; }
    return [h1 >>> 0, h2 >>> 0];
  }

  /* ---------------- Chuỗi quân, khí ---------------- */
  // Loang chuỗi chứa p (p phải có quân). Ghi các quân vào `stones`, trả về số khí.
  function chain(ctx, b, p, stones, libsOut) {
    const col = b[p], nb = ctx.nb, mark = ctx.mark, lm = ctx.lmark, st = ++ctx.stamp;
    stones.length = 0; stones.push(p); mark[p] = st;
    if (libsOut) libsOut.length = 0;
    let libs = 0;
    for (let i = 0; i < stones.length; i++) {
      const q = stones[i];
      for (let k = 0; k < 4; k++) {
        const n = nb[q * 4 + k];
        if (n < 0) continue;
        const v = b[n];
        if (v === col) { if (mark[n] !== st) { mark[n] = st; stones.push(n); } }
        else if (v === EMPTY && lm[n] !== st) { lm[n] = st; libs++; if (libsOut) libsOut.push(n); }
      }
    }
    return libs;
  }
  // Phân tích toàn bàn: mã chuỗi của từng điểm, số khí, danh sách quân và mã Zobrist của từng chuỗi.
  function analyze(ctx, b) {
    const N = ctx.N, cid = new Int32Array(N).fill(-1), libs = [], stones = [], color = [], x1 = [], x2 = [];
    const tmp = [];
    for (let p = 0; p < N; p++) {
      if (!b[p] || cid[p] >= 0) continue;
      const id = stones.length, l = chain(ctx, b, p, tmp), list = tmp.slice();
      let h1 = 0, h2 = 0;
      const off = b[p] * N;
      for (const s of list) { cid[s] = id; h1 ^= ctx.Z1[off + s]; h2 ^= ctx.Z2[off + s]; }
      stones.push(list); libs.push(l); color.push(b[p]); x1.push(h1 >>> 0); x2.push(h2 >>> 0);
    }
    return { cid, libs, stones, color, x1, x2 };
  }
  // Thử đặt màu c vào p (dựa trên phân tích A). Trả về null nếu không đặt được (có quân / tự sát),
  // ngược lại trả về mảng mã các chuỗi đối phương bị bắt (có thể rỗng).
  function tryAt(ctx, A, b, p, c) {
    if (b[p] !== EMPTY) return null;
    const nb = ctx.nb, opp = 3 - c;
    let caps = null, ok = false;
    for (let k = 0; k < 4; k++) {
      const n = nb[p * 4 + k];
      if (n < 0) continue;
      const v = b[n];
      if (v === EMPTY) { ok = true; continue; }
      const id = A.cid[n];
      if (v === opp) { if (A.libs[id] === 1) { if (!caps) caps = []; if (caps.indexOf(id) < 0) caps.push(id); } }
      else if (A.libs[id] > 1) ok = true;
    }
    if (caps) return caps;
    return ok ? [] : null;
  }
  // Đặt quân trực tiếp trên mảng b (không dùng phân tích; cho máy và mô phỏng). Trả về -1 nếu tự sát
  // (b không đổi), ngược lại trả về số quân bắt được; các điểm bị bắt được đẩy vào capOut.
  const _tmpA = [], _tmpB = [];
  function placeRaw(ctx, b, p, c, capOut) {
    const nb = ctx.nb, opp = 3 - c;
    b[p] = c;
    let n0 = capOut.length;
    for (let k = 0; k < 4; k++) {
      const n = nb[p * 4 + k];
      if (n < 0 || b[n] !== opp) continue;
      if (chain(ctx, b, n, _tmpA) === 0) for (const s of _tmpA) { b[s] = EMPTY; capOut.push(s); }
    }
    const got = capOut.length - n0;
    if (got === 0 && chain(ctx, b, p, _tmpB) === 0) { b[p] = EMPTY; return -1; }
    return got;
  }

  /* ---------------- Ván cờ ---------------- */
  class Game {
    constructor(config) {
      config = config || {};
      let size = Number(config.size);
      if (!Number.isInteger(size) || size < 2 || size > 25) size = 19;
      const scoring = config.scoring === 'japanese' ? 'japanese' : 'chinese';
      const ko = ['simple', 'positional', 'situational'].indexOf(config.ko) >= 0 ? config.ko : 'situational';
      let komi = Number(config.komi);
      if (config.komi === undefined || config.komi === null || !Number.isFinite(komi)) komi = scoring === 'japanese' ? 6.5 : 7.5;
      this.config = { size, komi, scoring, ko, suicide: false };
      this.size = size;
      this.N = size * size;
      this.PASS = size * size;
      this._ctx = ctxOf(size);
      this.board = new Uint8Array(this.N);
      this.moves = [];
      this.captures = { black: 0, white: 0 };
      this.phase = 'PLAYING';
      this.result = null;
      this.dead = new Set();
      this.passes = 0;
      this._h1 = 0; this._h2 = 0;
      // Lịch sử thế cờ: _bk[i] = mã bàn cờ sau i nước (i=0: bàn trống); _sk[i] = mã (bàn cờ, bên đi tiếp).
      this._bk = [key53(0, 0)];
      this._sk = [this._sitKey(0, 0, BLACK)];
      this._rebuildSets();
      this._undo = []; this._redo = [];
      this._A = null; // phân tích chuỗi đệm cho thế hiện tại
    }
    get side() { return this.moves.length % 2 === 0 ? BLACK : WHITE; }
    turn() { return sideName(this.side); }
    _sitKey(h1, h2, toMove) {
      return toMove === WHITE ? key53(h1 ^ this._ctx.S1, h2 ^ this._ctx.S2) : key53(h1, h2);
    }
    _rebuildSets() { this._pos = new Set(this._bk); this._sit = new Set(this._sk); }
    _analysis() { if (!this._A) this._A = analyze(this._ctx, this.board); return this._A; }
    // Kiểm tra nước đi; trả về null nếu sai, ngược lại {pass} hoặc {p, caps, h1, h2}.
    _check(m) {
      if (this.phase !== 'PLAYING') return null;
      if (!Number.isInteger(m) || m < 0 || m > this.N) return null;
      if (m === this.N) return { pass: true };
      return this._checkPoint(this._analysis(), m, this.side);
    }
    _checkPoint(A, p, c) {
      const ctx = this._ctx, caps = tryAt(ctx, A, this.board, p, c);
      if (!caps) return null;
      let h1 = this._h1 ^ ctx.Z1[c * this.N + p], h2 = this._h2 ^ ctx.Z2[c * this.N + p];
      for (const id of caps) { h1 ^= A.x1[id]; h2 ^= A.x2[id]; }
      h1 >>>= 0; h2 >>>= 0;
      const ko = this.config.ko, len = this._bk.length;
      if (ko === 'simple') { if (len >= 2 && key53(h1, h2) === this._bk[len - 2]) return null; }
      else if (ko === 'positional') { if (this._pos.has(key53(h1, h2))) return null; }
      else if (this._sit.has(this._sitKey(h1, h2, 3 - c))) return null;
      return { p, caps, h1, h2 };
    }
    legal() {
      if (this.phase !== 'PLAYING') return [];
      const A = this._analysis(), out = [], c = this.side;
      for (let p = 0; p < this.N; p++) if (this.board[p] === EMPTY && this._checkPoint(A, p, c)) out.push(p);
      out.push(this.N);
      return out;
    }
    isLegal(m) { return !!this._check(m); }
    play(m) {
      const info = this._check(m);
      if (!info) return false;
      this._save();
      const c = this.side;
      if (info.pass) {
        this.passes++;
      } else {
        const A = this._analysis();
        this.board[info.p] = c;
        let n = 0;
        for (const id of info.caps) for (const s of A.stones[id]) { this.board[s] = EMPTY; n++; }
        this.captures[colName(c)] += n;
        this._h1 = info.h1; this._h2 = info.h2;
        this.passes = 0;
        this._A = null;
      }
      this.moves.push(m);
      this._bk.push(key53(this._h1, this._h2));
      this._sk.push(this._sitKey(this._h1, this._h2, 3 - c));
      this._pos.add(this._bk[this._bk.length - 1]);
      this._sit.add(this._sk[this._sk.length - 1]);
      if (this.passes >= 2) { this.phase = 'SCORING'; this.dead = new Set(); }
      return true;
    }
    pass() { return this.play(this.N); }
    toggleDead(sq) {
      if (this.phase !== 'SCORING' || !Number.isInteger(sq) || sq < 0 || sq >= this.N || !this.board[sq]) return false;
      this._save();
      const stones = [];
      chain(this._ctx, this.board, sq, stones);
      const kill = !this.dead.has(sq), dead = new Set(this.dead);
      for (const s of stones) { if (kill) dead.add(s); else dead.delete(s); }
      this.dead = dead;
      return true;
    }
    isDead(sq) { return this.dead.has(sq); }
    resume() {
      if (this.phase !== 'SCORING') return false;
      this._save();
      this.phase = 'PLAYING';
      this.dead = new Set();
      this.passes = 0;
      return true;
    }
    score() { return scoreOf(this); }
    finish() {
      if (this.phase !== 'SCORING') return false;
      this._save();
      const s = this.score();
      this.phase = 'FINISHED';
      this.result = { winner: s.winner, reason: 'score', score: { black: s.black, white: s.white, diff: s.diff, detail: s.detail } };
      return true;
    }
    resign(color) {
      if (this.phase !== 'PLAYING' && this.phase !== 'SCORING') return false;
      if (color !== 'red' && color !== 'black') return false;
      this._save();
      this.phase = 'RESIGNED';
      this.result = { winner: color === 'red' ? 'black' : 'red', reason: 'resign' };
      return true;
    }
    getGameStatus() { return this.phase; }
    getWinner() { return this.result ? this.result.winner : null; }
    /* ----- Hoàn tác / làm lại: chụp toàn bộ trạng thái trước mỗi hành động ----- */
    _snap() {
      return {
        board: this.board.slice(), moves: this.moves.slice(), captures: { black: this.captures.black, white: this.captures.white },
        phase: this.phase, result: this.result ? JSON.parse(JSON.stringify(this.result)) : null, dead: new Set(this.dead),
        passes: this.passes, h1: this._h1, h2: this._h2, bk: this._bk.slice(), sk: this._sk.slice(),
      };
    }
    _load(s) {
      this.board = s.board.slice(); this.moves = s.moves.slice(); this.captures = { black: s.captures.black, white: s.captures.white };
      this.phase = s.phase; this.result = s.result ? JSON.parse(JSON.stringify(s.result)) : null; this.dead = new Set(s.dead);
      this.passes = s.passes; this._h1 = s.h1; this._h2 = s.h2; this._bk = s.bk.slice(); this._sk = s.sk.slice();
      this._rebuildSets(); this._A = null;
    }
    _save() { this._undo.push(this._snap()); this._redo.length = 0; }
    canUndo() { return this._undo.length > 0; }
    canRedo() { return this._redo.length > 0; }
    undo() { if (!this._undo.length) return false; this._redo.push(this._snap()); this._load(this._undo.pop()); return true; }
    redo() { if (!this._redo.length) return false; this._undo.push(this._snap()); this._load(this._redo.pop()); return true; }
    // Dựng lại ván từ danh sách nước (dừng ở nước sai đầu tiên). Nếu gặp hai lần bỏ lượt mà vẫn còn nước
    // phía sau (ván đã được resume), tự gọi resume() rồi đi tiếp.
    static replay(moves, config) {
      const g = new Game(config);
      for (const m of moves || []) {
        if (g.phase === 'SCORING') g.resume();
        if (!g.play(m)) break;
      }
      return g;
    }
  }

  /* ---------------- Tính điểm ---------------- */
  function scoreOf(g) {
    const ctx = g._ctx, N = g.N, nb = ctx.nb, b = g.board.slice();
    const deadCount = { black: 0, white: 0 };
    for (const s of g.dead) if (b[s]) { deadCount[colName(b[s])]++; b[s] = EMPTY; }
    const A = analyze(ctx, b);
    // Vùng trống
    const rid = new Int32Array(N).fill(-1), regions = [];
    for (let p = 0; p < N; p++) {
      if (b[p] !== EMPTY || rid[p] >= 0) continue;
      const id = regions.length, pts = [p], border = new Set();
      let mask = 0;
      rid[p] = id;
      for (let i = 0; i < pts.length; i++) {
        const q = pts[i];
        for (let k = 0; k < 4; k++) {
          const n = nb[q * 4 + k];
          if (n < 0) continue;
          if (b[n] === EMPTY) { if (rid[n] < 0) { rid[n] = id; pts.push(n); } }
          else { mask |= b[n]; border.add(A.cid[n]); }
        }
      }
      regions.push({ pts, mask, border: [...border], sekiShared: false, sekiEye: false });
    }
    // Seki: vùng dame mà không bên nào lấp an toàn được
    const sekiChain = new Uint8Array(A.stones.length), tmp = [];
    for (const R of regions) {
      if (R.mask !== 3) continue;
      let seki = true;
      for (const p of R.pts) {
        for (let c = BLACK; c <= WHITE && seki; c++) {
          const caps = tryAt(ctx, A, b, p, c);
          if (!caps) continue; // tự sát: không lấp được
          if (caps.length) { seki = false; break; }
          b[p] = c;
          const libs = chain(ctx, b, p, tmp);
          b[p] = EMPTY;
          if (libs >= 2) seki = false;
        }
        if (!seki) break;
      }
      if (seki) { R.sekiShared = true; for (const id of R.border) sekiChain[id] = 1; }
    }
    // Mắt seki: vùng một màu có ít nhất một chuỗi biên ở seki; chuỗi cùng màu kề mắt đó cũng là seki (một mức).
    const extra = [];
    for (const R of regions) {
      if (R.mask !== BLACK && R.mask !== WHITE) continue;
      if (R.border.some((id) => sekiChain[id] === 1)) { R.sekiEye = true; for (const id of R.border) extra.push(id); }
    }
    for (const id of extra) sekiChain[id] = 1;
    const jp = g.config.scoring === 'japanese';
    const terr = { black: [], white: [] }, dame = [], sekiEyes = [];
    for (const R of regions) {
      if (R.mask === BLACK || R.mask === WHITE) {
        if (R.sekiEye) sekiEyes.push(...R.pts);
        if (!(jp && R.sekiEye)) terr[colName(R.mask)].push(...R.pts);
      } else dame.push(...R.pts);
    }
    const seki = [];
    for (let id = 0; id < A.stones.length; id++) if (sekiChain[id]) seki.push(...A.stones[id]);
    const stones = { black: 0, white: 0 };
    for (let p = 0; p < N; p++) if (b[p]) stones[colName(b[p])]++;
    const prisoners = { black: g.captures.black + deadCount.white, white: g.captures.white + deadCount.black };
    const komi = g.config.komi;
    let black, white;
    if (jp) { black = terr.black.length + prisoners.black; white = terr.white.length + prisoners.white + komi; }
    else { black = stones.black + terr.black.length; white = stones.white + terr.white.length + komi; }
    const diff = black - white, num = (a) => a.sort((x, y) => x - y);
    return {
      black, white, diff, winner: diff > 0 ? 'red' : diff < 0 ? 'black' : null,
      territory: { black: num(terr.black), white: num(terr.white) }, dame: num(dame), seki: num(seki), sekiEyes: num(sekiEyes),
      detail: {
        scoring: g.config.scoring, komi, stones, territory: { black: terr.black.length, white: terr.white.length },
        prisoners, dead: deadCount, captures: { black: g.captures.black, white: g.captures.white },
      },
    };
  }

  /* ---------------- Tiện ích ---------------- */
  function keyOf(game) {
    return game.size + ':' + Array.prototype.join.call(game.board, '') + ':' + (game.side === BLACK ? 'b' : 'w');
  }
  function notation(game, m) {
    const size = game && game.size ? game.size : 19;
    if (m === size * size) return 'pass';
    if (!Number.isInteger(m) || m < 0 || m > size * size) return '?';
    return LETTERS[m % size] + (size - Math.floor(m / size));
  }
  function group(game, sq) {
    if (!Number.isInteger(sq) || sq < 0 || sq >= game.N || !game.board[sq]) return null;
    const stones = [], libs = [];
    chain(game._ctx, game.board, sq, stones, libs);
    return { color: game.board[sq], stones: stones.slice().sort((a, b) => a - b), liberties: libs.slice().sort((a, b) => a - b) };
  }
  const passMove = (size) => size * size;

  /* ---------------- Máy (yếu): heuristic + mô phỏng Monte-Carlo nhẹ ---------------- */
  // "Mắt thật" của màu c tại p: mọi láng giềng là quân c, góc chéo của đối phương ít (0 nếu ở biên, <=1 nếu ở giữa).
  function isEye(ctx, b, p, c) {
    if (b[p] !== EMPTY) return false;
    const nb = ctx.nb, dg = ctx.dg;
    for (let k = 0; k < 4; k++) { const n = nb[p * 4 + k]; if (n >= 0 && b[n] !== c) return false; }
    let bad = 0, off = 0;
    for (let k = 0; k < 4; k++) { const n = dg[p * 4 + k]; if (n < 0) off++; else if (b[n] === 3 - c) bad++; }
    return off ? bad === 0 : bad <= 1;
  }
  // Ván mô phỏng ngẫu nhiên (không lấp mắt mình, có cướp đơn giản). Trả về điểm Đen - điểm Trắng (diện tích).
  function playout(ctx, b, toMove, maxMoves) {
    const N = ctx.N, nb = ctx.nb, empties = [], caps = [];
    for (let p = 0; p < N; p++) if (!b[p]) empties.push(p);
    let passes = 0, ko = -1;
    for (let t = 0; t < maxMoves && passes < 2; t++) {
      let n = empties.length, played = false;
      while (n > 0) {
        const i = (Math.random() * n) | 0, p = empties[i];
        empties[i] = empties[n - 1]; empties[n - 1] = p; n--;
        if (p === ko || isEye(ctx, b, p, toMove)) continue;
        caps.length = 0;
        const got = placeRaw(ctx, b, p, toMove, caps);
        if (got < 0) continue;
        empties[n] = empties[empties.length - 1]; empties.pop();
        for (const s of caps) empties.push(s);
        ko = -1;
        if (got === 1) {
          let lib = 0, fr = 0;
          for (let k = 0; k < 4; k++) { const q = nb[p * 4 + k]; if (q < 0) continue; if (b[q] === EMPTY) lib++; else if (b[q] === toMove) fr++; }
          if (lib === 1 && fr === 0) ko = caps[0];
        }
        played = true;
        break;
      }
      passes = played ? 0 : passes + 1;
      toMove = 3 - toMove;
    }
    let s = 0;
    for (let p = 0; p < N; p++) {
      const v = b[p];
      if (v) { s += v === BLACK ? 1 : -1; continue; }
      let m = 0;
      for (let k = 0; k < 4; k++) { const q = nb[p * 4 + k]; if (q >= 0) m |= b[q]; }
      if (m === BLACK) s++; else if (m === WHITE) s--;
    }
    return s;
  }

  // opt: {timeMs, level: 'easy'|'medium'|'hard'}. Không sửa `game`. Trả về {move, depth, nodes} hoặc null.
  function search(game, opt) {
    opt = opt || {};
    if (!game || game.phase !== 'PLAYING') return null;
    const t0 = Date.now(), timeMs = opt.timeMs > 0 ? opt.timeMs : 1000, deadline = t0 + timeMs * 0.85;
    const level = ['easy', 'medium', 'hard'].indexOf(opt.level) >= 0 ? opt.level : 'medium';
    const ctx = ctxOf(game.size), size = game.size, N = size * size, PASS = N, nb = ctx.nb;
    const me = game.side, opp = 3 - me, b = game.board.slice();
    const legal = game.legal().filter((m) => m !== PASS);
    const A = analyze(ctx, b);
    // Vùng trống: kích thước + màu giáp
    const rid = new Int32Array(N).fill(-1), rsize = [], rmask = [];
    for (let p = 0; p < N; p++) {
      if (b[p] || rid[p] >= 0) continue;
      const id = rsize.length, st = [p];
      let mask = 0;
      rid[p] = id;
      for (let i = 0; i < st.length; i++) for (let k = 0; k < 4; k++) {
        const n = nb[st[i] * 4 + k];
        if (n < 0) continue;
        if (!b[n]) { if (rid[n] < 0) { rid[n] = id; st.push(n); } } else mask |= b[n];
      }
      rsize.push(st.length); rmask.push(mask);
    }
    let stonesOn = 0;
    for (let p = 0; p < N; p++) if (b[p]) stonesOn++;
    const lastMove = game.moves.length ? game.moves[game.moves.length - 1] : -1;
    const oppPassed = lastMove === PASS;
    const recent = [];
    for (let i = game.moves.length - 1; i >= 0 && recent.length < 2; i--) if (game.moves[i] !== PASS) recent.push(game.moves[i]);
    const influence = (p, c) => {
      const r0 = (p / size) | 0, c0 = p % size;
      let s = 0;
      for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
        const d = Math.abs(dr) + Math.abs(dc), r = r0 + dr, cc = c0 + dc;
        if (d === 0 || d > 3 || r < 0 || r >= size || cc < 0 || cc >= size) continue;
        if (b[r * size + cc] === c) s += 4 - d;
      }
      return s;
    };
    const noise = level === 'easy' ? 8 : level === 'medium' ? 2 : 1;
    const cands = [], scratch = new Uint8Array(N), capBuf = [], tmp = [];
    let nodes = 0;
    for (const p of legal) {
      nodes++;
      if (isEye(ctx, b, p, me)) continue;
      const caps = tryAt(ctx, A, b, p, me);
      if (!caps) continue;
      let capN = 0, savedN = 0, atariN = 0, ownAtari = false;
      for (const id of caps) capN += A.stones[id].length;
      scratch.set(b); capBuf.length = 0;
      placeRaw(ctx, scratch, p, me, capBuf);
      const libs = chain(ctx, scratch, p, tmp), gsize = tmp.length;
      const seen = [];
      for (let k = 0; k < 4; k++) {
        const n = nb[p * 4 + k];
        if (n < 0 || !b[n]) continue;
        const id = A.cid[n];
        if (seen.indexOf(id) >= 0) continue;
        seen.push(id);
        if (b[n] === me && A.libs[id] === 1) { ownAtari = true; if (libs >= 2) savedN += A.stones[id].length; }
        if (b[n] === opp && A.libs[id] === 2 && libs >= 2) atariN += A.stones[id].length;
      }
      // Cứu nhóm mình bị atari bằng cách bắt quân kề nó
      if (capN) for (const id of caps) for (const s of A.stones[id]) for (let k = 0; k < 4; k++) {
        const n = nb[s * 4 + k];
        if (n >= 0 && b[n] === me && A.libs[A.cid[n]] === 1) savedN += 1;
      }
      const selfAtari = libs <= 1 && capN === 0;
      const tactical = capN > 0 || savedN > 0 || atariN > 0;
      const r = (p / size) | 0, c = p % size, line = Math.min(r, c, size - 1 - r, size - 1 - c) + 1;
      const region = rid[p], rs = rsize[region], mask = rmask[region];
      let sc = 0, reasonable = true;
      if (capN) sc += 12 + 6 * capN;
      if (savedN) sc += 10 + 4 * savedN + (libs >= 3 ? 4 : 0);
      if (atariN) sc += 3 + atariN;
      if (selfAtari) { sc -= 20 + 5 * gsize; reasonable = false; }
      else if (libs === 2 && gsize >= 3 && !capN) sc -= 3;
      if (ownAtari && !savedN && !capN) sc -= 2;
      // Lãnh thổ: vùng chỉ giáp quân mình (nhỏ) thì không cần đi; vùng đối phương nhỏ thì không sống nổi
      if (!tactical) {
        if (mask === me && (oppPassed || rs <= N / 3)) reasonable = false;
        if (mask === opp && rs <= (oppPassed ? N / 3 : Math.max(12, N / 8))) reasonable = false;
        if (mask === 3 && oppPassed && influence(p, me) < influence(p, opp)) reasonable = false;
      }
      for (const q of recent) {
        const d = Math.abs(((q / size) | 0) - r) + Math.abs((q % size) - c);
        if (d <= 2) sc += 3; else if (d <= 4) sc += 1;
      }
      if (stonesOn < N / 6) {
        if (size >= 13) { if (line === 3 || line === 4) sc += 3; else if (line >= 5) sc += 1; }
        else if (line === 3) sc += 3; else if (line >= 4) sc += 1.5;
        if (line === 1) sc -= 6; else if (line === 2) sc -= 2;
      } else if (line === 1 && !tactical) sc -= 3;
      sc += Math.random() * noise;
      if (reasonable) cands.push({ p, sc, urgent: capN > 0 || savedN > 0, w: 0, n: 0 });
    }
    if (!cands.length) return { move: PASS, depth: 0, nodes };
    cands.sort((x, y) => y.sc - x.sc);
    // Nước cấp bách (bắt quân / cứu nhóm bị atari) có điểm cao nhất thì đi luôn, không cần mô phỏng.
    if (cands[0].urgent && level !== 'easy') return { move: cands[0].p, depth: 0, nodes };
    if (level === 'easy' || Date.now() >= deadline) {
      const k = level === 'easy' ? Math.min(3, cands.length) : 1;
      return { move: cands[(Math.random() * k) | 0].p, depth: 0, nodes };
    }
    // Monte-Carlo trên K ứng viên tốt nhất, chọn theo UCB1.
    const K = Math.min(cands.length, level === 'hard' ? 10 : 6), top = cands.slice(0, K);
    const komi = game.config.komi, maxLen = N * 3, sim = new Uint8Array(N);
    let total = 0;
    while (Date.now() < deadline) {
      let best = top[0], bv = -Infinity;
      for (const cd of top) {
        const v = cd.n === 0 ? 1e9 : cd.w / cd.n + Math.sqrt(2 * Math.log(total + 1) / cd.n);
        if (v > bv) { bv = v; best = cd; }
      }
      sim.set(b); capBuf.length = 0;
      placeRaw(ctx, sim, best.p, me, capBuf);
      const s = playout(ctx, sim, opp, maxLen) - komi;
      best.n++; total++; nodes++;
      if ((me === BLACK && s > 0) || (me === WHITE && s < 0)) best.w++;
    }
    if (total < K * 3) return { move: top[0].p, depth: 0, nodes };
    let pick = top[0], pv = -Infinity;
    for (const cd of top) {
      const v = (cd.n ? cd.w / cd.n : 0) + cd.sc / 200;
      if (v > pv) { pv = v; pick = cd; }
    }
    return { move: pick.p, depth: 1, nodes };
  }

  return { EMPTY, BLACK, WHITE, LETTERS, PHASES, Game, keyOf, notation, group, passMove, search, isEye: (game, p, c) => isEye(game._ctx, game.board, p, c) };
});
