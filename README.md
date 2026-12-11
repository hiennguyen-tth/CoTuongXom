# Cờ Tướng Online

Chơi cờ tướng trên trình duyệt: đấu với máy (3 cấp độ) hoặc vào phòng đấu với người thật, có khán giả, đồng hồ, chat, xin hoà / xin thua / đấu lại, tự vào lại phòng khi rớt mạng.

- `public/xiangqi.js` — luật cờ + máy (dùng chung cho trình duyệt và server)
- `public/` — giao diện (HTML/CSS/JS thuần, không cần build)
- `server.js` — server Node: file tĩnh + phòng chơi qua WebSocket. **Server kiểm tra lại mọi nước đi**, nên không thể gửi nước sai luật hay đi hộ người khác.
- `test/` — kiểm thử luật (perft khớp số chuẩn) và kiểm thử server

## Chạy trên máy

```
npm install
npm start        # mở http://localhost:3000
npm test
```

## Deploy miễn phí lên Render

1. Tạo repo GitHub và đẩy thư mục này lên.
2. Vào https://dashboard.render.com → **New → Blueprint** → chọn repo. Render đọc `render.yaml` và tạo web service gói **Free**.
3. Xong sẽ có địa chỉ dạng `https://co-tuong-online.onrender.com`.

Giới hạn của gói Free cần biết:
- Server ngủ sau 15 phút không có ai truy cập; người vào đầu tiên phải chờ khoảng 1 phút. Trong lúc đó trang chưa tải được (kể cả chơi với máy).
- Phòng lưu trong bộ nhớ: server khởi động lại là mất các ván đang đấu.
- Có `Dockerfile` nếu muốn chạy ở nơi khác (Koyeb, Fly.io, VPS…).

## Luật đã cài

Đủ nước đi của 7 loại quân, cản mã, tượng không qua sông, pháo cần ngòi, cấm lộ mặt tướng, cấm tự để bị chiếu. Chiếu bí hoặc hết nước đi là thua. Lặp thế cờ 3 lần: bên chiếu mãi thua, còn lại hoà. 60 nước (120 lượt) không ăn quân là hoà.
Chưa cài: luật "đuổi mãi" (bắt quân liên tục không phải chiếu) — trường hợp này đang xử hoà.
