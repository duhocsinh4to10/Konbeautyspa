// Chế độ chạy trên mạng: sau Caddy, có tên miền và HTTPS.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.js';
import { createAuth, source } from '../src/auth.js';

const KEY = 'ab'.repeat(32),
  SITE = 'spa.example.vn';
let dir, app, port;
const http = (path, { data, ip = '1.1.1.1', cookie = '', host = SITE, head = {} } = {}) =>
  new Promise((ok, no) => {
    const r = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: data ? 'POST' : 'GET',
        headers: { host, 'x-forwarded-for': ip, cookie, ...(data ? { 'content-type': 'application/json' } : {}), ...head },
      },
      async res => {
        const b = [];
        for await (const c of res) b.push(c);
        const raw = Buffer.concat(b);
        let json = {};
        try {
          json = JSON.parse(raw);
        } catch {}
        ok({ status: res.statusCode, set: res.headers['set-cookie']?.[0] || '', headers: res.headers, raw, json });
      },
    );
    r.on('error', no);
    r.end(data && JSON.stringify(data));
  });
const login = (username, password, ip) => http('/api/login', { data: { username, password }, ip });

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'kon-mang-'));
  app = createApp(dir, { site: SITE, backupKey: createHash('sha256').update(KEY).digest('hex') });
  createAuth(app.store.db).first({ username: 'chu', name: 'Chủ', password: 'ngan-8kt' });
  app.auth.save({ username: 'letan', name: 'Lễ tân', role: 'le', password: 'mat-khau-le-tan' });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  port = app.server.address().port;
});
after(() => {
  app.server.closeAllConnections();
  app.server.close();
  app.store.close();
  rmSync(dir, { recursive: true, force: true });
});

test('chỉ nhận đúng tên miền, không tạo được tài khoản đầu tiên từ internet', async () => {
  for (const host of ['1.2.3.4', 'localhost', 'evil.example']) assert.equal((await http('/', { host })).status, 403, host);
  const me = await http('/api/me', { ip: '127.0.0.1' });
  assert.deepEqual([me.json.online, me.json.local], [true, false]);
  assert.match(me.headers['strict-transport-security'], /max-age/);
  assert.equal((await http('/api/setup', { data: { username: 'ke', name: 'Kẻ', password: 'mat-khau-dai-lam' }, ip: '127.0.0.1' })).status, 403);
});
test('cookie chỉ đi qua HTTPS; mật khẩu ngắn cũ vẫn vào được nhưng bị nhắc, mật khẩu mới phải từ 10 ký tự', async () => {
  const a = await login('chu', 'ngan-8kt', '2.2.2.2');
  assert.equal(a.status, 200);
  assert.match(a.set, /^__Host-kon=[a-f0-9]{64}; HttpOnly; Secure; SameSite=Strict; Path=\//);
  const cookie = a.set.split(';')[0];
  assert.equal((await http('/api/sync', { cookie })).status, 200);
  assert.equal((await http('/api/sync', { cookie: cookie.replace('__Host-', '') })).status, 401);
  const u = (await http('/api/users', { cookie })).json[0];
  assert.equal(u.weak, true);
  const edit = p => http('/api/users', { cookie, data: { id: u.id, username: 'chu', name: 'Chủ', role: 'chu', on: true, password: p } });
  assert.equal((await edit('chin-ky-t')).status, 400);
  const other = (await login('chu', 'ngan-8kt', '2.2.2.3')).set.split(';')[0];
  assert.equal((await edit('mat-khau-cua-chu')).json[0].weak, false);
  assert.equal((await http('/api/sync', { cookie })).status, 200);
  assert.equal((await http('/api/sync', { cookie: other })).status, 401);
});
test('chống dò mật khẩu: thêm dấu cách, đổi tên hay tự khai địa chỉ đều không thoát', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await login(' '.repeat(i) + 'CHU', 'sai', '3.3.3.3')).status, 401);
  assert.equal((await login('chu', 'mat-khau-cua-chu', '3.3.3.3')).status, 429);
  assert.equal((await login('chu', 'mat-khau-cua-chu', '9.9.9.9, 3.3.3.3')).status, 429);
  for (let i = 0; i < 20; i++) assert.equal((await login('ten' + i, 'sai', '4.4.4.4')).status, 401);
  assert.equal((await login('ten-khac', 'sai', '4.4.4.4')).status, 429);
});
test('dò một tài khoản từ nhiều nơi: chặn nơi lạ, người của spa vẫn vào được', async () => {
  assert.equal((await login('letan', 'mat-khau-le-tan', '5.5.5.5')).status, 200);
  for (let i = 0; i < 40; i++) assert.equal((await login('letan', 'sai', '6.6.6.' + i)).status, 401);
  assert.equal((await login('letan', 'mat-khau-le-tan', '7.7.7.7')).status, 429);
  assert.equal((await login('letan', 'mat-khau-le-tan', '5.5.5.5')).status, 200);
  assert.equal(source('2001:db8::1'), source('2001:db8:0:0:9::7'));
  assert.notEqual(source('2001:db8:1::1'), source('2001:db8:2::1'));
  assert.equal(source('::ffff:1.2.3.4'), '1.2.3.4');
});
test('máy ở spa lấy bản sao lưu bằng khóa riêng, chủ spa thấy lần lấy gần nhất', async () => {
  const cookie = (await login('chu', 'mat-khau-cua-chu', '2.2.2.2')).set.split(';')[0],
    auth = { authorization: 'Bearer ' + KEY };
  assert.equal((await http('/api/sync', { cookie })).json.bk.err, 'cu');
  assert.equal((await http('/api/backup/pull', { ip: '8.8.8.8' })).status, 401);
  assert.equal((await http('/api/backup/pull', { ip: '8.8.8.8', head: { authorization: 'Bearer ' + 'cd'.repeat(32) } })).status, 401);
  assert.equal((await http('/api/sync', { head: auth })).status, 401);
  const f = await http('/api/backup/pull', { head: auth });
  assert.equal(f.raw.subarray(0, 15).toString(), 'SQLite format 3');
  assert.equal((await http('/api/backup/pulled', { head: auth, data: {} })).status, 200);
  assert.equal((await http('/api/sync', { cookie })).json.bk.err, '');
  assert.equal((await http('/api/backup', { cookie, data: { dir: '/tmp/x' } })).status, 400);
});
