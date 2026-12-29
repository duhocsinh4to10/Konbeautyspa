// Nội dung phiếu thu. Hộp thoại, màn hình cho khách và phần chép gửi khách đều lấy từ đây nên luôn giống nhau.
// Mỗi dòng: { t: chữ bên trái, b: chữ bên phải, sub: dòng phụ, big / small / center / bold, rule: đường kẻ, qr: đường dẫn ảnh mã QR }.
import { d, day, dk, dv, f, no, tm } from './rules.js';
import { C, S, St, cardOf, due, pays, qrOn, snap } from './store.js';
import { PAID, esc, mask } from './ui.js';

const THANKS = 'Cảm ơn quý khách, hẹn gặp lại!';

function lineNote(i, l, k) {
  const who = St(l.sid)?.name,
    by = who ? 'Người làm: ' + who : '';
  if (l.k === 'gd') {
    const p = S.cp.find(p => p.id === l.cp);
    return [`Trừ ${l.q} buổi trong gói`, by, p ? `Gói còn ${k.left(p)}/${p.total} buổi${p.exp ? ', hạn ' + dv(p.exp) : ''}` : ''];
  }
  const price = `${f(l.q)} × ${d(l.p)}`;
  if (l.k === 'gb') {
    const p = S.cp.find(p => p.inv === i.id && p.n === l.n);
    return [price, p ? `${p.total} buổi${p.exp ? ', dùng đến ' + dv(p.exp) : ''}` : ''];
  }
  return [price, by];
}

export const qrUrl = q => '/api/qr?v=' + q.v;
export function slip(i) {
  const c = C(i.cid),
    k = snap(i),
    shop = S.cfg.shop || {},
    out = [],
    text = (t, o = {}) => t && out.push({ t, ...o }),
    row = (t, b, o = {}) => out.push({ t, b, ...o }),
    rule = () => out.push({ rule: true });
  text(shop.addr, { center: true, small: true });
  text(shop.phone && 'Điện thoại: ' + shop.phone, { center: true, small: true });
  text('Phiếu thu', { center: true, big: true });
  if (i.void) text('ĐÃ HỦY', { center: true, big: true, bad: true });
  row('Số phiếu', no(i));
  row('Ngày', `${day(i.ts)} ${tm(i.ts)}`);
  row('Khách hàng', c?.name || 'Khách lẻ');
  if (c) row('Điện thoại', mask(c.phone));
  if (i.u) row('Thu ngân', i.u);
  rule();
  for (const l of i.lines) row(l.n, d(l.p * l.q), { bold: true, sub: [lineNote(i, l, k).filter(Boolean).join(' · ')].filter(Boolean) });
  rule();

  const off = (i.rd || 0) + i.vd + i.pd,
    v = S.vou.find(v => v.code === i.vc),
    pct = v?.t === '%' && Math.floor(((i.sub - (i.rd || 0)) * v.v) / 100) === i.vd ? ` (giảm ${v.v}%)` : '';
  if (off) row('Tạm tính', d(i.sub));
  if (i.rd) row('Ưu đãi hạng ' + i.rk, '−' + d(i.rd));
  if (i.vd) row(`Voucher ${i.vc}${pct}`, '−' + d(i.vd));
  if (i.pu) row(`Dùng ${f(i.pu)} điểm`, '−' + d(i.pd));
  row('Tổng cộng', d(i.total), { bold: true });
  if (i.tip) {
    row('Tip cho ' + (St(i.tsid)?.name || 'nhân viên'), d(i.tip));
    row('Tổng cả tip', d(i.total + i.tip), { bold: true });
  }
  // Từ tổng tiền trừ dần từng khoản khách đã trả, thẻ Kon trừ như thẻ quà tặng, dòng cuối là số còn phải trả.
  rule();
  if (i.dep) row('Tiền cọc đã đặt', '−' + d(i.dep));
  if (i.card) row(i.kid ? 'Thẻ Kon của ' + C(i.kid)?.name : 'Thẻ Kon', '−' + d(i.card));
  const cash = pays(i).find(p => p.m === 'tm' && !p.w)?.a || 0;
  if (cash && i.given > cash) {
    row('Khách đưa', d(i.given));
    row('Tiền thừa', d(i.given - cash));
  }
  for (const p of pays(i)) if (!p.w) row(PAID[p.m], '−' + d(p.a), { sub: p.at !== i.ts ? [`Nhận lúc ${tm(p.at)} ${day(p.at)}`] : [] });
  row('Còn phải thanh toán', d(due(i)), { big: true });
  if (i.wait) text(i.void ? 'Chưa nhận chuyển khoản' : 'Đang chờ khách chuyển khoản', { bold: true, bad: true });

  if (cardOf(i)) {
    const hasCard = k.bal0 || k.bal1 || i.card,
      hasPts = c && (k.pts0 || k.pts1 || i.earn),
      next = c && S.appt.filter(a => a.cid === c.id && a.st === 'cho' && a.ts > Date.now()).sort((a, b) => a.ts - b.ts)[0];
    if (hasCard || hasPts || next) rule();
    if (hasCard) {
      if (i.card) row('Số dư thẻ trước', d(k.bal0));
      row('Số dư thẻ còn lại', d(k.bal1), { bold: true });
    }
    if (i.earn) row(i.wait ? 'Điểm sẽ cộng khi nhận đủ tiền' : 'Điểm được cộng', '+' + f(i.earn));
    if (hasPts) row('Tổng điểm', f(k.pts1), { bold: true });
    if (next) row('Lịch hẹn tới', `${tm(next.ts)} ${dv(dk(next.ts))}`, { bold: true });
  }
  const q = qrOn(i);
  if (q) {
    rule();
    text(q.cap || (due(i) ? `Quét mã để chuyển khoản ${d(due(i))}` : 'Mã QR chuyển khoản của spa'), {
      center: true,
      bold: true,
      noText: true,
    });
    out.push({ qr: qrUrl(q) });
  }
  rule();
  text(shop.thanks ?? THANKS, { center: true, bold: true });
  text('Phiếu nội bộ, không thay cho hóa đơn điện tử.', { center: true, small: true });
  return out;
}

export const slipHtml = i =>
  `<div class="slip"><div class="mark"></div>${slip(i)
    .map(x => {
      const c = ['big', 'small', 'center', 'bold', 'bad'].filter(k => x[k]).join(' ');
      if (x.rule) return '<hr>';
      if (x.qr) return `<img class="qr" src="${esc(x.qr)}" alt="Mã QR của spa">`;
      return `<div class="sl ${c}"><span>${esc(x.t)}${(x.sub || []).map(s => `<small>${esc(s)}</small>`).join('')}</span>${x.b == null ? '' : `<span class="n">${esc(x.b)}</span>`}</div>`;
    })
    .join('')}</div>`;

export const slipText = i =>
  [
    'KON BEAUTY SKINCARE',
    ...slip(i)
      .filter(x => !x.qr && !x.noText)
      .map(x => (x.rule ? '---' : [x.t + (x.b == null ? '' : ': ' + x.b), ...(x.sub || []).map(s => '  ' + s)].join('\n'))),
  ]
    .join('\n')
    .replace(/\u00a0/g, ' ');
