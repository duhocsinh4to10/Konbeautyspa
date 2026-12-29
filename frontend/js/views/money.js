// Nạp thẻ, danh sách hóa đơn, hủy và xin hủy.
import { d, day, dk, f, no, norm, tm } from '../rules.js';
import { C, I, S, U, act, bal, bonus, moneyIn, owner, pend, uid, waits } from '../store.js';
import {
  $,
  A,
  M,
  V,
  ask,
  dlg,
  done,
  esc,
  foot,
  go,
  head,
  invTable,
  memCard,
  picker,
  radios,
  toast,
  topTable,
  voidPay,
  voidTxt,
} from '../ui.js';
V['nap-the'] = () => {
  const t = U.top;
  $('main').innerHTML =
    head('Nạp tiền vào thẻ') +
    `<div class="two"><section class="card gap">${picker('top', t.cid)}<div><h2>Số tiền nạp</h2><div class="pills" id="presets">${S.cfg.tiers.map(x => `<button data-act="amt" data-v="${x[0]}" aria-pressed="${t.pay === x[0]}">${d(x[0])}${x[1] ? ` <small>tặng ${x[1]}%</small>` : ''}</button>`).join('')}</div></div><label>Hoặc nhập số tiền khác<input id="amt" data-money inputmode="numeric" value="${t.pay ? f(t.pay) : ''}"></label><div><h2>Khách trả bằng</h2>${radios('topm', M, t.m)}</div><div class="who" id="topsum"></div><button class="pri" data-act="dotop">Xác nhận nạp tiền</button></section><section>${memCard(C(t.cid))}</section></div><h2 class="sec">Lần nạp gần đây</h2>${topTable(S.top.slice(-12).reverse(), true)}`;
  topsum();
};
export function topsum() {
  const t = U.top,
    b = bonus(t.pay);
  $('topsum').innerHTML = t.pay
    ? `<span>Nạp ${d(t.pay)}, tặng ${d(b)}</span><b>${t.cid ? 'Số dư mới ' + d(bal(t.cid) + t.pay + b) : 'Vào thẻ ' + d(t.pay + b)}</b>`
    : '<span class="s">Chọn hoặc nhập số tiền nạp</span>';
  document.querySelectorAll('#presets button').forEach(e => e.setAttribute('aria-pressed', +e.dataset.v === t.pay));
}
V['hoa-don'] = () => {
  U.day ??= dk(Date.now());
  $('main').innerHTML =
    head('Hóa đơn') +
    `<div class="bar"><input type="date" id="iday" aria-label="Ngày" value="${U.day}"><input id="q-inv" autocomplete="off" aria-label="Tìm hóa đơn" placeholder="Tìm số hóa đơn hoặc tên khách, trong mọi ngày"></div>${waits()
      .map(
        ({ k, x: i, a }) =>
          `<div class="warn" style="margin-bottom:12px"><span><b>${{ inv: () => no(i), top: () => 'Nạp thẻ', dep: () => 'Tiền cọc' }[k]()}, chờ chuyển khoản ${d(a)}</b><br><small>${esc(C(i.cid)?.name || 'Khách lẻ')}, ${day(i.ts)} ${tm(i.ts)}</small></span><span class="row">${k === 'inv' ? `<button data-act="inv" data-id="${i.id}">Xem phiếu</button>` : `<button data-act="${k === 'top' ? 'voidtop' : 'voiddep'}" data-id="${i.id}">${owner() ? 'Hủy' : 'Xin hủy'}</button>`}<button class="pri" data-act="settle" data-k="${k}" data-m="ck" data-id="${i.id}">Đã chuyển khoản</button></span></div>`,
      )
      .join('')}<div id="ilist"></div>`;
  ilist('');
};
export function ilist(q) {
  const z = norm(q.trim());
  let l = z
    ? S.inv.filter(i => norm(no(i)).includes(z) || norm(C(i.cid)?.name || 'Khách lẻ').includes(z) || (C(i.cid)?.phone || '').includes(z))
    : S.inv.filter(i => dk(i.ts) === U.day);
  const all = l.length;
  l = l.slice(-100).reverse();
  const ok = l.filter(i => !i.void),
    t0 = +new Date(U.day + 'T00:00'),
    t1 = +new Date(new Date(t0).setDate(new Date(t0).getDate() + 1)),
    paid = [...moneyIn()].filter(p => !p.x.void && p.at >= t0 && p.at < t1),
    by = m => paid.reduce((a, p) => (p.m === m ? a + p.a : a), 0),
    of = k => Math.abs(paid.reduce((a, p) => (p.k === k ? a + p.a : a), 0));
  $('ilist').innerHTML =
    (z
      ? all > 100
        ? `<p class="s">Hiện 100 trong ${f(all)} hóa đơn khớp, mới nhất trước.</p>`
        : ''
      : `<div class="figs">${Object.keys(M)
          .map(m => `<div><small>${M[m]}</small><b>${d(by(m))}</b></div>`)
          .join(
            '',
          )}<div><small>Trả bằng thẻ Kon</small><b>${d(ok.reduce((a, i) => a + i.card, 0))}</b></div></div><p class="s hint">Tiền thu trong ngày gồm cả ${d(of('top'))} khách nạp thẻ, ${d(of('dep'))} tiền cọc và tiền tip${of('ref') ? `, đã trừ ${d(of('ref'))} hoàn lại khách` : ''}.</p>`) +
    invTable(l, true);
}
export function reqForm(k, ref, n) {
  if (pend().some(q => q.k === k && q.ref === ref)) return toast('Yêu cầu này đang chờ chủ spa duyệt.');
  dlg(
    `<form><h2 style="margin:0">Xin hủy ${n}</h2><p>Lễ tân không tự hủy được. Chủ spa sẽ thấy yêu cầu trong mục Nhật ký.</p><label>Lý do<input name="why" id="rq-why"></label>${foot('Gửi yêu cầu')}</form>`,
    async o => {
      await done('requestVoid', { k, ref, why: o.why }, 'Đã gửi yêu cầu cho chủ spa');
    },
  );
}
Object.assign(A, {
  amt: e => {
    U.top.pay = +e.v;
    $('amt').value = f(+e.v);
    topsum();
  },
  topm: e => {
    U.top.m = e.v;
    go();
  },
  dotop() {
    const t = U.top;
    if (!t.cid) return toast('Chọn khách trước khi nạp.');
    if (t.pay < 10000) return toast('Số tiền nạp tối thiểu 10.000 đ.');
    const b = bonus(t.pay),
      key = uid();
    ask(
      'Xác nhận nạp thẻ',
      t.m === 'ck'
        ? `${esc(C(t.cid).name)} chuyển khoản ${d(t.pay)}. Khi tiền đã về, bấm "Đã chuyển khoản" thì ${d(t.pay + b)} mới vào thẻ.`
        : `Thu ${d(t.pay)} (${M[t.m].toLowerCase()}) của ${esc(C(t.cid).name)}, cộng ${d(t.pay + b)} vào thẻ.`,
      t.m === 'ck' ? 'Chờ khách chuyển khoản' : 'Đã thu tiền',
      async () => {
        await act('topup', { key, cid: t.cid, pay: t.pay, bonus: b, m: t.m });
        toast(t.m === 'ck' ? 'Đã ghi, đang chờ chuyển khoản.' : 'Đã nạp. Số dư mới ' + d(bal(t.cid)));
        U.top = { cid: t.cid, pay: 0, m: t.m };
        go();
      },
    );
  },
  voidinv(e) {
    const i = I(+e.id);
    if (!owner()) return reqForm('inv', i.id, no(i));
    ask('Hủy hóa đơn ' + no(i) + '?', voidTxt(i), 'Hủy hóa đơn', async () => {
      await done('void', { k: 'inv', ref: i.id }, 'Đã hủy ' + no(i));
    });
  },
  voidtop(e) {
    const t = S.top.find(t => t.id === +e.id);
    if (!owner()) return reqForm('top', t.id, 'lần nạp ' + d(t.pay));
    ask('Hủy lần nạp này?', voidPay('top', t), 'Hủy lần nạp', async () => {
      await done('void', { k: 'top', ref: t.id }, 'Đã hủy lần nạp');
    });
  },
  voiddep(e) {
    const t = S.deps.find(t => t.id === +e.id);
    if (!owner()) return reqForm('dep', t.id, 'tiền cọc ' + d(t.pay));
    ask('Hủy khoản cọc này?', voidPay('dep', t), 'Hủy khoản cọc', async () => {
      await done('void', { k: 'dep', ref: t.id }, 'Đã hủy khoản cọc');
    });
  },
});
