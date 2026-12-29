// Nhật ký và duyệt yêu cầu hủy.
import { day, tm } from '../rules.js';
import { S, pend } from '../store.js';
import { $, A, V, ask, done, cut, esc, head, moreBtn, rqN, rqX, voidPay, voidTxt } from '../ui.js';
V['nhat-ky'] = () => {
  $('main').innerHTML =
    head('Nhật ký') +
    (pend().length
      ? `<h2>Chờ bạn duyệt</h2><div class="gap" style="margin-bottom:28px">${pend()
          .map(
            q =>
              `<div class="warn"><span><b>Hủy ${rqN(q)}</b><br><small>${esc(q.u)}, ${tm(q.ts)} ${day(q.ts)}. Lý do: ${esc(q.why)}</small></span><span class="row">${q.k === 'inv' ? `<button data-act="inv" data-id="${q.ref}">Xem</button>` : ''}<button class="pri" data-act="yes" data-id="${q.id}">Duyệt hủy</button><button data-act="no" data-id="${q.id}">Từ chối</button></span></div>`,
          )
          .join('')}</div>`
      : '') +
    `<h2>Ai đã làm gì</h2>${
      S.log.length
        ? `<table><tbody>${cut(S.log.slice(-150).reverse(), 30)
            .map(x => `<tr><td>${esc(x.t)}<br><small>${esc(x.u)}</small></td><td class="n s">${tm(x.ts)}<br>${day(x.ts)}</td></tr>`)
            .join('')}</tbody></table>${moreBtn(S.log.slice(-150), 30)}`
        : '<p class="s">Chưa có thao tác nào.</p>'
    }`;
};

Object.assign(A, {
  yes(e) {
    const q = S.req.find(q => q.id === +e.id),
      x = rqX(q);
    ask('Duyệt hủy?', q.k === 'inv' ? voidTxt(x) : voidPay(q.k, x), 'Duyệt hủy', async () => {
      await done('decide', { id: q.id, yes: true }, 'Đã duyệt hủy');
    });
  },
  no: e => done('decide', { id: +e.id, yes: false }, 'Đã từ chối'),
});
