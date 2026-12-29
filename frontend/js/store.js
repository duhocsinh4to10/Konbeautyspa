// Dữ liệu trên trình duyệt: bản sao của máy chủ, cập nhật phần thay đổi. Mọi thay đổi đi qua act().
import { VERSION, createRules, dk } from './rules.js';
export const COLL = [
  'cust',
  'staff',
  'svcs',
  'pkgs',
  'prod',
  'vou',
  'inv',
  'top',
  'adj',
  'cp',
  'deps',
  'refs',
  'appt',
  'moves',
  'outs',
  'shifts',
  'req',
  'log',
];
export const S = { gen: 0, rev: 0, epoch: -1, user: null },
  n0 = new Date();
for (const k of COLL) S[k] = [];
export const uid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
export const nd = () => ({
  key: uid(),
  cid: null,
  lines: [],
  vc: '',
  pts: 0,
  card: false,
  dep: false,
  split: null,
  kid: null,
  cnote: '',
  m: 'tm',
  tip: 0,
  tsid: 0,
  tv: 0,
});
S.draft = nd();
export const U = {
  g: '',
  ctab: 'tat',
  lap: 60,
  apd: dk(Date.now()),
  ap: {},
  given: '',
  code: '', // mã thẻ khách đọc, chỉ giữ trong bộ nhớ, không lưu vào hóa đơn nháp
  top: { cid: null, pay: 0, m: 'ck' },
  st: { tab: 'tien', mode: 'thang', y: n0.getFullYear(), m: n0.getMonth() },
};
export const owner = () => S.user?.role === 'chu';
export const {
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
} = createRules(S);
export const keepDraft = () => {
  try {
    localStorage.setItem('kon-nhap-' + S.user.id, JSON.stringify(S.draft));
  } catch {}
};
export const readDraft = () => {
  try {
    const x = JSON.parse(localStorage.getItem('kon-nhap-' + S.user.id));
    if (x?.key && Array.isArray(x.lines)) S.draft = x;
  } catch {}
};
export async function api(path, data) {
  let r;
  try {
    r = await fetch(path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {});
  } catch {
    throw Object.assign(new Error('Mất kết nối với máy chủ. Kiểm tra mạng, hoặc phần mềm còn đang chạy không.'), { offline: true });
  }
  const o = await r.json().catch(() => ({ error: 'Máy chủ trả lời không đúng.' }));
  if (!r.ok) {
    if (r.status === 401 && S.user) dispatchEvent(new Event('kon-logout'));
    throw new Error(o.error);
  }
  return o;
}
export function merge(c) {
  if (c.v !== VERSION) dispatchEvent(new CustomEvent('kon-cu', { detail: c.v }));
  S.bk = c.bk || null;
  if (c.epoch === S.epoch && c.rev < S.rev) return false;
  const user = JSON.stringify(c.user) !== JSON.stringify(S.user);
  if (c.full) for (const k of COLL) S[k] = [];
  for (const [k, l] of Object.entries(c.rows)) {
    const at = new Map(S[k].map((o, i) => [o.id, i]));
    for (const o of l) {
      const i = at.get(o.id);
      if (i == null) {
        at.set(o.id, S[k].length);
        S[k].push(o);
      } else S[k][i] = o;
    }
    S[k].sort((a, b) => a.id - b.id);
  }
  Object.assign(S, c.kv, { user: c.user, epoch: c.epoch });
  const moved = c.full || user || c.rev > S.rev;
  S.rev = c.rev;
  if (moved) S.gen++;
  return moved;
}
export const sync = async () => merge(await api(`/api/sync?since=${S.rev}&epoch=${S.epoch}`));
export async function act(name, data) {
  const r = await api('/api/act', { name, data, since: S.rev, epoch: S.epoch });
  merge(r.sync);
  return r.result;
}
