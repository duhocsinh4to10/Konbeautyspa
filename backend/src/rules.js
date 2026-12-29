// Quy tắc tính tiền, điểm, hạng, gói, kho. Máy chủ và trình duyệt dùng chung file này.
// Đổi số này khi máy chủ và giao diện phải được cập nhật cùng nhau.
export const VERSION = 6;
export const DAY = 864e5;
export const f = n => Math.round(n).toLocaleString('vi-VN'),
  d = n => f(n) + '\u00a0đ';
export const num = s => +String(s).replace(/\D/g, '') || 0;
export const norm = s =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
export const p2 = n => String(n).padStart(2, '0');
export const dk = t => {
  const x = new Date(t);
  return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate());
};
export const dv = k => (k ? k.split('-').reverse().join('/') : '');
export const day = t => dv(dk(t)),
  tm = t => {
    const x = new Date(t);
    return p2(x.getHours()) + ':' + p2(x.getMinutes());
  };
export const no = i => 'KB' + String(i.id).padStart(5, '0');
export const mR = (y, m) => [+new Date(y, m, 1), +new Date(y, m + 1, 1)],
  yR = y => [+new Date(y, 0, 1), +new Date(y + 1, 0, 1)];

export function createRules(S) {
  // hóa đơn gom theo khách, để không phải duyệt lại toàn bộ mỗi lần
  let ix = {};
  const index = () => {
    if (ix.gen !== S.gen || ix.n !== S.inv.length) {
      ix = { gen: S.gen, n: S.inv.length, m: new Map(), k: new Map() };
      const put = (m, id, i) => {
        const l = m.get(id);
        l ? l.push(i) : m.set(id, [i]);
      };
      for (const i of S.inv) {
        if (i.cid) put(ix.m, i.cid, i);
        if (i.card) put(ix.k, cardOf(i), i);
      }
    }
    return ix;
  };
  // kid: chủ thẻ Kon khi người khác dùng thẻ; trống nghĩa là khách dùng thẻ của chính mình.
  const cardOf = i => i.kid || i.cid,
    of = cid => index().m.get(cid) || [],
    byCard = id => index().k.get(id) || [];
  const spent = (cid, at = Date.now()) =>
    of(cid).reduce((a, i) => (!i.void && !i.wait && i.ts <= at && i.ts > at - 365 * DAY ? a + i.total : a), 0) -
    S.refs.reduce((a, x) => (x.cid === cid && x.k === 'goi' && x.ts <= at && x.ts > at - 365 * DAY ? a + x.amt : a), 0);
  const rank = (cid, at) => {
    const m = cid ? spent(cid, at) : 0;
    let r = S.cfg.ranks[0];
    for (const x of S.cfg.ranks) if (m >= x[1]) r = x;
    return r;
  };
  const I = id => S.inv.find(i => i.id === id),
    live = p => !I(p.inv)?.void;
  const used = p => of(p.cid).reduce((a, i) => (i.void ? a : a + i.lines.reduce((b, l) => (l.cp === p.id ? b + l.q : b), 0)), 0),
    left = p => (p.end ? 0 : p.total - used(p)),
    unpaid = p => !!I(p.inv)?.wait;
  const usable = (cid, at = Date.now()) =>
    cid ? S.cp.filter(p => p.cid === cid && live(p) && !unpaid(p) && (!p.exp || dk(at) <= p.exp) && left(p) > 0) : [];
  const stock = id =>
    S.moves.reduce((a, m) => (m.pid === id ? a + m.q : a), 0) -
    S.inv.reduce((a, i) => (i.void ? a : a + i.lines.reduce((b, l) => (l.pid === id ? b + l.q : b), 0)), 0);
  const low = () => S.prod.filter(p => p.on && stock(p.id) <= p.low);
  const worth = l => (l.k === 'gd' ? l.val * l.q : l.k === 'sv' || !l.k ? l.p * l.q : 0),
    comm = l => Math.round((worth(l) * (l.c || 0)) / 100);
  const St = id => S.staff.find(s => s.id === id);
  // got: tiền khách trả ngoài thẻ Kon và tiền cọc. pays: từng khoản đó, w là khoản chuyển khoản chưa xác nhận.
  const got = i => i.rest + (i.tip || 0),
    pays = i => i.pays || (i.m ? [{ m: i.m, a: got(i), at: i.paid || i.ts, w: i.wait ? 1 : 0 }] : []),
    due = i => pays(i).reduce((a, p) => (p.w ? a + p.a : a), 0),
    waits = () => [
      ...S.inv.filter(x => x.wait && !x.void).map(x => ({ k: 'inv', x, a: due(x) })),
      ...S.top.filter(x => x.wait && !x.void).map(x => ({ k: 'top', x, a: x.pay })),
      ...S.deps.filter(x => x.wait && !x.void).map(x => ({ k: 'dep', x, a: x.pay })),
    ];
  // Mọi khoản tiền thật đã vào hoặc ra: a âm là tiền trả lại khách.
  function* moneyIn() {
    for (const x of S.inv) for (const p of pays(x)) if (!p.w) yield { k: 'inv', x, m: p.m, a: p.a, at: p.at };
    for (const x of S.top) if (!x.wait) yield { k: 'top', x, m: x.m, a: x.pay, at: x.paid || x.ts };
    for (const x of S.deps) if (!x.wait) yield { k: 'dep', x, m: x.m, a: x.pay, at: x.paid || x.ts };
    for (const x of S.refs) if (x.m === 'tm' || x.m === 'ck') yield { k: 'ref', x, m: x.m, a: -x.amt, at: x.ts };
  }
  // Mã QR của spa có hiện trên hóa đơn này không: mọi hóa đơn, hoặc chỉ khi khách còn phải chuyển khoản.
  const qrOn = i => {
    const q = S.cfg.qr;
    return q && !i.void && (q.all || due(i) > 0) ? q : null;
  };
  const C = id => S.cust.find(c => c.id === id);
  const bal = id =>
    S.top.reduce((a, t) => (t.cid === id && !t.void && !t.wait ? a + t.pay + t.bonus : a), 0) +
    S.refs.reduce((a, x) => (x.m === 'the' && cardOf(x) === id ? a + x.amt : a), 0) +
    S.adj.reduce((a, x) => (x.cid === id ? a + x.amt : a), 0) -
    byCard(id).reduce((a, i) => (!i.void ? a + i.card : a), 0);
  const pts = id =>
    of(id).reduce((a, i) => (!i.void ? a + (i.wait ? 0 : i.earn) - i.pu : a), 0) -
    S.refs.reduce((a, x) => (x.cid === id ? a + x.pts : a), 0);
  // Tiền cọc khách đang gửi: đã nhận, trừ phần đã dùng, đã hoàn hoặc spa giữ lại.
  const depBal = id =>
    S.deps.reduce((a, x) => (x.cid === id && !x.void && !x.wait ? a + x.pay : a), 0) -
    S.refs.reduce((a, x) => (x.cid === id && x.k !== 'goi' ? a + x.amt : a), 0) -
    of(id).reduce((a, i) => (!i.void ? a + (i.dep || 0) : a), 0);
  // Giá trị khách thật sự trả cho gói sau khi giảm giá, và phần tương ứng với số buổi chưa làm.
  const refundable = p => {
    const i = I(p.inv),
      net = Math.round((p.val * p.total * (i.sub ? i.total / i.sub : 0)) / 1);
    return { net, sug: Math.floor((net * left(p)) / p.total) };
  };
  const uses = (code, cid) => (cid == null ? S.inv : of(cid)).filter(i => !i.void && i.vc === code).length;
  const bonus = pay => {
    let b = 0;
    for (const t of [...S.cfg.tiers].sort((a, b) => a[0] - b[0])) if (pay >= t[0]) b = t[1];
    return Math.floor((pay * b) / 100);
  };
  function vErr(v, sub, cid, at = Date.now()) {
    if (!v) return 'Không tìm thấy voucher';
    if (!v.on) return 'Voucher đang tắt';
    if (v.exp && dk(at) > v.exp) return 'Đã hết hạn ' + dv(v.exp);
    if (v.limit && uses(v.code) >= v.limit) return 'Đã hết lượt dùng';
    if (v.once && !cid) return 'Cần chọn khách hàng';
    if (v.once && uses(v.code, cid)) return 'Khách này đã dùng rồi';
    if (sub < v.min) return 'Cần hóa đơn từ ' + d(v.min);
    return '';
  }
  function calc(x, at) {
    const sub = x.lines.reduce((a, l) => a + l.p * l.q, 0),
      rk = x.cid ? rank(x.cid, at) : null,
      rd = rk ? Math.floor((x.lines.reduce((a, l) => (l.k === 'sv' ? a + l.p * l.q : a), 0) * rk[2]) / 100) : 0;
    const v = x.vc && S.vou.find(v => v.code === x.vc),
      err = x.vc ? vErr(v, sub, x.cid, at) : '',
      b = sub - rd;
    const vd = x.vc && !err ? Math.min(b, v.t === '%' ? Math.min(Math.floor((b * v.v) / 100), v.max || 1 / 0) : v.v) : 0;
    const max = x.cid ? Math.max(0, Math.min(pts(x.cid), Math.floor((b - vd) / S.cfg.ptVal))) : 0,
      pu = Math.min(x.pts || 0, max),
      pd = pu * S.cfg.ptVal,
      total = b - vd - pd;
    const dep = x.cid && x.dep ? Math.max(0, Math.min(depBal(x.cid), total)) : 0,
      card = cardOf(x) && x.card ? Math.max(0, Math.min(bal(cardOf(x)), total - dep)) : 0,
      tip = x.tip || 0;
    return {
      sub,
      rk,
      rd,
      err,
      vd,
      max,
      pu,
      pd,
      total,
      dep,
      card,
      rest: total - dep - card,
      tip,
      due: total - dep - card + tip,
      // Phần trả bằng thẻ Kon không tích điểm.
      earn: x.cid && S.cfg.earnPer ? Math.floor((total - card) / S.cfg.earnPer) : 0,
    };
  }
  /* tiền mặt vào ra trong một ca: hủy hóa đơn của ca trước là tiền trả lại trong ca này */
  function shiftSum(a, b) {
    const o = { tm: 0, ck: 0, qt: 0, top: 0, dep: 0, back: 0, tip: 0, card: 0, n: 0 };
    for (const i of S.inv)
      if (i.ts >= a && i.ts < b && !(i.void && i.void < b)) {
        o.tip += i.tip || 0;
        o.card += i.card;
        o.n++;
      }
    for (const { k, x, m, a: v, at } of moneyIn()) {
      const mine = at >= a && at < b;
      if (mine && !(x.void && x.void < b)) {
        if (v < 0 && m === 'tm') o.back -= v;
        else o[m] += v;
        if (k === 'top' || k === 'dep') o[k] += v;
      }
      if (!mine && x.void >= a && x.void < b && m === 'tm') o.back += v;
    }
    o.out = S.outs.filter(x => x.ts >= a && x.ts < b).reduce((s, x) => s + x.amt, 0);
    return o;
  }
  const expCash = (s, o) => s.open + o.tm - o.back - o.out;
  /* một lượt = một khách trong một ngày; khách lẻ tính theo từng hóa đơn */
  const vkey = i => (i.cid ? i.cid + '|' + dk(i.ts) : 'x' + i.id);
  const inR = (a, b) => S.inv.filter(i => !i.void && i.ts >= a && i.ts < b);
  const visits = l => new Set(l.map(vkey)).size;
  const cVis = (cid, a, b) => visits(of(cid).filter(i => !i.void && i.ts >= a && i.ts < b));
  // Dòng tiền trong một khoảng thời gian; bảng doanh thu và file Excel cùng dùng nên luôn khớp nhau.
  function flow(a, b) {
    const o = { ck: 0, tm: 0, qt: 0, all: 0, kon: 0, tip: 0, top: 0, dep: 0, used: 0, back: 0, wait: 0, n: 0 },
      l = inR(a, b);
    for (const { k, x, m, a: v, at } of moneyIn())
      if (!x.void && at >= a && at < b) {
        o[m] += v;
        if (k === 'ref') o.back -= v;
        else if (k !== 'inv') o[k] += v;
      }
    for (const i of l) {
      o.kon += i.card;
      o.used += i.dep || 0;
      o.tip += i.tip || 0;
      o.wait += due(i);
    }
    o.all = o.ck + o.tm + o.qt;
    o.n = visits(l);
    return o;
  }
  const snap = i => {
      // Số dư, điểm và số buổi đúng lúc lập hóa đơn i, kể cả khi sau đó có thay đổi hoặc hủy.
      const was = x => !x.void || x.void > i.ts,
        past = x => x === i || (x.id < i.id && was(x)),
        l = of(i.cid).filter(past),
        own = cardOf(i),
        sum = (a, fn) => a.reduce((n, x) => n + fn(x), 0);
      const bal1 =
          sum(
            S.top.filter(t => t.cid === own && !t.wait && (t.paid || t.ts) <= i.ts && was(t)),
            t => t.pay + t.bonus,
          ) +
          sum(
            S.adj.filter(x => x.cid === own && x.ts <= i.ts),
            x => x.amt,
          ) +
          sum(
            S.refs.filter(x => x.m === 'the' && cardOf(x) === own && x.ts <= i.ts),
            x => x.amt,
          ) -
          sum(byCard(own).filter(past), x => x.card),
        earned = x => (x.wait || (x !== i && (x.paid || 0) > i.ts) ? 0 : x.earn),
        pts1 =
          sum(l, x => earned(x) - x.pu) -
          sum(
            S.refs.filter(x => x.cid === i.cid && x.ts <= i.ts),
            x => x.pts,
          );
      return {
        bal1,
        bal0: bal1 + i.card,
        pts1,
        pts0: pts1 - earned(i) + i.pu,
        left: p => p.total - sum(l, x => sum(x.lines, q => (q.cp === p.id ? q.q : 0))),
      };
    },
    lastV = cid => of(cid).reduce((a, i) => (i.void ? a : Math.max(a, i.ts)), 0),
    pend = () => S.req.filter(q => q.st === 'cho');
  return {
    of,
    cardOf,
    byCard,
    spent,
    rank,
    I,
    live,
    used,
    left,
    usable,
    stock,
    low,
    worth,
    comm,
    St,
    got,
    pays,
    due,
    waits,
    moneyIn,
    qrOn,
    unpaid,
    depBal,
    refundable,
    C,
    bal,
    pts,
    uses,
    bonus,
    vErr,
    calc,
    shiftSum,
    expCash,
    inR,
    visits,
    cVis,
    lastV,
    snap,
    flow,
    pend,
  };
}
