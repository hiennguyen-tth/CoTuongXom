/* Luật Cờ tư lệnh (Commander Chess, tác giả Nguyễn Quí Hải) + máy tìm nước đi.
 * Dùng chung cho trình duyệt (biến toàn cục Commander), Web Worker (importScripts) và server Node (require).
 *
 * NGUỒN LUẬT ĐÃ TRA CỨU (Wikipedia không truy cập được từ môi trường viết mã này):
 *   [A] https://commanderchess.app/cach-choi  và  https://commanderchess.app/quan-co   (tiếng Việt, theo Điều 2–13)
 *   [B] https://en.doc.boardgamearena.com/Gamehelpcommanderchess  và  https://en.boardgamearena.com/gamepanel?game=commanderchess
 *   [C] https://www.chess.com/forum/view/chess-variants/commander-chess-not-my-variant   (thế xếp quân có toạ độ)
 *   [D] https://haiduongblog.wordpress.com/2012/06/11/tham-din/   (bản luật "phiên bản mới có bổ sung")
 *   [E] https://rulespal.com/commander-chess/rulebook
 *
 * ============================== CẤU HÌNH (15/12/2026) ==============================
 * Mặc định (new Game() hoặc new Game({})) theo tài liệu dự án "AUDIT & IMPLEMENT GAME RULE ENGINES", bản đầu:
 *   - KHÔNG chở quân, xếp chồng, quân anh hùng (bật bằng {advanced: true}).
 *   - Phòng không: máy bay không HẠ CÁNH trong vùng; ăn mục tiêu nằm trong vùng = đổi 1 lấy 1; bay xuyên vùng được.
 *     Vùng phòng không của CHÍNH quân bị tấn công không tính (chủ dự án chọn 15/12/2026), nên Không quân ăn tàu
 *     ngoài biển là ném bom rồi về chỗ cũ, trừ khi con tàu đó nằm trong vùng của quân phòng không KHÁC.
 *   - Không quân ăn quân trên bộ thì chiếm chỗ; chỉ ăn tại chỗ khi mục tiêu ở biển (cột a, b).
 *   - Các luật "cấm bay xuyên vùng", "máy bay đứng trong vùng hết lượt thì cháy", "Không quân ăn tại chỗ trên bộ"
 *     chỉ bật bằng {airExtras: true}.
 *   - Hoà: lặp thế 3 lần; 60 nước mỗi bên (120 nước-đơn) không ăn quân; quá 200 nước mỗi bên (400 nước-đơn).
 * Phần mô tả bên dưới là toàn bộ luật khi bật {advanced: true, airExtras: true}.
 *
 * ============================== RULES IMPLEMENTED ==============================
 * BÀN CỜ [A]: 11 cột (a–k) x 12 hàng (1–12), quân đứng trên giao điểm. Cột a, b là biển; cột c là bờ biển
 *   (cả tàu lẫn quân bộ đứng được); sông nằm GIỮA hàng 6 và hàng 7; hai ngầm ở cột f và cột h; bốn điểm
 *   cửa sông d6, e6, d7, e7 (tàu và quân bộ đều đứng được). Còn lại là đất liền.
 * THẾ XẾP [C] (Đỏ ở dưới, đi trước; Xanh đối xứng qua sông): Tư lệnh g1; Hải quân b2, c4; Không quân e2, i2;
 *   Sở chỉ huy f2, h2; Pháo binh d3, j3; Tên lửa g3; Cao xạ e4, i4; Xe tăng f4, h4; Bộ binh c5, k5;
 *   Công binh d5, j5; Dân quân g5. Mỗi bên 19 quân.
 * CÁCH ĐI / ĂN (tầm ăn = tầm đi trừ khi ghi khác) [A][B][C][D]:
 *   Tư lệnh   : đi dọc/ngang xa tuỳ ý khi đường trống; chỉ ăn quân sát cạnh (dọc/ngang).
 *   Bộ binh, Công binh, Cao xạ : 1 bước dọc/ngang.          Dân quân : 1 bước mọi hướng.
 *   Xe tăng   : 1–2 bước dọc/ngang, bị cản (cả khi ăn).
 *   Tên lửa   : 1–2 bước dọc/ngang hoặc 1 bước chéo, bị cản.
 *   Pháo binh : 1–3 bước mọi hướng; đi thì bị cản, ăn thì bắn vượt qua quân đứng giữa.
 *   Không quân: 1–4 bước mọi hướng, bay qua đầu mọi quân; đáp được trên đất liền, bờ biển hoặc tàu mình.
 *   Hải quân  : 1–4 bước mọi hướng trên mặt nước (a, b, c, cửa sông), đường đi phải là nước và trống;
 *               ăn tàu địch trong 4 bước, ăn quân khác trong 3 bước.
 *   Sở chỉ huy: đứng yên, không ăn quân; chỉ Tư lệnh vào được.
 * ĐỊA HÌNH: quân bộ không xuống biển (trừ khi lên tàu mình); tàu chỉ ở trên nước; máy bay không đáp xuống biển.
 * QUA SÔNG [A][C][D]: quân nặng (Pháo binh, Cao xạ, Tên lửa) chỉ được đi qua sông theo đường thẳng dọc ở ngầm
 *   cột f hoặc h; ngoại lệ: được qua sông ở bất kỳ đâu khi ĂN một quân bên kia sông (chiếm chỗ), hoặc khi
 *   được Công binh chở. Các quân khác lội sông tự do.
 * ĂN TẠI CHỖ [A][B][D]: quân bộ ăn quân ở ô biển (a, b) thì đứng yên; tàu ăn quân ở sâu trong đất liền thì đứng
 *   yên; nếu ô bị ăn là ô mà quân ăn đứng được (bờ biển, cửa sông…) thì phải chiếm chỗ. Không quân được chọn:
 *   chiếm chỗ hoặc "ném bom rồi về chỗ cũ" (ăn tại chỗ), riêng ăn Không quân địch thì phải chiếm chỗ.
 * PHÒNG KHÔNG [A][B][C][D]: Cao xạ bán kính 1, Tên lửa bán kính 2 (2 bước thẳng, 1 bước chéo), Hải quân bán
 *   kính 1 (vùng tròn dx²+dy² <= r², gồm cả ô quân đó đứng). Không quân (chưa anh hùng):
 *   - không được đi/đáp tới ô nào nếu đường bay hoặc ô đến chạm vùng phòng không địch (trừ những vùng mà nó
 *     đang đứng sẵn bên trong – tức là được bay RA khỏi vùng);
 *   - ăn một quân nằm trong vùng phòng không = "cảm tử, một đổi một": quân bị ăn và máy bay (cùng quân nó chở)
 *     đều bị loại; chỉ hợp lệ khi mọi vùng mà đường bay chạm tới đều phủ cả ô mục tiêu, nếu không thì không ăn được;
 *   - máy bay đang đứng trong vùng phòng không địch (do địch tiến quân tới) mà hết lượt mình vẫn còn ở đó thì cháy [A].
 * ANH HÙNG [A][B][C][D]: sau mỗi nước, mọi quân của bên vừa đi đang chiếu Tư lệnh địch thành anh hùng đến hết
 *   ván: tầm đi/ăn +1 và được đi chéo; vùng phòng không +1; Không quân anh hùng "tàng hình" – không bị phòng không.
 * TƯ LỆNH [A][B][C]: hai Tư lệnh không được nhìn thẳng nhau trên một đường dọc/ngang trống (bên nào đi nước làm
 *   lộ mặt là phạm luật; Tư lệnh cũng không được trượt ngang qua tầm nhìn của Tư lệnh địch). Luật này chỉ áp dụng
 *   khi cả hai Tư lệnh đứng một mình (không ở trong Sở chỉ huy/xe tăng/máy bay/tàu) [E].
 *   Sở chỉ huy đang có Tư lệnh không bị Bộ binh, Dân quân, Cao xạ, Tên lửa ăn [B][D].
 * CHỞ QUÂN [A][B][C]: Hải quân chở tối đa 2 quân trong {Không quân (<=1), Xe tăng, Bộ binh, Dân quân, Tư lệnh};
 *   Không quân chở tối đa 2 trong {Xe tăng (<=1), Bộ binh, Dân quân, Tư lệnh}; Xe tăng chở 1 trong {Bộ binh, Dân
 *   quân, Tư lệnh}; Công binh chở 1 trong {Pháo binh, Cao xạ, Tên lửa}; Sở chỉ huy chứa Tư lệnh. Chồng tối đa 3.
 *   Lên xe = đi vào ô quân mình (mất một lượt). Chồng đi theo cách đi của quân chở. Ăn quân chở là ăn cả chồng.
 * CHIẾU [A][B]: bắt buộc chống chiếu (nước đi để Tư lệnh mình bị ăn là không hợp lệ).
 * KẾT THÚC: 'checkmate' (bị chiếu, hết nước – bên chiếu thắng); 'stalemate' (không bị chiếu nhưng hết nước:
 *   bên hết nước THUA [B][C]); 'commander_captured' (Tư lệnh bị ăn – chỉ xảy ra với thế cờ dựng tay);
 *   hoà: 'repetition' (lặp thế 3 lần), 'fifty' (120 nước-đơn liên tiếp không ăn quân, theo tài liệu dự án),
 *   'move_limit' (quá 400 nước-đơn).
 *
 * ======================= SIMPLIFIED OR NOT IMPLEMENTED =======================
 *  1. TRIỂN KHAI: luật thật cho các quân trong một chồng tách ra đi theo nhiều hướng TRONG CÙNG một lượt (ăn tới 3
 *     quân). Ở đây mỗi lượt chỉ MỘT nhóm rời chồng: cả chồng, một quân, hoặc một nhóm con hợp lệ; phần còn lại ở
 *     nguyên chỗ (và phải là một chồng hợp lệ đứng được trên ô đó).
 *  2. Chế độ "chiến thuật"/tính điểm (thắng khi diệt 2 Hải quân, 2 Không quân, hoặc 2 Bộ binh + 2 Xe tăng + 2 Pháo)
 *     KHÔNG cài; chỉ có chế độ "tổng lực" (bắt Tư lệnh). Không tính điểm, không tính giờ.
 *  3. "Quân cuối cùng bảo vệ Tư lệnh cũng được phong anh hùng" [D]: KHÔNG cài. Tư lệnh và Sở chỉ huy không thành anh hùng.
 *  4. Anh hùng "được đi chéo": các nguồn khác nhau về tầm chéo ([C]: chỉ +1 mỗi hướng; [A][B]: +1 và đi chéo).
 *     Ở đây: tầm +1 và đi chéo với cùng tầm đó; riêng Tên lửa anh hùng: thẳng 3, chéo 2.
 *  5. Hải quân: [B] nói tàu "nhảy" qua quân khác, [A] nói bị cản. Ở đây: ĐI thì bị cản, BẮN (ăn) thì vượt qua
 *     quân đứng giữa như pháo. Tên lửa ăn bị cản (theo [A]).
 *  6. Sở chỉ huy có Tư lệnh bị ăn: [A] nói chỉ phá được Sở chỉ huy, [D] nói diệt luôn Tư lệnh. Ở đây theo luật
 *     chung "ăn quân chở là ăn cả chồng" (Tư lệnh bị diệt), kèm bảo vệ trước 4 loại quân nhẹ như [B].
 *  7. Công binh ở đây chở quân nặng đi bất kỳ đâu (không chỉ đúng một bước qua sông như [B]); không có khái niệm
 *     "bắc cầu rồi quân nặng đi theo sau" của [D]. Công binh không lên được xe tăng/máy bay/tàu [A].
 *  8. Xe tăng chở đúng 1 quân [A][C] (không theo [B]: 1 Bộ binh + 1 quân nữa).
 *  9. Phòng không: không cho máy bay bay "tự sát" vào vùng phòng không mà không ăn quân. Máy bay đang được tàu
 *     chở thì không bị cháy. Quân phòng không đang được chở (vd Cao xạ trên Công binh) vẫn có vùng phòng không.
 * 10. Quân chắn giữa hai Tư lệnh: mọi ô có quân đều tính là chắn (không cài ngoại lệ "tàu ở bờ biển không chắn" của [A]).
 * 11. Tư lệnh đi xa tuỳ ý ([B] ghi tầm 10). Tư lệnh đứng một mình được ăn Tư lệnh địch đang lộ mặt ở mọi khoảng cách.
 * 12. Quân đứng trên tàu/xe cũng được ăn tại chỗ theo tầm của chính nó nếu mục tiêu là ô nó không đứng được.
 * 13. Quy ước chung cho "chiếm chỗ hay tại chỗ": nếu quân ăn đứng được ở ô mục tiêu và đường tới đó hợp địa hình thì
 *     PHẢI chiếm chỗ (extra 0), nếu không thì ăn tại chỗ (extra 8) – kể cả trường hợp hiếm là tàu bắn tàu mà giữa
 *     hai tàu có ô đất liền. Chỉ Không quân mới có cả hai lựa chọn cho cùng một mục tiêu.
 * 14. Vùng phòng không là hình tròn dx²+dy² <= r² cho mọi bán kính (r = 3 của Tên lửa anh hùng là suy rộng, nguồn không nêu).
 *
 * ================================ GIAO DIỆN ================================
 * Ô = hàng*11 + cột; hàng 0 là hàng 12 (phía Xanh), hàng 11 là hàng 1 (phía Đỏ); cột 0 là cột a.
 * Quân = loại | màu. Màu: RED = 0 (đi trước), BLUE = 8. Vì có 11 loại quân nên hằng số LOẠI là bội của 16
 *   (COMMANDER = 16, INFANTRY = 32, … HEADQUARTERS = 176) để "loại | màu" không đụng bit màu 8.
 *   ptype(p) = p & 0xF0, pcolor(p) = p & 8. TYPE_NAMES_VI[loại], TYPE_ABBR[loại] tra theo hằng số loại.
 * play(from, to, extra): extra bỏ trống/0 = lựa chọn mặc định (extra nhỏ nhất) của cặp from/to – kể cả khi lựa chọn
 *   duy nhất là ăn tại chỗ (8) hay cảm tử (16); extra khác 0 thì phải khớp chính xác một nước trong legal().
 * Nước đi = from | to<<8 | extra<<16.  extra: bit 0–2 = mặt nạ các quân trong chồng rời ô (bit i = phần tử i của
 *   cells().stack; 0 = cả chồng), 8 = ăn tại chỗ, 16 = Không quân cảm tử. extra = 0 là nước thường.
 * VẼ BÀN CỜ: terrain(sq) -> 'sea' (cột a, b) | 'river' (4 điểm cửa sông d6, e6, d7, e7) | 'land'.
 *   COAST_COL = 2 (cột c: bờ biển). RIVER_ROWS = [5, 6]: sông chảy GIỮA hai hàng lưới này (hàng 7 và hàng 6).
 *   bridges = [{col, a, b}]: mỗi ngầm nối ô a (hàng lưới 5) với ô b (hàng lưới 6) – vẽ như cây cầu qua sông.
 *   navyOk(sq) / landOk(sq): tàu / quân bộ có đứng được ô đó không.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Commander = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const COLS = 11, ROWS = 12, NSQ = 132;
  const COMMANDER = 16, INFANTRY = 32, TANK = 48, MILITIA = 64, ENGINEER = 80, ARTILLERY = 96, ANTI_AIR = 112,
    MISSILE = 128, AIR_FORCE = 144, NAVY = 160, HEADQUARTERS = 176;
  const RED = 0, BLUE = 8, HERO = 1; // HERO: bit nội bộ trong mảng bàn cờ; cells() tách ra thành mảng heroic
  const STAY = 8, KAMIKAZE = 16;
  const ptype = (p) => p & 0xF0, pcolor = (p) => p & 8;
  const TYPES = [COMMANDER, INFANTRY, TANK, MILITIA, ENGINEER, ARTILLERY, ANTI_AIR, MISSILE, AIR_FORCE, NAVY, HEADQUARTERS];
  const TYPE_NAMES_VI = [], TYPE_ABBR = [];
  [['Tư lệnh', 'TL'], ['Bộ binh', 'B'], ['Xe tăng', 'T'], ['Dân quân', 'D'], ['Công binh', 'C'], ['Pháo binh', 'P'],
    ['Cao xạ', 'CX'], ['Tên lửa', 'L'], ['Không quân', 'K'], ['Hải quân', 'H'], ['Sở chỉ huy', 'S']]
    .forEach((x, i) => { TYPE_NAMES_VI[TYPES[i]] = x[0]; TYPE_ABBR[TYPES[i]] = x[1]; });
  const mfrom = (m) => m & 255, mto = (m) => (m >> 8) & 255, mextra = (m) => m >> 16;
  const mk = (from, to, extra) => from | to << 8 | (extra || 0) << 16;

  /* ---------------- Địa hình ---------------- */
  const RIVER_ROWS = [5, 6], COAST_COL = 2;
  const NAVY_OK = new Uint8Array(NSQ), LAND_OK = new Uint8Array(NSQ);
  for (let s = 0; s < NSQ; s++) {
    const r = (s / COLS) | 0, c = s % COLS;
    LAND_OK[s] = c >= 2 ? 1 : 0;
    NAVY_OK[s] = (c <= 2 || ((r === 5 || r === 6) && (c === 3 || c === 4))) ? 1 : 0;
  }
  const onBoard = (s) => Number.isInteger(s) && s >= 0 && s < NSQ;
  const navyOk = (s) => onBoard(s) && NAVY_OK[s] === 1, landOk = (s) => onBoard(s) && LAND_OK[s] === 1;
  function terrain(s) {
    if (!onBoard(s)) return null;
    if (s % COLS < 2) return 'sea';
    return NAVY_OK[s] && s % COLS > 2 ? 'river' : 'land';
  }
  const BRIDGE_COLS = [5, 7];
  const bridges = BRIDGE_COLS.map((col) => ({ col, a: 5 * COLS + col, b: 6 * COLS + col }));
  const sqName = (s) => 'abcdefghijk'[s % COLS] + (ROWS - ((s / COLS) | 0));
  function sqOf(name) {
    const m = /^([a-k])(\d{1,2})$/.exec(String(name));
    if (!m) return -1;
    const rank = +m[2];
    return rank >= 1 && rank <= ROWS ? (ROWS - rank) * COLS + (m[1].charCodeAt(0) - 97) : -1;
  }

  /* ---------------- Chồng quân ---------------- */
  // Ô bàn cờ: 0 hoặc mảng (bất biến) [quân chở, quân được chở...]. Mỗi phần tử = loại | màu | HERO.
  const RANK = []; // thứ bậc quân chở
  TYPES.forEach((t) => { RANK[t] = 1; });
  RANK[NAVY] = 6; RANK[AIR_FORCE] = 5; RANK[TANK] = 4; RANK[ENGINEER] = 3; RANK[HEADQUARTERS] = 2;
  // Trả về chồng đã xếp thứ tự chuẩn (quân chở đứng đầu) hoặc null nếu tổ hợp không hợp lệ.
  function validStack(list) {
    const n = list.length;
    if (n === 1) return list;
    if (n === 0 || n > 3) return null;
    const a = list.slice();
    for (let i = 1; i < n; i++) { // sắp xếp chèn, ổn định, giảm dần theo thứ bậc
      const x = a[i]; let j = i - 1;
      while (j >= 0 && RANK[a[j] & 0xF0] < RANK[x & 0xF0]) { a[j + 1] = a[j]; j--; }
      a[j + 1] = x;
    }
    const lead = a[0] & 0xF0, col = a[0] & 8;
    let af = 0, tk = 0;
    for (let i = 1; i < n; i++) {
      const p = a[i], t = p & 0xF0;
      if ((p & 8) !== col) return null;
      if (lead === NAVY) {
        if (t === AIR_FORCE) { if (++af > 1) return null; } else if (t !== TANK && t !== INFANTRY && t !== MILITIA && t !== COMMANDER) return null;
      } else if (lead === AIR_FORCE) {
        if (t === TANK) { if (++tk > 1) return null; } else if (t !== INFANTRY && t !== MILITIA && t !== COMMANDER) return null;
      } else if (lead === TANK) {
        if (n !== 2 || (t !== INFANTRY && t !== MILITIA && t !== COMMANDER)) return null;
      } else if (lead === ENGINEER) {
        if (n !== 2 || (t !== ARTILLERY && t !== ANTI_AIR && t !== MISSILE)) return null;
      } else if (lead === HEADQUARTERS) {
        if (n !== 2 || t !== COMMANDER) return null;
      } else return null;
    }
    return a;
  }
  const standOk = (lead, s) => ((lead & 0xF0) === NAVY ? NAVY_OK[s] : LAND_OK[s]) === 1;

  function startBoard() {
    const b = new Array(NSQ).fill(0);
    const put = (names, type) => {
      for (const nm of names.split(' ')) {
        const s = sqOf(nm), r = (s / COLS) | 0, c = s % COLS;
        b[s] = [type | RED]; b[(ROWS - 1 - r) * COLS + c] = [type | BLUE];
      }
    };
    put('g1', COMMANDER); put('b2 c4', NAVY); put('e2 i2', AIR_FORCE); put('f2 h2', HEADQUARTERS);
    put('d3 j3', ARTILLERY); put('g3', MISSILE); put('e4 i4', ANTI_AIR); put('f4 h4', TANK);
    put('c5 k5', INFANTRY); put('d5 j5', ENGINEER); put('g5', MILITIA);
    return b;
  }
  // Cấu hình luật. Mặc định theo tài liệu dự án (bản đầu): không chở quân/xếp chồng/anh hùng,
  // phòng không chỉ cấm HẠ CÁNH trong vùng, Không quân chỉ "ném bom về chỗ cũ" khi ăn tàu ngoài biển.
  //   advanced: true  -> bật chở quân, xếp chồng, quân anh hùng.
  //   airExtras: true -> bật thêm: cấm bay xuyên vùng phòng không, máy bay đứng trong vùng hết lượt thì cháy,
  //                      Không quân được chọn ăn tại chỗ khi ăn quân trên bộ.
  const DEFAULT_CONFIG = { advanced: false, airExtras: false };
  function normConfig(c) { c = c || {}; return { advanced: c.advanced === true, airExtras: c.airExtras === true }; }
  const NO_PROGRESS_PLIES = 120; // 60 nước mỗi bên không ăn quân -> hoà
  const MAX_PLIES = 400;         // quá 200 nước mỗi bên -> hoà
  function newPos(b, side, cfg) { cfg = normConfig(cfg); return { b, side, half: 0, z0: null, z8: null, adv: cfg.advanced, airx: cfg.airExtras }; }
  function cmdSq(pos, color) {
    const b = pos.b, want = COMMANDER | color;
    for (let s = 0; s < NSQ; s++) {
      const x = b[s];
      if (!x || (x[0] & 8) !== color) continue;
      for (let i = 0; i < x.length; i++) if ((x[i] & 0xF8) === want) return s;
    }
    return -1;
  }

  /* ---------------- Vùng phòng không ---------------- */
  // z[sq] = mặt nạ bit các quân phòng không của bên `def` phủ ô đó (mỗi quân phòng không một bit).
  function zones(pos, def) {
    let z = def ? pos.z8 : pos.z0;
    if (z) return z;
    z = new Int32Array(NSQ);
    const own = new Int32Array(NSQ); // own[sq] = các bit vùng do chính quân đứng ở ô sq tạo ra
    z.own = own;
    const b = pos.b; let id = 0;
    for (let s = 0; s < NSQ; s++) {
      const x = b[s];
      if (!x || (x[0] & 8) !== def) continue;
      for (let k = 0; k < x.length; k++) {
        const p = x[k], t = p & 0xF0;
        let rad = t === MISSILE ? 2 : (t === ANTI_AIR || t === NAVY) ? 1 : 0;
        if (!rad) continue;
        rad += p & 1;
        const bit = 1 << id++, r0 = (s / COLS) | 0, c0 = s % COLS, r2 = rad * rad;
        own[s] |= bit;
        for (let dr = -rad; dr <= rad; dr++) {
          const r = r0 + dr; if (r < 0 || r >= ROWS) continue;
          for (let dc = -rad; dc <= rad; dc++) {
            const c = c0 + dc;
            if (c >= 0 && c < COLS && dr * dr + dc * dc <= r2) z[r * COLS + c] |= bit;
          }
        }
      }
    }
    if (def) pos.z8 = z; else pos.z0 = z;
    return z;
  }
  const airZone = (game, sq, defender) => zones(game.pos, defender === 'red' || defender === RED ? RED : BLUE)[sq] !== 0;

  /* ---------------- Sinh nước đi ---------------- */
  const DR = [-1, 1, 0, 0, -1, -1, 1, 1], DC = [0, 0, -1, 1, -1, 1, -1, 1];
  // Tư lệnh đứng một mình ở ô t có nhìn thẳng Tư lệnh địch (đứng một mình ở ec) không; ô `skip` coi như trống.
  function faces(b, t, ec, skip) {
    const r1 = (t / COLS) | 0, c1 = t % COLS, r2 = (ec / COLS) | 0, c2 = ec % COLS;
    let step;
    if (r1 === r2) step = c2 > c1 ? 1 : -1; else if (c1 === c2) step = r2 > r1 ? COLS : -COLS; else return false;
    for (let s = t + step; s !== ec; s += step) if (b[s] && s !== skip) return false;
    return true;
  }
  // Sinh nước cho một nhóm `group` (cả chồng nếu mask = 0) rời ô s. dirOnly >= 0: chỉ một hướng; tgt >= 0: chỉ nước ăn vào ô tgt.
  function genGroup(pos, s, cell, group, mask, out, dirOnly, tgt) {
    const b = pos.b, lead = group[0], ty = lead & 0xF0, hero = lead & 1, color = lead & 8;
    if (ty === HEADQUARTERS) return;
    const n = group.length, canStay = mask === 0 || (n === 1 && lead !== cell[0]);
    let mO, mD, cO, cD;
    if (ty === COMMANDER) { mO = 11; mD = 0; cO = 1; cD = 0; }
    else {
      if (ty === TANK) { mO = 2; mD = 0; }
      else if (ty === MISSILE) { mO = 2; mD = 1; }
      else if (ty === ARTILLERY) { mO = 3; mD = 3; }
      else if (ty === AIR_FORCE || ty === NAVY) { mO = 4; mD = 4; }
      else if (ty === MILITIA) { mO = 1; mD = 1; }
      else { mO = 1; mD = 0; }
      if (hero) { mO++; mD = ty === MISSILE ? mD + 1 : mO; }
      cO = mO; cD = mD;
    }
    const r0 = (s / COLS) | 0, c0 = s % COLS, base = s | mask << 16;
    const isAF = ty === AIR_FORCE, isNavy = ty === NAVY, jump = ty === ARTILLERY || isNavy;
    const heavy = ty === ARTILLERY || ty === ANTI_AIR || ty === MISSILE;
    const flying = ty === COMMANDER && cell.length === 1; // Tư lệnh đứng một mình
    let ec = -1;
    if (ty === COMMANDER && n === 1) { ec = cmdSq(pos, color ^ 8); if (ec >= 0 && b[ec].length !== 1) ec = -1; }
    let zn = null, z0 = 0;
    if (isAF && !hero) { zn = zones(pos, color ^ 8); z0 = zn[s]; }
    const d1 = dirOnly < 0 ? 8 : dirOnly + 1;
    for (let d = dirOnly < 0 ? 0 : dirOnly; d < d1; d++) {
      const mR = d < 4 ? mO : mD, cR = d < 4 ? cO : cD, maxR = mR > cR ? mR : cR;
      if (!maxR) continue;
      const dr = DR[d], dc = DC[d];
      let r = r0, c = c0;
      if (isAF) {
        let zacc = z0, zmove = 0;
        for (let i = 1; i <= maxR; i++) {
          r += dr; c += dc;
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) break;
          const t = r * COLS + c, x = b[t];
          let zt = 0;
          if (zn) { zt = zn[t]; zacc |= zt; zmove |= zt & ~z0; }
          if (tgt >= 0 && t !== tgt) continue;
          if (!pos.airx) {
            // Theo tài liệu: chỉ xét ô đến. Không hạ cánh trong vùng phòng không; ăn mục tiêu trong vùng = đổi 1 lấy 1;
            // ăn quân ngoài biển (cột a, b) thì ném bom rồi về chỗ cũ.
            if (!x) { if (zt === 0 && c >= 2) out.push(base | t << 8); }
            else if ((x[0] & 8) === color) {
              if (pos.adv && zt === 0) { const u = validStack(x.concat(group)); if (u && standOk(u[0], t)) out.push(base | t << 8); }
            } else if ((zt & ~(zn ? zn.own[t] : 0)) === 0) {
              // vùng phòng không của CHÍNH quân bị tấn công không bắn máy bay (quyết định của chủ dự án, 15/12/2026)
              if (c >= 2) out.push(base | t << 8);
              else if (canStay) out.push(base | t << 8 | STAY << 16);
            } else out.push(base | t << 8 | KAMIKAZE << 16);
            continue;
          }
          if (!x) { if (zmove === 0 && zt === 0 && c >= 2) out.push(base | t << 8); }
          else if ((x[0] & 8) === color) {
            if (pos.adv && zmove === 0 && zt === 0) { const u = validStack(x.concat(group)); if (u && standOk(u[0], t)) out.push(base | t << 8); }
          } else if (zacc === 0) {
            if (c >= 2) { out.push(base | t << 8); if (canStay && (x[0] & 0xF0) !== AIR_FORCE) out.push(base | t << 8 | STAY << 16); }
            else if (canStay) out.push(base | t << 8 | STAY << 16);
          } else if ((zacc & ~zt) === 0) out.push(base | t << 8 | KAMIKAZE << 16);
        }
        continue;
      }
      let clear = true, terr = true, seen = false;
      for (let i = 1; i <= maxR; i++) {
        r += dr; c += dc;
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS) break;
        const t = r * COLS + c, x = b[t];
        const tOk = (isNavy ? NAVY_OK[t] : LAND_OK[t]) === 1;
        // quân nặng: chỉ qua sông theo cột ngầm (đi thẳng dọc), trừ khi ăn quân
        const crossBad = heavy && ((r0 <= 5) !== (r <= 5)) && !(dc === 0 && (c0 === 5 || c0 === 7));
        if (!x) {
          if (i <= mR && clear && terr && tOk && !crossBad && !seen) {
            // Tư lệnh không được dừng ở hay trượt ngang qua tầm nhìn của Tư lệnh địch
            if (ec >= 0 && faces(b, t, ec, cell.length === 1 ? s : -1)) seen = true;
            else if (tgt < 0) out.push(base | t << 8);
          }
        } else if ((x[0] & 8) === color) {
          if (pos.adv && tgt < 0 && i <= mR && clear && terr && !crossBad && !seen) {
            const u = validStack(x.concat(group));
            if (u && standOk(u[0], t)) out.push(base | t << 8);
          }
          clear = false;
        } else {
          const xt = x[0] & 0xF0;
          let can = i <= (isNavy && xt !== NAVY ? cR - 1 : cR) && (clear || jump);
          if (flying && clear && d < 4 && t === ec) can = true; // Tư lệnh địch lộ mặt
          if (can && xt === HEADQUARTERS && x.length === 2 && (ty === INFANTRY || ty === MILITIA || ty === ANTI_AIR || ty === MISSILE)) can = false;
          if (can && (tgt < 0 || t === tgt)) {
            if (terr && tOk) out.push(base | t << 8);
            else if (canStay) out.push(base | t << 8 | STAY << 16);
          }
          clear = false;
        }
        if (!tOk) terr = false;
        if (!clear && !jump) break;
      }
    }
  }
  function genStack(pos, s, out, dirOnly, tgt) {
    const cell = pos.b[s], n = cell.length;
    genGroup(pos, s, cell, cell, 0, out, dirOnly, tgt);
    if (n === 1) return;
    const full = (1 << n) - 1;
    for (let mask = 1; mask < full; mask++) {
      const g = [], rest = [];
      for (let i = 0; i < n; i++) (mask >> i & 1 ? g : rest).push(cell[i]);
      // tập con của một chồng chuẩn vẫn giữ đúng thứ tự chuẩn, nên chỉ cần kiểm tra hợp lệ
      if (!validStack(g) || !validStack(rest) || !standOk(rest[0], s)) continue;
      genGroup(pos, s, cell, g, mask, out, dirOnly, tgt);
    }
  }
  // Mọi nước giả-hợp-lệ (chưa xét Tư lệnh mình có bị chiếu không) của bên đến lượt.
  function gen(pos) {
    const b = pos.b, side = pos.side, out = [];
    for (let s = 0; s < NSQ; s++) { const x = b[s]; if (x && (x[0] & 8) === side) genStack(pos, s, out, -1, -1); }
    return out;
  }
  // Các nước của bên `by` ăn được ô t (dùng chung bộ sinh nước nên luôn khớp với gen()).
  function attackers(pos, t, by, out) {
    const b = pos.b, tr = (t / COLS) | 0, tc = t % COLS;
    for (let s = 0; s < NSQ; s++) {
      const x = b[s];
      if (!x || (x[0] & 8) !== by) continue;
      const dr = tr - ((s / COLS) | 0), dc = tc - s % COLS, ar = dr < 0 ? -dr : dr, ac = dc < 0 ? -dc : dc;
      if (ar && ac && ar !== ac) continue;
      const dist = ar > ac ? ar : ac;
      if (dist === 0) continue;
      if (dist > 5) { // xa hơn 5 chỉ có Tư lệnh đứng một mình ăn Tư lệnh lộ mặt
        if (x.length !== 1 || (x[0] & 0xF0) !== COMMANDER || (ar && ac)) continue;
      }
      const d = ac === 0 ? (dr < 0 ? 0 : 1) : ar === 0 ? (dc < 0 ? 2 : 3) : dr < 0 ? (dc < 0 ? 4 : 5) : (dc < 0 ? 6 : 7);
      genStack(pos, s, out, d, t);
    }
    return out;
  }
  function attacked(pos, t, by) { return attackers(pos, t, by, []).length > 0; }
  function inCheck(pos, side) { const k = cmdSq(pos, side); return k >= 0 && attacked(pos, k, side ^ 8); }

  /* ---------------- Đi / hoàn nước ---------------- */
  function make(pos, m) {
    const b = pos.b, s = m & 255, t = (m >> 8) & 255, ex = m >> 16, mask = ex & 7, side = pos.side;
    const cell = b[s], ch = [], lost = [];
    const set = (q, v) => { ch.push(q, b[q]); b[q] = v; };
    let g = cell, rest = 0;
    if (mask) {
      g = []; rest = [];
      for (let i = 0; i < cell.length; i++) (mask >> i & 1 ? g : rest).push(cell[i]);
    }
    const x = b[t];
    let cap = 0;
    if (x && (x[0] & 8) !== side) {
      cap = x[0] & 0xF8;
      for (let i = 0; i < x.length; i++) lost.push(x[i] & 0xF8);
      if (ex & STAY) set(t, 0);
      else if (ex & KAMIKAZE) { for (let i = 0; i < g.length; i++) lost.push(g[i] & 0xF8); set(t, 0); set(s, rest); }
      else { set(s, rest); set(t, g); }
    } else {
      set(s, rest);
      set(t, x ? validStack(x.concat(g)) : g);
    }
    pos.z0 = pos.z8 = null;
    // phong anh hùng (chỉ khi bật luật nâng cao): mọi quân của bên vừa đi đang chiếu Tư lệnh địch
    const opp = side ^ 8, ek = pos.adv ? cmdSq(pos, opp) : -1;
    if (ek >= 0) {
      const att = attackers(pos, ek, side, []);
      for (let i = 0; i < att.length; i++) {
        const a = att[i], f = a & 255, am = (a >> 16) & 7, c = b[f];
        let idx = 0;
        if (am) while (!(am >> idx & 1)) idx++;
        const p = c[idx];
        if ((p & 1) || (p & 0xF0) === COMMANDER) continue;
        const nc = c.slice(); nc[idx] = p | HERO; set(f, nc);
      }
    }
    // máy bay còn nằm trong vùng phòng không địch khi hết lượt mình thì cháy
    let zn = null;
    if (pos.airx) for (let q = 0; q < NSQ; q++) {
      const c = b[q];
      if (!c || (c[0] & 0xF9) !== (AIR_FORCE | side)) continue;
      if (!zn) zn = zones(pos, opp);
      if (zn[q]) { for (let i = 0; i < c.length; i++) lost.push(c[i] & 0xF8); set(q, 0); pos.z0 = pos.z8 = null; zn = null; }
    }
    const u = { ch, lost, cap, half: pos.half, cmd: 0 };
    for (let i = 0; i < lost.length; i++) if ((lost[i] & 0xF0) === COMMANDER) u.cmd |= (lost[i] & 8) === side ? 1 : 2;
    pos.half = lost.length ? 0 : pos.half + 1;
    pos.side = opp;
    pos.z0 = pos.z8 = null;
    return u;
  }
  function undo(pos, m, u) {
    const b = pos.b, ch = u.ch;
    for (let i = ch.length - 2; i >= 0; i -= 2) b[ch[i]] = ch[i + 1];
    pos.side ^= 8; pos.half = u.half; pos.z0 = pos.z8 = null;
  }
  function legalMoves(pos) {
    const out = [], side = pos.side;
    for (const m of gen(pos)) {
      const u = make(pos, m);
      // ăn được Tư lệnh địch thì luôn hợp lệ (ván kết thúc); còn lại không được để mất/để lộ Tư lệnh mình
      if ((u.cmd & 2) || (!(u.cmd & 1) && !inCheck(pos, side))) out.push(m);
      undo(pos, m, u);
    }
    return out;
  }
  function keyOf(pos) {
    const b = pos.b; let k = pos.side ? 'b' : 'r';
    for (let s = 0; s < NSQ; s++) { const x = b[s]; if (x) k += s + ':' + x.join(',') + ';'; }
    return k;
  }

  /* ---------------- Ký hiệu và nhãn ---------------- */
  const grpAbbr = (g) => TYPE_ABBR[g[0] & 0xF0] + (g[0] & 1 ? '*' : '') + (g.length > 1 ? '(' + g.slice(1).map((p) => TYPE_ABBR[p & 0xF0]).join('') + ')' : '');
  const grpName = (g) => TYPE_NAMES_VI[g[0] & 0xF0] + (g.length > 1 ? ' chở ' + g.slice(1).map((p) => TYPE_NAMES_VI[p & 0xF0]).join(', ') : '');
  function parts(pos, m) {
    const cell = pos.b[mfrom(m)], mask = mextra(m) & 7;
    if (!cell) return null;
    const g = mask ? cell.filter((_, i) => mask >> i & 1) : cell;
    return g.length ? { cell, g, x: pos.b[mto(m)], split: mask !== 0 } : null;
  }
  // Ký hiệu ngắn, gọi TRƯỚC khi đi. Ví dụ: "T f4-f6" (đi), "T f4xf6" (ăn, chiếm chỗ), "T c6*a6" (ăn tại chỗ),
  // "K e2x!g7" (Không quân cảm tử), "B e4+e5" (lên xe/kết hợp), "T(B) e4-e6" (xe tăng chở bộ binh),
  // "B~ e4-f4" (quân tách khỏi chồng). Dấu * sau chữ quân = quân anh hùng.
  function notation(game, m) {
    const pos = game.pos || game, p = parts(pos, m);
    if (!p) return '?';
    const ex = mextra(m), enemy = p.x && (p.x[0] & 8) !== (p.g[0] & 8);
    const sep = enemy ? (ex & STAY ? '*' : ex & KAMIKAZE ? 'x!' : 'x') : p.x ? '+' : '-';
    return grpAbbr(p.g) + (p.split ? '~' : '') + ' ' + sqName(mfrom(m)) + sep + sqName(mto(m));
  }
  function label(pos, m) {
    const p = parts(pos, m);
    if (!p) return '';
    const ex = mextra(m), enemy = p.x && (p.x[0] & 8) !== (p.g[0] & 8);
    const who = p.split ? grpName(p.g) + ' tách ra' : p.cell.length > 1 ? 'Cả chồng (' + grpName(p.g) + ')' : grpName(p.g);
    let act;
    if (enemy) act = ex & STAY ? 'ăn tại chỗ (không di chuyển)' : ex & KAMIKAZE ? 'cảm tử: một đổi một' : 'ăn và chiếm chỗ';
    else if (p.x) act = 'kết hợp với ' + grpName(p.x);
    else act = 'đi tới';
    return who + ': ' + act + ' ' + sqName(mto(m));
  }
  // Mọi lựa chọn hợp lệ cho cặp from/to, lựa chọn mặc định đứng đầu.
  function extras(game, from, to) {
    if (!game || !onBoard(from) || !onBoard(to)) return [];
    return game.legal().filter((m) => mfrom(m) === from && mto(m) === to).sort((a, b) => a - b)
      .map((m) => ({ extra: mextra(m), label: label(game.pos, m) }));
  }

  class Game {
    constructor(config) { this._init(newPos(startBoard(), RED, config)); }
    _init(pos) {
      this.pos = pos; this.b = pos.b;
      this.config = { advanced: pos.adv, airExtras: pos.airx };
      this._start = { b: pos.b.slice(), side: pos.side }; // thế xuất phát, để đi lại chính xác cả với thế dựng tay
      this.moves = []; this.captured = []; this.redoStack = [];
      this.count = new Map([[keyOf(pos), 1]]);
      this.result = null; this.lastCapture = 0;
      return this;
    }
    // Dựng thế cờ (cho kiểm thử/bài tập). list: [{sq, stack:[quân...], heroic:[bool...]}] như cells(), hoặc
    // {sq, piece, heroic}; sq có thể là số hoặc tên ô ('e4'). side: 'red' | 'black' | RED | BLUE. Ném lỗi nếu sai.
    static fromSetup(list, side, config) {
      const b = new Array(NSQ).fill(0);
      for (const it of list) {
        const s = typeof it.sq === 'string' ? sqOf(it.sq) : it.sq;
        if (!onBoard(s) || b[s]) throw new Error('ô không hợp lệ: ' + it.sq);
        const st = it.stack ? it.stack : [it.piece];
        const hr = Array.isArray(it.heroic) ? it.heroic : [it.heroic];
        const raw = st.map((p, i) => {
          if (!Number.isInteger(p) || TYPE_NAMES_VI[p & 0xF0] === undefined || (p & ~0xF8)) throw new Error('quân không hợp lệ: ' + p);
          return p | (hr[i] ? HERO : 0);
        });
        const v = validStack(raw);
        if (!v || !standOk(v[0], s)) throw new Error('chồng quân không hợp lệ ở ' + sqName(s));
        if (!(config && config.advanced) && (v.length > 1 || raw.some((p) => p & HERO))) throw new Error('chồng quân/anh hùng cần config.advanced ở ' + sqName(s));
        b[s] = v;
      }
      const g = Object.create(Game.prototype);
      return g._init(newPos(b, side === 'black' || side === BLUE ? BLUE : RED, config));
    }
    get side() { return this.pos.side; }
    turn() { return this.pos.side === RED ? 'red' : 'black'; } // 'red' = Đỏ (đi trước), 'black' = Xanh
    legal() { return this.result ? [] : legalMoves(this.pos); }
    inCheck() { return inCheck(this.pos, this.pos.side); }
    cells() {
      const out = [], b = this.pos.b;
      for (let s = 0; s < NSQ; s++) {
        const x = b[s];
        if (x) out.push({ sq: s, stack: x.map((p) => p & 0xF8), heroic: x.map((p) => (p & 1) === 1) });
      }
      return out;
    }
    // extra bỏ trống hoặc 0: lấy lựa chọn mặc định (extra nhỏ nhất) của cặp from/to; khác 0: phải khớp chính xác.
    play(from, to, extra) { const ok = this._play(from, to, extra); if (ok) this.redoStack = []; return ok; }
    _play(from, to, extra) {
      if (this.result) return false;
      if (!onBoard(from) || !onBoard(to)) return false;
      if (extra === undefined || extra === null) extra = 0;
      if (!Number.isInteger(extra) || extra < 0 || extra > 31) return false;
      const cands = legalMoves(this.pos).filter((m) => mfrom(m) === from && mto(m) === to);
      if (!cands.length) return false;
      let m;
      if (extra === 0) m = cands.reduce((a, c) => (c < a ? c : a));
      else m = cands.find((c) => mextra(c) === extra);
      if (m === undefined) return false;
      const mover = this.pos.side, who = mover === RED ? 'red' : 'black';
      const u = make(this.pos, m);
      this.moves.push(m);
      this.lastCapture = u.cap;
      for (const p of u.lost) this.captured.push(p);
      const k = keyOf(this.pos), cnt = (this.count.get(k) || 0) + 1;
      this.count.set(k, cnt);
      if (u.cmd & 2) this.result = { winner: who, reason: 'commander_captured' };
      else if (legalMoves(this.pos).length === 0) this.result = { winner: who, reason: this.inCheck() ? 'checkmate' : 'stalemate' };
      else if (cnt >= 3) this.result = { winner: null, reason: 'repetition' };
      else if (this.pos.half >= NO_PROGRESS_PLIES) this.result = { winner: null, reason: 'fifty' };
      else if (this.moves.length >= MAX_PLIES) this.result = { winner: null, reason: 'move_limit' };
      return true;
    }
    resign(color) { if (this.result) return false; this.result = { winner: color === 'red' ? 'black' : 'red', reason: 'resign' }; return true; }
    // Đi lại / đi tiếp: dựng lại ván từ đầu nên trạng thái khôi phục chính xác (kể cả đếm lặp, số nước không ăn quân).
    canUndo() { return this.moves.length > 0 && (!this.result || this.result.reason !== 'resign'); }
    canRedo() { return this.redoStack.length > 0; }
    undo() {
      if (!this.canUndo()) return false;
      const ms = this.moves.slice(0, -1), last = this.moves[this.moves.length - 1], redo = this.redoStack.concat([last]);
      const g = Object.create(Game.prototype)._init(newPos(this._start.b.slice(), this._start.side, this.config));
      for (const m of ms) g._play(mfrom(m), mto(m), mextra(m));
      Object.assign(this, g); this.redoStack = redo;
      return true;
    }
    redo() {
      if (!this.redoStack.length) return false;
      const redo = this.redoStack.slice(), m = redo.pop();
      if (!this._play(mfrom(m), mto(m), mextra(m))) return false;
      this.redoStack = redo;
      return true;
    }
    getGameStatus() {
      if (!this.result) return this.inCheck() ? 'CHECK' : 'PLAYING';
      if (this.result.reason === 'resign') return 'RESIGNED';
      if (this.result.reason === 'checkmate' || this.result.reason === 'commander_captured') return 'CHECKMATE';
      if (this.result.reason === 'stalemate') return 'STALEMATE';
      return 'DRAW';
    }
    getWinner() { return this.result ? this.result.winner : null; }
    static replay(moves, config) {
      const g = new Game(config);
      if (!Array.isArray(moves)) return g;
      for (const m of moves) {
        if (!Number.isInteger(m) || m < 0) break;
        const ex = mextra(m); // extra 0 = lựa chọn mặc định, nên bản ghi {from,to} không kèm extra vẫn phát lại được
        if (!g.play(mfrom(m), mto(m), ex)) break;
      }
      return g;
    }
  }

  /* ---------------- Máy ---------------- */
  const VAL = [];
  VAL[COMMANDER] = 0; VAL[INFANTRY] = 100; VAL[ENGINEER] = 100; VAL[ANTI_AIR] = 110; VAL[MILITIA] = 110; VAL[TANK] = 200;
  VAL[MISSILE] = 210; VAL[ARTILLERY] = 300; VAL[AIR_FORCE] = 400; VAL[NAVY] = 600; VAL[HEADQUARTERS] = 30;
  const MATE = 100000, INF = 1000000;
  function pieceVal(p, s) {
    const t = p & 0xF0;
    let v = VAL[t];
    if (p & 1) v += 40 + (v >> 2);
    if (t === INFANTRY || t === TANK || t === MILITIA || t === ENGINEER || t === ARTILLERY) {
      const r = (s / COLS) | 0, c = s % COLS, adv = (p & 8) ? r : ROWS - 1 - r; // tiến về phía địch, ưu tiên trung lộ
      v += adv * 3 - (c < 4 ? (4 - c) * 2 : c > 8 ? (c - 8) * 2 : 0);
    } else if (t === AIR_FORCE) v += 6 - Math.abs(s % COLS - 6);
    return v;
  }
  function stackVal(x, s) { let v = 0; for (let i = 0; i < x.length; i++) v += (x[i] & 0xF0) === COMMANDER ? 5000 : pieceVal(x[i], s); return v; }
  function evaluate(pos) {
    const b = pos.b; let sc = 0;
    for (let s = 0; s < NSQ; s++) {
      const x = b[s];
      if (!x) continue;
      let v = 0;
      for (let i = 0; i < x.length; i++) v += pieceVal(x[i], s);
      sc += (x[0] & 8) ? -v : v;
    }
    return pos.side === RED ? sc : -sc;
  }
  // opt: {timeMs, maxDepth, noise, avoid:Set<key>}. Không bao giờ sửa `game` (tìm trên bản sao).
  function search(game, opt) {
    opt = opt || {};
    if (!game || !game.pos || game.result) return null;
    const src = game.pos;
    const pos = { b: src.b.slice(), side: src.side, half: src.half, z0: null, z8: null, adv: src.adv, airx: src.airx }; // các ô là mảng bất biến nên chép nông là đủ
    const deadline = Date.now() + (opt.timeMs || 1000), maxDepth = opt.maxDepth || 3, noise = opt.noise || 0;
    const hist = new Int32Array(NSQ * NSQ), killers = [], TIMEOUT = {};
    let nodes = 0;
    const tick = () => { if ((++nodes & 2047) === 0 && Date.now() > deadline) throw TIMEOUT; };
    function order(moves, first, ply) {
      const kl = killers[ply], b = pos.b, side = pos.side;
      const sc = moves.map((m) => {
        if (m === first) return 1e9;
        const f = m & 255, t = (m >> 8) & 255, x = b[t];
        if (x && (x[0] & 8) !== side) return 1e6 + stackVal(x, t) * 16 - ((m >> 16) & KAMIKAZE ? 4000 : 0) - VAL[b[f][0] & 0xF0] / 16;
        return m === kl ? 9e5 : hist[f * NSQ + t];
      });
      return moves.map((_, i) => i).sort((x, y) => sc[y] - sc[x]).map((i) => moves[i]);
    }
    const isCap = (m) => { const x = pos.b[(m >> 8) & 255]; return x !== 0 && (x[0] & 8) !== pos.side; };
    function qs(alpha, beta, ply, left) {
      tick();
      const stand = evaluate(pos);
      if (stand >= beta || left <= 0) return stand;
      if (stand > alpha) alpha = stand;
      for (const m of order(gen(pos).filter(isCap), 0, ply)) {
        const u = make(pos, m);
        const sc = u.cmd & 1 ? -MATE + ply : u.cmd & 2 ? MATE - ply : -qs(-beta, -alpha, ply + 1, left - 1);
        undo(pos, m, u);
        if (sc > alpha) { alpha = sc; if (alpha >= beta) break; }
      }
      return alpha;
    }
    // Tìm trên nước giả-hợp-lệ: để Tư lệnh bị ăn = thua ngay (nên chiếu hết/hết nước đều được nhận ra sâu hơn 1 lớp).
    function nm(depth, alpha, beta, ply) {
      if (depth <= 0) return qs(alpha, beta, ply, 3);
      tick();
      if (pos.half >= NO_PROGRESS_PLIES) return 0;
      let best = -MATE + ply;
      for (const m of order(gen(pos), 0, ply)) {
        const u = make(pos, m);
        const sc = u.cmd & 1 ? -MATE + ply : u.cmd & 2 ? MATE - ply : -nm(depth - 1, -beta, -alpha, ply + 1);
        undo(pos, m, u);
        if (sc > best) best = sc;
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) { if (!u.lost.length) { killers[ply] = m; hist[(m & 255) * NSQ + ((m >> 8) & 255)] += depth * depth; } break; }
      }
      return best;
    }
    let rootMoves = legalMoves(pos);
    if (!rootMoves.length) return null;
    if (opt.avoid && opt.avoid.size) {
      const ok = rootMoves.filter((m) => { const u = make(pos, m), k = keyOf(pos); undo(pos, m, u); return !opt.avoid.has(k); });
      if (ok.length) rootMoves = ok;
    }
    let best = rootMoves[(Math.random() * rootMoves.length) | 0], bestScore = 0, depthDone = 0;
    let cur = 0, curS = -INF;
    try {
      for (let d = 1; d <= maxDepth; d++) {
        let alpha = -INF; cur = 0; curS = -INF;
        for (const m of order(rootMoves, depthDone ? best : 0, 0)) {
          const u = make(pos, m);
          let sc = u.cmd & 2 ? MATE : -nm(d - 1, -INF, noise ? INF : -alpha, 1);
          undo(pos, m, u);
          if (noise) sc += (Math.random() - 0.5) * 2 * noise;
          if (sc > curS) { curS = sc; cur = m; }
          if (!noise && sc > alpha) alpha = sc;
        }
        best = cur; bestScore = curS; depthDone = d; cur = 0;
        if (Math.abs(curS) > MATE - 200) break;
      }
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      // hết giờ giữa chừng: nước tốt nhất của lượt trước được xét đầu tiên, nên kết quả dở dang vẫn dùng được
      if (cur && depthDone && curS > -MATE + 200) { best = cur; bestScore = curS; }
    }
    return { move: best, from: mfrom(best), to: mto(best), extra: mextra(best), score: bestScore, depth: depthDone, nodes };
  }

  return {
    COLS, ROWS, RED, BLUE, STAY, KAMIKAZE,
    COMMANDER, INFANTRY, TANK, MILITIA, ENGINEER, ARTILLERY, ANTI_AIR, MISSILE, AIR_FORCE, NAVY, HEADQUARTERS,
    TYPES, TYPE_NAMES_VI, TYPE_ABBR, ptype, pcolor,
    RIVER_ROWS, COAST_COL, BRIDGE_COLS, bridges, terrain, navyOk, landOk, airZone, sqName, sqOf,
    mfrom, mto, mextra, mk, validStack, gen, legalMoves, make, undo, inCheck, attacked, keyOf,
    notation, extras, Game, search, evaluate, DEFAULT_CONFIG, NO_PROGRESS_PLIES, MAX_PLIES,
  };
});
