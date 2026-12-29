// Kho mỹ phẩm.
import { d, day, f, num } from '../rules.js';
import { S, U, act, low, owner, stock } from '../store.js';
import { $, A, V, dlg, done, esc, foot, go, head, radios, toast } from '../ui.js';
V.kho = () => {
  const w = low();
  $('main').innerHTML =
    head('Kho mỹ phẩm', owner() ? '<button class="pri" data-act="pform">Thêm sản phẩm</button>' : '') +
    (w.length ? `<div class="bar">${radios('stk', { '': 'Tất cả', low: `Sắp hết (${w.length})` }, U.stk || '')}</div>` : '') +
    `<table><thead><tr><th>Sản phẩm</th><th class="n">Còn lại</th><th class="n hide">Báo khi còn</th><th class="n hide">Giá bán</th><th></th></tr></thead><tbody>${S.prod
      .map((p, i) => ({ p, i, q: stock(p.id) }))
      .filter(x => !(U.stk && w.length) || w.includes(x.p))
      .sort((a, b) => b.p.on - a.p.on || (b.q <= b.p.low) - (a.q <= a.p.low))
      .map(
        ({ p, i, q }) =>
          `<tr class="${p.on ? '' : 'off'}"><td>${owner() ? `<button class="name" data-act="pform" data-i="${i}">${esc(p.n)}</button>` : esc(p.n)}</td><td class="n"><b>${f(q)}</b> ${esc(p.unit)}${q <= p.low && p.on ? `<br><span class="tag">${q > 0 ? 'Sắp hết' : 'Hết hàng'}</span>` : ''}</td><td class="n hide">${p.low}</td><td class="n hide">${p.p ? d(p.p) : 'Chỉ dùng tại spa'}</td><td><div class="row" style="justify-content:flex-end;gap:6px"><button data-act="mv" data-v="in" data-id="${p.id}">Nhập</button><button data-act="mv" data-v="out" data-id="${p.id}">Dùng</button>${owner() ? `<button data-act="mv" data-v="count" data-id="${p.id}">Kiểm kê</button>` : ''}</div></td></tr>`,
      )
      .join('')}</tbody></table><h2 class="sec">Nhập, dùng gần đây</h2><table><tbody>${
      S.moves
        .map((m, i) => [m, i])
        .sort((a, b) => b[0].ts - a[0].ts || b[1] - a[1])
        .slice(0, 12)
        .map(
          ([m]) =>
            `<tr><td>${esc(S.prod.find(p => p.id === m.pid)?.n)}<br><small>${day(m.ts)}, ${esc(m.u)}, ${esc(m.why)}</small></td><td class="n"><b>${m.q > 0 ? '+' : '−'}${f(Math.abs(m.q))}</b></td></tr>`,
        )
        .join('') || '<tr><td>Chưa có lần nhập nào.</td></tr>'
    }</tbody></table><p class="s" style="margin-top:12px">Bán ở màn hình thu ngân tự trừ kho.</p>`;
};
export function mvForm(id, k) {
  const p = S.prod.find(p => p.id === id),
    q = stock(id),
    T = {
      in: ['Nhập hàng', 'Số lượng nhập', 'Nhập hàng'],
      out: ['Lấy dùng tại spa', 'Số lượng dùng', 'Dùng tại spa'],
      count: ['Kiểm kê', 'Số đếm thực tế', 'Kiểm kê'],
    }[k];
  dlg(
    `<form><h2 style="margin:0">${T[0]}: ${esc(p.n)}</h2><p>Đang có ${f(q)} ${esc(p.unit)}.</p><label>${T[1]} (${esc(p.unit)})<input name="q" id="mv-q" inputmode="numeric"></label><label>Ghi chú<input name="why" id="mv-w"></label>${foot('Lưu')}</form>`,
    async o => {
      if (o.q.trim() === '') return 'Nhập số lượng.';
      await act('stockMove', { pid: id, kind: k, q: num(o.q), why: o.why });
      toast(`${p.n}: còn ${stock(id)} ${p.unit}`);
      go();
    },
  );
}
export function pForm(i) {
  const p = i == null ? null : S.prod[i];
  dlg(
    `<form><h2 style="margin:0">${p ? 'Sửa sản phẩm' : 'Sản phẩm mới'}</h2><label>Tên sản phẩm<input name="n" id="p-n" value="${esc(p?.n)}"></label><div class="f2"><label>Đơn vị<input name="unit" id="p-u" value="${esc(p?.unit || 'chai')}"></label><label>Báo sắp hết khi còn<input name="low" id="p-l" inputmode="numeric" value="${p?.low ?? 5}"></label></div><label>Giá bán (bỏ trống nếu chỉ dùng tại spa)<input name="p" id="p-p" data-money inputmode="numeric" value="${p?.p ? f(p.p) : ''}"></label><label class="chk"><input type="checkbox" name="on" id="p-on" ${!p || p.on ? 'checked' : ''}>Đang dùng</label>${foot('Lưu sản phẩm')}</form>`,
    async o => {
      await done('saveProduct', { id: p?.id, n: o.n, unit: o.unit, low: num(o.low), p: num(o.p), on: !!o.on }, 'Đã lưu sản phẩm');
    },
  );
}
Object.assign(A, {
  stk: e => {
    U.stk = e.v;
    go();
  },
  pform: e => pForm(e.i),
  mv: e => mvForm(+e.id, e.v),
});
