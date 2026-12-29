import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.js';
import { createRules, dk } from '../src/rules.js';

let dir, app, url;
const jar = {};
const start = async () => {
  app = createApp(dir);
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  url = 'http://127.0.0.1:' + app.server.address().port;
};
const stop = () => {
  app.server.closeAllConnections();
  app.server.close();
  app.store.close();
};
async function call(who, path, data, head = {}) {
  const r = await fetch(url + path, {
    method: data ? 'POST' : 'GET',
    headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), cookie: jar[who] || '', ...head },
    body: data && JSON.stringify(data),
  });
  const c = r.headers.get('set-cookie');
  if (c) jar[who] = c.split(';')[0];
  return { status: r.status, ...(await r.json().then(b => (Array.isArray(b) ? { list: b } : b))) };
}
const act = (who, name, data) => call(who, '/api/act', { name, data, since: 0, epoch: 0 });
const S = () => app.store.S,
  R = () => createRules(S());
const sale = (o = {}) => {
  const x = { key: 'k' + Math.random(), cid: null, lines: [], vc: '', pts: 0, card: false, m: 'tm', tip: 0, tsid: null, ...o },
    k = R().calc({
      ...x,
      lines: x.lines.map(l => {
        const c = { sv: S().svcs, gb: S().pkgs, mp: S().prod }[l.k]?.find(c => c.id === l.id);
        return { ...l, p: l.p ?? c?.p ?? 0 };
      }),
    });
  // Mã thẻ mặc định là 4 số cuối điện thoại của chủ thẻ.
  return {
    total: k.total,
    due: k.due,
    code: R()
      .C(x.kid || x.cid)
      ?.phone.slice(-4),
    ...x,
  };
};

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kon-'));
  await start();
});
after(() => {
  stop();
  rmSync(dir, { recursive: true, force: true });
});

test('tạo tài khoản đầu tiên, đăng nhập và phân quyền', async () => {
  assert.equal((await call('x', '/api/sync')).status, 401);
  assert.equal((await call('chu', '/api/setup', { username: 'chu', name: 'Chủ', password: 'ngan' })).status, 400);
  assert.equal((await call('chu', '/api/setup', { username: 'chu', name: 'Chủ', password: 'matkhau-chu', sample: true })).status, 200);
  assert.equal((await call('y', '/api/setup', { username: 'ke2', name: 'Kẻ 2', password: 'matkhau-khac' })).status, 400);
  assert.equal((await call('chu', '/api/users', { username: 'letan', name: 'Lễ tân', role: 'le', password: 'matkhau-le' })).status, 200);
  assert.equal((await call('le', '/api/login', { username: 'letan', password: 'sai-mat-khau' })).status, 401);
  assert.equal((await call('le', '/api/login', { username: 'letan', password: 'matkhau-le' })).status, 200);
  assert.equal((await call('le', '/api/users')).status, 403);
  const s = await call('le', '/api/sync');
  assert.equal(s.rows.log, undefined);
  assert.ok(s.rows.staff.every(x => !('pct' in x)));
  assert.ok(s.rows.inv.every(i => i.lines.every(l => !('c' in l))));
  for (const n of ['void', 'adjust', 'saveConfig', 'saveService', 'saveStaff', 'decide'])
    assert.equal((await act('le', n, {})).status, 403, n);
  assert.equal((await act('le', 'constructor', {})).status, 404);
  assert.equal((await call('le', '/api/act', { name: 'called', data: { id: 1 } }, { origin: 'http://evil.example' })).status, 403);
  assert.ok(!JSON.stringify((await call('chu', '/api/users')).list).includes('hash'));
});
test('dữ liệu mẫu không có số âm, tổng tiền khớp', () => {
  const r = R();
  assert.ok(S().inv.length > 500);
  for (const c of S().cust) {
    assert.ok(r.bal(c.id) >= 0);
    assert.ok(r.pts(c.id) >= 0);
  }
  for (const p of S().prod) assert.ok(r.stock(p.id) >= 0);
  for (const p of S().cp) assert.ok(r.left(p) >= 0);
  for (const i of S().inv) {
    assert.equal(i.sub - i.rd - i.vd - i.pd, i.total);
    assert.equal(i.card + i.rest, i.total);
  }
});
test('bán gói, trừ buổi, bán mỹ phẩm, tip; không thu hai lần khi gửi lại', async () => {
  const c = (await act('le', 'saveCustomer', { name: 'Khách Thử', phone: '0911 222 333', dob: '', note: '' })).result.id,
    p0 = R().stock(1),
    o = sale({
      cid: c,
      lines: [
        { k: 'gb', id: 1, q: 1 },
        { k: 'mp', id: 1, q: 2 },
      ],
      tip: 50000,
      tsid: 2,
    });
  const a = await act('le', 'pay', o),
    b = await act('le', 'pay', o);
  assert.equal(a.status, 200, a.error);
  assert.equal(a.result.id, b.result.id);
  assert.equal(R().stock(1), p0 - 2);
  const cp = S().cp.at(-1);
  assert.equal(cp.cid, c);
  assert.match((await act('le', 'pay', sale({ cid: c, lines: [{ k: 'gd', cp: cp.id, q: 1 }] }))).error, /nhân viên/);
  const use = await act('le', 'pay', sale({ cid: c, lines: [{ k: 'gd', cp: cp.id, q: 1, sid: 3 }] }));
  assert.equal(R().left(cp), cp.total - 1);
  assert.equal(S().inv.at(-1).lines[0].c, S().staff[2].pct);
  assert.match((await act('chu', 'void', { k: 'inv', ref: a.result.id })).error, /đã dùng buổi/);
  assert.equal(R().I(a.result.id).void, 0);
  assert.equal((await act('le', 'requestVoid', { k: 'inv', ref: use.result.id, why: 'Nhầm khách' })).status, 200);
  assert.equal(R().I(use.result.id).void, 0);
  assert.equal((await act('chu', 'decide', { id: S().req.at(-1).id, yes: true })).status, 200);
  assert.equal(R().left(S().cp.at(-1)), cp.total);
  assert.equal((await act('chu', 'void', { k: 'inv', ref: a.result.id })).status, 200);
  assert.equal(R().stock(1), p0);
  assert.equal(R().usable(c).length, 0);
});
test('máy chủ không nhận giá, tổng tiền hay số lượng sai', async () => {
  const x = sale({ lines: [{ k: 'sv', id: 1, q: 1, sid: 1 }] });
  assert.match((await act('le', 'pay', { ...x, total: 1, due: 1 })).error, /thay đổi/);
  assert.equal((await act('le', 'pay', sale({ lines: [{ k: 'sv', id: 1, q: -1, sid: 1 }] }))).status, 400);
  assert.match((await act('le', 'pay', sale({ lines: [{ k: 'mp', id: 1, q: 999 }] }))).error, /không còn đủ/);
  const id = S().svcs.find(s => s.n === 'ACNES').id;
  assert.match((await act('le', 'pay', sale({ lines: [{ k: 'sv', id, q: 1, sid: 1, p: 1000 }] }))).error, /1\.500\.000/);
  assert.equal((await act('le', 'pay', sale({ lines: [{ k: 'sv', id, q: 1, sid: 1, p: 2000000 }] }))).status, 200);
  assert.equal(S().inv.at(-1).total, 2000000);
});
test('nạp thẻ, dùng thẻ, hai máy cùng trả một lúc không làm âm thẻ', async () => {
  const c = (await act('le', 'saveCustomer', { name: 'Khách Thẻ', phone: '0911222444', dob: '', note: '' })).result.id;
  const t = { key: 'nap1', cid: c, pay: 1000000, bonus: 0, m: 'qt' };
  await act('le', 'topup', t);
  await act('le', 'topup', t);
  assert.equal(R().bal(c), 1000000);
  const mk = () => sale({ cid: c, card: true, lines: [{ k: 'sv', id: 4, q: 1, sid: 1 }] }),
    [a, b] = [mk(), mk()],
    out = await Promise.all([act('chu', 'pay', a), act('le', 'pay', b)]);
  assert.deepEqual(out.map(x => x.status).sort(), [200, 400]);
  assert.equal(R().bal(c), 350000);
  assert.match((await act('chu', 'void', { k: 'top', ref: S().top.at(-1).id })).error, /đã tiêu/);
  assert.equal((await act('chu', 'adjust', { cid: c, v: 500000, was: 350000, why: 'Số dư cũ' })).status, 200);
  assert.equal(R().bal(c), 500000);
});
test('lịch hẹn không trùng nhân viên, phòng, khách', async () => {
  const d = dk(Date.now() + 20 * 864e5),
    o = (x = {}) => ({ cid: 1, svc: 1, sid: 1, date: d, time: '10:00', room: '', note: '', ...x });
  assert.equal((await act('le', 'saveAppt', o())).status, 200);
  const room = S().appt.at(-1).room;
  assert.match((await act('le', 'saveAppt', o({ cid: 2, time: '10:30' }))).error, /đã có khách/);
  assert.match((await act('le', 'saveAppt', o({ cid: 2, sid: 2, room }))).error, new RegExp(room));
  assert.match((await act('le', 'saveAppt', o({ sid: 2 }))).error, /Khách này/);
  assert.equal((await act('le', 'saveAppt', o({ time: '11:00', cid: 2 }))).status, 200);
  assert.match((await act('le', 'saveAppt', o({ time: '19:30' }))).error, /mở cửa/);
});
test('phiếu thu: tiền khách đưa, số dư đúng lúc lập phiếu, thông tin spa', async () => {
  const c = (await act('le', 'saveCustomer', { name: 'Khách Phiếu', phone: '0911222555', dob: '', note: '' })).result.id;
  await act('le', 'topup', { key: 'nap2', cid: c, pay: 1000000, bonus: 0, m: 'qt' });
  const buy = () => act('le', 'pay', sale({ cid: c, card: true, lines: [{ k: 'sv', id: 1, q: 1, sid: 1 }] })),
    a = (await buy()).result.id,
    b = (await buy()).result.id;
  await act('chu', 'void', { k: 'inv', ref: a });
  await act('le', 'topup', { key: 'nap3', cid: c, pay: 500000, bonus: 0, m: 'qt' });
  assert.deepEqual([R().snap(R().I(a)).bal0, R().snap(R().I(a)).bal1], [1000000, 700000]);
  assert.deepEqual([R().snap(R().I(b)).bal0, R().snap(R().I(b)).bal1], [700000, 400000]);
  assert.equal(R().bal(c), 1200000);
  const x = sale({ lines: [{ k: 'sv', id: 1, q: 1, sid: 1 }] });
  assert.equal((await act('le', 'pay', { ...x, given: 100000 })).status, 400);
  assert.equal((await act('le', 'pay', { ...x, given: 500000 })).status, 200);
  assert.equal(S().inv.at(-1).given, 500000);
  assert.equal((await act('le', 'saveShop', { addr: 'x' })).status, 403);
  assert.equal((await act('chu', 'saveShop', { addr: '1 Đường Mẫu', phone: '0900', thanks: 'Cảm ơn' })).status, 200);
  const g = S().cfg;
  assert.equal((await act('chu', 'saveConfig', { ...g, rooms: S().rooms })).status, 200);
  assert.equal(S().cfg.shop.addr, '1 Đường Mẫu');
});
test('chuyển khoản chỉ tính là đã thu sau khi xác nhận; thẻ Kon trả đủ thì không phải chờ', async () => {
  const c = (await act('le', 'saveCustomer', { name: 'Khách Chờ', phone: '0911222666', dob: '', note: '' })).result.id,
    lines = [{ k: 'sv', id: 1, q: 1, sid: 1 }],
    sum = () => R().shiftSum(S().shift.from, Infinity),
    buy = async o => R().I((await act('le', 'pay', sale({ cid: c, lines, ...o }))).result.id);
  const a = sum(),
    i = await buy({ m: 'ck' });
  assert.equal(i.wait, true);
  assert.deepEqual([sum().ck, R().waits().length, [...R().moneyIn()].some(p => p.x === i)], [a.ck, 1, false]);
  assert.equal((await act('le', 'settle', { id: i.id, m: 'ck' })).status, 200);
  assert.deepEqual([sum().ck, R().waits().length], [a.ck + i.total, 0]);
  assert.match((await act('chu', 'settle', { id: i.id, m: 'ck' })).error, /đã được xác nhận/);
  const j = await buy({ m: 'ck' });
  await act('le', 'settle', { id: j.id, m: 'tm' });
  assert.deepEqual([j.m, sum().tm, sum().ck], ['tm', a.tm + j.total, a.ck + i.total]);
  const h = await buy({ m: 'ck' });
  await act('chu', 'void', { k: 'inv', ref: h.id });
  assert.match((await act('le', 'settle', { id: h.id, m: 'ck' })).error, /đã hủy/);
  assert.deepEqual([sum().ck, sum().back, R().waits().length], [a.ck + i.total, a.back, 0]);
  await act('le', 'topup', { key: 'nap4', cid: c, pay: 1000000, bonus: 0, m: 'tm' });
  const g = await buy({ card: true, m: 'ck' });
  assert.deepEqual([g.card, g.rest, g.wait, g.m], [g.total, 0, false, '']);
  assert.equal((await buy({ m: 'tm' })).wait, false);
});
test('người khác dùng thẻ Kon: trừ thẻ của chủ thẻ, điểm và lượt cho người dùng, có ghi chú', async () => {
  const mk = async (name, phone) => (await act('le', 'saveCustomer', { name, phone, dob: '', note: '' })).result.id,
    a = await mk('Chủ Thẻ', '0911222771'),
    b = await mk('Người Dùng', '0911222772'),
    lines = [{ k: 'sv', id: 1, q: 1, sid: 1 }];
  await act('le', 'topup', { key: 'nap5', cid: a, pay: 1000000, bonus: 0, m: 'qt' });
  const r = await act('le', 'pay', sale({ cid: b, kid: a, card: true, cnote: 'em gái', lines }));
  assert.equal(r.status, 200, r.error);
  const i = R().I(r.result.id),
    n = i.card;
  assert.deepEqual([i.cid, i.kid, i.rest, i.cnote], [b, a, 0, 'em gái']);
  assert.deepEqual([R().bal(a), R().bal(b)], [1000000 - n, 0]);
  assert.deepEqual([R().snap(i).bal0, R().snap(i).bal1, R().snap(i).pts1], [1000000, 1000000 - n, i.earn]);
  assert.deepEqual([R().of(a).length, R().of(b).length], [0, 1]);
  assert.equal((await act('le', 'cardNote', { id: i.id, cnote: 'x' })).status, 403);
  assert.equal((await act('chu', 'cardNote', { id: i.id, cnote: 'chị Lan' })).status, 200);
  assert.equal(i.cnote, 'chị Lan');
  await act('chu', 'void', { k: 'inv', ref: i.id });
  assert.equal(R().bal(a), 1000000);
  const g = await act('le', 'pay', sale({ kid: a, card: true, lines }));
  assert.deepEqual([R().I(g.result.id).cid, R().bal(a)], [null, 1000000 - n]);
});
test('dòng tiền theo ngày khớp với từng hóa đơn; ghi được nhân viên tư vấn', async () => {
  const D = 864e5,
    from = new Date().setHours(0, 0, 0, 0) - 40 * D;
  let days = { ck: 0, tm: 0, qt: 0, all: 0, kon: 0 };
  for (let n = 0; n <= 41; n++) for (const k in days) days[k] += R().flow(from + n * D, from + (n + 1) * D)[k];
  const all = R().flow(from, from + 42 * D);
  for (const k in days) assert.equal(days[k], all[k]);
  const sum = m =>
    S().inv.reduce(
      (a, i) =>
        !i.void && i.ts >= from
          ? a +
            R()
              .pays(i)
              .reduce((b, p) => (p.m === m && !p.w ? b + p.a : b), 0)
          : a,
      0,
    ) + S().top.reduce((a, t) => (t.m === m && !t.void && !t.wait && t.ts >= from ? a + t.pay : a), 0);
  assert.deepEqual([all.ck, all.tm], [sum('ck'), sum('tm')]);
  const o = sale({ lines: [{ k: 'sv', id: 1, q: 1, sid: 1 }], tv: 2 });
  assert.equal((await act('le', 'pay', { ...o, tv: 999 })).status, 400);
  assert.equal(R().I((await act('le', 'pay', o)).result.id).lines[0].tv, 2);
});
const person = async (name, phone) => (await act('le', 'saveCustomer', { name, phone, dob: '', note: '' })).result.id,
  one = [{ k: 'sv', id: 1, q: 1, sid: 1 }],
  drawer = () => R().expCash(S().shift, R().shiftSum(S().shift.from, Infinity));
test('điểm: không tích phần trả bằng thẻ Kon, chờ chuyển khoản thì chưa cộng; hoa hồng tính trên giá trước giảm', async () => {
  const g = S().cfg;
  await act('chu', 'saveConfig', { ...g, earnPer: 10000, rooms: S().rooms });
  const c = await person('Khách Điểm', '0911222881'),
    buy = async o => R().I((await act('le', 'pay', sale({ cid: c, lines: one, ...o }))).result.id);
  await act('le', 'topup', { key: 'd1', cid: c, pay: 100000, bonus: R().bonus(100000), m: 'tm' });
  const i = await buy({ card: true });
  assert.equal(i.card, 100000 + R().bonus(100000));
  assert.equal(i.earn, Math.floor((i.total - i.card) / 10000));
  const p = R().pts(c),
    j = await buy({ m: 'ck' });
  assert.equal(R().pts(c), p);
  assert.equal(R().snap(j).pts1, p);
  await act('le', 'settle', { id: j.id, m: 'ck' });
  assert.equal(R().pts(c), p + Math.floor(j.total / 10000));
  const v = S().vou.find(v => v.code === 'KON10'),
    a = sale({ cid: c, lines: [{ k: 'sv', id: 1, q: 2, sid: 1 }], vc: v.code }),
    k = R().I((await act('le', 'pay', a)).result.id);
  assert.ok(k.total < k.sub);
  assert.equal(R().comm(k.lines[0]), Math.round((k.sub * k.lines[0].c) / 100));
  await act('chu', 'saveConfig', { ...g, rooms: S().rooms });
});
test('chưa nhận chuyển khoản thì tiền nạp chưa vào thẻ, gói chưa dùng được', async () => {
  const c = await person('Khách Gói Chờ', '0911222882'),
    ck = R().shiftSum(S().shift.from, Infinity).ck;
  await act('le', 'topup', { key: 'w1', cid: c, pay: 1000000, bonus: R().bonus(1000000), m: 'ck' });
  assert.deepEqual([R().bal(c), R().shiftSum(S().shift.from, Infinity).ck], [0, ck]);
  const t = S().top.at(-1);
  assert.equal((await act('le', 'settle', { k: 'top', id: t.id, m: 'ck' })).status, 200);
  assert.deepEqual([R().bal(c), R().shiftSum(S().shift.from, Infinity).ck], [t.pay + t.bonus, ck + 1000000]);
  const i = R().I((await act('le', 'pay', sale({ cid: c, m: 'ck', lines: [{ k: 'gb', id: 1, q: 1 }] }))).result.id),
    p = S().cp.at(-1),
    use = () => act('le', 'pay', { ...sale({ cid: c, lines: [] }), lines: [{ k: 'gd', cp: p.id, q: 1, sid: 1 }], total: 0, due: 0 });
  assert.equal(R().usable(c).length, 0);
  assert.match((await use()).error, /không còn dùng được/);
  await act('le', 'settle', { id: i.id, m: 'ck' });
  assert.equal((await use()).status, 200);
});
test('trừ thẻ Kon phải đúng 4 số cuối hoặc mã PIN, sai nhiều lần thì khóa', async () => {
  const c = await person('Khách PIN', '0911222883');
  await act('le', 'topup', { key: 'p1', cid: c, pay: 5000000, bonus: R().bonus(5000000), m: 'tm' });
  const buy = code => act('le', 'pay', sale({ cid: c, card: true, lines: one, code }));
  assert.match((await buy('')).error, /4 số cuối/);
  assert.match((await buy('0000')).error, /chưa đúng/);
  assert.equal((await buy('2883')).status, 200);
  assert.match((await act('le', 'setPin', { cid: c, old: '1111', pin: '4321' })).error, /chưa đúng/);
  assert.equal((await act('le', 'setPin', { cid: c, old: '2883', pin: '43215' })).status, 200);
  const k = (await call('chu', '/api/sync')).rows.cust.find(x => x.id === c);
  assert.equal(k.pin, true);
  assert.match((await buy('2883')).error, /PIN/);
  assert.equal((await buy('43215')).status, 200);
  for (let n = 0; n < 5; n++) await buy('9999');
  assert.match((await buy('43215')).error, /15 phút/);
  assert.equal((await act('chu', 'setPin', { cid: c, pin: '' })).status, 200);
  assert.equal((await act('le', 'pay', sale({ cid: c, lines: one }))).status, 200);
});
test('chia nhiều cách trả: tiền mặt vào két ngay, phần chuyển khoản chờ xác nhận', async () => {
  const x = sale({ lines: one }),
    d0 = drawer(),
    bad = pays => act('le', 'pay', { ...x, pays });
  assert.equal((await bad([{ m: 'tm', a: 1000 }])).status, 400);
  assert.equal(
    (
      await bad([
        { m: 'tm', a: x.due + 5 },
        { m: 'ck', a: -5 },
      ])
    ).status,
    400,
  );
  assert.equal(
    (
      await bad([
        { m: 'tm', a: 5 },
        { m: 'tm', a: x.due - 5 },
      ])
    ).status,
    400,
  );
  const pays = [
      { m: 'tm', a: 50000 },
      { m: 'qt', a: 20000 },
      { m: 'ck', a: x.due - 70000 },
    ],
    r = await act('le', 'pay', { ...x, pays, given: 100000 });
  assert.equal(r.status, 200, r.error);
  const i = R().I(r.result.id);
  assert.deepEqual([i.wait, R().due(i), drawer(), i.given], [true, x.due - 70000, d0 + 50000, 100000]);
  await act('le', 'settle', { id: i.id, m: 'tm' });
  assert.deepEqual([i.wait, R().due(i), drawer()], [false, 0, d0 + x.due - 20000]);
  await act('chu', 'void', { k: 'inv', ref: i.id });
  assert.equal(drawer(), d0);
});
test('đặt cọc: trừ vào hóa đơn, hoàn hoặc giữ lại, không dùng quá số đang gửi', async () => {
  const c = await person('Khách Cọc', '0911222884'),
    d0 = drawer();
  await act('le', 'deposit', { key: 'c1', cid: c, pay: 100000, m: 'tm', note: 'thứ bảy' });
  await act('le', 'deposit', { key: 'c1', cid: c, pay: 100000, m: 'tm', note: 'thứ bảy' });
  await act('le', 'deposit', { key: 'c2', cid: c, pay: 900000, m: 'ck' });
  assert.deepEqual([R().depBal(c), drawer()], [100000, d0 + 100000]);
  const i = R().I((await act('le', 'pay', sale({ cid: c, dep: true, lines: one }))).result.id);
  assert.deepEqual([i.dep, i.rest, R().depBal(c), drawer()], [100000, i.total - 100000, 0, d0 + i.total]);
  assert.match((await act('chu', 'void', { k: 'dep', ref: S().deps.at(-2).id })).error, /đã dùng tiền cọc/);
  await act('chu', 'void', { k: 'inv', ref: i.id });
  assert.equal(R().depBal(c), 100000);
  assert.equal((await act('le', 'closeDeposit', { cid: c })).status, 403);
  assert.equal((await act('chu', 'closeDeposit', { key: 'r1', cid: c, amt: 100001, m: 'tm', why: 'x' })).status, 400);
  assert.equal((await act('chu', 'closeDeposit', { key: 'r1', cid: c, amt: 60000, m: 'tm', why: 'Hủy hẹn' })).status, 200);
  assert.equal((await act('chu', 'closeDeposit', { key: 'r2', cid: c, amt: 40000, keep: true, why: 'Không đến' })).status, 200);
  assert.deepEqual([R().depBal(c), drawer()], [0, d0 + 40000]);
});
test('hoàn tiền gói: đóng gói, trả tiền theo số buổi còn lại, trừ lại điểm', async () => {
  const c = await person('Khách Hoàn', '0911222885'),
    i = R().I((await act('le', 'pay', sale({ cid: c, lines: [{ k: 'gb', id: 1, q: 1 }] }))).result.id),
    p = S().cp.at(-1),
    ref = o => act('chu', 'refundPackage', { key: 'h1', cp: p.id, left: R().left(p), amt: 0, m: 'tm', why: 'Chuyển nhà', ...o });
  await act('le', 'pay', sale({ cid: c, lines: [{ k: 'gd', cp: p.id, q: 1, sid: 1 }] }));
  const { net, sug } = R().refundable(S().cp.find(x => x.id === p.id));
  assert.ok(Math.abs(net - i.total) < p.total);
  assert.equal(sug, Math.floor((net * (p.total - 1)) / p.total));
  assert.equal((await act('le', 'refundPackage', {})).status, 403);
  assert.equal((await ref({ amt: net + 1 })).status, 400);
  assert.equal((await ref({ amt: sug, left: 99 })).status, 400);
  const d0 = drawer(),
    pt = R().pts(c);
  const r = await ref({ amt: sug });
  assert.equal(r.status, 200, r.error);
  await ref({ amt: sug });
  assert.equal(drawer(), d0 - sug);
  assert.equal(R().pts(c), pt - Math.floor((i.earn * sug) / i.total));
  assert.equal(R().usable(c).length, 0);
  assert.match((await act('chu', 'void', { k: 'inv', ref: i.id })).error, /gói/);
});
test('sao lưu ra thư mục khác, tải bản sao lưu, mã khôi phục mật khẩu', async () => {
  const out = mkdtempSync(join(tmpdir(), 'kon-usb-'));
  assert.equal((await call('le', '/api/backup')).status, 403);
  assert.equal((await call('chu', '/api/backup', { dir: 'sao-luu' })).status, 400);
  assert.equal((await call('chu', '/api/backup', { dir: join(dir, 'x') })).status, 400);
  const b = await call('chu', '/api/backup', { dir: out });
  assert.deepEqual([b.status, b.err], [200, '']);
  const files = readdirSync(out);
  assert.equal(files.length, 1);
  const copy = new DatabaseSync(join(out, files[0]), { readOnly: true });
  assert.equal(copy.prepare('SELECT count(*) n FROM invoices').get().n, S().inv.length);
  copy.close();
  const r = await fetch(url + '/api/backup/file', { headers: { cookie: jar.chu } });
  assert.equal(
    Buffer.from(await r.arrayBuffer())
      .subarray(0, 15)
      .toString(),
    'SQLite format 3',
  );
  assert.equal((await fetch(url + '/api/backup/file', { headers: { cookie: jar.le } })).status, 403);
  rmSync(out, { recursive: true, force: true });
  assert.match((await call('chu', '/api/backup', { now: true })).err, /Không thấy thư mục/);
  assert.equal((await call('chu', '/api/code', { password: 'sai' })).status, 400);
  const { code } = await call('chu', '/api/code', { password: 'matkhau-chu' });
  assert.match(code, /^([2-9A-Z]{4}-){4}[2-9A-Z]{4}$/);
  assert.equal((await call('q', '/api/recover', { username: 'chu', code: 'AAAA', password: 'matkhau-moi' })).status, 400);
  assert.equal((await call('q', '/api/recover', { username: 'chu', code: code.toLowerCase(), password: 'matkhau-moi' })).status, 200);
  assert.equal((await call('chu', '/api/sync')).status, 401);
  assert.equal((await call('q', '/api/recover', { username: 'chu', code, password: 'matkhau-moi2' })).status, 400);
  assert.equal((await call('chu', '/api/login', { username: 'chu', password: 'matkhau-moi' })).status, 200);
});
test('mã QR trên hóa đơn: chủ spa tải lên, không nằm trong phần đồng bộ, hiện đúng hóa đơn', async () => {
  const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(9e5)]).toString('base64'),
    get = who => fetch(url + '/api/qr', { headers: { cookie: jar[who] || '' } });
  assert.equal((await act('le', 'saveQr', { img: 'x' })).status, 403);
  assert.equal((await act('chu', 'saveQr', { cap: '' })).status, 400);
  assert.equal((await act('chu', 'saveQr', { img: 'data:image/png;base64,' + Buffer.from('<svg>').toString('base64') })).status, 400);
  assert.equal((await get('le')).status, 404);
  const r = await act('chu', 'saveQr', { img: png, cap: ' Quét ', all: false });
  assert.equal(r.status, 200, r.error);
  assert.ok(JSON.stringify(r.sync.kv).length < 5000);
  assert.equal((await get('x')).status, 401);
  const q = await get('le');
  assert.deepEqual([q.status, q.headers.get('content-type'), (await q.arrayBuffer()).byteLength], [200, 'image/png', 900008]);
  const i = R().I((await act('le', 'pay', sale({ lines: one, m: 'ck' }))).result.id);
  assert.equal(R().qrOn(i).cap, 'Quét');
  await act('le', 'settle', { id: i.id, m: 'ck' });
  assert.equal(R().qrOn(i), null);
  const v = S().cfg.qr.v;
  await act('chu', 'saveQr', { cap: '', all: true });
  assert.deepEqual([S().cfg.qr, R().qrOn(i).v], [{ v, cap: '', all: true }, v]);
  await act('chu', 'saveConfig', { ...S().cfg, rooms: S().rooms });
  assert.equal(S().cfg.qr.v, v);
  await act('chu', 'saveQr', { off: true });
  assert.equal((await get('le')).status, 404);
});
test('nâng cấp cơ sở dữ liệu cũ thiếu cột mà không mất dữ liệu', async () => {
  const n = S().inv.length;
  app.store.db.exec('ALTER TABLE invoices DROP COLUMN cash_given');
  app.store.db.exec('ALTER TABLE invoices DROP COLUMN awaiting_transfer');
  app.store.db.exec('ALTER TABLE invoices DROP COLUMN card_note');
  app.store.db.exec('ALTER TABLE invoices DROP COLUMN payments');
  app.store.db.exec('ALTER TABLE customers DROP COLUMN card_pin');
  app.store.db.exec('ALTER TABLE customer_packages DROP COLUMN refunded_at');
  stop();
  await start();
  assert.equal(S().inv.length, n);
  assert.equal(S().inv[0].given, null);
  assert.ok(!S().inv[0].wait);
  assert.ok(readdirSync(join(dir, 'sao-luu')).some(f => f.startsWith('truoc-nang-cap')));
  assert.equal((await act('le', 'pay', sale({ lines: [{ k: 'sv', id: 1, q: 1, sid: 1 }] }))).status, 200);
});
test('chốt ca phải ghi lý do khi lệch', async () => {
  const s = S().shift,
    e = R().expCash(s, R().shiftSum(s.from, Infinity));
  assert.match((await act('le', 'closeShift', { from: s.from, count: e - 5000, keep: 0, note: '' })).error, /Thiếu 5\.000/);
  assert.equal((await act('le', 'closeShift', { from: s.from, count: e, keep: 0, note: '' })).status, 200);
  assert.match((await act('chu', 'closeShift', { from: s.from, count: e, keep: 0, note: '' })).error, /máy khác/);
});
test('máy khác chỉ nhận phần thay đổi; tắt mở lại vẫn còn dữ liệu', async () => {
  const a = await call('chu', '/api/sync');
  await act('le', 'called', { id: 3 });
  const b = await call('chu', `/api/sync?since=${a.rev}&epoch=${a.epoch}`);
  assert.equal(b.full, false);
  assert.deepEqual(
    b.rows.cust.map(c => c.id),
    [3],
  );
  assert.equal(b.rows.inv, undefined);
  const clean = () => JSON.stringify([S().inv, S().cust, S().shift, S().cfg]),
    x = clean();
  stop();
  await start();
  assert.equal(clean(), x);
  assert.equal((await call('chu', '/api/sync')).status, 200);
  assert.ok(app.store.backup().includes('ngay-'));
});
test('khóa tài khoản và bắt đầu dữ liệu thật', async () => {
  const id = (await call('chu', '/api/users')).list.find(u => u.username === 'letan').id;
  await call('chu', '/api/users', { id, username: 'letan', name: 'Lễ tân', role: 'le', on: false });
  assert.equal((await call('le', '/api/sync')).status, 401);
  assert.equal((await call('chu', '/api/reset', { confirm: '' })).status, 400);
  const r = await call('chu', '/api/reset', { confirm: 'XOA', sample: false });
  assert.equal(r.status, 200, r.error);
  assert.equal(S().inv.length + S().cust.length + S().vou.length, 0);
  assert.equal(S().svcs.length, 20);
  assert.equal(S().cfg.earnPer, 0);
  assert.ok(readdirSync(join(dir, 'sao-luu')).some(f => f.startsWith('truoc-khi-xoa')));
});
