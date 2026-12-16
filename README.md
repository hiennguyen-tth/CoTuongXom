# Cờ Online: cờ tướng, cờ úp, cờ vua, cờ tư lệnh, cờ vây, caro

Chơi trên trình duyệt: đấu với máy hoặc vào phòng đấu với người thật, có khán giả, đồng hồ, chat, xin hoà / xin thua / đấu lại, tự vào lại phòng khi rớt mạng.

Mỗi trò có một trang riêng: `/co-tuong`, `/co-up`, `/co-vua`, `/co-tu-lenh`, `/co-vay`, `/caro`.

## Cấu trúc

- `public/games/` — mỗi trò một engine luật độc lập (dùng chung cho trình duyệt, Web Worker và server):
  `xiangqi.js` (cờ tướng + cờ úp), `chess.js`, `commander.js`, `go.js`, `gomoku.js`.
- `public/games/registry.js` — API chung cho mọi trò: `initialize`, `getLegalMoves`, `validateMove`, `applyMove`, `undoMove`, `redoMove`, `getGameStatus`, `getWinner`.
- `public/app.js` — giao diện; không tự quyết nước hợp lệ, mọi thứ lấy từ engine.
- `server.js` — server Node: trang cho từng trò (tiêu đề, mô tả, canonical riêng), `sitemap.xml`, `robots.txt`, phòng chơi qua WebSocket. **Server kiểm tra lại mọi nước đi** bằng cùng engine. Cờ úp: server giữ bài và tự lật quân.
- `test/` — kiểm thử từng trò, API chung và server.

## Biến môi trường (tuỳ chọn)

- `SITE_URL` — địa chỉ chính thức (vd. tên miền riêng) để dùng trong canonical/sitemap.
- `GOOGLE_SITE_VERIFICATION` — mã xác minh Google Search Console (thẻ meta).
- `ADSENSE_CLIENT` — mã nhà xuất bản AdSense (mặc định `ca-pub-2330743593269954`; đặt `off` để tắt quảng cáo). Trang tự phục vụ `/ads.txt` và chèn mã AdSense vào mọi trang; chính sách bảo mật ở `/chinh-sach-bao-mat`.

## Chạy trên máy

```
npm install
npm start        # mở http://localhost:3000
npm test
```

## Deploy miễn phí lên Render

1. Tạo repo GitHub và đẩy thư mục này lên.
2. Vào https://dashboard.render.com → **New → Blueprint** → chọn repo. Render đọc `render.yaml` và tạo web service gói **Free**.
3. Xong sẽ có địa chỉ dạng `https://co-tuong-online-6w8z.onrender.com`.

Giới hạn của gói Free cần biết:
- Server ngủ sau 15 phút không có ai truy cập; người vào đầu tiên phải chờ khoảng 1 phút. Trong lúc đó trang chưa tải được (kể cả chơi với máy).
- Phòng lưu trong bộ nhớ: server khởi động lại là mất các ván đang đấu.
- Có `Dockerfile` nếu muốn chạy ở nơi khác (Koyeb, Fly.io, VPS…).

## Luật đã cài

**Cờ tướng:** đủ nước đi 7 loại quân, cản mã, tượng không qua sông, pháo cần ngòi, cấm lộ mặt tướng. Chiếu bí hoặc hết nước đi là thua. Lặp thế cờ 3 lần: bên chiếu mãi thua, còn lại hoà. 60 nước không ăn quân là hoà. Chưa cài luật "đuổi mãi" (đang xử hoà).

**Cờ úp:** trừ Tướng, 15 quân mỗi bên bị úp và xáo ngẫu nhiên. Quân úp đi theo vị trí xuất phát, đi xong thì lật. Sĩ, Tượng đã lật đi khắp bàn. Chơi với máy không có nút đi lại; máy chỉ nhìn các quân đã lật.

**Cờ vua (FIDE):** nhập thành, bắt tốt qua đường, phong cấp 4 lựa chọn. Lặp 3 lần / 50 nước: quyền yêu cầu hoà. Lặp 5 lần / 75 nước: tự hoà (trừ khi nước cuối chiếu hết). Hoà do pat, thế chết (kể cả Tượng hai bên cùng màu ô).

**Cờ tư lệnh:** bàn 11x12, 19 quân mỗi bên, địa hình biển/sông, phòng không, ăn tại chỗ. Mặc định theo tài liệu dự án: không chở quân/anh hùng (bật "luật nâng cao" khi tạo ván), máy bay không hạ cánh trong vùng phòng không, ăn mục tiêu trong vùng là đổi 1 lấy 1, ăn tàu ngoài biển là ném bom rồi về. Hoà: lặp 3 lần, 60 nước mỗi bên không ăn quân, quá 200 nước mỗi bên. Xem đầu `public/games/commander.js`.

**Cờ vây:** 9×9, 13×13, 19×19; bắt quân trước rồi mới xét tự sát (cấm tự sát); Ko đơn / superko vị trí / superko tình huống (mặc định); bỏ lượt, đánh dấu quân chết, chơi tiếp khi chưa thống nhất; tính điểm Trung Quốc (mặc định) hoặc Nhật, komi tuỳ chỉnh; dame và seki. Máy chơi cờ vây yếu.

**Caro:** 15×15 (mặc định) hoặc 19×19; Caro Việt Nam (mặc định, 5 quân bị chặn hai đầu không thắng), tự do, đúng 5, Renju (3-3, 4-4, quá 5 là nước cấm của bên đi trước, xét "ba thật" đệ quy theo luật RIF).
