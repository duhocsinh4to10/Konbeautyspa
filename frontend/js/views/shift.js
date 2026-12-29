// Chốt ca và khoản chi tiền mặt.
import { d, day, f, num, tm } from '../rules.js';
import { S, act, expCash, shiftSum, waits } from '../store.js';
import { $, A, V, dlg, done, esc, foot, go, head, toast } from '../ui.js';
V['chot-ca'] = () => {
  const s = S.shift,
    o = shiftSum(s.from, 1 / 0),
    e = expCash(s, o),
    r = (a, b, c = '') => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`,
    back = S.refs.reduce((a, x) => (x.m === 'ck' && x.ts >= s.from ? a + x.amt : a), 0),
    outs = S.outs.filter(x => x.ts >= s.from);
  $('main').innerHTML =
    head('Chốt ca') +
    `<div class="two"><section class="card"><h2>Ca này, từ ${tm(s.from)} ngày ${day(s.from)}</h2><dl class="sheet">${r('Tiền mặt đầu ca', d(s.open)) + r('Thu tiền mặt', '+' + d(o.tm)) + (o.back ? r('Trả lại khách', '−' + d(o.back)) : '') + (o.out ? r('Chi tiền mặt', '−' + d(o.out)) : '') + r('Tiền mặt phải có', d(e), 't')}</dl>${outs.map(x => `<p class="s">Chi ${d(x.amt)}: ${esc(x.why)}</p>`).join('')}<div class="row acts"><button data-act="out">Ghi khoản chi</button><button class="pri" data-act="closeshift">Đếm tiền và chốt ca</button></div></section><section class="card gap"><h2 style="margin:0">Các khoản khác trong ca</h2><dl>${r('Số hóa đơn', f(o.n)) + r('Đã nhận chuyển khoản', d(o.ck + back)) + (back ? r('Hoàn khách bằng chuyển khoản', '−' + d(back)) : '') + (waits().length ? r(`Đang chờ chuyển khoản (${waits().length} khoản)`, d(waits().reduce((a, w) => a + w.a, 0))) : '') + r('Quẹt thẻ ngân hàng', d(o.qt)) + r('Khách trả bằng thẻ Kon', d(o.card))}</dl><small>Trong tiền đã thu có ${d(o.top)} khách nạp thẻ, ${d(o.dep || 0)} tiền cọc và ${d(o.tip)} tiền tip của nhân viên.</small></section></div><h2 class="sec">Các ca đã chốt</h2>${
      S.shifts.length
        ? `<table><thead><tr><th>Ca</th><th class="n">Phải có</th><th class="n hide">Đếm được</th><th class="n">Lệch</th></tr></thead><tbody>${S.shifts
            .slice(-20)
            .reverse()
            .map(
              x =>
                `<tr><td>${day(x.from)}<br><small>${tm(x.from)} đến ${tm(x.to)}, ${esc(x.u)}</small>${x.note ? `<br><small>${esc(x.note)}</small>` : ''}</td><td class="n">${d(x.exp)}</td><td class="n hide">${d(x.count)}</td><td class="n">${x.count === x.exp ? 'Khớp' : `<b class="tag">${x.count > x.exp ? '+' : '−'}${d(Math.abs(x.count - x.exp))}</b>`}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : '<p class="s">Chưa chốt ca nào.</p>'
    }`;
};
export function outForm() {
  dlg(
    `<form><h2 style="margin:0">Ghi khoản chi tiền mặt</h2><label>Số tiền<input name="amt" id="o-a" data-money inputmode="numeric"></label><label>Chi cho việc gì<input name="why" id="o-w" placeholder="Ví dụ: trả tip nhân viên"></label>${foot('Lưu khoản chi')}</form>`,
    async o => {
      await done('expense', { amt: num(o.amt), why: o.why }, 'Đã ghi khoản chi');
    },
  );
}
export function shiftForm() {
  const s = S.shift,
    at = Date.now(),
    o = shiftSum(s.from, at),
    e = expCash(s, o);
  dlg(
    `<form><h2 style="margin:0">Chốt ca</h2><p>Tiền mặt phải có: <b>${d(e)}</b></p><label>Tiền mặt đếm được<input name="count" id="sh-c" data-money inputmode="numeric"></label><label>Để lại cho ca sau<input name="keep" id="sh-k" data-money inputmode="numeric" value="${f(Math.min(500000, Math.max(0, e)))}"></label><label>Ghi chú, bắt buộc nếu lệch<input name="note" id="sh-n"></label>${foot('Chốt ca')}</form>`,
    async v => {
      if (!v.count) return 'Nhập số tiền đếm được.';
      const r = await act('closeShift', { from: s.from, count: num(v.count), keep: num(v.keep), note: v.note });
      toast('Đã chốt ca. Lấy ra ' + d(r.take));
      go();
    },
  );
}
Object.assign(A, { out: () => outForm(), closeshift: () => shiftForm() });
