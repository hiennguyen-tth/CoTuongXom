/* Luật Cờ caro / Gomoku (4 biến thể, gồm đầy đủ nước cấm Renju) + máy tìm nước đi.
 * Dùng chung cho trình duyệt (biến toàn cục Gomoku), Web Worker (importScripts) và server Node (require).
 *
 * BIẾN THỂ (config.rule):
 *   'freestyle' : 5 quân liền trở lên là thắng, chặn đầu hay không không quan trọng, không có nước cấm.
 *   'exact5'    : đúng 5 mới thắng; 6+ (overline) vẫn là nước hợp lệ nhưng không thắng.
 *   'vietnam'   : (MẶC ĐỊNH) 5+ là thắng TRỪ KHI bị chặn hai đầu (ô ngay sau mỗi đầu là quân đối phương
 *                 hoặc mép bàn). Chỉ cần một đầu trống là thắng. Không có nước cấm.
 *   'renju'     : X (đi trước, "Đen" theo luật Renju) bị cấm 3-3, 4-4, dài (6+); X chỉ thắng bằng đúng 5.
 *                 O ("Trắng") thắng với 5 trở lên, không bị cấm. Nước của X tạo đúng 5 thì thắng, kể cả khi
 *                 đồng thời tạo 3-3/4-4 (năm được ưu tiên). Ở đây nước cấm của X là BẤT HỢP LỆ (play từ chối).
 *
 * NGUỒN LUẬT RENJU ĐÃ TRA CỨU:
 *   [RIF] "The International Rules of Renju", Renju International Federation, quyết định 2/5/1996,
 *         sửa 3/5/1998 — https://renju.se/rif/rifrules.htm (bản lưu của renju.net / RIF)
 *         Mục 3 (định nghĩa): FIVE = hàng liền 5 quân; OVERLINE = hàng liền 6+ quân;
 *         FOUR = hàng 4 quân mà thêm MỘT quân thì thành năm; STRAIGHT FOUR = bốn liền mà có HAI cách thêm
 *         một quân để thành năm; THREE = hàng 3 quân mà thêm một quân thì thành straight four (không đồng
 *         thời thành năm); DOUBLE-THREE / DOUBLE-FOUR = một nước tạo đồng thời hơn một ba / hơn một bốn.
 *         Mục 9.1: ai tạo năm trước thì thắng; với Trắng, overline cũng tính là thắng.
 *         Mục 9.2: Đen thua nếu, KHÔNG đồng thời tạo năm, mà tạo overline / double-four / double-three.
 *         Mục 9.3: double-three của Đen được phép nếu (a) không quá một "ba" có thể thành straight four
 *         mà không đồng thời tạo overline hay double-four tại điểm đó, hoặc (b) ... không đồng thời tạo
 *         double-three bị cấm tại điểm đó — kiểm tra lặp lại (đệ quy) theo (a), (b).
 *   [WP]  https://en.wikipedia.org/wiki/Renju — "A row with three stones to which one can add one more
 *         stone to attain a straight four"; nước cấm mà đồng thời tạo năm thì Đen vẫn thắng.
 *
 * Tọa độ: sq = hàng*size + cột, hàng 0 ở trên. Ô: 0 trống, 1 = X (đi trước), 2 = O.
 * Ký hiệu: cột A.. (trái sang phải), hàng đánh số từ dưới lên như ký hiệu Renju: tâm bàn 15×15 là H8.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Gomoku = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EMPTY = 0, X = 1, O = 2;
  const RULES = ['freestyle', 'exact5', 'vietnam', 'renju'];
  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]]; // ngang, dọc, chéo chính, chéo phụ
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXY';

  function normConfig(cfg) {
    cfg = cfg || {};
    const size = Number.isInteger(cfg.size) && cfg.size >= 9 && cfg.size <= 25 ? cfg.size : 15;
    const rule = RULES.includes(cfg.rule) ? cfg.rule : 'vietnam';
    return { size, rule };
  }
  // Giá trị ô (r,c): -1 nếu ngoài bàn
  const at = (b, n, r, c) => (r < 0 || c < 0 || r >= n || c >= n ? -1 : b[r * n + c]);

  /* Kiểm tra thắng sau khi quân ở sq vừa được đặt. Trả về mảng ô của hàng thắng, hoặc null. */
  function winLine(b, n, rule, sq) {
    const color = b[sq];
    if (color !== X && color !== O) return null;
    const opp = 3 - color, r0 = (sq / n) | 0, c0 = sq % n;
    for (const [dr, dc] of DIRS) {
      let r = r0 - dr, c = c0 - dc;
      while (at(b, n, r, c) === color) { r -= dr; c -= dc; }
      const before = at(b, n, r, c), cells = [];
      r += dr; c += dc;
      while (at(b, n, r, c) === color) { cells.push(r * n + c); r += dr; c += dc; }
      const after = at(b, n, r, c), len = cells.length;
      if (len < 5) continue;
      let ok;
      if (rule === 'freestyle') ok = true;
      else if (rule === 'exact5') ok = len === 5;
      else if (rule === 'renju') ok = color === X ? len === 5 : true;
      else ok = !((before === -1 || before === opp) && (after === -1 || after === opp)); // vietnam
      if (ok) return cells;
    }
    return null;
  }

  /* ---------------- Nước cấm Renju (chỉ cho X = Đen) ----------------
   * forbiddenAt(b, n, sq): sq đang trống; trả về null | 'overline' | 'double-four' | 'double-three'.
   * Thuật toán (theo định nghĩa RIF, KHÔNG đếm chuỗi con):
   *  1. Đặt tạm X vào sq. Nếu có hướng tạo ĐÚNG 5 → không cấm (năm được ưu tiên, RIF 9.2).
   *  2. Có hướng tạo hàng liền ≥ 6 → 'overline'.
   *  3. Đếm "bốn": trong mỗi hướng, xét mọi cửa sổ 5 ô chứa sq có 4 X + 1 trống (không có O), và hai ô
   *     ngay ngoài cửa sổ không phải X (lấp vào phải ra ĐÚNG năm). Mỗi bốn được nhận diện bằng TẬP 4 quân;
   *     straight four .XXXX. cho 2 cửa sổ cùng một tập quân → tính là MỘT bốn, còn X.XXX.X hay XX.XX.XX
   *     cho hai tập khác nhau → HAI bốn trên cùng một đường. Tổng ≥ 2 → 'double-four'.
   *  4. Đếm "ba": một hướng có ba nếu tồn tại ô trống p trên đường đó sao cho đặt X vào p tạo STRAIGHT FOUR
   *     (hàng liền đúng 4 chứa sq và p, hai đầu trống, lấp mỗi đầu đều ra đúng năm) VÀ chính p không phải
   *     nước cấm (gọi đệ quy forbiddenAt với sq đã đặt) — đúng RIF 9.3 a) và b). Số hướng có ba ≥ 2 →
   *     'double-three'. Ba "giả" (đầu bị chặn, hoặc điểm thành straight four là nước cấm) không được tính.
   * Đệ quy dừng vì mỗi tầng thêm một quân lên bàn hữu hạn; có lọc nhanh theo số quân X lân cận.
   */
  function forbiddenAt(b, n, sq) {
    if (b[sq] !== EMPTY) return null;
    const r0 = (sq / n) | 0, c0 = sq % n;
    // Lọc nhanh: mọi nước cấm cần ít nhất 4 quân X khác trên 4 đường qua sq trong bán kính 5
    const near = [0, 0, 0, 0];
    let total = 0;
    for (let d = 0; d < 4; d++) {
      const [dr, dc] = DIRS[d];
      for (let k = -5; k <= 5; k++) if (k && at(b, n, r0 + k * dr, c0 + k * dc) === X) near[d]++;
      total += near[d];
    }
    if (total < 4) return null;
    b[sq] = X;
    try {
      let over = false;
      for (const [dr, dc] of DIRS) {
        const len = runLen(b, n, r0, c0, dr, dc, X);
        if (len === 5) return null; // năm: thắng, không cấm
        if (len > 5) over = true;
      }
      if (over) return 'overline';
      let fours = 0;
      for (let d = 0; d < 4; d++) if (near[d] >= 3) fours += countFours(b, n, r0, c0, DIRS[d][0], DIRS[d][1]);
      if (fours >= 2) return 'double-four';
      let threes = 0;
      for (let d = 0; d < 4; d++) {
        if (near[d] >= 2 && isThree(b, n, r0, c0, DIRS[d][0], DIRS[d][1])) threes++;
        if (threes >= 2) return 'double-three';
      }
      return null;
    } finally { b[sq] = EMPTY; }
  }
  function runLen(b, n, r, c, dr, dc, color) {
    let len = 1, rr = r + dr, cc = c + dc;
    while (at(b, n, rr, cc) === color) { len++; rr += dr; cc += dc; }
    rr = r - dr; cc = c - dc;
    while (at(b, n, rr, cc) === color) { len++; rr -= dr; cc -= dc; }
    return len;
  }
  // Số "bốn" (khác nhau theo tập quân) đi qua (r,c) theo một hướng; (r,c) đã là X.
  function countFours(b, n, r, c, dr, dc) {
    const keys = [];
    for (let s = -4; s <= 0; s++) {
      let blacks = 0, mask = 0, ok = true;
      for (let k = 0; k < 5; k++) {
        const o = s + k, v = at(b, n, r + o * dr, c + o * dc);
        if (v === -1 || v === O) { ok = false; break; }
        if (v === X) { blacks++; mask |= 1 << (o + 4); }
      }
      if (!ok || blacks !== 4) continue;
      if (at(b, n, r + (s - 1) * dr, c + (s - 1) * dc) === X) continue; // lấp vào thành overline
      if (at(b, n, r + (s + 5) * dr, c + (s + 5) * dc) === X) continue;
      if (!keys.includes(mask)) keys.push(mask);
    }
    return keys.length;
  }
  // Có "ba" (thật) qua (r,c) theo hướng (dr,dc) không; (r,c) đã là X.
  function isThree(b, n, r, c, dr, dc) {
    for (let o = -4; o <= 4; o++) {
      if (!o) continue;
      const pr = r + o * dr, pc = c + o * dc;
      if (at(b, n, pr, pc) !== EMPTY) continue;
      const p = pr * n + pc;
      b[p] = X;
      const sf = straightFour(b, n, pr, pc, dr, dc, -o);
      b[p] = EMPTY;
      if (sf && !forbiddenAt(b, n, p)) return true;
    }
    return false;
  }
  // Sau khi đặt X tại (pr,pc): hàng liền qua nó có phải straight four chứa ô lệch `rel` (tính từ p) không.
  function straightFour(b, n, pr, pc, dr, dc, rel) {
    let a = 0, f = 0;
    while (at(b, n, pr - (a + 1) * dr, pc - (a + 1) * dc) === X) a++;
    while (at(b, n, pr + (f + 1) * dr, pc + (f + 1) * dc) === X) f++;
    if (a + f + 1 !== 4 || rel < -a || rel > f) return false;
    if (at(b, n, pr - (a + 1) * dr, pc - (a + 1) * dc) !== EMPTY) return false;
    if (at(b, n, pr + (f + 1) * dr, pc + (f + 1) * dc) !== EMPTY) return false;
    if (at(b, n, pr - (a + 2) * dr, pc - (a + 2) * dc) === X) return false; // lấp đầu này thành 6
    if (at(b, n, pr + (f + 2) * dr, pc + (f + 2) * dc) === X) return false;
    return true;
  }

  /* ---------------- Ván cờ ---------------- */
  class Game {
    constructor(config) {
      this.config = normConfig(config);
      this.size = this.config.size;
      this.board = new Array(this.size * this.size).fill(EMPTY);
      this.moves = [];
      this.result = null;
      this.lastMove = null; // null khi chưa có nước nào
      this._redo = [];
    }
    get side() { return this.moves.length % 2 === 0 ? X : O; }
    turn() { return this.side === X ? 'red' : 'black'; } // 'red' = X đi trước, 'black' = O
    _onBoard(sq) { return Number.isInteger(sq) && sq >= 0 && sq < this.board.length; }
    forbidden(sq) {
      if (this.config.rule !== 'renju' || this.side !== X || !this._onBoard(sq) || this.board[sq] !== EMPTY) return null;
      return forbiddenAt(this.board, this.size, sq);
    }
    isLegal(sq) {
      if (this.result || !this._onBoard(sq) || this.board[sq] !== EMPTY) return false;
      return this.forbidden(sq) === null;
    }
    legal() {
      if (this.result) return [];
      const out = [];
      for (let s = 0; s < this.board.length; s++) if (this.board[s] === EMPTY && this.forbidden(s) === null) out.push(s);
      return out;
    }
    _hasLegal() {
      for (let s = 0; s < this.board.length; s++) if (this.board[s] === EMPTY && this.forbidden(s) === null) return true;
      return false;
    }
    _apply(sq) {
      const color = this.side;
      this.board[sq] = color;
      this.moves.push(sq);
      this.lastMove = sq;
      const line = winLine(this.board, this.size, this.config.rule, sq);
      if (line) this.result = { winner: color === X ? 'red' : 'black', reason: 'five', line };
      else if (!this._hasLegal()) this.result = { winner: null, reason: 'draw' }; // hết chỗ (hoặc Đen chỉ còn nước cấm)
    }
    play(sq) {
      try {
        if (!this.isLegal(sq)) return false;
        this._redo = [];
        this._apply(sq);
        return true;
      } catch (e) { return false; }
    }
    resign(color) {
      if (this.result || (color !== 'red' && color !== 'black')) return false;
      this.result = { winner: color === 'red' ? 'black' : 'red', reason: 'resign' };
      return true;
    }
    // Lùi một nước (xoá luôn kết quả ván, kể cả đầu hàng/hết giờ). Nước đi mới sẽ xoá danh sách redo.
    undo() {
      if (!this.moves.length) return false;
      const sq = this.moves.pop();
      this.board[sq] = EMPTY;
      this._redo.push(sq);
      this.result = null;
      this.lastMove = this.moves.length ? this.moves[this.moves.length - 1] : null;
      return true;
    }
    redo() {
      if (!this._redo.length) return false;
      const sq = this._redo[this._redo.length - 1];
      if (!this.isLegal(sq)) return false;
      this._redo.pop();
      this._apply(sq);
      return true;
    }
    canUndo() { return this.moves.length > 0; }
    canRedo() { return this._redo.length > 0 && !this.result; }
    getGameStatus() {
      if (!this.result) return 'PLAYING';
      return this.result.reason === 'resign' ? 'RESIGNED' : 'FINISHED';
    }
    getWinner() { return this.result ? this.result.winner : null; }
    static replay(moves, config) {
      const g = new Game(config);
      if (Array.isArray(moves)) for (const m of moves) if (!g.play(m)) break;
      return g;
    }
  }

  function keyOf(game) {
    return game.config.rule + ':' + game.size + ':' + game.board.join('') + (game.side === X ? 'x' : 'o');
  }
  function notation(game, sq) {
    const n = game.size;
    if (!Number.isInteger(sq) || sq < 0 || sq >= n * n) return '';
    return LETTERS[sq % n] + (n - ((sq / n) | 0));
  }

  /* ---------------- Máy ----------------
   * Đánh giá theo cửa sổ 5 ô (cập nhật tăng dần): mỗi cửa sổ chỉ chứa quân một bên được cộng W[số quân].
   * Cửa sổ vô giá trị theo luật: 'vietnam' bị chặn cả hai ô ngoài; 'exact5'/'renju'(X) có ô ngoài là quân
   * mình (lấp vào thành 6+). Nhờ vậy "ô thắng" (cửa sổ 4 quân hợp lệ) khớp đúng luật thắng của biến thể,
   * và luôn được xác nhận lại bằng winLine. Alpha-beta negamax + đào sâu dần, ứng viên quanh các quân
   * (bán kính 2), sắp theo điểm tấn công/phòng thủ; khi đối phương có ô thắng thì chỉ xét nước chặn và
   * không giảm độ sâu (đọc chuỗi "bốn" kiểu VCF). X trong Renju không bao giờ đi nước cấm.
   */
  const W = [0, 1, 12, 150, 2000, 100000], W4 = W[4];
  const WIN = 10000000, INF = 1e9;
  const geoCache = new Map();
  function geometry(n) {
    if (geoCache.has(n)) return geoCache.get(n);
    const cells = [], outs = [], touch = [], inside = [];
    for (let s = 0; s < n * n; s++) { touch.push([]); inside.push([]); }
    for (const [dr, dc] of DIRS) {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const er = r + 4 * dr, ec = c + 4 * dc;
        if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
        const w = cells.length, cs = [];
        for (let k = 0; k < 5; k++) cs.push((r + k * dr) * n + c + k * dc);
        const o1 = at0(n, r - dr, c - dc), o2 = at0(n, r + 5 * dr, c + 5 * dc);
        cells.push(cs); outs.push([o1, o2]);
        for (const s of cs) { touch[s].push(w); inside[s].push(w); }
        if (o1 >= 0) touch[o1].push(w);
        if (o2 >= 0) touch[o2].push(w);
      }
    }
    const g = { cells, outs, touch, inside };
    geoCache.set(n, g);
    return g;
  }
  function at0(n, r, c) { return r < 0 || c < 0 || r >= n || c >= n ? -1 : r * n + c; }

  // opt: {timeMs, level: 'easy'|'medium'|'hard'}
  function search(game, opt) {
    opt = opt || {};
    if (!game || game.result || !Array.isArray(game.board)) return null;
    const n = game.size, rule = game.config.rule, NN = n * n;
    const b = Int8Array.from(game.board);
    const rootSide = game.moves.length % 2 === 0 ? X : O;
    const level = ['easy', 'medium', 'hard'].includes(opt.level) ? opt.level : 'medium';
    const timeMs = opt.timeMs > 0 ? opt.timeMs : 1000;
    const deadline = Date.now() + timeMs;
    const maxDepth = level === 'easy' ? 2 : level === 'medium' ? 4 : 12;
    const width = level === 'easy' ? 8 : level === 'medium' ? 10 : 14;
    const noise = level === 'easy' ? 400 : 0;
    const geo = geometry(n), NW = geo.cells.length;
    const wv = [null, new Int32Array(NW), new Int32Array(NW)];
    const score = [0, 0, 0], c4 = [0, 0, 0];
    const stones = [];
    let nodes = 0;
    const TIMEOUT = {};

    function winVal(w, color) {
      const cs = geo.cells[w], opp = 3 - color;
      let own = 0;
      for (let k = 0; k < 5; k++) { const v = b[cs[k]]; if (v === opp) return 0; if (v === color) own++; }
      if (!own) return 0;
      const o = geo.outs[w], v1 = o[0] < 0 ? -1 : b[o[0]], v2 = o[1] < 0 ? -1 : b[o[1]];
      if (rule === 'exact5' || (rule === 'renju' && color === X)) { if (v1 === color || v2 === color) return 0; }
      else if (rule === 'vietnam') { if ((v1 === -1 || v1 === opp) && (v2 === -1 || v2 === opp)) return 0; }
      return W[own];
    }
    function update(sq) {
      for (const w of geo.touch[sq]) for (let color = 1; color <= 2; color++) {
        const old = wv[color][w], nv = winVal(w, color);
        if (old === nv) continue;
        wv[color][w] = nv; score[color] += nv - old;
        if (old === W4) c4[color]--;
        if (nv === W4) c4[color]++;
      }
    }
    for (let w = 0; w < NW; w++) for (let color = 1; color <= 2; color++) {
      const v = winVal(w, color); wv[color][w] = v; score[color] += v; if (v === W4) c4[color]++;
    }
    for (let s = 0; s < NN; s++) if (b[s]) stones.push(s);
    const make = (sq, color) => { b[sq] = color; stones.push(sq); update(sq); };
    const unmake = (sq) => { b[sq] = EMPTY; stones.pop(); update(sq); };
    const legalFor = (sq, color) => b[sq] === EMPTY && !(rule === 'renju' && color === X && forbiddenAt(b, n, sq));

    // Các ô mà `color` đặt vào là thắng ngay (đã xác nhận bằng winLine)
    function winCells(color) {
      if (!c4[color]) return [];
      const out = [];
      for (let w = 0; w < NW; w++) {
        if (wv[color][w] !== W4) continue;
        let e = -1;
        for (const s of geo.cells[w]) if (b[s] === EMPTY) { e = s; break; }
        if (e < 0 || out.includes(e)) continue;
        b[e] = color;
        const ok = winLine(b, n, rule, e);
        b[e] = EMPTY;
        if (ok) out.push(e);
      }
      return out;
    }
    const mark = new Int32Array(NN);
    let stamp = 0;
    function gen(color, wid) {
      stamp++;
      const cand = [], opp = 3 - color;
      for (const s of stones) {
        const r = (s / n) | 0, c = s % n;
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const t = rr * n + cc;
          if (b[t] !== EMPTY || mark[t] === stamp) continue;
          mark[t] = stamp; cand.push(t);
        }
      }
      if (!cand.length) { for (let s = 0; s < NN; s++) if (b[s] === EMPTY) cand.push(s); }
      const sc = new Map();
      for (const t of cand) {
        let v = 0;
        for (const w of geo.inside[t]) {
          let mine = 0, his = 0;
          for (const s of geo.cells[w]) { const x = b[s]; if (x === color) mine++; else if (x === opp) his++; }
          if (!his && wv[color][w] !== 0 || (!his && !mine)) v += W[mine + 1] - W[mine];
          if (!mine && his && wv[opp][w] !== 0) v += ((W[his + 1] - W[his]) * 9) >> 3;
        }
        sc.set(t, v);
      }
      cand.sort((p, q) => sc.get(q) - sc.get(p));
      const out = [];
      for (const t of cand) {
        if (out.length >= wid) break;
        if (rule === 'renju' && color === X && forbiddenAt(b, n, t)) continue;
        out.push(t);
      }
      return out;
    }
    const evaluate = (side) => ((score[side] * 11) / 10 | 0) - score[3 - side];

    function nm(depth, alpha, beta, ply, side) {
      if ((++nodes & 255) === 0 && Date.now() > deadline) throw TIMEOUT;
      const opp = 3 - side;
      if (winCells(side).length) return WIN - ply;
      if (ply > 40) return evaluate(side);
      const threats = winCells(opp);
      let moves, nd = depth - 1;
      if (threats.length) {
        moves = threats.filter((s) => legalFor(s, side));
        if (!moves.length) return -(WIN - ply - 1);
        if (threats.length > 1) moves = moves.slice(0, 1); // không chặn hết được: thua
        if (ply < 24) nd = depth; // nước buộc: không giảm độ sâu
      } else {
        if (depth <= 0) return evaluate(side);
        moves = gen(side, width);
        if (!moves.length) return 0;
      }
      let best = -INF;
      for (const m of moves) {
        make(m, side);
        const v = -nm(nd, -beta, -alpha, ply + 1, opp);
        unmake(m);
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }

    function finish(move, depth) {
      if (!game.isLegal(move)) { const L = game.legal(); if (!L.length) return null; move = L[0]; }
      return { move, depth, nodes };
    }
    // Bàn trống: đi giữa bàn
    if (!stones.length) {
      const mid = (n >> 1) * n + (n >> 1);
      return finish(mid, 0);
    }
    const opp = 3 - rootSide;
    const mine = winCells(rootSide);
    if (mine.length) return finish(mine[0], 1);
    const threats = winCells(opp);
    let rootMoves;
    if (threats.length) {
      rootMoves = threats.filter((s) => legalFor(s, rootSide));
      if (!rootMoves.length) rootMoves = gen(rootSide, width); // không chặn được: đi nước khác
    } else rootMoves = gen(rootSide, width + 6);
    if (!rootMoves.length) { const L = game.legal(); return L.length ? { move: L[0], depth: 0, nodes } : null; }
    if (rootMoves.length === 1) return finish(rootMoves[0], 1);
    let best = rootMoves[0], depthDone = 0;
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let alpha = -INF, cur = rootMoves[0], curS = -INF;
        const order = [best].concat(rootMoves.filter((m) => m !== best));
        for (const m of order) {
          make(m, rootSide);
          let v = -nm(d - 1, -INF, noise ? INF : -alpha, 1, opp);
          unmake(m);
          if (noise && Math.abs(v) < WIN / 2) v += (Math.random() - 0.5) * 2 * noise;
          if (v > curS) { curS = v; cur = m; }
          if (!noise && v > alpha) alpha = v;
        }
        best = cur; depthDone = d;
        if (curS > WIN / 2 || Date.now() > deadline) break;
      }
    } catch (e) { if (e !== TIMEOUT) throw e; }
    return finish(best, depthDone);
  }

  return { EMPTY, X, O, RULES, Game, keyOf, notation, search, winLine, forbiddenAt };
});
