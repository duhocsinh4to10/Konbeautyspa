// Thu ngân: chọn khách, chọn dịch vụ, tính tiền, phiếu thu.
import { d, dk, dv, f, no, norm, num, tm } from '../rules.js';
import { C, I, S, U, act, bal, calc, cardOf, depBal, due, left, nd, owner, pend, pts, stock, usable, vErr } from '../store.js';
import { copyImage, refreshCustomer, showToCustomer } from '../screen.js';
import { slipHtml, slipText } from '../slip.js';
import { $, A, M, PAID, STAR, V, dlg, done, esc, foot, go, head, picker, radios, stOpt, toast, vTxt } from '../ui.js';
export const pkLine = (p, sid) => ({ id: p.id, n: p.n + ' (1 buổi)', p: 0, q: 1, k: 'gd', cp: p.id, val: p.val, sid });
export const setC = id => {
  const x = S.draft;
  if (x.cid === id) return;
  x.cid = id;
  x.pts = 0;
  x.dep = !!id && depBal(id) > 0;
  U.code = '';
  // Chọn đúng chủ thẻ làm khách: chuyển thành dùng thẻ của chính mình, vẫn giữ việc trừ thẻ.
  if (id && id === x.kid) Object.assign(x, { kid: null, other: false });
  else if (!x.kid) x.card = false;
  x.lines = x.lines.filter(l => l.k !== 'gd');
  delete x.ap;
};
// Khách trả nhiều cách: nhập phần tiền mặt và quẹt thẻ, phần còn lại là chuyển khoản.
const parts = (x, k) =>
    x.split
      ? [
          { m: 'tm', a: x.split.tm || 0 },
          { m: 'qt', a: x.split.qt || 0 },
          { m: 'ck', a: k.due - (x.split.tm || 0) - (x.split.qt || 0) },
        ].filter(p => p.a)
      : k.due
        ? [{ m: x.m, a: k.due }]
        : [],
  cashPart = (x, k) => parts(x, k).find(p => p.m === 'tm')?.a || 0;
export const CAT = k => ({ sv: S.svcs, gb: S.pkgs, mp: S.prod })[k];
// Giá trong hóa đơn đang làm luôn theo bảng giá mới nhất
export function fresh() {
  const x = S.draft;
  if (x.cid && !C(x.cid)) x.cid = null;
  if (x.kid && !C(x.kid)) x.kid = null;
  if (x.dep && !(x.cid && depBal(x.cid) > 0)) x.dep = false;
  x.lines = x.lines.filter(l => {
    if (l.k === 'gd') return usable(x.cid).some(p => p.id === l.cp);
    const s = CAT(l.k).find(s => s.id === l.id && s.on);
    if (!s) return false;
    l.n = s.n;
    if (s.pmax) {
      l.lo = s.p;
      l.hi = s.pmax;
    } else {
      l.p = s.p;
      delete l.hi;
    }
    return true;
  });
}
let eye;
V['thu-ngan'] = () => {
  const gs = [...new Set(S.svcs.filter(s => s.on).map(s => s.g))];
  if (![...gs, '__gb', '__mp'].includes(U.g)) U.g = '';
  $('main').innerHTML =
    head('Thu ngân') +
    `<div class="two"><section class="gap"><div class="card gap"><div class="find"><div id="pk">${picker('pos', S.draft.cid)}</div><label>Tìm dịch vụ<input id="q-svc" autocomplete="off" placeholder="Ví dụ: peel"></label></div><div id="mypk" class="gap"></div>${radios('grp', { '': 'Tất cả', ...Object.fromEntries(gs.map(g => [esc(g), esc(g)])), __gb: 'Gói liệu trình', __mp: 'Mỹ phẩm' }, esc(U.g || ''), 'pills')}<div class="svcs" id="svcs"></div></div></section><section class="bill" id="bill" aria-label="Hóa đơn"></section></div><button class="pri jump" data-act="jump" id="jump"></button>`;
  $('mypk').innerHTML = usable(S.draft.cid)
    .map(
      p =>
        `<div class="warn"><span><b>${esc(p.n)}</b><br><small>Còn ${left(p)} trong ${p.total} buổi${p.exp ? ', hạn ' + dv(p.exp) : ''}</small></span><button data-act="usepk" data-id="${p.id}">Dùng 1 buổi</button></div>`,
    )
    .join('');
  svcs('');
  bill();
  // Nút "Xem hóa đơn" trên điện thoại tự ẩn khi hóa đơn đã hiện trên màn hình.
  eye?.disconnect();
  eye = new IntersectionObserver(([e]) => $('jump')?.classList.toggle('seen', e.isIntersecting), { rootMargin: '0px 0px -160px' });
  eye.observe($('bill'));
};
export const prc = x => (x.pmax ? f(x.p) + ' - ' + f(x.pmax) : f(x.p));
export function svcs(q) {
  const z = norm(q.trim()),
    row = (k, x, sub, off) =>
      `<button class="mi" data-act="add" data-k="${k}" data-id="${x.id}" ${off ? 'disabled' : ''}><span><b>${esc(x.n)}${x.star ? STAR : ''}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</span><span class="n">${prc(x)}</span></button>`,
    hit = x => !z || norm(x.n + ' ' + (x.ds || '')).includes(z),
    box = (t, l) => (l.length ? `<section><h3 class="band">${esc(t)}</h3>${l.join('')}</section>` : '');
  const g = k =>
    k === '__gb'
      ? box(
          'Gói liệu trình',
          S.pkgs.filter(x => x.on && hit(x)).map(x => row('gb', x, x.total + ' buổi' + (x.days ? `, dùng trong ${x.days} ngày` : ''))),
        )
      : k === '__mp'
        ? box(
            'Mỹ phẩm',
            S.prod
              .filter(x => x.on && x.p && hit(x))
              .map(x => {
                const n = stock(x.id);
                return row('mp', x, n > 0 ? `Còn ${n} ${x.unit}` : 'Hết hàng', n < 1);
              }),
          )
        : box(
            k,
            S.svcs.filter(s => s.on && s.g === k && hit(s)).map(s => row('sv', s, s.ds)),
          );
  $('svcs').innerHTML =
    (U.g ? [U.g] : [...new Set(S.svcs.filter(s => s.on).map(s => s.g)), '__gb', '__mp']).map(g).join('') ||
    `<p class="s">${z ? 'Không tìm thấy mục phù hợp.' : 'Chưa có mục nào. Chủ spa thêm trong Giá và quy định hoặc Kho mỹ phẩm.'}</p>`;
}
export function bill() {
  fresh();
  const x = S.draft,
    k = calc(x);
  if (!x.lines.length) {
    // Hóa đơn còn trống: hiện khách hẹn hôm nay để bấm vào lập hóa đơn luôn.
    const next = S.appt.filter(a => dk(a.ts) === dk(Date.now()) && (a.st === 'cho' || a.st === 'den')).sort((a, b) => a.ts - b.ts);
    $('bill').innerHTML =
      `<h2>Hóa đơn mới</h2><p class="s">Bấm vào tên dịch vụ để thêm vào đây.</p>${next.length ? `<div><h3>Khách hẹn hôm nay</h3><div class="next">${next.map(a => `<button data-act="apopen" data-id="${a.id}"><b>${tm(a.ts)}</b><span>${esc(C(a.cid)?.name)}<small>${esc(S.svcs.find(v => v.id === a.svc)?.n)}</small></span>${a.st === 'den' ? '<span class="tag">Đã đến</span>' : ''}</button>`).join('')}</div></div>` : ''}`;
    $('jump').hidden = true;
    return;
  }
  $('jump').hidden = false;
  const line = (l, i) =>
    `<div class="ln"><b>${esc(l.n)}</b><span class="n" id="lp${i}">${d(l.p * l.q)}</span><small>${l.k === 'gd' ? 'Trừ vào gói đã mua' : l.q > 1 ? d(l.p) + ' mỗi lần' : ''}</small><span class="qty"><button data-act="qty" data-i="${i}" data-v="-1" aria-label="Bớt ${esc(l.n)}">−</button><span>${l.q}</span><button data-act="qty" data-i="${i}" data-v="1" aria-label="Thêm ${esc(l.n)}">+</button></span>${l.hi ? `<label class="wide">Giá thực thu, từ ${f(l.lo)} đến ${f(l.hi)}<input data-price="${i}" id="pr${i}" data-money inputmode="numeric" value="${l.p ? f(l.p) : ''}" placeholder="Nhập giá"></label>` : ''}${l.k === 'sv' || l.k === 'gd' ? `<select data-ls="${i}" id="ls${i}" aria-label="Nhân viên làm ${esc(l.n)}"><option value="">Chọn nhân viên làm</option>${stOpt(l.sid)}</select>` : ''}</div>`;
  const vou = S.vou.filter(v => v.on),
    vouSel = `<label>Voucher<select id="vou"><option value="">Không dùng</option>${vou
      .map(v => {
        const e = vErr(v, k.sub, x.cid);
        return `<option value="${esc(v.code)}" ${v.code === x.vc ? 'selected' : ''} ${e && v.code !== x.vc ? 'disabled' : ''}>${esc(v.code)}: ${e || vTxt(v)}</option>`;
      })
      .join('')}</select></label>`,
    // Mã thẻ và ghi chú đứng ngay dưới chỗ chọn thẻ.
    cardBox =
      (x.card && cardOf(x)
        ? `<label>${C(cardOf(x)).pin ? `Mã PIN thẻ của ${esc(C(cardOf(x)).name)}` : 'Hỏi khách 4 số cuối điện thoại của chủ thẻ'}<input class="pin" id="code" inputmode="numeric" autocomplete="off" maxlength="6" value="${esc(U.code)}"></label>`
        : '') +
      (x.card
        ? `<label>Ghi chú người dùng thẻ, nếu không phải chủ thẻ<input id="cnote" maxlength="200" value="${esc(x.cnote || '')}" placeholder="Ví dụ: chị Lan, em gái chủ thẻ"></label>`
        : ''),
    own = x.cid && !x.other && (x.card || bal(x.cid) > 0),
    offers =
      (vou.length || x.vc ? vouSel : '') +
      (x.cid && depBal(x.cid) > 0
        ? `<label class="chk"><input type="checkbox" id="useDep" ${x.dep ? 'checked' : ''}>Trừ tiền cọc khách đang gửi (${d(depBal(x.cid))})</label>`
        : '') +
      (x.cid && (x.pts || pts(x.cid) > 0)
        ? `<label>Dùng điểm (khách có ${f(pts(x.cid))})<input id="pts" inputmode="numeric" value="${k.pu || ''}" placeholder="0"></label>`
        : '') +
      (own
        ? `<label class="chk"><input type="checkbox" id="useCard" ${x.card ? 'checked' : ''}>Trừ thẻ Kon của khách (còn ${d(bal(x.cid))})</label>${cardBox}`
        : ''),
    // Có gì đang dùng trong phần thu gọn thì luôn mở ra, để không bị sót.
    open = U.extra || x.tip || x.other || +x.tv || +x.tsid;
  $('bill').innerHTML =
    `<div class="row sp"><h2>Hóa đơn mới</h2><button class="lnk" data-act="clear">Bỏ hóa đơn</button></div><div class="lns">${x.lines.map(line).join('')}</div>${offers ? `<div class="gap">${offers}</div>` : ''}
 <details id="extra" ${open ? 'open' : ''}><summary>Tip, tư vấn, thẻ Kon của người khác</summary><div class="gap"><div class="f2"><label>Tiền tip<input id="tip" data-money inputmode="numeric" value="${x.tip ? f(x.tip) : ''}" placeholder="0"></label><label>Tip cho<select id="tsid"><option value="">Người làm đầu tiên</option>${stOpt(+x.tsid)}</select></label></div><label>Nhân viên tư vấn<select id="tv"><option value="">Không ghi</option>${stOpt(+x.tv)}</select></label>${x.other ? `<div>${picker('kc', x.kid)}<button class="lnk" data-act="other" data-v="">Không dùng thẻ của người khác</button></div>${cardBox}` : '<button data-act="other" data-v="1">Dùng thẻ Kon của người khác</button>'}</div></details>
 <dl id="sum"></dl><div id="rest" class="gap">${x.split ? '<b id="restl"></b>' : ''}${x.split ? `<div class="f2"><label>Tiền mặt<input id="stm" data-money inputmode="numeric" placeholder="0" value="${x.split.tm ? f(x.split.tm) : ''}"></label><label>Quẹt thẻ ngân hàng<input id="sqt" data-money inputmode="numeric" placeholder="0" value="${x.split.qt ? f(x.split.qt) : ''}"></label></div><p id="sck" role="status"></p><button class="lnk" data-act="split" data-v="">Trả một cách thôi</button>` : `<button class="lnk" data-act="split" data-v="1">Chia nhiều cách trả</button>`}${x.split || x.m === 'tm' ? `<label>Khách đưa${x.split ? ' tiền mặt' : ''}<input id="given" data-money inputmode="numeric" placeholder="Nhập để tính tiền thừa" value="${U.given || ''}"></label><p id="chg" role="status"></p>` : ''}</div><div class="payft">${x.split ? '' : `<div id="meth"><small id="restl"></small>${radios('paym', { ...M, qt: 'Quẹt thẻ' }, x.m)}</div>`}<p class="err" id="perr" role="alert"></p><button class="pri" id="pay" data-act="pay"></button></div>`;
  sum();
}
export function sum() {
  if (!$('sum')) return;
  const x = S.draft,
    k = calc(x),
    r = (a, b, c = '') => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`,
    pt = parts(x, k),
    wait = pt.find(p => p.m === 'ck' && p.a > 0)?.a || 0,
    got = pt.reduce((a, p) => (p.m === 'ck' ? a : a + p.a), 0);
  $('sum').innerHTML =
    r('Tạm tính', d(k.sub)) +
    (k.rd ? r(`Hạng ${esc(k.rk[0])} giảm ${k.rk[2]}%`, '−' + d(k.rd)) : '') +
    (k.vd ? r('Voucher ' + esc(x.vc), '−' + d(k.vd)) : '') +
    (k.err && x.lines.length ? `<dt class="err" style="grid-column:1/-1">${esc(x.vc)} chưa áp dụng: ${k.err.toLowerCase()}</dt>` : '') +
    (k.pu ? r(f(k.pu) + ' điểm', '−' + d(k.pd)) : '') +
    r('Tổng cộng', d(k.total), k.dep || k.card || k.tip ? '' : 'big') +
    (k.tip ? r('Tiền tip', '+' + d(k.tip)) : '') +
    (k.dep ? r('Tiền cọc', '−' + d(k.dep)) : '') +
    (k.card ? r('Thẻ Kon', '−' + d(k.card)) : '') +
    (k.dep || k.card || k.tip ? r('Còn phải trả', d(k.due), 'big') : '') +
    (k.earn ? r(wait ? 'Điểm sẽ cộng khi nhận tiền' : 'Điểm được cộng', '+' + f(k.earn)) : '');
  for (const i of ['rest', 'meth']) if ($(i)) $(i).hidden = !k.due;
  $('restl').textContent = 'Thu ' + d(k.due) + (k.tip ? ' (gồm tip)' : '') + ' bằng';
  if ($('sck'))
    $('sck').textContent =
      got > k.due
        ? `Nhiều hơn số phải thu ${d(got - k.due)}`
        : wait
          ? `Còn lại chuyển khoản: ${d(wait)}`
          : 'Đã đủ, không cần chuyển khoản.';
  $('pay').textContent = !x.lines.length
    ? 'Thanh toán'
    : x.split && k.due && got
      ? wait
        ? `Đã nhận ${d(got)}, chờ chuyển khoản ${d(wait)}`
        : 'Đã nhận đủ ' + d(k.due)
      : k.due
        ? { tm: 'Đã nhận tiền mặt ', ck: 'Chờ khách chuyển khoản ', qt: 'Đã quẹt thẻ ' }[x.split ? 'ck' : x.m] + d(k.due)
        : k.card
          ? 'Trừ thẻ Kon ' + d(k.card)
          : k.dep
            ? 'Trừ tiền cọc ' + d(k.dep)
            : 'Hoàn tất, thu ' + d(0);
  $('pay').disabled = !x.lines.length;
  $('jump').textContent = x.lines.length ? `Xem hóa đơn, ${d(k.total)}` : 'Xem hóa đơn';
  chg();
}
export function chg() {
  if (!$('chg')) return;
  const g = num($('given').value),
    c = cashPart(S.draft, calc(S.draft));
  $('chg').textContent = !g || !c ? '' : g < c ? 'Còn thiếu ' + d(c - g) : 'Tiền thừa trả khách: ' + d(g - c);
}
export function receipt(i, fresh) {
  const wait = i.wait && !i.void;
  dlg(
    `<div class="gap">${wait ? `<h2 style="margin:0">Chờ khách chuyển khoản ${d(due(i))}</h2>` : fresh ? '<h2 style="margin:0">Đã thanh toán</h2>' : ''}${slipHtml(i)}${i.card && (i.cnote || owner()) ? `<div class="warn"><span><small>Ghi chú người dùng thẻ, khách không thấy</small><br>${esc(i.cnote) || 'Chưa có'}</span>${owner() ? `<button data-act="cardnote" data-id="${i.id}">${i.cnote ? 'Sửa' : 'Thêm ghi chú'}</button>` : ''}</div>` : ''}${wait ? `<div class="row"><button data-act="settle" data-m="tm" data-id="${i.id}">Khách trả tiền mặt</button><button data-act="settle" data-m="qt" data-id="${i.id}">Khách quẹt thẻ</button></div>` : ''}${i.void || fresh ? '' : `<button class="lnk" data-act="voidinv" data-id="${i.id}">${pend().some(q => q.k === 'inv' && q.ref === i.id) ? 'Đang chờ duyệt hủy' : owner() ? 'Hủy hóa đơn' : 'Xin hủy hóa đơn'}</button>`}<div id="zmsg" class="gap" role="status"></div><div class="row acts"><button data-act="copy" data-id="${i.id}">Chép gửi khách</button><button data-act="zalo" data-id="${i.id}">${C(i.cid) ? 'Gửi Zalo' : 'Chép ảnh phiếu'}</button><button data-act="show" data-id="${i.id}">Chiếu cho khách xem</button><button ${wait ? '' : 'class="pri"'} data-act="close">${fresh && !wait ? 'Xong' : 'Đóng'}</button>${wait ? `<button class="pri" data-act="settle" data-m="ck" data-id="${i.id}" id="okck">Đã chuyển khoản</button>` : ''}</div></div>`,
  );
}

Object.assign(A, {
  grp: e => {
    U.g = e.v;
    document.querySelectorAll('[data-act=grp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === e.v));
    svcs($('q-svc').value);
  },
  add: e => {
    const k = e.k,
      s = CAT(k).find(s => s.id === +e.id),
      x = S.draft.lines,
      l = x.find(l => l.id === s.id && l.k === k);
    if (k === 'mp' && (l?.q || 0) >= stock(s.id)) return toast(`Trong kho chỉ còn ${stock(s.id)} ${s.unit}.`);
    if (k === 'gb' && !S.draft.cid) toast('Nhớ chọn khách để lưu gói vào hồ sơ.');
    l
      ? l.q++
      : x.push({
          id: s.id,
          n: s.n,
          p: s.pmax ? 0 : s.p,
          q: 1,
          k,
          pid: k === 'mp' ? s.id : undefined,
          sid: k === 'sv' ? x.findLast(l => l.sid)?.sid : undefined,
        });
    bill();
    if (s.pmax && !l) $('pr' + (x.length - 1))?.focus();
  },
  usepk: e => {
    const p = S.cp.find(p => p.id === +e.id),
      x = S.draft.lines,
      l = x.find(l => l.cp === p.id);
    if ((l?.q || 0) >= left(p)) return toast('Gói này đã hết buổi.');
    l ? l.q++ : x.push(pkLine(p, x.findLast(l => l.sid)?.sid));
    bill();
  },
  qty: e => {
    const l = S.draft.lines[e.i];
    if (+e.v > 0 && l.k === 'mp' && l.q >= stock(l.pid)) return toast('Trong kho không còn đủ.');
    if (+e.v > 0 && l.k === 'gd' && l.q >= left(S.cp.find(p => p.id === l.cp))) return toast('Gói này đã hết buổi.');
    l.q += +e.v;
    if (l.q < 1) S.draft.lines.splice(e.i, 1);
    bill();
  },
  paym: e => {
    S.draft.m = e.v;
    bill();
  },
  split: e => {
    S.draft.split = e.v ? { tm: 0, qt: 0 } : null;
    U.given = '';
    bill();
    $('stm')?.focus();
  },
  other: e => {
    U.code = '';
    Object.assign(S.draft, { other: !!e.v, kid: null, card: false });
    bill();
    $('q-kc')?.focus();
  },
  cardnote: e => {
    const i = I(+e.id);
    dlg(
      `<form><h2 style="margin:0">Ghi chú người dùng thẻ</h2><p>Hóa đơn ${no(i)}, trừ ${d(i.card)} từ thẻ của ${esc(C(cardOf(i))?.name)}.</p><label>Ai đã dùng thẻ<input name="cnote" id="cn" maxlength="200" value="${esc(i.cnote || '')}"></label>${foot('Lưu ghi chú')}</form>`,
      async o => {
        await done('cardNote', { id: i.id, cnote: o.cnote }, 'Đã lưu ghi chú');
        receipt(I(i.id));
      },
    );
  },
  clear: () => {
    S.draft = nd();
    U.given = U.code = '';
    go();
  },
  jump: () => $('bill').scrollIntoView({ block: 'start' }),
  async pay(e) {
    const x = S.draft,
      k = calc(x),
      bad = t => {
        $('perr').textContent = t;
      };
    if (!x.lines.length) return;
    const pt = parts(x, k),
      cash = cashPart(x, k),
      g = $('given') && cash ? num($('given').value) : 0,
      z = x.lines.find(l => l.hi && !(l.p >= l.lo && l.p <= l.hi));
    if (z) return bad(`Nhập giá ${z.n} từ ${d(z.lo)} đến ${d(z.hi)}.`);
    if (!S.staff.some(s => s.on)) return bad('Chưa có nhân viên. Chủ spa thêm trong mục Nhân viên trước.');
    if (x.lines.some(l => (l.k === 'sv' || l.k === 'gd') && !l.sid)) return bad('Chọn nhân viên làm cho từng dịch vụ.');
    if (!x.cid && x.lines.some(l => l.k === 'gb')) return bad('Chọn khách để lưu gói liệu trình.');
    if (pt.some(p => p.a < 0)) return bad('Tiền mặt và quẹt thẻ cộng lại nhiều hơn số phải thu.');
    if (g && g < cash) return bad('Khách đưa còn thiếu ' + d(cash - g) + '.');
    if (k.card && !U.code.trim()) {
      $('code')?.focus();
      return bad(C(cardOf(x)).pin ? 'Nhập mã PIN của thẻ Kon.' : 'Nhập 4 số cuối điện thoại của chủ thẻ.');
    }
    e.el.disabled = true;
    try {
      const r = await act('pay', {
        key: x.key,
        cid: x.cid,
        lines: x.lines.map(l => ({ k: l.k, id: l.id, q: l.q, p: l.p, sid: l.sid || null, cp: l.cp })),
        vc: x.vc,
        pts: k.pu,
        card: !!x.card,
        kid: x.kid || null,
        cnote: x.card ? x.cnote || '' : '',
        m: x.m,
        dep: !!x.dep,
        depAmt: k.dep,
        code: k.card ? U.code : undefined,
        pays: x.split && pt.length ? pt : undefined,
        tip: x.tip || 0,
        tsid: x.tsid || null,
        tv: x.tv || null,
        ap: x.ap || null,
        total: k.total,
        due: k.due,
        given: g,
      });
      S.draft = nd();
      U.given = U.code = '';
      go();
      receipt(I(r.id), true);
    } catch (er) {
      bill();
      bad(er.message);
    }
  },
  inv: e => receipt(I(+e.id)),
  async settle(e) {
    const open = $('dlg').open,
      k = e.k || 'inv',
      x = k === 'inv' ? I(+e.id) : S[k === 'top' ? 'top' : 'deps'].find(x => x.id === +e.id),
      a = k === 'inv' ? due(x) : x.pay;
    e.el.disabled = true;
    try {
      await act('settle', { k, id: +e.id, m: e.m });
    } catch (er) {
      e.el.disabled = false;
      throw er;
    }
    go();
    toast(`${PAID[e.m]} ${d(a)}${k === 'top' ? `. Số dư thẻ ${d(bal(x.cid))}` : ''}`);
    if (k !== 'inv') return;
    const i = I(+e.id);
    if (open) receipt(i, true);
    refreshCustomer(i);
  },
  show: e => showToCustomer(I(+e.id)),
  async zalo(e) {
    const i = I(+e.id),
      c = C(i.cid),
      url = c?.phone ? 'https://zalo.me/' + c.phone : '',
      img = await copyImage(i);
    if (img) {
      $('zmsg').innerHTML =
        `<p>Bấm chuột phải (điện thoại: nhấn giữ) vào ảnh để chép, rồi dán vào Zalo.${url ? ` <a href="${esc(url)}" target="_blank" rel="noopener">Mở Zalo của khách</a>` : ''}</p><img src="${img}" alt="Phiếu thu ${no(i)}" style="max-width:100%">`;
      $('dlg').scrollTop = 1e6;
      return;
    }
    $('zmsg').innerHTML = `<p>Đã chép ảnh phiếu. Vào khung chat Zalo${c ? ' của ' + esc(c.name) : ''}, bấm Ctrl + V rồi gửi.</p>`;
    $('dlg').scrollTop = 1e6;
    if (url) window.open(url, '_blank', 'noopener');
  },
  async copy(e) {
    const t = slipText(I(+e.id));
    let ok = false;
    try {
      await navigator.clipboard.writeText(t);
      ok = true;
    } catch {
      const a = document.createElement('textarea');
      a.value = t;
      $('dlg').append(a);
      a.select();
      ok = document.execCommand('copy');
      a.remove();
    }
    e.el.textContent = ok ? 'Đã chép' : 'Không chép được';
  },
});
