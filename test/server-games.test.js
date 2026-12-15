// Kiểm thử server cho Cờ vây, Caro, yêu cầu hoà cờ vua, cấu hình theo phòng và các trang SEO.
process.env.PORT = 3979; process.env.EMPTY_ROOM_MS = 300;
process.env.GOOGLE_SITE_VERIFICATION = 'abcDEF123_-xyz';
const assert = require('assert');
const http = require('http');
const WebSocket = require('ws');
const { server, normConfig } = require('../server.js');
const C = require('../public/games/chess.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(20); } return false; };
function client(name) {
  return new Promise((res) => {
    const ws = new WebSocket('ws://localhost:3979/ws'); const c = { ws, room: null, chat: [], send: (o) => ws.send(JSON.stringify(o)) };
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'room') c.room = m; if (m.t === 'chat') c.chat.push(m); if (m.t === 'welcome') res(c); });
    ws.on('open', () => c.send({ t: 'hello', name }));
  });
}
const get = (p, headers) => new Promise((res) => http.get({ host: 'localhost', port: 3979, path: p, headers }, (r) => { let b = ''; r.on('data', (d) => b += d); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); }));
async function pair(type, config) {
  const a = await client('A'), b = await client('B');
  a.send({ t: 'create', type, config, minutes: 0, side: 'red' }); await until(() => a.room);
  b.send({ t: 'join', roomId: a.room.id }); await until(() => b.room && b.room.status === 'playing');
  return [a, b];
}
const settle = () => sleep(120);

(async () => {
  await sleep(100);
  /* ---------- cấu hình ---------- */
  assert.deepStrictEqual(normConfig('go', { size: 7, komi: 'x', scoring: 'x', ko: 'x' }), { size: 19, scoring: 'chinese', ko: 'situational', komi: 7.5 });
  assert.deepStrictEqual(normConfig('go', { size: 9, komi: 0.3, scoring: 'japanese' }), { size: 9, scoring: 'japanese', ko: 'situational', komi: 0.5 });
  assert.deepStrictEqual(normConfig('gomoku', { size: 99, rule: 'x' }), { size: 15, rule: 'vietnam' });
  assert.deepStrictEqual(normConfig('commander', { advanced: 'yes' }), { advanced: false });

  /* ---------- trang SEO ---------- */
  const home = await get('/', { host: 'example.test' });
  assert.strictEqual(home.status, 200);
  assert.ok(home.body.includes('<link rel="canonical" href="https://example.test/">'));
  assert.ok(home.body.includes('<meta name="google-site-verification" content="abcDEF123_-xyz">'));
  assert.ok(home.body.includes('<meta property="og:image" content="https://example.test/og.png">'));
  const pages = { '/co-tuong': 'xiangqi', '/co-up': 'jieqi', '/co-vua': 'chess', '/co-tu-lenh': 'commander', '/co-vay': 'go', '/caro': 'gomoku' };
  const titles = new Set();
  for (const [p, type] of Object.entries(pages)) {
    const r = await get(p, { host: 'example.test' });
    assert.strictEqual(r.status, 200, p);
    assert.ok(r.body.includes('<body data-type="' + type + '">'), p + ' chọn sẵn loại cờ');
    assert.ok(r.body.includes('<link rel="canonical" href="https://example.test' + p + '">'), p + ' canonical');
    const t = /<title>([^<]*)<\/title>/.exec(r.body)[1]; titles.add(t);
    assert.ok(/<h1 id="pageH1">[^<]*online<\/h1>/i.test(r.body), p + ' h1');
    assert.strictEqual(r.headers['x-robots-tag'], undefined);
  }
  assert.strictEqual(titles.size, 6, 'mỗi trang một tiêu đề riêng');
  const roomLink = await get('/co-vay?room=abcd1234');
  assert.strictEqual(roomLink.headers['x-robots-tag'], 'noindex', 'link phòng không cho lập chỉ mục');
  const sm = await get('/sitemap.xml', { host: 'example.test' });
  assert.strictEqual((sm.body.match(/<loc>/g) || []).length, 8);
  assert.ok((await get('/robots.txt', { host: 'example.test' })).body.includes('Sitemap: https://example.test/sitemap.xml'));
  /* ---------- AdSense: mã trên mọi trang, ads.txt, trang chính sách bảo mật ---------- */
  const pub = 'ca-pub-2330743593269954';
  for (const r of ['/', '/co-tuong', '/caro', '/chinh-sach-bao-mat']) {
    const pg = await get(r, { host: 'example.test' });
    assert.strictEqual(pg.status, 200, r);
    assert.ok(pg.body.includes('<meta name="google-adsense-account" content="' + pub + '">'), r);
    assert.ok(pg.body.includes('adsbygoogle.js?client=' + pub + '" crossorigin="anonymous"'), r);
  }
  const ads = await get('/ads.txt');
  assert.strictEqual(ads.status, 200);
  assert.strictEqual(ads.body, 'google.com, pub-2330743593269954, DIRECT, f08c47fec0942fa0\n');
  const pol = await get('/chinh-sach-bao-mat', { host: 'example.test' });
  assert.ok(pol.body.includes('<link rel="canonical" href="https://example.test/chinh-sach-bao-mat">'));
  assert.ok(pol.body.includes('adssettings.google.com') && pol.body.includes('cookie'));
  assert.ok(sm.body.includes('<loc>https://example.test/chinh-sach-bao-mat</loc>'));
  assert.ok(home.body.includes('href="/chinh-sach-bao-mat"'));
  /* ---------- bài hướng dẫn luật + liên hệ trên từng trang ---------- */
  const H2 = { '/': 'Cách chơi trên Cờ Online', '/co-tuong': 'Luật chơi cờ tướng', '/co-up': 'Luật chơi cờ úp', '/co-vua': 'Luật chơi cờ vua',
    '/co-tu-lenh': 'Luật chơi cờ tư lệnh', '/co-vay': 'Luật chơi cờ vây', '/caro': 'Luật chơi cờ caro' };
  for (const r of Object.keys(H2)) {
    const pg = await get(r, { host: 'example.test' });
    assert.ok(pg.body.includes('<h2>' + H2[r] + '</h2>'), 'bài hướng dẫn ' + r);
    assert.ok(!pg.body.includes('<!--GUIDE-->'), r);
    for (const other of Object.keys(H2)) if (other !== r) assert.ok(!pg.body.includes('<h2>' + H2[other] + '</h2>'), r + ' không lẫn bài ' + other);
    assert.ok(pg.body.includes('mailto:nguyenvanhien200895@gmail.com'), 'email liên hệ ' + r);
    const words = pg.body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    assert.ok(words > 450, r + ' có đủ nội dung chữ (' + words + ' từ)');
  }
  assert.ok(pol.body.includes('mailto:nguyenvanhien200895@gmail.com'));
  const idx = await get('/index.html?room=x'); assert.strictEqual(idx.status, 301); assert.strictEqual(idx.headers.location, '/?room=x');
  assert.strictEqual((await get('/games/go.js')).status, 200); assert.strictEqual((await get('/games/registry.js')).status, 200);
  assert.strictEqual((await get('/co-vay/../server.js')).status, 404);

  /* ---------- Caro ---------- */
  let [a, b] = await pair('gomoku', { size: 15, rule: 'freestyle' });
  assert.deepStrictEqual(a.room.config, { size: 15, rule: 'freestyle' });
  const R = (r, c) => r * 15 + c;
  b.send({ t: 'move', sq: R(0, 0) }); await settle(); assert.strictEqual(a.room.moves.length, 0, 'sai lượt bị từ chối');
  for (let i = 0; i < 4; i++) {
    a.send({ t: 'move', sq: R(7, 3 + i) }); await until(() => b.room.moves.length === 2 * i + 1);
    b.send({ t: 'move', sq: R(7, 3 + i) }); await settle(); assert.strictEqual(a.room.moves.length, 2 * i + 1, 'đặt đè bị từ chối');
    b.send({ t: 'move', sq: R(9, 3 + i) }); await until(() => a.room.moves.length === 2 * i + 2);
  }
  a.send({ t: 'move', sq: R(7, 7) }); await until(() => b.room.status === 'over');
  assert.strictEqual(b.room.result.winner, 'red'); assert.strictEqual(b.room.result.reason, 'five');
  a.ws.close(); b.ws.close();

  /* ---------- Cờ vây: bỏ lượt, đếm điểm, đánh dấu chết, chơi tiếp, đồng ý ---------- */
  [a, b] = await pair('go', { size: 9, komi: 6.5, scoring: 'chinese' });
  assert.strictEqual(a.room.phase, 'PLAYING');
  a.send({ t: 'move', sq: 40 }); await until(() => b.room.moves.length === 1);
  b.send({ t: 'move', sq: 41 }); await until(() => a.room.moves.length === 2);
  a.send({ t: 'move', pass: true }); await until(() => b.room.moves.length === 3);
  b.send({ t: 'move', pass: true }); await until(() => a.room.phase === 'SCORING');
  assert.ok(a.room.score && typeof a.room.score.black === 'number');
  a.send({ t: 'move', sq: 0 }); await settle(); assert.strictEqual(b.room.moves.length, 4, 'đang đếm điểm thì không đặt quân');
  a.send({ t: 'markDead', sq: 41 }); await until(() => b.room.dead.length === 1);
  const scoreDead = b.room.score;
  a.send({ t: 'acceptScore' }); await until(() => b.room.scoreAccept.includes('red'));
  b.send({ t: 'markDead', sq: 41 }); await until(() => a.room.dead.length === 0);
  assert.deepStrictEqual(a.room.scoreAccept, [], 'đổi đánh dấu thì huỷ đồng ý');
  b.send({ t: 'resumePlay' }); await until(() => a.room.phase === 'PLAYING');
  assert.ok(a.chat.some((m) => m.sys && m.text.includes('chơi tiếp')));
  await sleep(50);
  const L = a.room.moves.length;
  (L % 2 === 0 ? a : b).send({ t: 'move', pass: true }); await until(() => a.room.moves.length === L + 1);
  (L % 2 === 0 ? b : a).send({ t: 'move', pass: true }); await until(() => a.room.phase === 'SCORING');
  a.send({ t: 'markDead', sq: 41 }); await until(() => b.room.dead.length === 1);
  a.send({ t: 'acceptScore' }); b.send({ t: 'acceptScore' }); await until(() => a.room.status === 'over');
  assert.strictEqual(a.room.result.reason, 'score');
  assert.strictEqual(a.room.result.winner, 'red', 'quân Trắng duy nhất chết: Đen có cả bàn 81 điểm, hơn komi');
  assert.strictEqual(scoreDead.black, 81); assert.strictEqual(scoreDead.white, 6.5);
  a.ws.close(); b.ws.close();

  /* ---------- Cờ vua: yêu cầu hoà chỉ khi engine cho phép, đúng lượt ---------- */
  [a, b] = await pair('chess');
  const sq = (n) => (8 - +n[1]) * 8 + (n.charCodeAt(0) - 97);
  const seq = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1'];
  a.send({ t: 'claimDraw' }); await settle(); assert.strictEqual(b.room.status, 'playing', 'chưa có quyền thì không hoà');
  for (let i = 0; i < seq.length; i++) {
    const p = i % 2 === 0 ? a : b, m = seq[i];
    p.send({ t: 'move', from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)) }); await until(() => a.room.moves.length === i + 1);
  }
  b.send({ t: 'move', from: sq('f6'), to: sq('g8') }); await until(() => a.room.moves.length === 8);
  assert.strictEqual(a.room.status, 'playing', 'lặp 3 lần không tự hoà');
  b.send({ t: 'claimDraw' }); await settle(); assert.strictEqual(a.room.status, 'playing', 'không phải lượt thì không yêu cầu được');
  a.send({ t: 'claimDraw' }); await until(() => b.room.status === 'over');
  assert.deepStrictEqual(b.room.result, { winner: null, reason: 'repetition' });
  a.ws.close(); b.ws.close();

  /* ---------- Cờ tư lệnh: cấu hình nâng cao lưu theo phòng ---------- */
  [a, b] = await pair('commander', { advanced: true });
  assert.deepStrictEqual(b.room.config, { advanced: true });
  a.ws.close(); b.ws.close();

  console.log('server games OK');
  server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
