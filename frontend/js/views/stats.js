// Thống kê lượt khách và doanh thu.
import { DAY, d, day, dk, f, mR, yR } from '../rules.js';
import { C, S, U, bal, cVis, depBal, flow, inR, left, live, unpaid, visits, worth } from '../store.js';
import { $, A, V, cut, esc, go, head, moreBtn, perNav, radios, toast } from '../ui.js';
import { exportExcel } from '../export.js';
V['thong-ke'] = () => stats();
export function stats() {
  const s = U.st,
    yr = s.mode === 'nam',
    R = yr ? yR(s.y) : mR(s.y, s.m),
    P = yr ? yR(s.y - 1) : mR(s.y, s.m - 1),
    now = Date.now(),
    part = now >= R[0] && now < R[1];
  if (s.tab === 'tien') return money(s, yr, R);
  if (part) P[1] = Math.min(P[1], P[0] + now - R[0]);
  const l = inR(...R),
    v = visits(l),
    pv = visits(inR(...P)),
    ids = [...new Set(l.filter(i => i.cid).map(i => i.cid))],
    first = {};
  S.inv.forEach(i => {
    if (!i.void && i.cid) first[i.cid] = Math.min(first[i.cid] ?? 1 / 0, i.ts);
  });
  const nw = ids.filter(c => first[c] >= R[0]).length,
    { all, top: tp } = flow(...R);
  const inB = vals(s, yr),
    bars = inB((a, b) => visits(inR(a, b)));
  const since = Math.min(...S.inv.map(i => i.ts)),
    diff = pv && since < P[0] + 7 * DAY ? Math.round(((v - pv) / pv) * 100) : null,
    pn = yr ? 'năm ' + (s.y - 1) : 'tháng ' + (((s.m + 11) % 12) + 1),
    [ya, yb] = yR(s.y),
    rows = ids
      .map(c => ({
        c: C(c),
        n: cVis(c, ...R),
        y: cVis(c, ya, yb),
        t: l.reduce((a, i) => (i.cid === c ? a + i.total : a), 0),
        last: Math.max(...l.filter(i => i.cid === c).map(i => i.ts)),
      }))
      .sort((a, b) => b.n - a.n || b.t - a.t),
    guest = l.filter(i => !i.cid).length;
  $('main').innerHTML =
    top(s) +
    `
 <div class="figs"><div class="hero"><small>Lượt khách đến</small><b>${f(v)}</b><small>${diff == null ? 'Chưa đủ số liệu kỳ trước để so' : (diff > 0 ? `Tăng ${diff}%` : diff < 0 ? `Giảm ${-diff}%` : 'Bằng') + ` so với ${part ? 'cùng thời điểm ' : ''}${pn} (${f(pv)})`}</small></div><div><small>Khách có hồ sơ đã đến</small><b>${f(ids.length)}</b><small>${f(nw)} khách mới</small></div><div><small>Đã bán</small><b>${d(l.reduce((a, i) => a + i.total, 0))}</b><small>Gồm cả phần trả bằng thẻ</small></div><div><small>Tổng tiền thu</small><b>${d(all)}</b><small>Có ${d(tp)} nạp thẻ</small></div></div>
 <div class="card"><h2>Lượt khách ${yr ? 'từng tháng' : 'từng ngày'}</h2>${chart(bars, yr, s, b => b + ' lượt')}</div>
 <h2 class="sec">Số lần đến của từng khách</h2>${
   rows.length
     ? `<table><thead><tr><th>Khách</th>${yr ? '' : '<th class="n">Trong tháng</th>'}<th class="n">Cả năm ${s.y}</th><th class="n hide">Lần cuối trong kỳ</th><th class="n">Đã chi trong kỳ</th></tr></thead><tbody>${cut(
         rows,
         20,
       )
         .map(
           r =>
             `<tr data-act="open" data-id="${r.c.id}"><td>${esc(r.c.name)}</td>${yr ? '' : `<td class="n"><b>${r.n}</b></td>`}<td class="n">${yr ? `<b>${r.y}</b>` : r.y}</td><td class="n hide">${day(r.last)}</td><td class="n">${d(r.t)}</td></tr>`,
         )
         .join('')}</tbody></table>${moreBtn(rows, 20)}`
     : '<p class="s">Chưa có khách nào trong kỳ này.</p>'
 }<p class="s" style="margin-top:14px">Một khách đến nhiều lần trong cùng ngày tính là 1 lượt. ${guest} hóa đơn khách lẻ, mỗi hóa đơn tính 1 lượt. Hóa đơn đã hủy không tính.</p>`;
}

export const vals = (s, yr) => fn =>
  Array.from({ length: yr ? 12 : new Date(s.y, s.m + 1, 0).getDate() }, (_, i) =>
    fn(...(yr ? mR(s.y, i) : [+new Date(s.y, s.m, i + 1), +new Date(s.y, s.m, i + 2)])),
  );
export function chart(b, yr, s, fm, ax = x => x) {
  const mx = Math.max(...b, 1);
  let step = 1;
  for (let p = 1; step * 5 < mx; p *= 10) for (const q of [1, 2, 5]) if (step * 5 < mx) step = q * p;
  const top = step * Math.ceil(mx / step);
  return `<div class="chart" id="chart" role="group" aria-label="Biểu đồ ${yr ? 'từng tháng' : 'từng ngày'}">${Array.from({ length: top / step }, (_, i) => `<i style="bottom:${(((i + 1) * step) / top) * 100}%"><span>${ax((i + 1) * step)}</span></i>`).join('')}${b
    .map((v, i) => {
      const t = (yr ? 'Tháng ' + (i + 1) : `Ngày ${i + 1}/${s.m + 1}`) + ': ' + fm(v);
      return `<button class="col" data-t="${t}" aria-label="${t}"><u style="height:${(v / top) * 100}%"></u>${yr || (i % 5 === 0 && i < 30) ? `<em>${yr ? 'T' + (i + 1) : i + 1}</em>` : ''}</button>`;
    })
    .join('')}</div>`;
}
const TABS = { tien: 'Doanh thu', khach: 'Lượt khách' };
const top = s =>
  head('Thống kê', '<button data-act="excel">Xuất Excel</button>') +
  `<div class="bar">${radios('stab', TABS, s.tab)}${radios('mode', { thang: 'Theo tháng', nam: 'Theo năm' }, s.mode)}${perNav(s.mode === 'nam', s.mode === 'nam' ? yR(s.y) : mR(s.y, s.m))}</div>`;
const KIND = { ck: 'Chuyển khoản', tm: 'Tiền mặt', qt: 'Quẹt thẻ ngân hàng' };
// Cột chồng: mỗi cột là một ngày hoặc một tháng, chia theo cách khách trả tiền.
function moneyChart(rows, kinds, yr, s) {
  const mx = Math.max(...rows.map(o => kinds.reduce((a, k) => a + Math.max(0, o[k]), 0)), 1);
  let step = 1;
  for (let p = 1; step * 5 < mx; p *= 10) for (const q of [1, 2, 5]) if (step * 5 < mx) step = q * p;
  const max = step * Math.ceil(mx / step),
    ax = v => (v / 1e6).toLocaleString('vi-VN');
  return `<div class="key">${kinds.map(k => `<span><i class="c-${k}"></i>${KIND[k]}</span>`).join('')}<small>Đơn vị: triệu đồng</small></div><div class="chart" id="chart" role="group" aria-label="Tiền thu ${yr ? 'từng tháng' : 'từng ngày'}">${Array.from({ length: max / step }, (_, i) => `<i style="bottom:${(((i + 1) * step) / max) * 100}%"><span>${ax((i + 1) * step)}</span></i>`).join('')}${rows
    .map((o, i) => {
      const t = `${yr ? 'Tháng ' + (i + 1) : `Ngày ${i + 1}/${s.m + 1}`}: ${d(o.all)}${
        o.all
          ? ` (${kinds
              .filter(k => o[k])
              .map(k => `${KIND[k].toLowerCase()} ${d(o[k])}`)
              .join(', ')})`
          : ''
      }`;
      return `<button class="col" data-t="${t}" aria-label="${t}"><u class="stk" style="height:${(kinds.reduce((a, k) => a + Math.max(0, o[k]), 0) / max) * 100}%">${[
        ...kinds,
      ]
        .reverse()
        .filter(k => o[k] > 0)
        .map(k => `<s class="c-${k}" style="flex:${o[k]}"></s>`)
        .join('')}</u>${yr || (i % 5 === 0 && i < 30) ? `<em>${yr ? 'T' + (i + 1) : i + 1}</em>` : ''}</button>`;
    })
    .join('')}</div>`;
}
export function money(s, yr, R) {
  const l = inR(...R),
    sm = (a, fn) => a.reduce((x, y) => x + fn(y), 0),
    k = n => sm(l, i => sm(i.lines, q => ((q.k || 'sv') === n ? q.p * q.q : 0))),
    sold = sm(l, i => i.total),
    o = flow(...R),
    other = o.all - (sold - o.kon - o.used + o.top + o.dep + o.tip - o.wait - o.back),
    ses = l.flatMap(i => i.lines.filter(q => q.k === 'gd')),
    r = (a, b, c = '') => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`,
    mi = (a, b) => (b ? r(a, '−' + d(b)) : ''),
    act = S.cp.filter(p => live(p) && !unpaid(p) && left(p) > 0 && (!p.exp || p.exp >= dk(Date.now()))),
    rows = vals(s, yr)(flow),
    kinds = ['ck', 'tm', ...(o.qt ? ['qt'] : [])],
    kept = S.refs.reduce((a, x) => (x.k === 'giu' && x.ts >= R[0] && x.ts < R[1] ? a + x.amt : a), 0),
    pc = v => (o.all > 0 && v >= 0 ? Math.round((v / o.all) * 100) + '% tiền thu' : 'Chưa có khoản nào'),
    cell = (v, c = '') => `<td class="n ${c}">${v ? d(v) : '<span class="s">0</span>'}</td>`,
    cols = x => cell(x.ck) + cell(x.tm) + (o.qt ? cell(x.qt) : '') + `<td class="n"><b>${d(x.all)}</b></td>` + cell(x.kon, 'hide'),
    now = new Date(),
    today = !yr && s.y === now.getFullYear() && s.m === now.getMonth() ? now.getDate() - 1 : -1,
    tile = (k, name) => `<div class="tile"><small><i class="c-${k}"></i>${name}</small><b>${d(o[k])}</b><small>${pc(o[k])}</small></div>`;
  $('main').innerHTML =
    top(s) +
    `<div class="tiles"><div class="tile all"><small>Tổng tiền thu</small><b>${d(o.all)}</b><small>Gồm ${d(o.top)} khách nạp thẻ, ${o.dep ? d(o.dep) + ' tiền cọc, ' : ''}${d(o.tip)} tip${o.back ? `; đã trừ ${d(o.back)} hoàn lại khách` : ''}</small></div>${tile('ck', 'Chuyển khoản')}${tile('tm', 'Tiền mặt')}${o.qt ? tile('qt', 'Quẹt thẻ ngân hàng') : ''}<div class="tile"><small>Trả bằng thẻ Kon</small><b>${d(o.kon)}</b><small>Không cộng vào tổng, tiền đã thu lúc nạp</small></div>${o.wait ? `<div class="tile"><small>Đang chờ chuyển khoản</small><b>${d(o.wait)}</b><small>Chưa cộng vào tổng</small></div>` : ''}</div>
 ${today >= 0 ? `<p class="who"><b>Hôm nay ${day(now)}</b><span>${kinds.map(k => `${KIND[k]} <b>${d(rows[today][k])}</b>`).join(' · ')} · Tổng <b>${d(rows[today].all)}</b></span></p>` : ''}
 <div class="card"><h2>Tiền thu ${yr ? 'từng tháng' : 'từng ngày'}</h2>${moneyChart(rows, kinds, yr, s)}</div>
 <h2 class="sec">Bảng chi tiết</h2><div class="wide-t"><table id="flow"><thead><tr><th>${yr ? 'Tháng' : 'Ngày'}</th><th class="n hide">Lượt khách</th><th class="n">Chuyển khoản</th><th class="n">Tiền mặt</th>${o.qt ? '<th class="n">Quẹt thẻ</th>' : ''}<th class="n">Tổng thu</th><th class="n hide">Trả bằng thẻ Kon</th></tr></thead><tbody>${
   rows
     .map((x, i) => [x, i])
     .filter(([x]) => x.all || x.n || x.kon || x.back)
     .reverse()
     .map(
       ([x, i]) =>
         `<tr><td>${yr ? 'Tháng ' + (i + 1) : `${WD[new Date(s.y, s.m, i + 1).getDay()]}, ${i + 1}/${s.m + 1}`}</td><td class="n hide">${f(x.n)}</td>${cols(x)}</tr>`,
     )
     .join('') || '<tr><td colspan="7" class="s">Chưa có khoản nào trong kỳ này.</td></tr>'
 }</tbody><tfoot><tr><td><b>Cộng</b></td><td class="n hide"><b>${f(o.n)}</b></td>${cols(o)}</tr></tfoot></table></div>
 <div class="two" style="margin-top:32px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))"><section class="card"><h2>Đã bán</h2><dl class="sheet">${
   r('Dịch vụ lẻ', d(k('sv'))) +
   r('Gói liệu trình', d(k('gb'))) +
   r('Mỹ phẩm', d(k('mp'))) +
   mi(
     'Giảm theo hạng',
     sm(l, i => i.rd || 0),
   ) +
   mi(
     'Voucher',
     sm(l, i => i.vd),
   ) +
   mi(
     'Khách dùng điểm',
     sm(l, i => i.pd),
   ) +
   r('Tổng đã bán', d(sold), 't')
 }</dl><p class="s" style="margin-top:10px">Đã làm ${sm(ses, q => q.q)} buổi trong gói, trị giá ${d(sm(ses, worth))}. Tiền các buổi này đã tính lúc bán gói.${kept ? ` Spa giữ lại ${d(kept)} tiền cọc của khách bỏ hẹn.` : ''}</p></section><section class="card"><h2>Từ đã bán đến tiền thu</h2><dl class="sheet">${r('Tổng đã bán', d(sold)) + mi('Khách trả bằng thẻ Kon', o.kon) + mi('Khách dùng tiền cọc', o.used) + r('Khách nạp thẻ', '+' + d(o.top)) + (o.dep ? r('Khách đặt cọc', '+' + d(o.dep)) : '') + r('Tip thu hộ nhân viên', '+' + d(o.tip)) + mi('Đang chờ chuyển khoản', o.wait) + mi('Hoàn tiền lại khách', o.back) + (other ? r('Hóa đơn nhận tiền khác kỳ', (other > 0 ? '+' : '−') + d(Math.abs(other))) : '') + r('Tổng tiền thu', d(o.all), 't')}</dl></section></div><h2 class="sec">Spa còn nợ khách, tính đến hôm nay</h2><div class="figs"><div><small>Tiền còn trong thẻ</small><b>${d(sm(S.cust, c => bal(c.id)))}</b></div><div><small>Tiền cọc khách đang gửi</small><b>${d(sm(S.cust, c => depBal(c.id)))}</b></div><div><small>Buổi trong gói chưa làm</small><b>${f(sm(act, left))} buổi</b><small>Trị giá ${d(sm(act, p => left(p) * p.val))}</small></div></div>`;
}
const WD = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

Object.assign(A, {
  excel: () => toast('Đã xuất ' + exportExcel(U.st)),
  stab: e => {
    U.st.tab = e.v;
    stats();
  },
  mode: e => {
    U.st.mode = e.v;
    stats();
  },
  step: e => {
    const s = U.st;
    if (s.mode === 'nam') s.y += +e.v;
    else {
      const x = new Date(s.y, s.m + +e.v, 1);
      s.y = x.getFullYear();
      s.m = x.getMonth();
    }
    go();
  },
});
export const barTip = e => {
  document.querySelector('.tip')?.remove();
  const c = e.target.closest?.('.col');
  if (!c) return;
  const t = document.createElement('div');
  t.className = 'tip';
  t.textContent = c.dataset.t;
  const p = $('chart');
  p.append(t);
  const w = t.offsetWidth / 2;
  t.style.left = Math.max(w - 28, Math.min(p.clientWidth - w, c.offsetLeft + c.offsetWidth / 2)) + 'px';
  t.style.top = p.clientHeight - c.firstChild.offsetHeight - 4 + 'px';
};
document.addEventListener('pointerover', barTip);
document.addEventListener('focusin', barTip);
