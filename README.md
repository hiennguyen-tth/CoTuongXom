# Cờ Online: cờ tướng, cờ úp, cờ vua, cờ tư lệnh

Chơi trên trình duyệt: đấu với máy (3 cấp độ) hoặc vào phòng đấu với người thật, có khán giả, đồng hồ, chat, xin hoà / xin thua / đấu lại, tự vào lại phòng khi rớt mạng.

- `public/xiangqi.js` — luật cờ tướng và cờ úp + máy
- `public/chess.js` — luật cờ vua + máy
- `public/commander.js` — luật cờ tư lệnh + máy (đầu file liệt kê nguồn luật và các chỗ đã giản lược)
- `public/` — giao diện (HTML/CSS/JS thuần, không cần build)
- `server.js` — server Node: file tĩnh + phòng chơi qua WebSocket. **Server kiểm tra lại mọi nước đi** bằng cùng bộ luật. Với cờ úp, server giữ bài và tự lật quân; trình duyệt không bao giờ nhận được quân còn úp.
- `test/` — kiểm thử luật (perft cờ tướng và cờ vua khớp số chuẩn) và kiểm thử server
- `MARKETING.md` — nơi có thể giới thiệu, bài đăng mẫu, việc cần làm về SEO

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

**Cờ tướng:** đủ nước đi 7 loại quân, cản mã, tượng không qua sông, pháo cần ngòi, cấm lộ mặt tướng. Chiếu bí hoặc hết nước đi là thua. Lặp thế cờ 3 lần: bên chiếu mãi thua, còn lại hoà. 60 nước không ăn quân là hoà. Chưa cài luật "đuổi mãi" (đang xử hoà).

**Cờ úp:** trừ Tướng, 15 quân mỗi bên bị úp và xáo ngẫu nhiên. Quân úp đi theo vị trí xuất phát, đi xong thì lật. Sĩ, Tượng đã lật đi khắp bàn. Quân úp bị ăn được lật cho cả hai bên xem (nhiều nơi chỉ cho bên ăn xem). Chơi với máy thì bài nằm trên trình duyệt, nên không có nút đi lại; máy chỉ nhìn các quân đã lật.

**Cờ vua:** đủ nhập thành, bắt tốt qua đường, phong cấp (chọn quân). Hoà do pat, lặp 3 lần, 50 nước, hoặc không đủ quân chiếu hết.

**Cờ tư lệnh:** bàn 11x12, 19 quân mỗi bên, địa hình biển/sông, phòng không, ăn tại chỗ, quân anh hùng, chở quân. Bắt Tư lệnh để thắng. Đã giản lược: mỗi lượt chỉ một nhóm quân rời chồng; chưa có chế độ tính điểm; một số điểm các nguồn luật nói khác nhau đã phải chọn một cách (xem đầu `public/commander.js`). Thế xếp quân ban đầu chỉ có một nguồn có toạ độ.
