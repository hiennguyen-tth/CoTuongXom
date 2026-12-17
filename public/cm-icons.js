/* Biểu tượng quân Cờ tư lệnh (SVG tự vẽ, không dùng ảnh ngoài).
 * Toạ độ trong khung -30..30, tâm (0,0). Màu: "currentColor" = màu phe; class "cut" = màu nền quân (chi tiết khoét).
 * CMIcons.svg(tên) trả về chuỗi các phần tử SVG để chèn vào một <g>; CMIcons.html(tên, màu) trả về thẻ <svg> nhỏ cho chú giải. */
(function (root) {
  const F = 'fill="currentColor"', CUT = 'class="cut"';
  const star = (r1, r2, cy) => {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + i * Math.PI / 5;
      p.push((r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
    }
    return p.join(' ');
  };
  const I = {
    // Tư lệnh: ngôi sao năm cánh
    'Tư lệnh': `<polygon ${F} points="${star(27, 11, 2)}"/>`,
    // Sở chỉ huy: nhà có lá cờ trên nóc
    'Sở chỉ huy': `<path ${F} d="M-22 25V4L0-9 22 4v21z"/><rect ${CUT} x="-5" y="11" width="10" height="14"/>` +
      `<rect ${F} x="-1.8" y="-29" width="3.6" height="22"/><path ${F} d="M1.8-29 20-23 1.8-16z"/>`,
    // Bộ binh: mũ cối
    'Bộ binh': `<path ${F} d="M-21 8C-21-11-11-21 0-21S21-11 21 8z"/><rect ${F} x="-28" y="7" width="56" height="7" rx="3.5"/>` +
      `<path ${CUT} d="M-17 1h34v3h-34z"/>`,
    // Dân quân: nón lá
    'Dân quân': `<path ${F} d="M-29 9 0-23 29 9Q0 15-29 9z"/><path ${CUT} d="M-14 -6Q0-3 14-6l2 3Q0 1-16-3z"/>` +
      `<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M-11 12Q0 26 11 12"/>`,
    // Công binh: cái xẻng
    'Công binh': `<g transform="rotate(35)"><rect ${F} x="-2.8" y="-22" width="5.6" height="26"/><rect ${F} x="-10" y="-29" width="20" height="6" rx="3"/>` +
      `<path ${F} d="M-12 2h24v11Q12 25 0 30-12 25-12 13z"/><path ${CUT} d="M-1.5 8h3v14h-3z"/></g>`,
    // Xe tăng: xích, thân, tháp pháo, nòng
    'Xe tăng': `<rect ${F} x="-29" y="5" width="58" height="15" rx="7.5"/>` +
      `<circle ${CUT} cx="-18" cy="12.5" r="3.6"/><circle ${CUT} cx="-6" cy="12.5" r="3.6"/><circle ${CUT} cx="6" cy="12.5" r="3.6"/><circle ${CUT} cx="18" cy="12.5" r="3.6"/>` +
      `<path ${F} d="M-24 3-19-5h39l5 8z"/><path ${F} d="M-14-5v-7q0-6 6-6h12q6 0 6 6v7z"/><rect ${F} x="8" y="-15" width="23" height="4.5" rx="1.5"/>`,
    // Pháo binh: khẩu pháo dã chiến có bánh xe
    'Pháo binh': `<g transform="rotate(-28 -4 8)"><rect ${F} x="-14" y="2" width="45" height="7" rx="2"/><rect ${F} x="-16" y="0" width="12" height="11" rx="2"/></g>` +
      `<path fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" d="M-6 14-27 25"/>` +
      `<circle ${F} cx="-2" cy="15" r="12"/><circle ${CUT} cx="-2" cy="15" r="7.5"/><circle ${F} cx="-2" cy="15" r="3"/>` +
      `<path stroke="currentColor" stroke-width="2" d="M-2 7.5v15M-9.5 15h15"/>`,
    // Cao xạ: bệ và hai nòng chĩa lên trời
    'Cao xạ': `<g transform="rotate(-58 0 10)"><rect ${F} x="0" y="2.5" width="36" height="4.2" rx="1.5"/><rect ${F} x="0" y="11" width="36" height="4.2" rx="1.5"/></g>` +
      `<circle ${F} cx="0" cy="11" r="9"/><path ${F} d="M-24 26-15 14h30l9 12z"/><circle ${CUT} cx="0" cy="11" r="3"/>`,
    // Tên lửa: quả tên lửa có cánh, bay chéo
    'Tên lửa': `<g transform="rotate(40)"><path ${F} d="M-6-14Q0-34 6-14v30h-12z"/><path ${F} d="M-6 4-15 19v4l9-4zM6 4l9 15v4l-9-4z"/>` +
      `<rect ${CUT} x="-6" y="-8" width="12" height="3"/><path ${F} d="M-4 18h8l-4 10z" opacity=".55"/></g>`,
    // Không quân: máy bay nhìn từ trên xuống
    'Không quân': `<rect ${F} x="-4" y="-28" width="8" height="52" rx="4"/><path ${F} d="M-29 5-4-9h8L29 5v6L4 3h-8l-25 8z"/>` +
      `<path ${F} d="M-13 25-3 16h6l10 9v4h-26z"/>`,
    // Hải quân: tàu chiến nhìn ngang
    'Hải quân': `<path ${F} d="M-30 5h60l-9 15h-43z"/><rect ${F} x="-13" y="-6" width="21" height="11"/><rect ${F} x="-8" y="-15" width="11" height="9"/>` +
      `<rect ${F} x="-3" y="-27" width="2.6" height="12"/><path ${F} d="M-.4-27 9-24-.4-21z"/><rect ${F} x="8" y="-3" width="17" height="3.4" rx="1"/>` +
      `<rect ${F} x="-25" y="-1" width="10" height="3" rx="1"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M-27 26q4-3 8 0t8 0 8 0 8 0 8 0 8 0"/>`,
  };
  const CMIcons = {
    names: Object.keys(I),
    svg: (name) => I[name] || '',
    html: (name, color, size) => '<svg class="cmi" viewBox="-32 -32 64 64" width="' + (size || 18) + '" height="' + (size || 18) +
      '" style="color:' + color + '" aria-hidden="true">' + (I[name] || '') + '</svg>',
  };
  if (typeof module === 'object' && module.exports) module.exports = CMIcons; else root.CMIcons = CMIcons;
})(typeof self !== 'undefined' ? self : this);
