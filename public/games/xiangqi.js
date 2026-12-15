/* Luật cờ tướng + máy tìm nước đi. Dùng chung cho trình duyệt, Web Worker và server Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Xiangqi = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Quân = loại | màu. Đỏ: 1..7, Đen: 9..15 (bit 8). Ô = hàng*9 + cột, hàng 0 là phía Đen.
  const K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7, RED = 0, BLACK = 8;
  const START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR';
  const LETTER = { k: K, a: A, b: B, n: N, r: R, c: C, p: P };
  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  // [dr, dc, cản hàng, cản cột]
  const KN = [[-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0],
              [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1]];

  function fromFen(fen) {
    const b = new Array(90).fill(0);
    let s = 0;
    for (const ch of fen) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '9') { s += +ch; continue; }
      const t = LETTER[ch.toLowerCase()];
      b[s++] = t | (ch === ch.toLowerCase() ? BLACK : RED);
    }
    return b;
  }

  // free = cờ úp: Sĩ/Tượng đã lật không bị giới hạn cung/sông. Bit 16 = quân còn úp (đi theo vị trí xuất phát).
  function gen(b, side, capOnly, free) {
    const mv = [];
    for (let s = 0; s < 90; s++) {
      const p = b[s];
      if (!p || (p & 8) !== side) continue;
      const r = (s / 9) | 0, c = s % 9, f = s << 7;
      let nr, nc, t, q;
      switch (p & 7) {
        case K:
        case A: {
          const dirs = (p & 7) === K ? ORTH : DIAG;
          for (const d of dirs) {
            nr = r + d[0]; nc = c + d[1];
            if (free && (p & 23) === A) { if (nr < 0 || nr > 9 || nc < 0 || nc > 8) continue; }
            else {
              if (nc < 3 || nc > 5) continue;
              if (side === RED ? (nr < 7 || nr > 9) : (nr < 0 || nr > 2)) continue;
            }
            t = nr * 9 + nc; q = b[t];
            if (q === 0 ? !capOnly : (q & 8) !== side) mv.push(f | t);
          }
          break;
        }
        case B:
          for (const d of DIAG) {
            nr = r + 2 * d[0]; nc = c + 2 * d[1];
            if (nc < 0 || nc > 8) continue;
            if (free && !(p & 16)) { if (nr < 0 || nr > 9) continue; }
            else if (side === RED ? (nr < 5 || nr > 9) : (nr < 0 || nr > 4)) continue;
            if (b[(r + d[0]) * 9 + c + d[1]] !== 0) continue;
            t = nr * 9 + nc; q = b[t];
            if (q === 0 ? !capOnly : (q & 8) !== side) mv.push(f | t);
          }
          break;
        case N:
          for (const d of KN) {
            nr = r + d[0]; nc = c + d[1];
            if (nr < 0 || nr > 9 || nc < 0 || nc > 8) continue;
            if (b[(r + d[2]) * 9 + c + d[3]] !== 0) continue;
            t = nr * 9 + nc; q = b[t];
            if (q === 0 ? !capOnly : (q & 8) !== side) mv.push(f | t);
          }
          break;
        case R:
          for (const d of ORTH) {
            nr = r + d[0]; nc = c + d[1];
            while (nr >= 0 && nr <= 9 && nc >= 0 && nc <= 8) {
              t = nr * 9 + nc; q = b[t];
              if (q === 0) { if (!capOnly) mv.push(f | t); }
              else { if ((q & 8) !== side) mv.push(f | t); break; }
              nr += d[0]; nc += d[1];
            }
          }
          break;
        case C:
          for (const d of ORTH) {
            nr = r + d[0]; nc = c + d[1];
            while (nr >= 0 && nr <= 9 && nc >= 0 && nc <= 8 && b[nr * 9 + nc] === 0) {
              if (!capOnly) mv.push(f | (nr * 9 + nc));
              nr += d[0]; nc += d[1];
            }
            nr += d[0]; nc += d[1]; // nhảy qua ngòi
            while (nr >= 0 && nr <= 9 && nc >= 0 && nc <= 8) {
              t = nr * 9 + nc; q = b[t];
              if (q !== 0) { if ((q & 8) !== side) mv.push(f | t); break; }
              nr += d[0]; nc += d[1];
            }
          }
          break;
        case P: {
          const fw = side === RED ? -1 : 1;
          nr = r + fw;
          if (nr >= 0 && nr <= 9) {
            t = nr * 9 + c; q = b[t];
            if (q === 0 ? !capOnly : (q & 8) !== side) mv.push(f | t);
          }
          if (side === RED ? r <= 4 : r >= 5) {
            for (let dc = -1; dc <= 1; dc += 2) {
              nc = c + dc;
              if (nc < 0 || nc > 8) continue;
              t = r * 9 + nc; q = b[t];
              if (q === 0 ? !capOnly : (q & 8) !== side) mv.push(f | t);
            }
          }
          break;
        }
      }
    }
    return mv;
  }

  function findKing(b, side) {
    const r0 = side === RED ? 7 : 0, want = K | side;
    for (let r = r0; r < r0 + 3; r++)
      for (let c = 3; c <= 5; c++) if (b[r * 9 + c] === want) return r * 9 + c;
    return -1;
  }

  // Tướng của `side` có đang bị chiếu (kể cả lộ mặt tướng) không
  function inCheck(b, side) {
    const k = findKing(b, side);
    if (k < 0) return true;
    const opp = side ^ 8, kr = (k / 9) | 0, kc = k % 9;
    for (const d of ORTH) {
      let nr = kr + d[0], nc = kc + d[1], screen = false;
      while (nr >= 0 && nr <= 9 && nc >= 0 && nc <= 8) {
        const q = b[nr * 9 + nc] & 15;
        if (q !== 0) {
          if (!screen) {
            if (q === (R | opp)) return true;
            if (q === (K | opp) && d[1] === 0) return true;
            screen = true;
          } else {
            if (q === (C | opp)) return true;
            break;
          }
        }
        nr += d[0]; nc += d[1];
      }
    }
    for (const d of KN) {
      const nr = kr - d[0], nc = kc - d[1];
      if (nr < 0 || nr > 9 || nc < 0 || nc > 8) continue;
      if ((b[nr * 9 + nc] & 15) === (N | opp) && b[(nr + d[2]) * 9 + nc + d[3]] === 0) return true;
    }
    const pw = P | opp;
    const at = (i) => b[i] & 15;
    if (opp === RED) {
      if (kr + 1 <= 9 && at((kr + 1) * 9 + kc) === pw) return true;
      if (kr <= 4 && ((kc > 0 && at(k - 1) === pw) || (kc < 8 && at(k + 1) === pw))) return true;
    } else {
      if (kr - 1 >= 0 && at((kr - 1) * 9 + kc) === pw) return true;
      if (kr >= 5 && ((kc > 0 && at(k - 1) === pw) || (kc < 8 && at(k + 1) === pw))) return true;
    }
    return false;
  }

  function make(b, m) { const f = m >> 7, t = m & 127, cap = b[t]; b[t] = b[f]; b[f] = 0; return cap; }
  function undo(b, m, cap) { const f = m >> 7, t = m & 127; b[f] = b[t]; b[t] = cap; }

  function legalMoves(b, side, free) {
    const out = [];
    for (const m of gen(b, side, false, free)) {
      const cap = make(b, m);
      if (!inCheck(b, side)) out.push(m);
      undo(b, m, cap);
    }
    return out;
  }

  function keyOf(b, side) {
    let s = side ? 'b' : 'r';
    for (let i = 0; i < 90; i++) s += String.fromCharCode(48 + b[i]);
    return s;
  }

  // Chia quân cờ úp: trả về mảng 90 ô, ô nào có quân úp thì ghi loại quân thật. rand(n) -> số nguyên [0,n)
  function dealJieqi(rand) {
    const start = fromFen(START), secret = new Array(90).fill(0);
    for (const side of [RED, BLACK]) {
      const sqs = [], types = [];
      for (let s = 0; s < 90; s++) if (start[s] && (start[s] & 8) === side && (start[s] & 7) !== K) { sqs.push(s); types.push(start[s] & 7); }
      for (let i = types.length - 1; i > 0; i--) { const j = rand(i + 1), t = types[i]; types[i] = types[j]; types[j] = t; }
      sqs.forEach((s, i) => { secret[s] = types[i]; });
    }
    return secret;
  }

  const NAME = ['', 'Tg', 'S', 'T', 'M', 'X', 'P', 'B'];
  // Ký hiệu nước đi kiểu Việt Nam: P2-5 (bình), M8.7 (tấn), X1/2 (thoái). Gọi TRƯỚC khi đi.
  function notation(b, m) {
    const f = m >> 7, t = m & 127, p = b[f], side = p & 8, ty = p & 7;
    const fr = (f / 9) | 0, fc = f % 9, tr = (t / 9) | 0, tc = t % 9;
    const file = (c) => (side === RED ? 9 - c : c + 1);
    const nm = (p & 16) ? 'Ú' : NAME[ty];
    if (fr === tr) return nm + file(fc) + '-' + file(tc);
    const fwd = side === RED ? tr < fr : tr > fr;
    const n = (ty === N || ty === A || ty === B) ? file(tc) : Math.abs(tr - fr);
    return nm + file(fc) + (fwd ? '.' : '/') + n;
  }

  class Game {
    constructor(opts) {
      this.jieqi = !!(opts && opts.jieqi);
      this.b = fromFen(START);
      if (this.jieqi) for (let s = 0; s < 90; s++) if (this.b[s] && (this.b[s] & 7) !== K) this.b[s] |= 16;
      this.reveals = [];    // cờ úp: nước thứ i lật ra quân gì (0 = không lật)
      this.capReveals = []; // cờ úp: quân úp bị ăn ở nước thứ i là quân gì
      this.captured = [];   // các quân đã bị ăn (loại | màu)
      this.side = RED;
      this.moves = [];      // các nước đã đi (số nguyên from<<7|to)
      this.checks = [];     // nước thứ i có chiếu không
      this.keyHist = [keyOf(this.b, this.side)];
      this.count = new Map([[this.keyHist[0], 1]]);
      this.noCap = 0;
      this.result = null;   // {winner:'red'|'black'|null, reason}
      this.lastCapture = 0;
    }
    turn() { return this.side === RED ? 'red' : 'black'; }
    legal() { return this.result ? [] : legalMoves(this.b, this.side, this.jieqi); }
    inCheck() { return inCheck(this.b, this.side); }
    // rv: quân thật của quân úp vừa đi; capRv: quân thật của quân úp bị ăn (do server / người chia bài cung cấp)
    play(from, to, rv, capRv) {
      if (this.result) return false;
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > 89 || to < 0 || to > 89) return false;
      const m = (from << 7) | to;
      if (!legalMoves(this.b, this.side, this.jieqi).includes(m)) return false;
      const mover = this.side, moved = this.b[from];
      if (moved & 16) { if (!(rv >= 2 && rv <= 7)) return false; } else rv = 0;
      if (this.b[to] & 16) { if (!(capRv >= 2 && capRv <= 7)) return false; } else capRv = 0;
      const cap = make(this.b, m);
      if (rv) this.b[to] = rv | mover;
      this.reveals.push(rv); this.capReveals.push(capRv);
      if (cap) this.captured.push(capRv ? (capRv | (cap & 8)) : (cap & 15));
      this.lastCapture = cap;
      this.side ^= 8;
      this.moves.push(m);
      this.noCap = cap ? 0 : this.noCap + 1;
      const chk = inCheck(this.b, this.side);
      this.checks.push(chk);
      const k = keyOf(this.b, this.side);
      const prev = this.keyHist.lastIndexOf(k);
      this.keyHist.push(k);
      const cnt = (this.count.get(k) || 0) + 1;
      this.count.set(k, cnt);
      const name = (s) => (s === RED ? 'red' : 'black');
      if (legalMoves(this.b, this.side, this.jieqi).length === 0) {
        this.result = { winner: name(mover), reason: chk ? 'checkmate' : 'stalemate' };
      } else if (cnt >= 3) {
        // Lặp 3 lần: bên nào chiếu mãi thì thua, còn lại hoà
        let redAll = true, blackAll = true;
        for (let j = prev; j < this.moves.length; j++) {
          if (j % 2 === 0) redAll = redAll && this.checks[j];
          else blackAll = blackAll && this.checks[j];
        }
        if (redAll && !blackAll) this.result = { winner: 'black', reason: 'perpetual' };
        else if (blackAll && !redAll) this.result = { winner: 'red', reason: 'perpetual' };
        else this.result = { winner: null, reason: 'repetition' };
      } else if (this.noCap >= 120) {
        this.result = { winner: null, reason: 'fifty' };
      }
      return true;
    }
    static replay(moves, opts, reveals, capReveals) {
      const g = new Game(opts);
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        if (!g.play(m >> 7, m & 127, reveals ? reveals[i] : 0, capReveals ? capReveals[i] : 0)) break;
      }
      return g;
    }
  }

  /* ---------------- Máy ---------------- */
  const VAL = [0, 10000, 120, 120, 270, 600, 285, 30];
  const PST = [];
  for (let p = 0; p < 16; p++) {
    const row = new Int16Array(90), ty = p & 7;
    if (ty) for (let s = 0; s < 90; s++) {
      let r = (s / 9) | 0; const c = s % 9, dc = Math.abs(c - 4);
      if (p & 8) r = 9 - r; // quy về góc nhìn Đỏ: r=9 là hàng nhà
      let v = VAL[ty];
      if (ty === K) v -= (9 - r) * 12;
      else if (ty === N) v += (4 - dc) * 5 + Math.min(9 - r, 6) * 4 - (c === 0 || c === 8 ? 12 : 0) - (r === 9 ? 10 : 0);
      else if (ty === R) v += (c === 0 || c === 8 ? -4 : 6) + Math.min(9 - r, 7) * 2;
      else if (ty === C) v += (c === 4 ? 14 : 0) + (r >= 5 && r <= 7 ? 8 : 0);
      else if (ty === P) {
        if (r <= 4) v = r === 0 ? 55 : 70 + (4 - r) * 9 + (4 - dc) * 6;
        else if (c === 4) v += 6;
      }
      row[s] = v;
    }
    PST.push(row);
  }
  const MATE = 100000, INF = 1000000, HIDDEN_VAL = 200;

  function evaluate(b, side) {
    let sc = 0;
    for (let s = 0; s < 90; s++) {
      const p = b[s];
      if (!p) continue;
      if (p & 16) sc += (p & 8) ? -HIDDEN_VAL : HIDDEN_VAL; // quân úp: máy không biết là gì, tính giá trị trung bình
      else sc += (p & 8) ? -PST[p][s] : PST[p][s];
    }
    return side === RED ? sc : -sc;
  }

  // opt: {timeMs, maxDepth, noise, avoid:Set<key>, free: cờ úp}
  function search(board, side, opt) {
    opt = opt || {};
    const b = board.slice();
    const deadline = Date.now() + (opt.timeMs || 1000);
    const maxDepth = opt.maxDepth || 4, noise = opt.noise || 0, free = !!opt.free;
    const hist = new Int32Array(11520), killers = [];
    const TIMEOUT = {};
    let nodes = 0;
    const tick = () => { if ((++nodes & 2047) === 0 && Date.now() > deadline) throw TIMEOUT; };
    function order(moves, first, ply) {
      const kl = killers[ply];
      const sc = moves.map((m) => {
        if (m === first) return 1e9;
        const v = b[m & 127];
        if (v) return 1e6 + ((v & 16) ? HIDDEN_VAL : VAL[v & 7]) * 16 - VAL[b[m >> 7] & 7] / 16;
        return m === kl ? 9e5 : hist[m];
      });
      const idx = moves.map((_, i) => i).sort((x, y) => sc[y] - sc[x]);
      return idx.map((i) => moves[i]);
    }
    function qs(sd, alpha, beta, ply) {
      tick();
      const stand = evaluate(b, sd);
      if (stand >= beta || ply > 48) return stand;
      if (stand > alpha) alpha = stand;
      for (const m of order(gen(b, sd, true, free), 0, ply)) {
        const cap = make(b, m);
        if (inCheck(b, sd)) { undo(b, m, cap); continue; }
        const sc = -qs(sd ^ 8, -beta, -alpha, ply + 1);
        undo(b, m, cap);
        if (sc > alpha) { alpha = sc; if (alpha >= beta) break; }
      }
      return alpha;
    }
    function nm(sd, depth, alpha, beta, ply) {
      if (inCheck(b, sd) && ply < 24) depth++;
      if (depth <= 0) return qs(sd, alpha, beta, ply);
      tick();
      let best = -INF, legal = 0;
      for (const m of order(gen(b, sd, false, free), 0, ply)) {
        const cap = make(b, m);
        if (inCheck(b, sd)) { undo(b, m, cap); continue; }
        legal++;
        const sc = -nm(sd ^ 8, depth - 1, -beta, -alpha, ply + 1);
        undo(b, m, cap);
        if (sc > best) best = sc;
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) { if (!cap) { killers[ply] = m; hist[m] += depth * depth; } break; }
      }
      return legal ? best : -MATE + ply;
    }
    let rootMoves = legalMoves(b, side, free);
    if (!rootMoves.length) return null;
    if (opt.avoid && opt.avoid.size) {
      const ok = rootMoves.filter((m) => {
        const cap = make(b, m), k = keyOf(b, side ^ 8);
        undo(b, m, cap);
        return !opt.avoid.has(k);
      });
      if (ok.length) rootMoves = ok;
    }
    let best = rootMoves[(Math.random() * rootMoves.length) | 0], bestScore = 0, depthDone = 0;
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let alpha = -INF, cur = 0, curS = -INF;
        for (const m of order(rootMoves, depthDone ? best : 0, 0)) {
          const cap = make(b, m);
          let sc;
          try { sc = -nm(side ^ 8, d - 1, -INF, noise ? INF : -alpha, 1); }
          finally { undo(b, m, cap); }
          if (noise) sc += (Math.random() - 0.5) * 2 * noise;
          if (sc > curS) { curS = sc; cur = m; }
          if (!noise && sc > alpha) alpha = sc;
        }
        best = cur; bestScore = curS; depthDone = d;
        if (Math.abs(curS) > MATE - 200) break;
      }
    } catch (e) { if (e !== TIMEOUT) throw e; }
    return { move: best, from: best >> 7, to: best & 127, score: bestScore, depth: depthDone, nodes };
  }

  return { K, A, B, N, R, C, P, RED, BLACK, START, fromFen, gen, inCheck, legalMoves, make, undo, keyOf, notation, dealJieqi, Game, search, evaluate,
    mfrom: (m) => m >> 7, mto: (m) => m & 127 };
});
