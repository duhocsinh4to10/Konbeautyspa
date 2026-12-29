// Khách hàng: danh sách, hồ sơ, hạng, khách lâu chưa quay lại.
import { DAY, d, day, dk, dv, f, mR, no, num, yR } from '../rules.js';
import {
  C,
  S,
  U,
  act,
  bal,
  byCard,
  cVis,
  depBal,
  lastV,
  left,
  live,
  of,
  owner,
  pts,
  rank,
  refundable,
  spent,
  uid,
  unpaid,
  usable,
} from '../store.js';
import {
  $,
  A,
  M,
  V,
  cut,
  moreBtn,
  tabs,
  dlg,
  done,
  esc,
  find,
  foot,
  go,
  head,
  invTable,
  memCard,
  nav,
  picker,
  radios,
  toast,
  topTable,
} from '../ui.js';
import { setC } from '../views/pos.js';
V['khach-hang'] = () => {
  if (U.cust && C(U.cust)) return detail(C(U.cust));
  $('main').innerHTML =
    head('Khách hàng', '<button class="pri" data-act="newc" data-k="list">Thêm khách mới</button>') +
    `<div class="bar">${radios('ctab', { tat: 'Tất cả khách', lau: 'Lâu chưa quay lại' }, U.ctab)}${U.ctab === 'lau' ? '' : '<input id="q-list" autocomplete="off" aria-label="Tìm khách" placeholder="Tìm tên hoặc số điện thoại">'}</div>`;
  if (U.ctab === 'lau') return lapsed();
  $('main').innerHTML += '<div id="clist"></div>';
  clist('');
};
export function clist(q) {
  const n = new Date(),
    [a, b] = mR(n.getFullYear(), n.getMonth()),
    [ya, yb] = yR(n.getFullYear()),
    l = find(q, S.cust).sort((a, b) => a.name.split(' ').pop().localeCompare(b.name.split(' ').pop(), 'vi'));
  $('clist').innerHTML = l.length
    ? `<table><thead><tr><th>Khách</th><th class="hide">Hạng</th><th class="n">Số dư thẻ</th><th class="n hide">Điểm</th><th class="n">Lượt tháng này</th><th class="n">Lượt năm nay</th></tr></thead><tbody>${cut(
        l,
        25,
      )
        .map(
          c =>
            `<tr data-act="open" data-id="${c.id}"><td><button class="name" data-act="open" data-id="${c.id}">${esc(c.name)}</button><br><small>${esc(c.phone)}</small></td><td class="hide s">${esc(rank(c.id)[0])}</td><td class="n">${d(bal(c.id))}</td><td class="n hide">${f(pts(c.id))}</td><td class="n">${cVis(c.id, a, b)}</td><td class="n">${cVis(c.id, ya, yb)}</td></tr>`,
        )
        .join('')}</tbody></table>${moreBtn(l, 25)}`
    : '<p>Không tìm thấy khách nào.</p>';
}
export function detail(c) {
  const n = new Date(),
    l = [...of(c.id)],
    t = S.top.filter(t => t.cid === c.id),
    fig = (a, b) => `<div><small>${a}</small><b>${b}</b></div>`;
  const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`,
    packs = cpTable(c.id) || '<p class="empty">Khách chưa mua gói liệu trình nào.</p>',
    adj = S.adj.filter(x => x.cid === c.id),
    live0 = S.cp.filter(p => p.cid === c.id && live(p) && left(p) > 0).length;
  $('main').innerHTML =
    '<button class="lnk back" data-act="back">‹ Danh sách khách</button>' +
    head(
      esc(c.name),
      `<div class="row"><button data-act="apnew" data-cid="${c.id}">Đặt lịch</button><button data-act="totop" data-id="${c.id}">Nạp thẻ</button><button data-act="depnew" data-id="${c.id}">Nhận cọc</button><button class="pri" data-act="sell" data-id="${c.id}">Lập hóa đơn</button></div>`,
    ) +
    `<div class="figs">${fig('Đến tháng này', cVis(c.id, ...mR(n.getFullYear(), n.getMonth())) + ' lượt') + fig('Đến năm nay', cVis(c.id, ...yR(n.getFullYear())) + ' lượt') + fig('Tổng cộng', cVis(c.id, 0, 1 / 0) + ' lượt') + fig('Đã chi', d(l.reduce((a, i) => (i.void ? a : a + i.total), 0)))}</div><div class="two prof"><section class="card"><div class="row sp"><h2>Thông tin</h2><button class="lnk" data-act="editc" data-id="${c.id}">Sửa</button></div><dl class="info">${row('Điện thoại', esc(c.phone)) + row('Hạng', rkTxt(c.id)) + row('Ngày sinh', dv(c.dob) || 'Chưa có') + row('Khách từ', day(c.since)) + row('Ghi chú', esc(c.note) || 'Chưa có')}</dl></section><section>${memCard(c)}<div class="row"><button class="lnk" data-act="pin" data-id="${c.id}">${c.pin ? 'Đổi mã PIN thẻ' : 'Đặt mã PIN thẻ'}</button>${owner() ? `<button class="lnk" data-act="adj" data-id="${c.id}">Điều chỉnh số dư</button>` : ''}</div></section></div>` +
    tabs('khach', [
      ['hd', 'Hóa đơn', invTable(l.reverse(), false, 12)],
      ['goi', 'Gói liệu trình' + (live0 ? ` (${live0})` : ''), packs],
      [
        'the',
        'Thẻ và tiền cọc',
        `${depTable(c.id)}<h2>Lịch sử nạp thẻ</h2>${topTable(t.reverse(), false)}${shared(c.id)}${
          adj.length
            ? `<h2>Điều chỉnh số dư</h2>${adj.map(x => `<p>${day(x.ts)}: ${x.amt > 0 ? '+' : '−'}${d(Math.abs(x.amt))}, ${esc(x.why)}</p>`).join('')}`
            : ''
        }`,
      ],
    ]);
}
const shared = id => {
  const l = byCard(id).filter(i => i.kid || i.cnote);
  return l.length
    ? `<h2>Người khác dùng thẻ này</h2><table><tbody>${[...l]
        .reverse()
        .map(
          i =>
            `<tr data-act="inv" data-id="${i.id}" class="${i.void ? 'off' : ''}"><td><button class="name" data-act="inv" data-id="${i.id}">${no(i)}</button><br><small>${day(i.ts)}</small></td><td>${i.kid ? esc(C(i.cid)?.name || 'Khách lẻ') : ''}${i.cnote ? `${i.kid ? '<br>' : ''}<small>${esc(i.cnote)}</small>` : ''}</td><td class="n">−${d(i.card)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
};
export const rkTxt = id => {
  const r = rank(id),
    n = S.cfg.ranks[S.cfg.ranks.indexOf(r) + 1],
    m = spent(id);
  return esc(r[0]) + (r[2] ? `, giảm ${r[2]}% dịch vụ` : '') + (n ? `. Chi thêm ${d(n[1] - m)} để lên ${esc(n[0])}` : '');
};
export const cpTable = cid => {
  const l = S.cp.filter(p => p.cid === cid && live(p));
  return l.length
    ? `<table><tbody>${l
        .reverse()
        .map(p => {
          const n = left(p),
            ex = p.exp && dk(Date.now()) > p.exp,
            wait = unpaid(p);
          return `<tr class="${n && !ex ? '' : 'off'}"><td>${esc(p.n)}<br><small>Mua ${day(p.ts)}${p.exp ? ', hạn ' + dv(p.exp) : ''}</small></td><td class="n">${p.end ? `<span class="tag">Đã hoàn tiền ${day(p.end)}</span>` : `<b>Còn ${n}/${p.total} buổi</b>${wait ? '<br><span class="tag">Chờ chuyển khoản, chưa dùng được</span>' : ex ? '<br><small>Hết hạn</small>' : ''}${owner() && n && !wait ? `<br><button data-act="refund" data-id="${p.id}">Hoàn tiền</button>` : ''}`}</td></tr>`;
        })
        .join('')}</tbody></table>`
    : '';
};
const BACK = { tm: 'Tiền mặt', ck: 'Chuyển khoản', the: 'Cộng vào thẻ Kon' },
  backSel = no =>
    `<label>Trả lại bằng<select name="m" id="rf-m">${Object.entries(BACK)
      .map(([k, t]) => `<option value="${k}">${t}</option>`)
      .join('')}${no}</select></label>`;
// Tiền cọc và các lần hoàn tiền của khách.
export const depTable = cid => {
  const l = S.deps.filter(x => x.cid === cid),
    r = S.refs.filter(x => x.cid === cid),
    b = depBal(cid);
  return (
    (l.length
      ? `<div class="row sp"><h2>Tiền cọc, đang gửi ${d(b)}</h2>${owner() && b > 0 ? `<button data-act="depback" data-id="${cid}">Hoàn hoặc giữ lại cọc</button>` : ''}</div><table style="margin-bottom:28px"><tbody>${[
          ...l,
        ]
          .reverse()
          .map(
            x =>
              `<tr class="${x.void ? 'off' : ''}"><td>${day(x.ts)}<br><small>${M[x.m]}${x.note ? ', ' + esc(x.note) : ''}</small>${x.wait && !x.void ? '<br><span class="tag">Chờ chuyển khoản</span>' : ''}</td><td class="n">${d(x.pay)}</td><td class="n">${x.void ? '<span class="tag">Đã hủy</span>' : `${x.wait ? `<button class="pri" data-act="settle" data-k="dep" data-m="ck" data-id="${x.id}">Đã chuyển khoản</button> ` : ''}<button data-act="voiddep" data-id="${x.id}">${owner() ? 'Hủy' : 'Xin hủy'}</button>`}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '') +
    (r.length
      ? `<h2>Đã hoàn tiền</h2><div style="margin-bottom:28px">${[...r]
          .reverse()
          .map(
            x =>
              `<p>${day(x.ts)}: ${x.k === 'giu' ? 'giữ lại tiền cọc' : x.k === 'coc' ? 'hoàn tiền cọc' : `hoàn ${x.left} buổi của ${esc(S.cp.find(p => p.id === x.cp)?.n)}`} ${d(x.amt)}${x.m ? ', ' + BACK[x.m].toLowerCase() : ''}${x.pts ? `, trừ lại ${f(x.pts)} điểm` : ''}. ${esc(x.why)}</p>`,
          )
          .join('')}</div>`
      : '')
  );
};
export function depForm(c) {
  const key = uid();
  dlg(
    `<form><h2 style="margin:0">Nhận tiền cọc</h2><p>${esc(c.name)}${depBal(c.id) ? ` đang gửi cọc ${d(depBal(c.id))}` : ''}. Tiền cọc được trừ vào hóa đơn khi khách đến làm.</p><label>Số tiền<input name="pay" id="dp-a" data-money inputmode="numeric"></label><label>Khách trả bằng<select name="m" id="dp-m">${Object.entries(
      M,
    )
      .map(([k, t]) => `<option value="${k}">${t}</option>`)
      .join(
        '',
      )}</select></label><label>Ghi chú<input name="note" id="dp-n" placeholder="Ví dụ: cọc lịch thứ bảy"></label>${foot('Nhận cọc')}</form>`,
    async o => {
      await done(
        'deposit',
        { key, cid: c.id, pay: num(o.pay), m: o.m, note: o.note },
        o.m === 'ck' ? 'Đã ghi, đang chờ chuyển khoản.' : 'Đã nhận cọc',
      );
    },
  );
}
function depBack(c) {
  const key = uid();
  dlg(
    `<form><h2 style="margin:0">Hoàn hoặc giữ lại tiền cọc</h2><p>${esc(c.name)} đang gửi ${d(depBal(c.id))}.</p><label>Số tiền<input name="amt" id="rf-a" data-money inputmode="numeric" value="${f(depBal(c.id))}"></label>${backSel('<option value="giu">Không trả, spa giữ lại</option>')}<label>Lý do<input name="why" id="rf-w" placeholder="Ví dụ: khách hủy hẹn trước 1 ngày"></label>${foot('Xác nhận')}</form>`,
    async o => {
      const keep = o.m === 'giu';
      await done(
        'closeDeposit',
        { key, cid: c.id, amt: num(o.amt), m: keep ? '' : o.m, keep, why: o.why },
        keep ? 'Đã ghi giữ lại cọc' : 'Đã hoàn cọc',
      );
    },
  );
}
function refundForm(p) {
  const n = left(p),
    r = refundable(p),
    key = uid();
  dlg(
    `<form><h2 style="margin:0">Hoàn tiền gói</h2><p>${esc(p.n)} của ${esc(C(p.cid).name)} còn ${n}/${p.total} buổi. Khách đã trả ${d(r.net)} cho gói này sau giảm giá, phần chưa làm là ${d(r.sug)}.</p><label>Số tiền hoàn<input name="amt" id="rf-a" data-money inputmode="numeric" value="${f(r.sug)}"></label>${backSel('')}<label>Lý do<input name="why" id="rf-w"></label><small>Gói sẽ đóng lại, khách không dùng các buổi còn lại được nữa. Hoàn bằng tiền mặt hoặc chuyển khoản thì điểm của gói bị trừ lại theo tỷ lệ. Không hoàn tác được.</small>${foot('Hoàn tiền')}</form>`,
    async o => {
      await done('refundPackage', { key, cp: p.id, left: n, amt: num(o.amt), m: o.m, why: o.why }, 'Đã hoàn tiền gói');
    },
  );
}
function pinForm(c) {
  dlg(
    `<form><h2 style="margin:0">Mã PIN thẻ Kon</h2><p>${c.pin ? 'Thẻ đang có mã PIN.' : `Chưa có mã PIN, đang dùng 4 số cuối điện thoại của ${esc(c.name)}.`} Có mã PIN thì mỗi lần trừ thẻ phải nhập đúng mã này.</p>${owner() ? '' : `<label>${c.pin ? 'Mã PIN hiện tại' : '4 số cuối điện thoại'}<input class="pin" name="old" id="pn-o" inputmode="numeric" autocomplete="off" maxlength="6"></label>`}<label>Mã PIN mới, 4 đến 6 số<input class="pin" name="pin" id="pn-n" inputmode="numeric" autocomplete="off" maxlength="6"></label>${c.pin ? '<small>Để trống mã mới nếu muốn bỏ PIN, quay về dùng 4 số cuối điện thoại.</small>' : ''}${foot('Lưu mã PIN')}</form>`,
    async o => {
      await done('setPin', { cid: c.id, old: o.old, pin: o.pin.trim() }, o.pin ? 'Đã đặt mã PIN' : 'Đã bỏ mã PIN');
    },
  );
}

export function lapsed() {
  const now = Date.now(),
    l = S.cust
      .map(c => ({ c, t: lastV(c.id) }))
      .filter(x => x.t && now - x.t >= U.lap * DAY && !S.appt.some(a => a.cid === x.c.id && a.st === 'cho' && a.ts > now))
      .sort((a, b) => bal(b.c.id) - bal(a.c.id) || a.t - b.t);
  $('main').innerHTML +=
    `<div class="bar"><span>Chưa đến từ</span>${radios('lapd', { 30: '30 ngày', 60: '60 ngày', 90: '90 ngày' }, String(U.lap))}</div><p class="s">${l.length} khách. Khách còn nhiều tiền trong thẻ xếp trước. Khách đã có lịch hẹn sắp tới không nằm trong danh sách.</p>${
      l.length
        ? `<table><thead><tr><th>Khách</th><th class="n">Lần cuối đến</th><th class="n hide">Còn trong thẻ</th><th class="n">Liên hệ</th></tr></thead><tbody>${l
            .map(({ c, t }) => {
              const k = usable(c.id).reduce((a, p) => a + left(p), 0);
              return `<tr><td><button class="name" data-act="open" data-id="${c.id}">${esc(c.name)}</button><br><small>${esc(c.phone)}${k ? `, còn ${k} buổi trong gói` : ''}</small></td><td class="n">${day(t)}<br><small>${Math.floor((now - t) / DAY)} ngày</small></td><td class="n hide">${d(bal(c.id))}</td><td class="n">${c.called > t ? `<small>Đã gọi ${day(c.called)}</small>` : `<button data-act="called" data-id="${c.id}">Đã gọi</button>`}</td></tr>`;
            })
            .join('')}</tbody></table>`
        : '<p>Không có khách nào vắng lâu như vậy.</p>'
    }`;
}

export function custForm(c, k) {
  const typed = (!c && $('q-' + k)?.value.trim()) || '',
    ph = /^[\d\s.]+$/.test(typed);
  dlg(
    `<form><h2 style="margin:0">${c ? 'Sửa thông tin khách' : 'Khách mới'}</h2><label>Họ tên<input name="name" id="f-name" value="${esc(c?.name || (ph ? '' : typed))}"></label><label>Số điện thoại<input name="phone" id="f-phone" inputmode="tel" value="${esc(c?.phone || (ph ? typed : ''))}"></label><label>Ngày sinh (không bắt buộc)<input type="date" name="dob" id="f-dob" value="${esc(c?.dob || '')}"></label><label>Ghi chú: da, dị ứng, sở thích<input name="note" id="f-note" value="${esc(c?.note || '')}"></label>${foot('Lưu khách')}</form>`,
    async o => {
      const { id } = await act('saveCustomer', { id: c?.id, ...o });
      if (!c) {
        if (k === 'ap') {
          U.ap.cid = id;
          setTimeout(() => A.apform(), 0);
        } else if (k === 'pos') setC(id);
        else if (k === 'top') U.top.cid = id;
        else U.cust = id;
      }
      toast('Đã lưu ' + o.name.trim());
      go();
    },
  );
}
export function adjForm(c) {
  dlg(
    `<form><h2 style="margin:0">Điều chỉnh số dư thẻ</h2><p>${esc(c.name)} đang có ${d(bal(c.id))}. Dùng khi nhập số dư cũ hoặc sửa sai sót, không dùng cho khách nạp tiền.</p><label>Số dư đúng<input name="v" id="aj-v" data-money inputmode="numeric"></label><label>Lý do<input name="why" id="aj-w"></label>${foot('Lưu số dư')}</form>`,
    async o => {
      if (!o.v) return 'Nhập số dư đúng.';
      await done('adjust', { cid: c.id, v: num(o.v), was: bal(c.id), why: o.why }, 'Đã điều chỉnh số dư');
    },
  );
}
Object.assign(A, {
  pick: e => {
    if (e.k === 'ap') {
      U.ap.cid = +e.id;
      $('pk-ap').innerHTML = picker('ap', U.ap.cid);
      return;
    }
    if (e.k === 'pos') setC(+e.id);
    else if (e.k === 'kc') {
      U.code = '';
      Object.assign(S.draft, S.draft.cid === +e.id ? { kid: null, other: false, card: true } : { kid: +e.id, card: true });
    } else U.top.cid = +e.id;
    go();
  },
  unpick: e => {
    if (e.k === 'ap') {
      U.ap.cid = null;
      $('pk-ap').innerHTML = picker('ap');
    } else {
      if (e.k === 'pos') setC(null);
      else if (e.k === 'kc') Object.assign(S.draft, { kid: null, card: false });
      else U.top.cid = null;
      go();
    }
    $('q-' + e.k).focus();
  },
  newc: e => {
    if (e.k === 'ap') A.grab();
    custForm(null, e.k);
  },
  editc: e => custForm(C(+e.id)),
  adj: e => adjForm(C(+e.id)),
  depnew: e => depForm(C(+e.id)),
  depback: e => depBack(C(+e.id)),
  refund: e => refundForm(S.cp.find(p => p.id === +e.id)),
  pin: e => pinForm(C(+e.id)),
  open: e => {
    U.cust = +e.id;
    U.all = false;
    U.tab = { ...U.tab, khach: 'hd' };
    nav('khach-hang');
  },
  back: () => {
    U.cust = null;
    U.all = false;
    go();
  },
  sell: e => {
    setC(+e.id);
    nav('thu-ngan');
  },
  totop: e => {
    U.top.cid = +e.id;
    nav('nap-the');
  },
  ctab: e => {
    U.ctab = e.v;
    go();
  },
  lapd: e => {
    U.lap = +e.v;
    go();
  },
  called: e => done('called', { id: +e.id }),
});
