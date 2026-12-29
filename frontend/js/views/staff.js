// Nhân viên, hoa hồng, tiền tip.
import { d, day, mR, no, num } from '../rules.js';
import { S, St, U, comm, inR, worth } from '../store.js';
import { $, A, V, dlg, done, esc, foot, head, perNav } from '../ui.js';
export const linesOf = (sid, R) => inR(...R).flatMap(i => i.lines.filter(l => l.sid === sid).map(l => ({ i, l })));
V['nhan-vien'] = () => {
  const s = U.st,
    R = mR(s.y, s.m),
    inv = inR(...R);
  const rows = S.staff
    .map((p, i) => {
      const l = linesOf(p.id, R),
        c = l.reduce((a, x) => a + comm(x.l), 0),
        t = inv.reduce((a, x) => (x.tsid === p.id ? a + (x.tip || 0) : a), 0);
      return { p, i, n: l.reduce((a, x) => a + x.l.q, 0), w: l.reduce((a, x) => a + worth(x.l), 0), c, t };
    })
    .filter(r => r.p.on || r.n || r.t);
  const mode = s.mode;
  s.mode = 'thang';
  $('main').innerHTML =
    head('Nhân viên và hoa hồng', '<button class="pri" data-act="stform">Thêm nhân viên</button>') +
    `<div class="bar">${perNav(false, R)}</div>` +
    `<div class="figs"><div class="hero"><small>Tổng phải trả trong tháng</small><b>${d(rows.reduce((a, r) => a + r.c + r.t, 0))}</b><small>Hoa hồng ${d(rows.reduce((a, r) => a + r.c, 0))}, tip ${d(rows.reduce((a, r) => a + r.t, 0))}</small></div></div><table><thead><tr><th>Nhân viên</th><th class="n hide">Số lần làm</th><th class="n hide">Giá trị dịch vụ</th><th class="n">Hoa hồng</th><th class="n">Tip</th><th></th></tr></thead><tbody>${rows.map(r => `<tr class="${r.p.on ? '' : 'off'}"><td><button class="name" data-act="stdet" data-id="${r.p.id}">${esc(r.p.name)}</button><br><small>${r.p.pct}%${r.p.on ? '' : ', đã nghỉ'}</small></td><td class="n hide">${r.n}</td><td class="n hide">${d(r.w)}</td><td class="n"><b>${d(r.c)}</b></td><td class="n">${d(r.t)}</td><td class="n"><button data-act="stform" data-i="${r.i}">Sửa</button></td></tr>`).join('')}</tbody></table>${rows.length ? '' : '<p>Chưa có nhân viên. Bấm Thêm nhân viên để bắt đầu.</p>'}<p class="s" style="margin-top:12px">Hoa hồng tính trên giá dịch vụ trước khi giảm giá. Buổi trong gói tính theo giá gói chia đều số buổi, vào ngày làm. Bán gói và mỹ phẩm chưa tính hoa hồng. Đổi mức phần trăm chỉ áp dụng cho hóa đơn mới.</p>`;
  s.mode = mode;
};
export function stDet(id) {
  const R = mR(U.st.y, U.st.m),
    l = linesOf(id, R).reverse();
  dlg(
    `<div class="gap"><h2 style="margin:0">${esc(St(id).name)}, tháng ${U.st.m + 1}/${U.st.y}</h2>${l.length ? `<table><tbody>${l.map(({ i, l }) => `<tr><td>${esc(l.n)}${l.q > 1 ? ' × ' + l.q : ''}<br><small>${day(i.ts)}, ${no(i)}, ${l.c || 0}%</small></td><td class="n">${d(comm(l))}</td></tr>`).join('')}</tbody></table>` : '<p class="s">Chưa làm dịch vụ nào trong tháng.</p>'}<button data-act="close">Đóng</button></div>`,
  );
}
export function stForm(i) {
  const p = i == null ? null : S.staff[i];
  dlg(
    `<form><h2 style="margin:0">${p ? 'Sửa nhân viên' : 'Nhân viên mới'}</h2><label>Tên<input name="name" id="st-n" value="${esc(p?.name)}"></label><label>Hoa hồng (%)<input name="pct" id="st-p" inputmode="numeric" value="${p ? p.pct : 10}"></label><label class="chk"><input type="checkbox" name="on" id="st-on" ${!p || p.on ? 'checked' : ''}>Đang làm việc</label>${foot('Lưu nhân viên')}</form>`,
    async o => {
      await done('saveStaff', { id: p?.id, name: o.name, pct: num(o.pct), on: !!o.on }, 'Đã lưu nhân viên');
    },
  );
}
Object.assign(A, { stform: e => stForm(e.i), stdet: e => stDet(+e.id) });
