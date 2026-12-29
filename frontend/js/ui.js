// Các mảnh giao diện dùng chung: hộp thoại, bảng, thẻ khách, điều hướng.
import { d, day, f, no, norm, tm } from './rules.js';
import { icon } from './icons.js';
import { C, I, S, U, act, bal, due, keepDraft, low, owner, pays, pend, pts, waits } from './store.js';
export const V = {},
  A = {},
  F = {}; // V: màn hình, A: thao tác khi bấm, F: biểu mẫu trên trang
export const $ = i => document.getElementById(i);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const M = { tm: 'Tiền mặt', ck: 'Chuyển khoản', qt: 'Quẹt thẻ ngân hàng' };
export const PAID = { tm: 'Đã nhận tiền mặt', ck: 'Đã nhận chuyển khoản', qt: 'Đã quẹt thẻ ngân hàng' };
export const AP = { cho: 'Chờ khách', den: 'Khách đã đến', xong: 'Đã xong', huy: 'Đã hủy hẹn', vang: 'Khách không đến' };
// [địa chỉ, tên, 1 nếu chỉ chủ spa thấy], xếp theo nhóm trong menu.
export const GROUPS = [
  [
    'Hằng ngày',
    [
      ['thu-ngan', 'Thu ngân'],
      ['lich-hen', 'Lịch hẹn'],
      ['khach-hang', 'Khách hàng'],
      ['nap-the', 'Nạp thẻ'],
    ],
  ],
  [
    'Sổ sách',
    [
      ['hoa-don', 'Hóa đơn'],
      ['chot-ca', 'Chốt ca'],
      ['kho', 'Kho mỹ phẩm'],
      ['voucher', 'Voucher'],
    ],
  ],
  [
    'Quản lý',
    [
      ['nhan-vien', 'Nhân viên', 1],
      ['thong-ke', 'Thống kê', 1],
      ['nhat-ky', 'Nhật ký', 1],
      ['cai-dat', 'Giá và quy định', 1],
    ],
  ],
];
export const VIEWS = GROUPS.flatMap(g => g[1]);
export const ROLE = { chu: 'Chủ spa', le: 'Lễ tân' };
export const vTxt = v => (v.t === '%' ? `Giảm ${v.v}%${v.max ? ', tối đa ' + d(v.max) : ''}` : `Giảm ${d(v.v)}`);
let tt;
export const toast = s => {
  $('toast').textContent = s;
  clearTimeout(tt);
  tt = setTimeout(() => ($('toast').textContent = ''), 4000);
};
export const STAR =
  '<svg class="star" viewBox="0 0 24 24" role="img" aria-label="Dịch vụ nổi bật"><circle cx="12" cy="12" r="12"/><path d="M12 5.5l1.9 4.2 4.6.5-3.4 3.1.9 4.5-4-2.3-4 2.3.9-4.5-3.4-3.1 4.6-.5z"/></svg>';
export const memCard = (c, extra = '') =>
  `<div class="mem"><div class="row sp"><span class="mark"></span><small>${c ? esc(c.phone) : ''}</small></div><div><small>Số dư thẻ</small><div class="big">${c ? d(bal(c.id)) : '0\u00a0đ'}</div>${extra}</div><div class="row sp"><b>${c ? esc(c.name) : 'Chưa chọn khách'}</b><small>${c ? f(pts(c.id)) + ' điểm' : ''}</small></div></div>`;
// Số điện thoại hiện ở chỗ dùng thẻ Kon thì che 4 số cuối, vì đó là mã để trừ thẻ.
export const mask = p => (p?.length === 10 ? `${p.slice(0, 4)} ${p.slice(4, 6)}** **` : p || '');
const hide = (k, p) => (k === 'kc' || k === 'pos' ? mask(p) : p);
export const head = (t, x = '') =>
  `<div class="top"><div><h1>${t}</h1>${S.sample ? '<span class="tag">Dữ liệu mẫu</span>' : ''}</div>${x}</div>`;
export const radios = (n, o, v, cls = 'seg') =>
  `<div class="${cls}">${Object.entries(o)
    .map(([k, t]) => `<button type="button" data-act="${n}" data-v="${k}" aria-pressed="${k === v}">${t}</button>`)
    .join('')}</div>`;
export const find = (q, l) => {
  const z = norm(q.trim()),
    g = z.replace(/[\s.]/g, '');
  return z ? l.filter(c => norm(c.name).includes(z) || (/^\d+$/.test(g) && c.phone.includes(g))) : l;
};

export function picker(k, cid) {
  const c = cid && C(cid);
  return c
    ? `<div class="who"><div><b>${esc(c.name)}</b><br><small>${esc(hide(k, c.phone))} · thẻ ${d(bal(c.id))} · ${f(pts(c.id))} điểm</small></div><button data-act="unpick" data-k="${k}">Đổi</button></div>`
    : `<div class="pick"><label>${k === 'kc' ? 'Chủ thẻ Kon' : 'Khách hàng'}<input id="q-${k}" data-q="${k}" autocomplete="off" placeholder="${k === 'pos' ? 'Tên hoặc số điện thoại, để trống nếu là khách lẻ' : 'Tìm tên hoặc số điện thoại'}"></label><div class="res" id="r-${k}"></div>${k === 'kc' ? '' : `<button class="lnk add" data-act="newc" data-k="${k}">Thêm khách mới</button>`}</div>`;
}
export function showRes(k, q) {
  $('r-' + k).innerHTML = q.trim()
    ? find(q, S.cust)
        .slice(0, 6)
        .map(
          c =>
            `<button data-act="pick" data-k="${k}" data-id="${c.id}"><span>${esc(c.name)}</span><small>${esc(hide(k, c.phone))}</small></button>`,
        )
        .join('') || '<p style="padding:12px" class="s">Không tìm thấy khách nào.</p>'
    : '';
}

export const stOpt = v =>
  S.staff
    .filter(s => s.on || s.id === v)
    .map(s => `<option value="${s.id}" ${s.id === v ? 'selected' : ''}>${esc(s.name)}</option>`)
    .join('');
export const how = i =>
  [
    i.dep ? 'Tiền cọc ' + d(i.dep) : '',
    i.card ? `Thẻ Kon ${i.kid ? `của ${esc(C(i.kid)?.name)} ` : ''}${d(i.card)}` : '',
    ...pays(i).map(p => (p.w ? 'Chờ chuyển khoản' : M[p.m]) + ' ' + d(p.a)),
    i.tip ? `gồm tip ${d(i.tip)}` : '',
  ]
    .filter(Boolean)
    .join(', ') || 'Không thu tiền';
// Danh sách dài chỉ hiện n dòng đầu, bấm nút để xem hết.
export const cut = (l, n) => (U.all ? l : l.slice(0, n));
export const moreBtn = (l, n) =>
  !U.all && l.length > n ? `<button class="more" data-act="rows">Xem tất cả ${f(l.length)} dòng</button>` : '';
export const invTable = (l, who, n = 1 / 0) =>
  l.length
    ? `<table><thead><tr><th>Hóa đơn</th><th>${who ? 'Khách' : 'Dịch vụ'}</th><th class="hide">Thanh toán</th><th class="n">Tổng</th></tr></thead><tbody>${cut(
        l,
        n,
      )
        .map(
          i =>
            `<tr data-act="inv" data-id="${i.id}" class="${i.void ? 'off' : ''}"><td><button class="name" data-act="inv" data-id="${i.id}">${no(i)}</button><br><small>${day(i.ts)} ${tm(i.ts)}</small></td><td>${who ? esc(C(i.cid)?.name || 'Khách lẻ') : esc(i.lines.map(l => l.n).join(', '))}${i.void ? '<br><span class="tag">Đã hủy</span>' : i.wait ? '<br><span class="tag">Chờ chuyển khoản</span>' : ''}</td><td class="hide s">${how(i)}</td><td class="n">${d(i.total)}</td></tr>`,
        )
        .join('')}</tbody></table>${moreBtn(l, n)}`
    : '<p class="s">Chưa có hóa đơn nào.</p>';
export const topTable = (l, who) =>
  l.length
    ? `<table><thead><tr><th>Ngày</th>${who ? '<th>Khách</th>' : ''}<th class="n">Tiền nạp</th><th class="n hide">Tặng</th><th></th></tr></thead><tbody>${l.map(t => `<tr class="${t.void ? 'off' : ''}"><td>${day(t.ts)}<br><small>${M[t.m]}</small>${t.wait && !t.void ? '<br><span class="tag">Chờ chuyển khoản</span>' : ''}</td>${who ? `<td>${esc(C(t.cid)?.name)}</td>` : ''}<td class="n">${d(t.pay)}</td><td class="n hide">${d(t.bonus)}</td><td class="n">${t.void ? '<span class="tag">Đã hủy</span>' : `${t.wait ? `<button class="pri" data-act="settle" data-k="top" data-m="ck" data-id="${t.id}">Đã chuyển khoản</button> ` : ''}<button data-act="voidtop" data-id="${t.id}">${owner() ? 'Hủy' : 'Xin hủy'}</button>`}</td></tr>`).join('')}</tbody></table>`
    : '<p class="s">Chưa nạp lần nào.</p>';
export const voidTxt = i =>
  [
    i.dep ? `Trả ${d(i.dep)} về tiền cọc của khách.` : '',
    i.card ? `Hoàn ${d(i.card)} vào thẻ${i.kid ? ' của ' + esc(C(i.kid)?.name) : ''}.` : '',
    due(i) ? `Khách chưa chuyển khoản ${d(due(i))} nên không cần trả lại khoản này.` : '',
    pays(i).some(p => !p.w)
      ? `Cần trả lại khách ${pays(i)
          .filter(p => !p.w)
          .map(p => `${d(p.a)} (${M[p.m].toLowerCase()})`)
          .join(' và ')}.`
      : '',
    i.cid ? 'Điểm của hóa đơn này được tính lại.' : '',
    i.lines.some(l => l.k === 'gd') ? 'Buổi đã trừ được trả lại gói.' : '',
    i.lines.some(l => l.k === 'mp') ? 'Mỹ phẩm được cộng lại vào kho.' : '',
    'Hóa đơn vẫn còn trong danh sách, ghi là đã hủy.',
  ]
    .filter(Boolean)
    .join(' ');
export const rqX = q => (q.k === 'inv' ? I(q.ref) : S[q.k === 'dep' ? 'deps' : 'top'].find(t => t.id === q.ref));
export const rqN = q => (q.k === 'inv' ? no(rqX(q)) : `${q.k === 'top' ? 'lần nạp' : 'tiền cọc'} ${f(rqX(q).pay)} đ`);
// Lời giải thích khi hủy lần nạp thẻ hoặc tiền cọc.
export const voidPay = (k, t) =>
  t.wait
    ? 'Khách chưa chuyển khoản nên không cần trả lại tiền.'
    : `${k === 'top' ? `Trừ ${d(t.pay + t.bonus)} khỏi thẻ của ${esc(C(t.cid).name)}.` : `Bỏ khoản cọc của ${esc(C(t.cid).name)}.`} Cần trả lại khách ${d(t.pay)} (${M[t.m].toLowerCase()}).`;
export const perNav = (yr, R) =>
  `<div class="row per"><button data-act="step" data-v="-1" aria-label="Kỳ trước">‹</button><h2>${yr ? 'Năm ' + U.st.y : `Tháng ${U.st.m + 1}/${U.st.y}`}</h2><button data-act="step" data-v="1" aria-label="Kỳ sau" ${R[1] > Date.now() ? 'disabled' : ''}>›</button></div>`;
let onSub = null;
export const submitDlg = o => onSub?.(o);
export const dlg = (h, fn) => {
    onSub = fn || null;
    $('dlg').innerHTML = h;
    if (!$('dlg').open) $('dlg').showModal();
    $('dlg').scrollTop = 0;
  },
  close = () => $('dlg').close();
export const foot = t =>
  `<p class="err" id="ferr" role="alert"></p><div class="row acts"><button type="button" data-act="close">Đóng</button><button class="pri">${t}</button></div>`;
export const ask = (t, p, b, fn) => dlg(`<form><h2 style="margin:0">${t}</h2><p>${p}</p>${foot(b)}</form>`, () => fn());
export const done = async (name, data, msg) => {
  const r = await act(name, data);
  if (msg) toast(msg);
  go();
  return r;
};
export function nav(v) {
  if (location.hash === '#' + v) go();
  else location.hash = v;
}
let last;
export function go() {
  let v = location.hash.slice(1);
  if (!V[v] || (!owner() && VIEWS.find(x => x[0] === v)[2])) v = 'thu-ngan';
  const todo = owner() && !S.sample && S.bk ? (S.bk.err || !S.bk.dir ? 1 : 0) + (S.bk.code ? 0 : 1) : 0,
    bd = { 'cai-dat': todo, kho: low().length, 'hoa-don': waits().length, 'nhat-ky': owner() ? pend().length : 0 };
  const item = ([k, t]) =>
      `<a href="#${k}" ${k === v ? 'aria-current="page"' : ''}>${icon(k)}<span>${t}</span>${bd[k] ? `<i>${bd[k]}</i>` : ''}</a>`,
    menu = GROUPS.map(([t, l]) => [t, l.filter(x => !x[2] || owner())]).filter(g => g[1].length);
  $('nav').innerHTML = menu.map(([t, l]) => `<div><b>${t}</b>${l.map(item).join('')}</div>`).join('');
  // Điện thoại và máy tính bảng: bốn mục dùng hằng ngày ở đáy màn hình, còn lại nằm trong nút Thêm.
  const rest = menu.slice(1),
    n = rest.flatMap(g => g[1]).filter(x => bd[x[0]]).length,
    out = rest.some(g => g[1].some(x => x[0] === v));
  $('tabs').innerHTML =
    menu[0][1].map(item).join('') +
    `<button data-act="menu" ${out ? 'aria-current="true"' : ''}>${icon('them')}<span>Thêm</span>${n ? `<i>${n}</i>` : ''}</button>`;
  A.menu = () =>
    dlg(
      `<div class="gap"><nav class="mnu" aria-label="Các mục khác">${rest.map(([t, l]) => `<div><b>${t}</b>${l.map(item).join('')}</div>`).join('')}</nav><div class="row acts"><button data-act="logout">Đăng xuất</button><button data-act="close">Đóng</button></div></div>`,
    );
  if (v !== last) U.all = false;
  U.view = v;
  V[v]();
  keepDraft();
  if (v !== last) {
    scrollTo(0, 0);
    $('nav').querySelector('[aria-current]').scrollIntoView({ block: 'nearest' });
    last = v;
  }
}
// Chuyển thẻ trong một màn hình mà không vẽ lại, để không mất phần đang nhập dở.
export const tabs = (key, list) => {
  const on = list.some(x => x[0] === U.tab?.[key]) ? U.tab[key] : list[0][0];
  return `<div class="seg tabs" role="tablist">${list
    .map(
      ([k, t]) =>
        `<button role="tab" data-act="tab" data-k="${key}" data-v="${k}" aria-selected="${k === on}" aria-controls="p-${k}" id="t-${k}">${t}</button>`,
    )
    .join(
      '',
    )}</div>${list.map(([k, , h]) => `<section class="panel" role="tabpanel" id="p-${k}" aria-labelledby="t-${k}" ${k === on ? '' : 'hidden'}>${h}</section>`).join('')}`;
};
A.tab = e => {
  (U.tab ??= {})[e.k] = e.v;
  for (const b of e.el.parentNode.children) {
    const on = b === e.el;
    b.setAttribute('aria-selected', on);
    $('p-' + b.dataset.v).hidden = !on;
  }
};
