// Dữ liệu khởi đầu: bảng giá gợi ý và bộ dữ liệu mẫu để dùng thử.
import { createRules, dk, no, f, p2, DAY } from './rules.js';
import { addInvoice } from './actions.js';
// Dịch vụ theo menu của Kon Beauty Skincare: nhóm, tên, mô tả, giá, giá cao nhất (nếu là khoảng giá), có sao, số phút.
// Menu không ghi thời lượng: số phút là tạm đặt để xếp lịch hẹn, chủ spa sửa trong mục Giá và quy định.
const A = 'Làm sạch da - Detox',
  B = 'Facial treatment',
  K = 'Chăm sóc da cao cấp',
  Z = 'Mesotherapy';
export const MENU = [
  [A, 'Chăm sóc da mịn và mướt', '', 300000, 0, 0, 60],
  [A, 'Lấy nhân mụn (ít viêm)', 'Mụn ẩn & ít viêm', 250000, 0, 0, 60],
  [A, 'Lấy nhân mụn (nhiều viêm)', 'Mụn ẩn & nhiều viêm', 350000, 0, 1, 60],
  [A, 'FRESH DETOOX ORGAHUE', 'Làm sạch sâu, thông thoáng lỗ chân lông', 650000, 0, 0, 60],
  [A, 'Mụn Chuyên Sâu Không Viêm', 'Xử lý bít tắc, da sần sùi', 550000, 0, 0, 60],
  [A, 'Mụn Chuyên Sâu Có Viêm', 'Giảm viêm đỏ, thâm, sừng', 690000, 0, 0, 60],
  [A, 'Peel mụn BHA', 'Kiểm soát dầu thừa, dập viêm nhanh', 450000, 0, 1, 60],
  [B, 'Microneeding E.G.F + PEPTIDES', 'Kích thích sinh collagen, phục hồi', 800000, 0, 0, 60],
  [B, 'Microneeding SRS (Ascorbic Acid)', 'Mờ thâm, làm sáng da', 800000, 0, 0, 60],
  [B, 'Peel Hydraglow (không bong)', 'Cấp nước, trẻ hóa da xỉn màu', 750000, 0, 0, 60],
  [B, 'Peel Melasma (không bong)', 'Phân giải sắc tố, trắng sáng', 890000, 0, 0, 60],
  [B, 'TCA Peel (có bong)', 'Tái tạo tế bào, mờ thâm nám', 2000000, 0, 1, 60],
  [K, 'Chăm Sóc Da CHRISTINA', 'Phục hồi, săn chắc làn da, kết hợp massage thư giãn', 590000, 0, 0, 60],
  [K, 'OxyjetBooster', 'Cấp ẩm đa tầng, phục hồi da yếu', 650000, 0, 0, 60],
  [K, 'Gold Therapy', 'Thanh lọc, tái tạo & trẻ hóa', 990000, 0, 1, 60],
  [K, 'Nacar Treatment Casmara', 'Sáng da, cải thiện sạm nám', 950000, 0, 0, 60],
  [Z, 'ACNES', 'Ức chế vi khuẩn, giảm tiết dầu', 1500000, 2900000, 1, 60],
  [Z, 'SKIN recovery', 'Phục hồi da nhạy cảm, tổn thương', 1800000, 0, 0, 60],
  [Z, 'WHITE GLOW', 'Trắng sáng, hỗ trợ giảm nám', 2000000, 0, 0, 60],
  [Z, 'HA SKIN BOOSTER', 'Săn chắc, căng bóng, ẩm mượt', 2500000, 3500000, 0, 60],
];
const base = () => ({
  cfg: {
    earnPer: 100000,
    ptVal: 1000,
    tiers: [
      [1000000, 0],
      [2000000, 5],
      [5000000, 10],
      [10000000, 15],
    ],
    ranks: [
      ['Thành viên', 0, 0],
      ['Bạc', 5000000, 3],
      ['Vàng', 15000000, 5],
      ['Kim cương', 30000000, 8],
    ],
    open: 9,
    close: 20,
  },
  sample: false,
  adj: [],
  cp: [],
  appt: [],
  moves: [],
  log: [],
  req: [],
  outs: [],
  shifts: [],
  shift: { from: Date.now(), open: 0 },
  staff: [
    ['Ngọc Anh', 10],
    ['Bảo Trâm', 10],
    ['Thùy Dung', 12],
    ['Kim Ngân', 8],
  ].map((a, i) => ({ id: i + 1, name: a[0], pct: a[1], on: true })),
  rooms: ['Phòng 1', 'Phòng 2', 'Phòng 3', 'Phòng 4'],
  pkgs: [
    ['Mụn chuyên sâu không viêm 10 buổi', 5, 10, 4900000, 365],
    ['OxyjetBooster 5 buổi', 14, 5, 2900000, 180],
    ['Chăm sóc da mịn và mướt 10 buổi', 1, 10, 2700000, 365],
  ].map((a, i) => ({ id: i + 1, n: a[0], svc: a[1], total: a[2], p: a[3], days: a[4], on: true })),
  prod: [
    ['Sữa rửa mặt dịu nhẹ', 'chai', 6, 320000],
    ['Kem chống nắng SPF50', 'tuýp', 8, 450000],
    ['Serum cấp ẩm', 'chai', 5, 590000],
    ['Kem dưỡng phục hồi', 'hũ', 5, 520000],
    ['Mặt nạ giấy', 'miếng', 30, 35000],
    ['Nước tẩy trang', 'chai', 6, 210000],
    ['Gel siêu âm', 'chai', 4, 0],
    ['Toner cân bằng da', 'chai', 5, 280000],
  ].map((a, i) => ({ id: i + 1, n: a[0], unit: a[1], low: a[2], p: a[3], on: true })),
  cust: [],
  inv: [],
  top: [],
  vou: [],
  svcs: MENU.map((a, i) => ({ id: i + 1, g: a[0], n: a[1], ds: a[2], p: a[3], pmax: a[4] || 0, star: !!a[5], min: a[6], on: true })),
});
export function fillSample(S) {
  const T = createRules(S);
  Object.assign(S, base(), { sample: true });
  const LE = 'Lễ tân mẫu',
    CHU = 'Chủ spa mẫu',
    lg = (t, at) => S.log.push({ ts: at, u: LE, t }),
    { bal, pts, usable, stock, C, bonus, shiftSum, expCash } = T;
  let r = 20261;
  const R = () => {
      r = (r + 0x6d2b79f5) | 0;
      let t = Math.imul(r ^ (r >>> 15), 1 | r);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    pick = a => a[Math.floor(R() * a.length)];
  S.prod.forEach((p, i) => S.moves.push({ ts: Date.now() - 430 * DAY, pid: p.id, q: p.low * 4, why: 'Tồn đầu kỳ', u: CHU }));
  const now = Date.now(),
    t0 = new Date();
  t0.setHours(0, 0, 0, 0);
  const at = n => {
    const x = new Date(t0);
    x.setDate(x.getDate() + n);
    return x;
  };
  S.vou = [
    { code: 'KON10', name: 'Khách thân thiết', t: '%', v: 10, max: 100000, min: 300000, exp: '', limit: 0, once: false, on: true },
    { code: 'CHAOBAN', name: 'Quà lần đầu', t: 'đ', v: 50000, max: 0, min: 300000, exp: '', limit: 0, once: true, on: true },
    { code: 'XUAN15', name: 'Ưu đãi đầu xuân', t: '%', v: 15, max: 200000, min: 500000, exp: dk(at(45)), limit: 50, once: true, on: true },
    { code: 'HE50', name: 'Ưu đãi mùa hè', t: 'đ', v: 50000, max: 0, min: 400000, exp: dk(at(-110)), limit: 0, once: false, on: true },
  ];
  const ho = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Phan', 'Vũ', 'Đặng', 'Bùi', 'Đỗ'],
    dem = ['Thị', 'Ngọc', 'Thu', 'Minh', 'Khánh', 'Thanh'],
    ten = [
      'Lan',
      'Hương',
      'Trang',
      'Mai',
      'Linh',
      'Hà',
      'Thảo',
      'Vy',
      'Ngân',
      'Yến',
      'Quỳnh',
      'Châu',
      'Nhung',
      'Phương',
      'Dung',
      'Hạnh',
      'Tâm',
      'Giang',
    ];
  const pool = Array.from({ length: 38 }, (_, i) => ({
    name: ho[(i * 7) % 10] + ' ' + dem[(i * 5 + ((i / 6) | 0)) % 6] + ' ' + ten[(i * 11) % 18],
    phone: '0905550' + p2(i + 1) + ((i * 3) % 10),
    dob: 1975 + ((i * 7) % 30) + '-' + p2(1 + ((i * 5) % 12)) + '-' + p2(1 + ((i * 11) % 28)),
    note: ['', 'Da nhạy cảm, tránh cồn', '', 'Da khô, dễ đỏ', '', '', ''][i % 7],
  }));
  for (let n = -425; n <= 0; n++) {
    const D = at(n),
      we = D.getDay() % 6 === 0,
      cnt = Math.floor(R() * 3) + (we ? 2 : 1) + (D.getMonth() > 10 || D.getMonth() === 0 ? 1 : 0),
      open = Math.min(38, 13 + Math.floor((n + 425) / 16)),
      seen = new Set();
    for (let k = 0; k < cnt; k++) {
      const ts = +D + (9 + Math.floor((10 * (k + R())) / cnt)) * 36e5 + Math.floor(R() * 60) * 6e4;
      if (ts > now) continue;
      let cid = null;
      if (R() > 0.13) {
        const j = Math.floor(R() ** 1.6 * open);
        if (seen.has(j) || (j % 6 === 4 && n > -35 - j * 4)) continue;
        seen.add(j);
        const c = pool[j];
        if (!c.id) {
          c.id = S.cust.length + 1;
          c.called = null;
          c.since = ts;
          S.cust.push(c);
        }
        cid = c.id;
        if (j < 15 && bal(cid) < 400000 && R() < 0.4) {
          const pay = pick([1e6, 2e6, 2e6, 5e6]);
          S.top.push({
            id: S.top.length + 1,
            ts: ts - 6e4,
            cid,
            pay,
            bonus: bonus(pay),
            m: pick(['tm', 'ck', 'ck']),
            void: 0,
            key: null,
            u: LE,
          });
        }
      }
      const l = [],
        a = S.svcs[Math.floor(R() ** 1.7 * 13)],
        sid = 1 + Math.floor(R() ** 1.3 * 4),
        pk = usable(cid, ts)[0];
      if (pk && R() < 0.75) l.push({ n: pk.n + ' (1 buổi)', p: 0, q: 1, k: 'gd', cp: pk.id, val: pk.val, sid });
      else l.push({ n: a.n, p: a.p, q: 1, k: 'sv', sid });
      if (R() < 0.18) {
        const b = S.svcs[Math.floor(R() * 7)];
        if (b !== a) l.push({ n: b.n, p: b.p, q: 1, k: 'sv', sid: 1 + (sid % 4) });
      }
      if (cid && !pk && n > -200 && R() < 0.05) {
        const g = pick(S.pkgs);
        l.push({ id: g.id, n: g.n, p: g.p, q: 1, k: 'gb' });
      }
      if (R() < 0.14) {
        const g = pick(S.prod.filter(p => p.p));
        if (stock(g.id) < 2 || (stock(g.id) <= g.low && n < -14))
          S.moves.push({ ts: ts - 36e5, pid: g.id, q: g.low * 2, why: 'Nhập hàng', u: CHU });
        l.push({ n: g.n, p: g.p, q: 1, k: 'mp', pid: g.id });
      }
      const sub = l.reduce((s, q) => s + q.p, 0);
      let vc = '';
      if (cid && sub >= 300000) {
        if (!S.inv.some(i => i.cid === cid)) vc = 'CHAOBAN';
        else if (R() < 0.1) vc = 'KON10';
      }
      addInvoice(
        S,
        T,
        {
          cid,
          lines: l,
          vc,
          pts: cid && R() < 0.12 ? 20 : 0,
          card: true,
          tip: R() < 0.18 ? pick([2e4, 3e4, 5e4]) : 0,
          m: pick(['tm', 'ck', 'ck', 'qt']),
        },
        ts,
        LE,
      );
    }
  }

  const g = S.prod[1],
    h = S.prod[6];
  for (const [p, t] of [
    [g, 3],
    [h, 2],
  ]) {
    const q = stock(p.id) - t;
    if (q > 0) S.moves.push({ ts: now - 2 * DAY, pid: p.id, q: -q, why: 'Dùng tại spa', u: CHU });
  }
  for (let n = 0; n < 4; n++)
    S.staff.forEach((s, k) => {
      let t = 9 + Math.floor(R() * 3) * 0.5;
      while (t < 18.5) {
        const v = S.svcs[Math.floor(R() * S.svcs.length)],
          D = at(n),
          ts = +D + t * 36e5,
          end = ts + v.min * 6e4,
          c = S.cust[Math.floor(R() * S.cust.length)],
          room = S.rooms.find(r => !S.appt.some(a => a.room === r && a.ts < end && a.ts + a.min * 6e4 > ts));
        if (room && t + v.min / 60 <= 20 && R() < 0.72 - n * 0.13 && !S.appt.some(a => a.cid === c.id && dk(a.ts) === dk(ts)))
          S.appt.push({
            id: S.appt.length + 1,
            ts,
            min: v.min,
            cid: c.id,
            sid: s.id,
            room,
            svc: v.id,
            note: '',
            st: end < now ? 'xong' : ts < now ? 'den' : 'cho',
          });
        t += Math.ceil(v.min / 30) * 0.5 + Math.floor(R() * 4) * 0.5;
      }
    });
  const cut = n => +at(n) + 8.5 * 36e5;
  for (let n = -5; n < 0; n++) {
    const s = { from: cut(n), to: Math.min(cut(n + 1), now), open: 500000 },
      o = shiftSum(s.from, s.to),
      e = expCash(s, o),
      df = n === -3 ? -20000 : 0;
    S.shifts.push({ ...s, o, exp: e, count: e + df, keep: 500000, note: df ? 'Thối nhầm tiền cho khách' : '', u: LE });
  }
  S.shift = { from: S.shifts.at(-1).to, open: 500000 };
  for (const i of S.inv.slice(-14)) lg(`Thanh toán ${no(i)}, ${f(i.total)} đ`, i.ts);
  for (const t of S.top.slice(-4)) lg(`Nạp thẻ ${f(t.pay)} đ cho ${C(t.cid).name}`, t.ts);
  for (const s of S.shifts) lg(`Chốt ca, lệch ${f(s.count - s.exp)} đ`, s.to);
  S.log.sort((a, b) => a.ts - b.ts);
  for (const k of ['log', 'moves', 'shifts', 'vou'])
    S[k]
      .sort((a, b) => (a.ts || 0) - (b.ts || 0))
      .forEach((x, i) => {
        S[k][i] = { id: i + 1, ...x };
      });
  const i = S.inv.at(-2);
  S.req.push({ id: 1, k: 'inv', ref: i.id, why: 'Nhập nhầm dịch vụ', st: 'cho', by: '', u: LE, ts: Math.min(now, i.ts + 5 * 6e4) });
}

// Bắt đầu thật: chỉ có bảng giá của spa. Khuyến mãi để ở mức 0 cho tới khi chủ spa tự đặt, để không tặng nhầm tiền.
export function fillEmpty(S) {
  const old = S.sample === false && S.cfg ? { cfg: S.cfg, rooms: S.rooms } : null,
    b = base();
  b.cfg.earnPer = 0;
  b.cfg.tiers = b.cfg.tiers.map(t => [t[0], 0]);
  b.cfg.ranks = b.cfg.ranks.map(t => [t[0], t[1], 0]);
  Object.assign(S, b, { staff: [], pkgs: [], prod: [] }, old);
}
