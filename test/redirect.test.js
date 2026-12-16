// Service cũ đặt REDIRECT_TO_ORIGIN: mọi trang 301 sang địa chỉ mới, /healthz vẫn trả 200.
process.env.PORT = 3978; process.env.REDIRECT_TO_ORIGIN = 'https://co-tuong-moi.onrender.com';
const assert = require('assert');
const http = require('http');
const { server } = require('../server.js');
const get = (p) => new Promise((res) => http.get('http://localhost:3978' + p, (r) => { r.resume(); r.on('end', () => res({ status: r.statusCode, location: r.headers.location })); }));
(async () => {
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual((await get('/healthz')).status, 200);
  const a = await get('/co-vua?room=ABCD');
  assert.strictEqual(a.status, 301);
  assert.strictEqual(a.location, 'https://co-tuong-moi.onrender.com/co-vua?room=ABCD');
  assert.strictEqual((await get('/')).location, 'https://co-tuong-moi.onrender.com/');
  console.log('redirect.test.js OK');
  server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
