// Xuất Excel theo mẫu sổ "Theo dõi khách hàng" của spa: mỗi dòng một dịch vụ, tổng ngày nằm ở dòng đầu của ngày.
import { dk, f, mR, no } from './rules.js';
import { C, S, St, cardOf, comm, due, flow, of, pays, snap } from './store.js';
import { workbook } from './xlsx.js';

const COLS = [
  ['THỨ', 8],
  ['NGÀY', 8],
  ['STT', 6],
  ['GIỜ', 8],
  ['TÊN KHÁCH', 22],
  ['SĐT', 13],
  ['DỊCH VỤ', 32],
  ['NV tư vấn', 12],
  ['CHI PHÍ DV', 13],
  ['KHUYẾN MÃI', 13],
  ['THÀNH TIỀN', 13],
  ['Hình thức thanh toán', 19],
  ['Người nhận tiền', 14],
  ['Loại khách', 11],
  ['Hôm nay số buổi', 10],
  ['Số buổi còn lại', 10],
  ['KTV thực hiện', 13],
  ['Tiền tour', 11],
  ['Tiền tip', 11],
  ['CK', 13],
  ['TM', 13],
  ['Tổng DT', 14],
  ['Đặc điểm khách', 26],
  ['LƯU Ý', 34],
];
const LAST = 'X',
  W = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'],
  HOW = { tm: 'TM', ck: 'CK', qt: 'Quẹt thẻ', the: 'Thẻ Kon' };
const serial = t => {
    const x = new Date(t);
    return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5 + 25569;
  },
  hm = t => new Date(t).toTimeString().slice(0, 5),
  dm = t => dk(t).slice(5).split('-').reverse().join('/');

// Chia một khoản giảm cho các dòng theo tỷ lệ tiền, tổng các phần luôn đúng bằng khoản giảm.
export function share(amount, weights) {
  let w = weights.reduce((a, b) => a + b, 0);
  return weights.map(v => {
    const p = w ? Math.round((amount * v) / w) : 0;
    amount -= p;
    w -= v;
    return p;
  });
}

function invoiceRows(i) {
  const L = i.lines,
    gross = L.map(l => l.p * l.q),
    byRank = share(
      i.rd || 0,
      L.map((l, n) => (l.k === 'sv' ? gross[n] : 0)),
    ),
    rest = share(
      i.vd + i.pd,
      gross.map((g, n) => g - byRank[n]),
    ),
    k = snap(i),
    tipAt = i.tip
      ? Math.max(
          0,
          L.findIndex(l => l.sid === i.tsid),
        )
      : -1,
    how = [i.dep ? 'Cọc' : '', i.card ? 'Thẻ Kon' : '', ...pays(i).map(p => HOW[p.m])].filter(Boolean).join(' + '),
    first = i.cid && of(i.cid).find(x => !x.void);
  const about = [
    due(i) ? `Chờ chuyển khoản ${f(due(i))}` : '',
    pays(i).length > 1
      ? pays(i)
          .map(p => `${HOW[p.m]} ${f(p.a)}`)
          .join(', ')
      : '',
    ...pays(i)
      .filter(p => !p.w && dk(p.at) !== dk(i.ts))
      .map(p => `Nhận tiền ngày ${dm(p.at)}`),
    i.dep ? `Dùng tiền cọc ${f(i.dep)}` : '',
    i.kid ? 'Dùng thẻ Kon của ' + C(cardOf(i))?.name : '',
    i.cnote ? 'Người dùng thẻ: ' + i.cnote : '',
  ].filter(Boolean);
  return L.map((l, n) => {
    const p = l.k === 'gd' ? S.cp.find(p => p.id === l.cp) : l.k === 'gb' ? S.cp.find(p => p.inv === i.id && p.n === l.n) : null,
      off = byRank[n] + rest[n];
    return {
      dv: l.k === 'gd' ? l.n.replace(/ \(1 buổi\)$/, '') : l.n + (l.q > 1 ? ` x${l.q}` : ''),
      tv: St(l.tv)?.name || '',
      cp: gross[n],
      km: off,
      tt: gross[n] - off,
      how: gross[n] || (i.tip && n === tipAt) ? how : '',
      who: gross[n] && how ? i.u : '',
      kind: i.cid ? (dk(first?.ts ?? i.ts) === dk(i.ts) ? 'Khách mới' : 'Khách cũ') : 'Khách lẻ',
      now: l.k === 'gd' && p ? p.total - k.left(p) : l.k === 'gb' ? 0 : l.k === 'sv' ? l.q : '',
      left: p ? (l.k === 'gb' ? p.total * l.q : k.left(p)) : l.k === 'sv' ? 0 : '',
      ktv: St(l.sid)?.name || '',
      tour: comm(l),
      tip: n === tipAt ? i.tip : 0,
      note: n ? [] : about,
    };
  });
}
const blank = { tv: '', cp: 0, km: 0, tt: 0, how: '', who: '', kind: '', now: '', left: '', ktv: '', tour: 0, tip: 0, note: [] };

// Các dòng của một ngày, gom theo khách rồi xếp theo giờ đến.
export function dayRows(a, b) {
  const at = t => t >= a && t < b,
    ev = [];
  for (const i of S.inv) {
    if (i.void) continue;
    if (at(i.ts)) ev.push({ ts: i.ts, cid: i.cid, key: i.cid || 'x' + i.id, rows: invoiceRows(i) });
    // Tiền chuyển khoản nhận vào ngày khác ngày làm: thêm một dòng để tổng ngày có giải thích.
    for (const p of pays(i).filter(p => !p.w && !at(i.ts) && at(p.at)))
      ev.push({
        ts: p.at,
        cid: i.cid,
        key: i.cid || 'x' + i.id,
        rows: [{ ...blank, dv: `Nhận tiền hóa đơn ${no(i)} ngày ${dm(i.ts)}`, how: HOW[p.m], note: [`Nhận ${f(p.a)}`] }],
      });
  }
  for (const t of S.top)
    if (!t.void && !t.wait && at(t.paid || t.ts))
      ev.push({
        ts: t.paid || t.ts,
        cid: t.cid,
        key: t.cid,
        rows: [
          { ...blank, dv: 'Nạp thẻ Kon', cp: t.pay, tt: t.pay, how: HOW[t.m], who: t.u, note: t.bonus ? [`Tặng thêm ${f(t.bonus)}`] : [] },
        ],
      });
  for (const t of S.deps)
    if (!t.void && !t.wait && at(t.paid || t.ts))
      ev.push({
        ts: t.paid || t.ts,
        cid: t.cid,
        key: t.cid,
        rows: [{ ...blank, dv: 'Đặt cọc', cp: t.pay, tt: t.pay, how: HOW[t.m], who: t.u, note: t.note ? [t.note] : [] }],
      });
  for (const x of S.refs)
    if (at(x.ts))
      ev.push({
        ts: x.ts,
        cid: x.cid,
        key: x.cid,
        rows: [
          {
            ...blank,
            dv: x.k === 'goi' ? `Hoàn tiền ${S.cp.find(p => p.id === x.cp)?.n}` : x.k === 'coc' ? 'Hoàn tiền cọc' : 'Giữ lại tiền cọc',
            tt: x.m === 'tm' || x.m === 'ck' ? -x.amt : 0,
            how: HOW[x.m] || '',
            who: x.u,
            note: [f(x.amt), x.why],
          },
        ],
      });
  ev.sort((p, q) => p.ts - q.ts);
  const groups = new Map();
  for (const e of ev) groups.has(e.key) ? groups.get(e.key).push(e) : groups.set(e.key, [e]);
  return [...groups.values()].flatMap((g, n) =>
    g.flatMap((e, j) =>
      e.rows.map((r, m) => ({
        ...r,
        ...(j || m ? {} : { stt: n + 1, c: C(e.cid), name: C(e.cid)?.name || 'Khách lẻ' }),
        ts: m ? null : e.ts,
      })),
    ),
  );
}

export function monthSheet(y, m) {
  const end = new Date(y, m + 1, 0).getDate(),
    line = (v, s) => ({ cells: [{ v, s }, ...COLS.slice(1).map(() => ({ s }))] }),
    rows = [
      { ...line('THEO DÕI KHÁCH HÀNG KON BEAUTY SKINCARE', 'title'), h: 28 },
      { ...line(`THÁNG ${m + 1}/${y}`, 'sub'), h: 20 },
      { cells: COLS.map(([v]) => ({ v, s: 'head' })), h: 34 },
    ];
  let any = false;
  for (let n = 1; n <= end; n++) {
    const a = +new Date(y, m, n),
      b = +new Date(y, m, n + 1),
      l = dayRows(a, b);
    if (!l.length) continue;
    if (any) rows.push({ cells: [] });
    any = true;
    const o = flow(a, b);
    l.forEach((r, k) => {
      const at = rows.length + 1,
        top = !k,
        z = v => (v === '' ? { s: 'mid' } : { v, s: 'mid' }),
        mo = v => ({ v, s: 'num' }),
        tx = v => ({ v, s: 'text' });
      rows.push({
        cells: [
          z(top ? W[new Date(a).getDay()] : ''),
          top ? { v: serial(a), s: 'date' } : z(''),
          z(r.stt ?? ''),
          z(r.ts ? hm(r.ts) : ''),
          tx(r.name || ''),
          z(r.c?.phone || ''),
          tx(r.dv),
          tx(r.tv),
          mo(r.cp),
          mo(r.km),
          mo(r.tt),
          z(r.how),
          tx(r.who),
          z(r.kind),
          z(r.now),
          z(r.left),
          tx(r.ktv),
          mo(r.tour),
          mo(r.tip),
          top ? { v: o.ck + o.qt, s: 'day' } : { s: 'num' },
          top ? { v: o.tm, s: 'day' } : { s: 'num' },
          top ? { v: o.all, fx: `T${at}+U${at}`, s: 'day' } : { s: 'num' },
          tx(r.c?.note || ''),
          tx(r.note.join('. ')),
        ],
      });
    });
  }
  if (any) {
    const to = rows.length,
      sum = c => {
        const i = c.charCodeAt(0) - 65;
        return { v: rows.slice(3).reduce((s, r) => s + (r.cells[i]?.v || 0), 0), fx: `SUM(${c}4:${c}${to})`, s: 'sum' };
      };
    rows.push(
      { cells: [] },
      {
        cells: COLS.map((_, i) =>
          i
            ? 'RSTUV'.includes(String.fromCharCode(65 + i))
              ? sum(String.fromCharCode(65 + i))
              : { s: 'sumt' }
            : { v: 'TỔNG THÁNG', s: 'sumt' },
        ),
      },
    );
  } else rows.push({ cells: [{ v: 'Chưa có dữ liệu trong tháng này.', s: 'none' }] });
  return { name: `Tháng ${m + 1}`, widths: COLS.map(c => c[1]), freeze: 3, merges: [`A1:${LAST}1`, `A2:${LAST}2`], rows };
}

export function yearSheet(y) {
  const head = ['THÁNG', 'Lượt khách', 'CK', 'TM', 'Tổng DT', 'Trả bằng thẻ Kon', 'Tiền tip'],
    rows = [
      { cells: head.map((_, i) => ({ ...(i ? {} : { v: `DOANH THU NĂM ${y}` }), s: 'title' })), h: 28 },
      { cells: head.map(v => ({ v, s: 'head' })), h: 34 },
    ];
  for (let m = 0; m < 12; m++) {
    const o = flow(...mR(y, m)),
      r = rows.length + 1;
    rows.push({
      cells: [
        { v: `Tháng ${m + 1}`, s: 'mid' },
        ...[o.n, o.ck + o.qt, o.tm].map(v => ({ v, s: 'num' })),
        { v: o.all, fx: `C${r}+D${r}`, s: 'num' },
        ...[o.kon, o.tip].map(v => ({ v, s: 'num' })),
      ],
    });
  }
  rows.push({
    cells: [
      { v: 'CẢ NĂM', s: 'sumt' },
      ...'BCDEFG'
        .split('')
        .map((c, i) => ({ v: rows.slice(2).reduce((s, r) => s + r.cells[i + 1].v, 0), fx: `SUM(${c}3:${c}14)`, s: 'sum' })),
    ],
  });
  return { name: 'Doanh thu cả năm', widths: [12, 12, 16, 16, 16, 18, 14], freeze: 2, merges: ['A1:G1'], rows };
}

export function exportExcel({ y, m, mode }) {
  const yr = mode === 'nam',
    sheets = yr ? [yearSheet(y), ...Array.from({ length: 12 }, (_, i) => monthSheet(y, i))] : [monthSheet(y, m)],
    a = document.createElement('a');
  a.href = URL.createObjectURL(workbook(sheets));
  a.download = yr ? `Theo doi khach nam ${y}.xlsx` : `Theo doi khach thang ${m + 1}-${y}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  return a.download;
}
