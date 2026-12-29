// Cơ sở dữ liệu SQLite (một file). Dữ liệu được giữ trong bộ nhớ (S) và ghi xuống bảng trong một giao dịch.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync, existsSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

// tên trong mã: [tên bảng, { trường: [tên cột, kiểu] }]. Kiểu: i số, t chữ, b có/không, j danh sách JSON.
const customer = ['customer_id', 'i', 'REFERENCES customers(id) DEFERRABLE INITIALLY DEFERRED'];
export const TABLES = {
  cust: [
    'customers',
    {
      name: ['name', 't'],
      phone: ['phone', 't', 'UNIQUE'],
      dob: ['birthday', 't'],
      note: ['note', 't'],
      since: ['created_at', 'i'],
      called: ['last_called_at', 'i'],
      pin: ['card_pin', 't'],
    },
  ],
  staff: ['staff', { name: ['name', 't'], pct: ['commission_percent', 'i'], on: ['active', 'b'] }],
  svcs: [
    'services',
    {
      g: ['category', 't'],
      n: ['name', 't'],
      ds: ['description', 't'],
      min: ['minutes', 'i'],
      p: ['price', 'i'],
      pmax: ['price_max', 'i'],
      star: ['starred', 'b'],
      on: ['active', 'b'],
    },
  ],
  pkgs: [
    'packages',
    {
      n: ['name', 't'],
      svc: ['service_id', 'i'],
      total: ['sessions', 'i'],
      p: ['price', 'i'],
      days: ['valid_days', 'i'],
      on: ['active', 'b'],
    },
  ],
  prod: ['products', { n: ['name', 't'], unit: ['unit', 't'], low: ['low_stock_at', 'i'], p: ['price', 'i'], on: ['active', 'b'] }],
  vou: [
    'vouchers',
    {
      code: ['code', 't', 'UNIQUE'],
      name: ['name', 't'],
      t: ['kind', 't'],
      v: ['value', 'i'],
      max: ['max_discount', 'i'],
      min: ['min_invoice', 'i'],
      exp: ['expires_on', 't'],
      limit: ['use_limit', 'i'],
      once: ['once_per_customer', 'b'],
      on: ['active', 'b'],
    },
  ],
  inv: [
    'invoices',
    {
      ts: ['created_at', 'i'],
      cid: customer,
      lines: ['lines', 'j'],
      sub: ['subtotal', 'i'],
      rk: ['rank_name', 't'],
      rd: ['rank_discount', 'i'],
      vc: ['voucher_code', 't'],
      vd: ['voucher_discount', 'i'],
      pu: ['points_used', 'i'],
      pd: ['points_discount', 'i'],
      total: ['total', 'i'],
      card: ['paid_by_card', 'i'],
      dep: ['deposit_used', 'i'],
      kid: ['card_owner_id', 'i'],
      cnote: ['card_note', 't'],
      rest: ['paid_direct', 'i'],
      tip: ['tip', 'i'],
      tsid: ['tip_staff_id', 'i'],
      given: ['cash_given', 'i'],
      m: ['method', 't'],
      wait: ['awaiting_transfer', 'b'],
      paid: ['settled_at', 'i'],
      pays: ['payments', 'j'],
      earn: ['points_earned', 'i'],
      void: ['voided_at', 'i'],
      key: ['request_key', 't', 'UNIQUE'],
      u: ['by_user', 't'],
    },
  ],
  top: [
    'card_topups',
    {
      ts: ['created_at', 'i'],
      cid: customer,
      pay: ['paid', 'i'],
      bonus: ['bonus', 'i'],
      m: ['method', 't'],
      wait: ['awaiting_transfer', 'b'],
      paid: ['settled_at', 'i'],
      void: ['voided_at', 'i'],
      key: ['request_key', 't', 'UNIQUE'],
      u: ['by_user', 't'],
    },
  ],
  adj: ['card_adjustments', { ts: ['created_at', 'i'], cid: customer, amt: ['amount', 'i'], why: ['reason', 't'], u: ['by_user', 't'] }],
  cp: [
    'customer_packages',
    {
      ts: ['created_at', 'i'],
      cid: customer,
      n: ['name', 't'],
      svc: ['service_id', 'i'],
      total: ['sessions', 'i'],
      val: ['session_value', 'i'],
      inv: ['invoice_id', 'i', 'REFERENCES invoices(id) DEFERRABLE INITIALLY DEFERRED'],
      exp: ['expires_on', 't'],
      end: ['refunded_at', 'i'],
    },
  ],
  deps: [
    'deposits',
    {
      ts: ['created_at', 'i'],
      cid: customer,
      pay: ['amount', 'i'],
      m: ['method', 't'],
      wait: ['awaiting_transfer', 'b'],
      paid: ['settled_at', 'i'],
      note: ['note', 't'],
      void: ['voided_at', 'i'],
      key: ['request_key', 't', 'UNIQUE'],
      u: ['by_user', 't'],
    },
  ],
  refs: [
    'refunds',
    {
      ts: ['created_at', 'i'],
      cid: customer,
      k: ['kind', 't'],
      cp: ['customer_package_id', 'i'],
      left: ['sessions_left', 'i'],
      kid: ['card_owner_id', 'i'],
      amt: ['amount', 'i'],
      m: ['method', 't'],
      pts: ['points_taken_back', 'i'],
      why: ['reason', 't'],
      key: ['request_key', 't', 'UNIQUE'],
      u: ['by_user', 't'],
    },
  ],
  appt: [
    'appointments',
    {
      ts: ['starts_at', 'i'],
      min: ['minutes', 'i'],
      cid: customer,
      sid: ['staff_id', 'i'],
      room: ['room', 't'],
      svc: ['service_id', 'i'],
      note: ['note', 't'],
      st: ['status', 't'],
    },
  ],
  moves: [
    'stock_moves',
    {
      ts: ['created_at', 'i'],
      pid: ['product_id', 'i', 'REFERENCES products(id) DEFERRABLE INITIALLY DEFERRED'],
      q: ['quantity', 'i'],
      why: ['reason', 't'],
      u: ['by_user', 't'],
    },
  ],
  outs: ['cash_expenses', { ts: ['created_at', 'i'], amt: ['amount', 'i'], why: ['reason', 't'], u: ['by_user', 't'] }],
  shifts: [
    'shifts',
    {
      from: ['opened_at', 'i'],
      to: ['closed_at', 'i'],
      open: ['opening_cash', 'i'],
      o: ['summary', 'j'],
      exp: ['expected_cash', 'i'],
      count: ['counted_cash', 'i'],
      keep: ['kept_cash', 'i'],
      note: ['note', 't'],
      u: ['by_user', 't'],
    },
  ],
  req: [
    'void_requests',
    {
      ts: ['created_at', 'i'],
      k: ['kind', 't'],
      ref: ['record_id', 'i'],
      why: ['reason', 't'],
      u: ['by_user', 't'],
      st: ['status', 't'],
      by: ['decided_by', 't'],
    },
  ],
  log: ['activity_log', { ts: ['created_at', 'i'], u: ['by_user', 't'], t: ['text', 't'] }],
};
const KV = ['cfg', 'rooms', 'shift', 'sample'];
const LINKED = [...Object.keys(TABLES)].reverse();

export function openStore(dir) {
  if (dir !== ':memory:') mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir === ':memory:' ? dir : join(dir, 'kon-beauty.db'));
  if (dir !== ':memory:') db.exec('PRAGMA journal_mode=WAL');
  db.exec('PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000');
  const sql = { i: 'INTEGER', t: 'TEXT', b: 'INTEGER', j: 'TEXT' };
  for (const [table, cols] of Object.values(TABLES)) {
    db.exec(
      `CREATE TABLE IF NOT EXISTS ${table} (id INTEGER PRIMARY KEY, ${Object.values(cols)
        .map(([c, t, x = '']) => `"${c}" ${sql[t]} ${x}`)
        .join(', ')}, rev INTEGER NOT NULL)`,
    );
  }
  // Bản cập nhật có thêm cột: sao lưu trước rồi thêm cột trống, dữ liệu cũ giữ nguyên.
  const added = Object.values(TABLES).flatMap(([table, cols]) => {
    const have = new Set(
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map(c => c.name),
    );
    return Object.values(cols)
      .filter(([c]) => !have.has(c))
      .map(([c, t]) => `ALTER TABLE ${table} ADD COLUMN "${c}" ${sql[t]}`);
  });
  if (added.length) {
    if (dir !== ':memory:') {
      mkdirSync(join(dir, 'sao-luu'), { recursive: true });
      db.prepare('VACUUM INTO ?').run(join(dir, 'sao-luu', `truoc-nang-cap-${Date.now()}.db`));
    }
    db.exec(`BEGIN; ${added.join('; ')}; COMMIT`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('chu','le')), salt TEXT NOT NULL, hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);`);

  const S = { gen: 0 };
  let saved, revs, savedKv, rev, epoch;
  const put = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  const upsert = {},
    enc = (t, v) => (v == null ? null : t === 'b' ? (v ? 1 : 0) : t === 'j' ? JSON.stringify(v) : v);
  for (const [k, [table, cols]] of Object.entries(TABLES)) {
    const names = ['id', ...Object.values(cols).map(c => `"${c[0]}"`), 'rev'];
    upsert[k] = db.prepare(
      `INSERT INTO ${table}(${names}) VALUES(${names.map(() => '?')}) ON CONFLICT(id) DO UPDATE SET ${names.slice(1).map(n => `${n}=excluded.${n}`)}`,
    );
  }
  function load() {
    saved = {};
    revs = {};
    savedKv = {};
    for (const [k, [table, cols]] of Object.entries(TABLES)) {
      saved[k] = new Map();
      revs[k] = new Map();
      S[k] = db
        .prepare(`SELECT * FROM ${table} ORDER BY id`)
        .all()
        .map(r => {
          const o = { id: r.id };
          for (const [f, [c, t]] of Object.entries(cols))
            o[f] = r[c] == null ? null : t === 'b' ? !!r[c] : t === 'j' ? JSON.parse(r[c]) : r[c];
          saved[k].set(o.id, JSON.stringify(o));
          revs[k].set(o.id, r.rev);
          return o;
        });
    }
    const kv = Object.fromEntries(
      db
        .prepare('SELECT key,value FROM settings')
        .all()
        .map(r => [r.key, r.value]),
    );
    for (const k of KV) {
      savedKv[k] = kv[k];
      S[k] = kv[k] ? JSON.parse(kv[k]) : null;
    }
    rev = +kv.rev || 0;
    epoch = +kv.epoch || 0;
    S.gen++;
  }
  load();

  // Chạy một thao tác: hoặc ghi được tất cả, hoặc không thay đổi gì.
  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn(S),
        next = rev + 1;
      let changed = false;
      for (const [k, [, cols]] of Object.entries(TABLES))
        for (const o of S[k]) {
          const js = JSON.stringify(o);
          if (saved[k].get(o.id) === js) continue;
          upsert[k].run(o.id, ...Object.entries(cols).map(([f, [, t]]) => enc(t, o[f])), next);
          saved[k].set(o.id, js);
          revs[k].set(o.id, next);
          changed = true;
        }
      for (const k of KV) {
        const js = JSON.stringify(S[k] ?? null);
        if (js !== savedKv[k]) {
          put.run(k, js);
          savedKv[k] = js;
          changed = true;
        }
      }
      if (changed) {
        put.run('rev', String(next));
      }
      db.exec('COMMIT');
      if (changed) rev = next;
      return out;
    } catch (e) {
      if (db.isTransaction) db.exec('ROLLBACK');
      load();
      throw e;
    }
  }
  // Xóa mọi dữ liệu kinh doanh (tài khoản đăng nhập được giữ), rồi nạp dữ liệu khởi đầu.
  function replace(fill) {
    tx(() => {
      for (const k of LINKED) {
        db.exec(`DELETE FROM ${TABLES[k][0]}`);
        S[k] = [];
        saved[k] = new Map();
        revs[k] = new Map();
      }
      S.gen++;
      fill(S);
      put.run('epoch', String(epoch + 1));
    });
    epoch++;
  }
  function changes(since, from) {
    const full = from !== epoch,
      rows = {};
    for (const k of Object.keys(TABLES)) {
      const l = full ? S[k] : S[k].filter(o => revs[k].get(o.id) > since);
      if (l.length) rows[k] = l;
    }
    return { epoch, rev, full, rows, kv: Object.fromEntries(KV.map(k => [k, S[k]])) };
  }
  function backup(name) {
    if (dir === ':memory:') return null;
    const folder = join(dir, 'sao-luu');
    mkdirSync(folder, { recursive: true });
    const day = new Date(),
      stamp = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const file = join(folder, name ? `${name}-${stamp}-${Date.now()}.db` : `ngay-${stamp}.db`);
    if (existsSync(file)) return file;
    db.prepare('VACUUM INTO ?').run(file);
    const old = readdirSync(folder)
      .filter(f => /^ngay-\d{4}-\d\d-\d\d\.db$/.test(f))
      .sort();
    for (const f of old.slice(0, -30)) unlinkSync(join(folder, f));
    return file;
  }
  // Bản sao thứ hai ở nơi khác (USB, Google Drive): ghi file tạm rồi mới đổi tên để không bao giờ để lại bản dở.
  let copied = '';
  function mirror(folder, force) {
    const now = new Date(),
      name = `kon-beauty-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.db`,
      file = join(folder, name),
      mark = `${file}|${epoch}|${rev}`;
    if (!force && mark === copied && existsSync(file)) return statSync(file).mtimeMs;
    snapshot(join(folder, 'kon-beauty-dang-chep.tmp'));
    renameSync(join(folder, 'kon-beauty-dang-chep.tmp'), file);
    copied = mark;
    const old = readdirSync(folder)
      .filter(f => /^kon-beauty-\d{4}-\d\d-\d\d\.db$/.test(f))
      .sort();
    for (const f of old.slice(0, -30)) unlinkSync(join(folder, f));
    return statSync(file).mtimeMs;
  }
  function snapshot(file) {
    if (existsSync(file)) unlinkSync(file);
    db.prepare('VACUUM INTO ?').run(file);
  }
  // Dữ liệu lớn như ảnh mã QR: nằm trong cơ sở dữ liệu nên được sao lưu cùng, nhưng không gửi kèm mỗi lần đồng bộ.
  const blob = {
    get: k => db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value,
    put: (k, v) => (v ? put.run(k, v) : db.prepare('DELETE FROM settings WHERE key=?').run(k)),
  };
  return { db, S, blob, tx, replace, changes, backup, mirror, snapshot, close: () => db.close() };
}
