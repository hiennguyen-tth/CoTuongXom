/* Luật cờ vua + máy tìm nước đi. Dùng chung cho trình duyệt, Web Worker và server Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Chess = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Quân = loại | màu (bit 8 = Đen). Ô = hàng*8 + cột, hàng 0 là hàng 8 (phía Đen), Trắng ở dưới.
  const K = 1, Q = 2, R = 3, B = 4, N = 5, P = 6, WHITE = 0, BLACK = 8;
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
  const LETTER = { k: K, q: Q, r: R, b: B, n: N, p: P };
  const RD = [[-1, 0], [1, 0], [0, -1], [0, 1]], BD = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const KD = RD.concat(BD);
  const ND = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const CMASK = new Array(64).fill(15);
  CMASK[60] = 12; CMASK[63] = 14; CMASK[56] = 13; CMASK[4] = 3; CMASK[7] = 11; CMASK[0] = 7;
  // Nước đi = from | to<<6 | phong<<12 | cờ<<15. cờ: 1 bắt tốt qua đường, 2 nhập thành, 3 tốt đi 2 ô
  const mfrom = (m) => m & 63, mto = (m) => (m >> 6) & 63, mpromo = (m) => (m >> 12) & 7, mflag = (m) => m >> 15;

  function fromFen(fen) {
    const parts = fen.split(' '), b = new Array(64).fill(0);
    let s = 0;
    for (const ch of parts[0]) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') { s += +ch; continue; }
      b[s++] = LETTER[ch.toLowerCase()] | (ch === ch.toLowerCase() ? BLACK : WHITE);
    }
    let castle = 0;
    const cs = parts[2] || '-';
    if (cs.includes('K')) castle |= 1; if (cs.includes('Q')) castle |= 2;
    if (cs.includes('k')) castle |= 4; if (cs.includes('q')) castle |= 8;
    let ep = -1;
    if (parts[3] && parts[3] !== '-') ep = (8 - +parts[3][1]) * 8 + (parts[3].charCodeAt(0) - 97);
    return { b, side: parts[1] === 'b' ? BLACK : WHITE, castle, ep, half: +(parts[4] || 0) };
  }

  function attacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const pr = by === WHITE ? r + 1 : r - 1;
    if (pr >= 0 && pr <= 7) {
      if (c > 0 && b[pr * 8 + c - 1] === (P | by)) return true;
      if (c < 7 && b[pr * 8 + c + 1] === (P | by)) return true;
    }
    for (const d of ND) {
      const nr = r + d[0], nc = c + d[1];
      if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7 && b[nr * 8 + nc] === (N | by)) return true;
    }
    for (const d of KD) {
      const nr = r + d[0], nc = c + d[1];
      if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7 && b[nr * 8 + nc] === (K | by)) return true;
    }
    for (let i = 0; i < 8; i++) {
      const d = KD[i], straight = i < 4;
      let nr = r + d[0], nc = c + d[1];
      while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
        const q = b[nr * 8 + nc];
        if (q) {
          if ((q & 8) === by) { const t = q & 7; if (t === Q || t === (straight ? R : B)) return true; }
          break;
        }
        nr += d[0]; nc += d[1];
      }
    }
    return false;
  }
  function kingSq(b, side) { const k = K | side; for (let s = 0; s < 64; s++) if (b[s] === k) return s; return -1; }
  function inCheck(pos, side) { const k = kingSq(pos.b, side); return k < 0 || attacked(pos.b, k, side ^ 8); }

  function gen(pos, capOnly) {
    const b = pos.b, side = pos.side, mv = [];
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p || (p & 8) !== side) continue;
      const r = s >> 3, c = s & 7, ty = p & 7;
      if (ty === P) {
        const fw = side === WHITE ? -1 : 1, nr = r + fw, last = side === WHITE ? 0 : 7;
        if (nr < 0 || nr > 7) continue;
        const push = (t, flag) => {
          if (nr === last) { mv.push(s | t << 6 | Q << 12); if (!capOnly || flag === -1) { mv.push(s | t << 6 | N << 12, s | t << 6 | R << 12, s | t << 6 | B << 12); } }
          else mv.push(s | t << 6 | (flag > 0 ? flag << 15 : 0));
        };
        if (b[nr * 8 + c] === 0) {
          if (!capOnly || nr === last) push(nr * 8 + c, 0);
          if (!capOnly && r === (side === WHITE ? 6 : 1) && b[(r + 2 * fw) * 8 + c] === 0) mv.push(s | ((r + 2 * fw) * 8 + c) << 6 | 3 << 15);
        }
        for (let dc = -1; dc <= 1; dc += 2) {
          const nc = c + dc; if (nc < 0 || nc > 7) continue;
          const t = nr * 8 + nc, q = b[t];
          if (q && (q & 8) !== side) push(t, -1);
          else if (!q && t === pos.ep) mv.push(s | t << 6 | 1 << 15);
        }
      } else if (ty === N || ty === K) {
        for (const d of (ty === N ? ND : KD)) {
          const nr = r + d[0], nc = c + d[1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const t = nr * 8 + nc, q = b[t];
          if (q === 0 ? !capOnly : (q & 8) !== side) mv.push(s | t << 6);
        }
        if (ty === K && !capOnly) {
          const opp = side ^ 8, home = side === WHITE ? 60 : 4, kb = side === WHITE ? 1 : 4, qb = side === WHITE ? 2 : 8;
          if (s === home && (pos.castle & (kb | qb)) && !attacked(b, home, opp)) {
            if ((pos.castle & kb) && b[home + 1] === 0 && b[home + 2] === 0 && b[home + 3] === (R | side) && !attacked(b, home + 1, opp) && !attacked(b, home + 2, opp)) mv.push(s | (home + 2) << 6 | 2 << 15);
            if ((pos.castle & qb) && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 && b[home - 4] === (R | side) && !attacked(b, home - 1, opp) && !attacked(b, home - 2, opp)) mv.push(s | (home - 2) << 6 | 2 << 15);
          }
        }
      } else {
        const from = ty === B ? 4 : 0, to = ty === R ? 4 : 8;
        for (let i = from; i < to; i++) {
          const d = KD[i];
          let nr = r + d[0], nc = c + d[1];
          while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
            const t = nr * 8 + nc, q = b[t];
            if (q === 0) { if (!capOnly) mv.push(s | t << 6); }
            else { if ((q & 8) !== side) mv.push(s | t << 6); break; }
            nr += d[0]; nc += d[1];
          }
        }
      }
    }
    return mv;
  }

  function make(pos, m) {
    const b = pos.b, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15, p = b[f], side = pos.side;
    const u = { cap: b[t], castle: pos.castle, ep: pos.ep, half: pos.half, p };
    b[t] = p; b[f] = 0;
    if (fl === 1) { const cs = t + (side === WHITE ? 8 : -8); u.cap = b[cs]; b[cs] = 0; }
    else if (fl === 2) {
      if (t > f) { b[f + 1] = b[f + 3]; b[f + 3] = 0; } else { b[f - 1] = b[f - 4]; b[f - 4] = 0; }
    }
    if (pr) b[t] = pr | side;
    pos.ep = fl === 3 ? (f + t) >> 1 : -1;
    pos.castle &= CMASK[f] & CMASK[t];
    pos.half = ((p & 7) === P || u.cap) ? 0 : pos.half + 1;
    pos.side = side ^ 8;
    return u;
  }
  function undo(pos, m, u) {
    const b = pos.b, f = m & 63, t = (m >> 6) & 63, fl = m >> 15, side = pos.side ^ 8;
    pos.side = side; pos.castle = u.castle; pos.ep = u.ep; pos.half = u.half;
    b[f] = u.p;
    if (fl === 1) { b[t] = 0; b[t + (side === WHITE ? 8 : -8)] = u.cap; }
    else {
      b[t] = u.cap;
      if (fl === 2) { if (t > f) { b[f + 3] = b[f + 1]; b[f + 1] = 0; } else { b[f - 4] = b[f - 1]; b[f - 1] = 0; } }
    }
  }
  function legalMoves(pos) {
    const out = [], side = pos.side;
    for (const m of gen(pos, false)) {
      const u = make(pos, m);
      if (!inCheck(pos, side)) out.push(m);
      undo(pos, m, u);
    }
    return out;
  }
  function keyOf(pos) {
    let s = '';
    for (let i = 0; i < 64; i++) s += String.fromCharCode(48 + pos.b[i]);
    return s + (pos.side ? 'b' : 'w') + pos.castle + ',' + pos.ep;
  }
  const sqName = (s) => 'abcdefgh'[s & 7] + (8 - (s >> 3));
  const PL = ['', 'K', 'Q', 'R', 'B', 'N', ''];
  // Ký hiệu đầy đủ: Ng1-f3, e2-e4, e4xd5, O-O, e7-e8=Q. Gọi TRƯỚC khi đi.
  function notation(pos, m) {
    const f = mfrom(m), t = mto(m), fl = mflag(m);
    if (fl === 2) return t > f ? 'O-O' : 'O-O-O';
    const cap = pos.b[t] || fl === 1;
    return PL[pos.b[f] & 7] + sqName(f) + (cap ? 'x' : '-') + sqName(t) + (mpromo(m) ? '=' + PL[mpromo(m)] : '');
  }

  class Game {
    constructor(fen) {
      this.pos = fromFen(fen || START);
      this.b = this.pos.b;
      this.moves = [];
      this.captured = [];
      const k = keyOf(this.pos);
      this.count = new Map([[k, 1]]);
      this.result = null;
      this.lastCapture = 0;
    }
    get side() { return this.pos.side; }
    turn() { return this.pos.side === WHITE ? 'red' : 'black'; } // 'red' = bên đi trước (Trắng)
    legal() { return this.result ? [] : legalMoves(this.pos); }
    inCheck() { return inCheck(this.pos, this.pos.side); }
    play(from, to, promo) {
      if (this.result) return false;
      if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
      const cands = legalMoves(this.pos).filter((m) => mfrom(m) === from && mto(m) === to);
      if (!cands.length) return false;
      let m = cands[0];
      if (mpromo(m)) {
        const want = [Q, R, B, N].includes(promo) ? promo : Q;
        m = cands.find((x) => mpromo(x) === want);
      }
      const mover = this.pos.side;
      const u = make(this.pos, m);
      this.moves.push(m);
      this.lastCapture = u.cap;
      if (u.cap) this.captured.push(u.cap);
      const k = keyOf(this.pos), cnt = (this.count.get(k) || 0) + 1;
      this.count.set(k, cnt);
      if (legalMoves(this.pos).length === 0) {
        this.result = this.inCheck() ? { winner: mover === WHITE ? 'red' : 'black', reason: 'checkmate' } : { winner: null, reason: 'stalemate_draw' };
      } else if (cnt >= 3) this.result = { winner: null, reason: 'repetition' };
      else if (this.pos.half >= 100) this.result = { winner: null, reason: 'fifty_chess' };
      else if (this.insufficient()) this.result = { winner: null, reason: 'material' };
      return true;
    }
    insufficient() {
      let minors = 0;
      for (const p of this.b) { const t = p & 7; if (t === Q || t === R || t === P) return false; if (t === B || t === N) minors++; }
      return minors <= 1;
    }
    static replay(moves) {
      const g = new Game();
      for (const m of moves) if (!g.play(mfrom(m), mto(m), mpromo(m))) break;
      return g;
    }
  }

  /* ---------------- Máy ---------------- */
  const VAL = [0, 0, 900, 500, 330, 320, 100];
  const PST = [];
  for (let p = 0; p < 16; p++) {
    const row = new Int16Array(64), ty = p & 7;
    if (ty >= 1 && ty <= 6) for (let s = 0; s < 64; s++) {
      let r = s >> 3; const c = s & 7;
      if (p & 8) r = 7 - r; // quy về góc nhìn Trắng: r=7 là hàng 1
      const cd = Math.min(c, 7 - c), rd = Math.min(r, 7 - r), center = cd + rd; // 0..6
      let v = VAL[ty];
      if (ty === P) v += (6 - r) * 6 + (cd >= 3 ? (r <= 4 ? 16 : -12) : 0) + (r === 1 ? 40 : 0);
      else if (ty === N) v += center * 9 - 27;
      else if (ty === B) v += center * 5 - 12 - (r === 7 ? 8 : 0);
      else if (ty === R) v += (r === 1 ? 20 : 0) + (cd >= 3 ? 6 : 0);
      else if (ty === Q) v += center * 2 - (r === 7 ? 0 : 4);
      else if (ty === K) v += (r === 7 ? (c <= 2 || c >= 6 ? 30 : 0) : -(7 - r) * 14);
      row[s] = v;
    }
    PST.push(row);
  }
  const MATE = 100000, INF = 1000000;
  function evaluate(pos) {
    const b = pos.b; let sc = 0;
    for (let s = 0; s < 64; s++) { const p = b[s]; if (p) sc += (p & 8) ? -PST[p][s] : PST[p][s]; }
    return pos.side === WHITE ? sc : -sc;
  }
  // opt: {timeMs, maxDepth, noise, avoid:Set<key>}
  function search(game, opt) {
    opt = opt || {};
    const src = game.pos;
    const pos = { b: src.b.slice(), side: src.side, castle: src.castle, ep: src.ep, half: src.half };
    const deadline = Date.now() + (opt.timeMs || 1000), maxDepth = opt.maxDepth || 4, noise = opt.noise || 0;
    const hist = new Int32Array(4096), killers = [], TIMEOUT = {};
    let nodes = 0;
    const tick = () => { if ((++nodes & 2047) === 0 && Date.now() > deadline) throw TIMEOUT; };
    function order(moves, first, ply) {
      const kl = killers[ply], b = pos.b;
      const sc = moves.map((m) => {
        if (m === first) return 1e9;
        const v = b[(m >> 6) & 63];
        if (v) return 1e6 + VAL[v & 7] * 16 - VAL[b[m & 63] & 7] / 16;
        if ((m >> 12) & 7) return 9.5e5;
        return m === kl ? 9e5 : hist[m & 4095];
      });
      return moves.map((_, i) => i).sort((x, y) => sc[y] - sc[x]).map((i) => moves[i]);
    }
    function qs(alpha, beta, ply) {
      tick();
      const stand = evaluate(pos);
      if (stand >= beta || ply > 40) return stand;
      if (stand > alpha) alpha = stand;
      const side = pos.side;
      for (const m of order(gen(pos, true), 0, ply)) {
        const u = make(pos, m);
        if (inCheck(pos, side)) { undo(pos, m, u); continue; }
        const sc = -qs(-beta, -alpha, ply + 1);
        undo(pos, m, u);
        if (sc > alpha) { alpha = sc; if (alpha >= beta) break; }
      }
      return alpha;
    }
    function nm(depth, alpha, beta, ply) {
      const side = pos.side, chk = inCheck(pos, side);
      if (chk && ply < 24) depth++;
      if (depth <= 0) return qs(alpha, beta, ply);
      tick();
      if (pos.half >= 100) return 0;
      let best = -INF, legal = 0;
      for (const m of order(gen(pos, false), 0, ply)) {
        const u = make(pos, m);
        if (inCheck(pos, side)) { undo(pos, m, u); continue; }
        legal++;
        const sc = -nm(depth - 1, -beta, -alpha, ply + 1);
        undo(pos, m, u);
        if (sc > best) best = sc;
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) { if (!u.cap) { killers[ply] = m; hist[m & 4095] += depth * depth; } break; }
      }
      return legal ? best : (chk ? -MATE + ply : 0);
    }
    let rootMoves = legalMoves(pos);
    if (!rootMoves.length) return null;
    if (opt.avoid && opt.avoid.size) {
      const ok = rootMoves.filter((m) => { const u = make(pos, m), k = keyOf(pos); undo(pos, m, u); return !opt.avoid.has(k); });
      if (ok.length) rootMoves = ok;
    }
    let best = rootMoves[(Math.random() * rootMoves.length) | 0], bestScore = 0, depthDone = 0;
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let alpha = -INF, cur = 0, curS = -INF;
        for (const m of order(rootMoves, depthDone ? best : 0, 0)) {
          const u = make(pos, m);
          let sc = -nm(d - 1, -INF, noise ? INF : -alpha, 1);
          undo(pos, m, u);
          if (noise) sc += (Math.random() - 0.5) * 2 * noise;
          if (sc > curS) { curS = sc; cur = m; }
          if (!noise && sc > alpha) alpha = sc;
        }
        best = cur; bestScore = curS; depthDone = d;
        if (Math.abs(curS) > MATE - 200) break;
      }
    } catch (e) { if (e !== TIMEOUT) throw e; }
    return { move: best, from: mfrom(best), to: mto(best), promo: mpromo(best), score: bestScore, depth: depthDone, nodes };
  }

  return { K, Q, R, B, N, P, WHITE, BLACK, START, fromFen, gen, legalMoves, make, undo, inCheck, attacked, keyOf, notation, Game, search, evaluate, mfrom, mto, mpromo, mflag, sqName };
});
