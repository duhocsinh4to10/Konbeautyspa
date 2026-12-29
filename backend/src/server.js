// Máy chủ: phục vụ giao diện trong thư mục frontend và các đường dẫn /api.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, realpathSync, unlinkSync } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { extname, isAbsolute, join, normalize, dirname, parse, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces, hostname, tmpdir } from 'node:os';
import { openStore } from './db.js';
import { createAuth } from './auth.js';
import { createActions } from './actions.js';
import { Bad } from './check.js';
import { fillEmpty } from './seed.js';
import { VERSION } from './rules.js';

const HERE = dirname(fileURLToPath(import.meta.url)),
  WEB = normalize(join(HERE, '../../frontend'));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const BASE = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache',
};
const local = a => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

// site: tên miền khi chạy trên mạng, sau máy chủ HTTPS (Caddy) ở cùng máy. Để trống là chạy trong spa.
// backupKey: mã SHA-256 của khóa mà máy ở spa dùng để tự lấy bản sao lưu về.
export function createApp(dataDir, { site = '', backupKey = '' } = {}) {
  const online = !!site,
    COOKIE = online ? '__Host-kon' : 'kon',
    HEAD = online ? { ...BASE, 'Strict-Transport-Security': 'max-age=31536000' } : BASE;
  const store = openStore(dataDir);
  if (!store.S.cfg) store.replace(fillEmpty);
  const auth = createAuth(store.db, online),
    actions = createActions(store),
    extra = (process.env.ALLOWED_HOSTS || '').toLowerCase().split(',').filter(Boolean);
  const okHost = h => {
    const n = String(h || '')
      .toLowerCase()
      .replace(/:\d+$/, '');
    if (online) return n === site;
    return (
      n === 'localhost' ||
      n === '[::1]' ||
      /^\d+(\.\d+){3}$/.test(n) ||
      n === hostname().toLowerCase() ||
      n === hostname().toLowerCase() + '.local' ||
      extra.includes(n)
    );
  };

  // Sao lưu: một bản mỗi ngày cạnh dữ liệu, và một bản ở nơi chủ spa chọn (USB, Google Drive, OneDrive).
  let bk = { at: 0, err: '' };
  function save(force) {
    try {
      store.backup();
    } catch (e) {
      console.error('Không sao lưu được:', e.message);
    }
    const dir = store.S.cfg.bk;
    if (!dir || online) return;
    try {
      if (!existsSync(dir)) throw new Error('Không thấy thư mục. Kiểm tra USB hoặc Google Drive đã mở chưa.');
      bk = { at: store.mirror(dir, force), err: '' };
    } catch (e) {
      bk = { ...bk, err: /^Không thấy/.test(e.message) ? e.message : 'Không ghi được vào thư mục này (' + (e.code || e.message) + ').' };
      console.error('Chưa chép được bản sao lưu thứ hai:', e.message);
    }
  }
  const places = () => {
    const l = [];
    for (const v of ['OneDrive', 'OneDriveConsumer'])
      if (process.env[v] && existsSync(process.env[v])) l.push(['OneDrive', process.env[v]]);
    if (process.platform === 'win32')
      for (const c of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
        const root = c + ':\\';
        if (!existsSync(root)) continue;
        const g = ['My Drive', 'Drive của tôi'].find(n => existsSync(join(root, n)));
        if (g) l.push(['Google Drive', join(root, g)]);
        else if (parse(HERE).root.toUpperCase() !== root) l.push(['Ổ ' + c, root]);
      }
    return [...new Map(l.map(([n, p]) => [p, { name: n, path: join(p, 'Kon Beauty sao luu') }])).values()];
  };
  // Trên mạng: máy ở spa tự lấy bản sao lưu về, quá 2 ngày không lấy thì báo chủ spa.
  const pulled = () => +store.blob.get('may-spa-lay-sao-luu') || 0;
  const bkInfo = user =>
    online
      ? { online, at: pulled(), err: pulled() < Date.now() - 48 * 36e5 ? 'cu' : '', code: auth.hasCode(user.id) }
      : bkLocal(user);
  const bkLocal = user => ({
    dir: store.S.cfg.bk || '',
    ...bk,
    same: !!store.S.cfg.bk && parse(store.S.cfg.bk).root.toLowerCase() === parse(HERE).root.toLowerCase(),
    code: auth.hasCode(user.id),
  });
  function setPlace(v) {
    if (online) throw new Bad('Web trên mạng không chọn thư mục sao lưu được.');
    const dir = String(v ?? '')
      .trim()
      .replace(/^"(.*)"$/, '$1');
    if (dir) {
      if (dir.length > 300 || !isAbsolute(dir)) throw new Bad('Nhập đường dẫn đầy đủ, ví dụ E:\\Kon Beauty sao luu.');
      const rel = relative(dataDir, dir);
      if (!rel || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Bad('Chọn thư mục khác, không nằm trong dữ liệu của phần mềm.');
      try {
        mkdirSync(dir, { recursive: true });
      } catch {
        throw new Bad('Không mở được thư mục này. Kiểm tra lại đường dẫn hoặc USB.');
      }
    }
    store.tx(S => {
      S.cfg.bk = normalize(dir || '.') === '.' ? '' : normalize(dir);
    });
    bk = { at: 0, err: '' };
    save(true);
  }

  // Lễ tân không nhận nhật ký và mức hoa hồng của nhân viên.
  function sync(user, since, epoch) {
    const c = store.changes(since, epoch),
      r = c.rows;
    if (user.role !== 'chu') {
      delete r.log;
      if (r.staff) r.staff = r.staff.map(({ pct, ...s }) => s);
      if (r.inv) r.inv = r.inv.map(i => ({ ...i, lines: i.lines.map(({ c, ...l }) => l) }));
    } else if (c.full && r.log) r.log = r.log.slice(-400);
    // Mã PIN thẻ không bao giờ rời máy chủ, kể cả dạng băm.
    if (r.cust) r.cust = r.cust.map(k => ({ ...k, pin: !!k.pin }));
    return { ...c, user, v: VERSION, ...(user.role === 'chu' ? { bk: bkInfo(user) } : {}) };
  }
  async function body(req, max = 2e5) {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Bad('Yêu cầu không hợp lệ.', 415);
    if (req.headers.origin) {
      let h = '';
      try {
        h = new URL(req.headers.origin).host;
      } catch {}
      if (h !== req.headers.host) throw new Bad('Yêu cầu không hợp lệ.', 403);
    }
    let n = 0;
    const parts = [];
    for await (const c of req) {
      n += c.length;
      if (n > max) throw new Bad('Dữ liệu gửi lên quá lớn.', 413);
      parts.push(c);
    }
    let o;
    try {
      o = JSON.parse(Buffer.concat(parts));
    } catch {
      throw new Bad('Yêu cầu không hợp lệ.');
    }
    if (!o || typeof o !== 'object') throw new Bad('Yêu cầu không hợp lệ.');
    return o;
  }
  // Caddy tự ghi địa chỉ thật của khách vào cuối X-Forwarded-For; phần khách tự khai đứng trước nên không tin.
  const address = req =>
    (online &&
      String(req.headers['x-forwarded-for'] || '')
        .split(',')
        .pop()
        .trim()) ||
    req.socket.remoteAddress;
  function backupClient(req, ip) {
    const miss = auth.limit(ip + '|khoa-sao-luu'),
      k = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1] || '';
    if (!online || !/^[a-f0-9]{64}$/.test(backupKey) || !timingSafeEqual(createHash('sha256').update(k).digest(), Buffer.from(backupKey, 'hex'))) {
      miss();
      throw new Bad('Khóa sao lưu không đúng.', 401);
    }
  }
  async function sendCopy(res) {
    const tmp = join(tmpdir(), `kon-beauty-${process.pid}-${Date.now()}.db`);
    let data;
    try {
      store.snapshot(tmp);
      data = await readFile(tmp);
    } finally {
      if (existsSync(tmp)) unlinkSync(tmp);
    }
    const n = new Date();
    res.writeHead(200, {
      ...HEAD,
      'Cache-Control': 'no-store',
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="kon-beauty-${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}.db"`,
    });
    res.end(data);
  }
  async function api(req, res, url) {
    const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || '')?.[1],
      user = auth.user(token),
      ip = address(req),
      at = req.method + ' ' + url.pathname;
    const send = (o, code = 200, h = {}) => {
      res.writeHead(code, { ...HEAD, 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8', ...h });
      res.end(JSON.stringify(o));
    };
    const cookie = t => ({ 'Set-Cookie': `${COOKIE}=${t}; HttpOnly; ${online ? 'Secure; ' : ''}SameSite=Strict; Path=/; Max-Age=${t ? 14 * 3600 : 0}` });
    if (at === 'GET /api/me') return send({ user, setup: !auth.count(), local: !online && local(ip), online, v: VERSION });
    if (at === 'POST /api/setup') {
      if (online || !local(ip)) throw new Bad('Tạo tài khoản đầu tiên trên chính máy đang chạy phần mềm.', 403);
      const o = await body(req),
        t = auth.first(o),
        me = auth.user(t);
      if (o.sample === true) actions.reset(true, me);
      return send({ ok: true }, 200, cookie(t));
    }
    if (at === 'POST /api/login') {
      const o = await body(req);
      return send({ ok: true }, 200, cookie(auth.login(o.username, o.password, ip)));
    }
    if (at === 'POST /api/recover') return send({ ok: true }, 200, cookie(auth.recover(await body(req), ip)));
    if (at === 'POST /api/logout') {
      await body(req);
      auth.logout(token);
      return send({ ok: true }, 200, cookie(''));
    }
    if (at === 'GET /api/backup/pull') {
      backupClient(req, ip);
      return sendCopy(res);
    }
    if (at === 'POST /api/backup/pulled') {
      backupClient(req, ip);
      await body(req);
      store.blob.put('may-spa-lay-sao-luu', String(Date.now()));
      return send({ ok: true });
    }
    if (!user) throw new Bad('Phiên đăng nhập đã hết. Đăng nhập lại.', 401);
    if (at === 'GET /api/sync') return send(sync(user, +url.searchParams.get('since') || 0, +(url.searchParams.get('epoch') ?? -1)));
    if (at === 'POST /api/act') {
      const o = await body(req, user.role === 'chu' ? 2e6 : 2e5),
        result = actions.run(o.name, o.data, user) ?? null;
      return send({ result, sync: sync(user, +o.since || 0, +(o.epoch ?? -1)) });
    }
    if (at === 'GET /api/qr') {
      const [, type, data] = /^data:(.+?);base64,(.+)$/.exec(store.blob.get('qr') || '') || [];
      if (!data) throw new Bad('Chưa có mã QR.', 404);
      res.writeHead(200, { ...HEAD, 'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Type': type });
      return res.end(Buffer.from(data, 'base64'));
    }
    if (user.role !== 'chu') throw new Bad('Chỉ chủ spa được làm thao tác này.', 403);
    if (at === 'GET /api/users') return send(auth.list());
    if (at === 'POST /api/users') {
      auth.save(await body(req), user, token);
      return send(auth.list());
    }
    if (at === 'POST /api/code') return send({ code: auth.makeCode(user, (await body(req)).password, ip) });
    if (at === 'GET /api/backup') return send({ ...bkInfo(user), places: online ? [] : places() });
    if (at === 'POST /api/backup') {
      const o = await body(req);
      if ('dir' in o) setPlace(o.dir);
      else save(true);
      return send({ ...bkInfo(user), places: online ? [] : places() });
    }
    if (at === 'GET /api/backup/file') return sendCopy(res);
    if (at === 'POST /api/reset') {
      const o = await body(req);
      if (o.confirm !== 'XOA') throw new Bad('Gõ XOA để xác nhận.');
      actions.reset(o.sample === true, user);
      return send({ ok: true });
    }
    throw new Bad('Không tìm thấy.', 404);
  }
  async function file(res, path) {
    if (path === '/') path = '/index.html';
    const full = path === '/js/rules.js' ? join(HERE, 'rules.js') : normalize(join(WEB, path));
    if (path !== '/js/rules.js' && !full.startsWith(WEB + sep)) throw new Bad('Không tìm thấy.', 404);
    const data = await readFile(full).catch(() => {
      throw new Bad('Không tìm thấy.', 404);
    });
    res.writeHead(200, { ...HEAD, 'Content-Type': TYPES[extname(full)] || 'application/octet-stream' });
    res.end(data);
  }
  const server = createServer(async (req, res) => {
    try {
      if (!okHost(req.headers.host)) throw new Bad('Địa chỉ không được phép.', 403);
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else if (req.method === 'GET' || req.method === 'HEAD') await file(res, decodeURIComponent(url.pathname));
      else throw new Bad('Không hỗ trợ.', 405);
    } catch (e) {
      if (!(e instanceof Bad)) console.error(new Date().toLocaleString('vi-VN'), e);
      if (res.headersSent) return res.end();
      res.writeHead(e instanceof Bad ? e.status : 500, { ...HEAD, 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: e instanceof Bad ? e.message : 'Máy chủ gặp lỗi. Thử lại, dữ liệu chưa bị thay đổi.' }));
    }
  });
  return { server, store, auth, save };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  process.env.TZ ||= 'Asia/Ho_Chi_Minh';
  const port = +process.env.PORT || 3210,
    host = process.env.HOST || '127.0.0.1',
    dir = process.env.DATA_DIR || join(HERE, '../data'),
    site = (process.env.SITE_HOST || '').trim().toLowerCase(),
    moved = join(dir, 'da-len-mang.txt');
  // Dữ liệu đã chuyển lên mạng: không chạy bản cũ trên máy này nữa, kẻo số liệu nằm ở hai nơi.
  if (!site && existsSync(moved)) {
    console.log(`\n  Web đã chuyển lên mạng: ${readFileSync(moved, 'utf8').trim()}\n  Dữ liệu trên máy này là bản cũ nên không mở nữa.\n`);
    process.exit(0);
  }
  const { server, store, save } = createApp(dir, { site, backupKey: process.env.BACKUP_KEY_SHA256 || '' });
  save();
  setInterval(() => save(), 36e5).unref();
  server.on('error', e => {
    console.error(
      e.code === 'EADDRINUSE' ? `Cổng ${port} đang được dùng. Có thể phần mềm đã chạy sẵn: mở http://localhost:${port}` : e.message,
    );
    process.exit(1);
  });
  server.listen(port, host, () => {
    console.log(`\n  Kon Beauty đang chạy. Mở trình duyệt: http://localhost:${port}`);
    if (host === '0.0.0.0')
      for (const l of Object.values(networkInterfaces()))
        for (const a of l) if (a.family === 'IPv4' && !a.internal) console.log(`  Máy khác cùng Wi-Fi: http://${a.address}:${port}`);
    console.log('  Đóng cửa sổ này là tắt phần mềm.\n');
  });
  const stop = () => {
    server.close();
    store.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
