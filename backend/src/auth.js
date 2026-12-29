// Tài khoản, mật khẩu và phiên đăng nhập.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { Bad } from './check.js';
const HOURS = 14,
  hash = (p, salt) => scryptSync(p, salt, 64).toString('hex'),
  sha = t => createHash('sha256').update(t).digest('hex');
const view = u => u && { id: u.id, username: u.username, name: u.name, role: u.role, on: !!u.active };

// Mã PIN của thẻ Kon: chỉ lưu dạng băm.
export const secret = p => {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + hash(p, salt);
};
export const matches = (p, s) => {
  const [salt, h] = s.split(':');
  return timingSafeEqual(Buffer.from(hash(p, salt), 'hex'), Buffer.from(h, 'hex'));
};
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
  plain = c =>
    String(c ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

const login = v =>
  String(v ?? '')
    .trim()
    .toLowerCase()
    .slice(0, 40);
// Một nhà mạng cấp cho mỗi khách cả một dải IPv6 (/64), nên đếm theo dải chứ không theo từng địa chỉ.
export const source = ip => {
  ip = String(ip || '').replace(/^::ffff:(?=\d+\.)/, '');
  if (!isIPv6(ip)) return ip;
  const [a, b] = ip.split('::'),
    h = a ? a.split(':') : [],
    t = b ? b.split(':') : [];
  return [...h, ...(b === undefined ? [] : Array(Math.max(0, 8 - h.length - t.length)).fill('0')), ...t]
    .slice(0, 4)
    .map(x => parseInt(x, 16).toString(16))
    .join(':');
};

// online: web đang mở ra internet, nên mật khẩu dài hơn và chống dò chặt hơn.
export function createAuth(db, online = false) {
  const MIN = online ? 10 : 8,
    tries = new Map();
  db.exec(
    'CREATE TABLE IF NOT EXISTS known_ips (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, ip TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, ip))',
  );
  const byId = id => db.prepare('SELECT * FROM users WHERE id=?').get(id);
  const count = () => db.prepare('SELECT COUNT(*) n FROM users').get().n;
  const pass = p => {
    if (typeof p !== 'string' || p.length < MIN) throw new Bad(`Mật khẩu cần ít nhất ${MIN} ký tự.`);
    if (p.length > 200) throw new Bad('Mật khẩu quá dài.');
    const salt = randomBytes(16).toString('hex');
    return [salt, hash(p, salt)];
  };
  function open(id) {
    const token = randomBytes(32).toString('hex'),
      now = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires_at<?').run(now);
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(token), id, now + HOURS * 36e5);
    return token;
  }
  function save(o, me, token) {
    const old = o.id ? byId(o.id) : null;
    if (o.id && !old) throw new Bad('Không tìm thấy tài khoản.');
    const username = String(o.username ?? '')
        .trim()
        .toLowerCase(),
      name = String(o.name ?? '').trim(),
      role = o.role,
      on = o.on !== false;
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Bad('Tên đăng nhập gồm 3 đến 30 chữ không dấu hoặc số.');
    if (!name || name.length > 60) throw new Bad('Nhập tên người dùng.');
    if (role !== 'chu' && role !== 'le') throw new Bad('Chọn vai trò.');
    if (db.prepare('SELECT 1 FROM users WHERE username=? AND id<>?').get(username, old?.id ?? 0)) throw new Bad('Tên đăng nhập này đã có.');
    if (me && old?.id === me.id && (role !== 'chu' || !on)) throw new Bad('Bạn không thể tự khóa hoặc tự hạ quyền tài khoản của mình.');
    if (!old)
      return db
        .prepare('INSERT INTO users(username,name,role,salt,hash,active) VALUES(?,?,?,?,?,?)')
        .run(username, name, role, ...pass(o.password), on ? 1 : 0).lastInsertRowid;
    db.prepare('UPDATE users SET username=?,name=?,role=?,active=? WHERE id=?').run(username, name, role, on ? 1 : 0, old.id);
    if (o.password) {
      db.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(...pass(o.password), old.id);
      setWeak(old.id, false);
    }
    // Đổi mật khẩu thì mọi máy khác phải đăng nhập lại, chỉ giữ máy đang dùng để đổi.
    if (!on || o.password) db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(old.id, old.id === me?.id && token ? sha(token) : '');
    return old.id;
  }
  const short = id => 'mat-khau-ngan-' + id,
    setWeak = (id, on) =>
      on
        ? db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES(?,'1')").run(short(id))
        : db.prepare('DELETE FROM settings WHERE key=?').run(short(id));
  const slot = id => 'khoi-phuc-' + id,
    limit = (key, max = 8) => {
      const now = Date.now(),
        fresh = k => (tries.get(k) || []).filter(x => x > now - 15 * 6e4);
      if (fresh(key).length >= max) throw new Bad('Nhập sai quá nhiều lần. Thử lại sau 15 phút.', 429);
      return () => {
        // Đầy thì bỏ mục cũ nhất, không xóa hết, để không ai tự gỡ khóa cho mình được.
        if (tries.size > 20000) {
          for (const k of tries.keys()) if (!fresh(k).length) tries.delete(k);
          for (const k of tries.keys()) {
            if (tries.size <= 20000) break;
            tries.delete(k);
          }
        }
        const t = [...fresh(key), now];
        tries.delete(key);
        tries.set(key, t);
      };
    };
  return {
    limit: (key, max) => limit(key, max),
    hasCode: id => !!db.prepare('SELECT 1 FROM settings WHERE key=?').get(slot(id)),
    // Mã khôi phục chỉ hiện một lần cho chủ spa ghi ra giấy; máy chỉ giữ dạng băm.
    makeCode(me, password, ip) {
      const u = byId(me.id),
        miss = limit(source(ip) + '|ma|' + me.id);
      if (!timingSafeEqual(Buffer.from(hash(String(password ?? '').slice(0, 200), u.salt), 'hex'), Buffer.from(u.hash, 'hex'))) {
        miss();
        throw new Bad('Mật khẩu hiện tại chưa đúng.');
      }
      const c = Array.from(randomBytes(20), b => ABC[b % 32]).join('');
      db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(slot(u.id), sha(c));
      return c.match(/.{4}/g).join('-');
    },
    recover(o, ip) {
      const miss = limit(source(ip) + '|khoi-phuc'),
        u = db.prepare('SELECT * FROM users WHERE username=? AND active=1').get(login(o.username)),
        s = u && db.prepare('SELECT value FROM settings WHERE key=?').get(slot(u.id))?.value;
      if (!s || !timingSafeEqual(Buffer.from(sha(plain(o.code))), Buffer.from(s))) {
        miss();
        throw new Bad('Tên đăng nhập hoặc mã khôi phục chưa đúng.');
      }
      const [salt, h] = pass(o.password);
      db.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt, h, u.id);
      setWeak(u.id, false);
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
      db.prepare('DELETE FROM settings WHERE key=?').run(slot(u.id));
      return open(u.id);
    },
    count,
    save,
    list: () =>
      db
        .prepare('SELECT * FROM users ORDER BY id')
        .all()
        .map(u => ({ ...view(u), weak: !!db.prepare('SELECT 1 FROM settings WHERE key=?').get(short(u.id)) })),
    first(o) {
      if (count()) throw new Bad('Phần mềm đã có tài khoản chủ spa.');
      return open(save({ ...o, id: 0, role: 'chu', on: true }));
    },
    login(username, password, ip) {
      const name = login(username),
        from = source(ip),
        u = db.prepare('SELECT * FROM users WHERE username=?').get(name),
        known = u && db.prepare('SELECT 1 FROM known_ips WHERE user_id=? AND ip=? AND at>?').get(u.id, from, Date.now() - 90 * 864e5);
      // Ba lớp: từng tài khoản từ một nơi, mọi tài khoản từ một nơi, và một tài khoản từ mọi nơi.
      // Lớp cuối bỏ qua nơi từng đăng nhập đúng, để kẻ dò mật khẩu không khóa được người của spa.
      const miss = [limit(from + '|' + name), limit(from + '|moi-ten', 20)];
      if (!known) miss.push(limit('moi-noi|' + name, 40));
      const got = Buffer.from(hash(String(password ?? '').slice(0, 200), u?.salt || 'x'), 'hex'),
        ok = u && u.active && timingSafeEqual(got, Buffer.from(u.hash, 'hex'));
      if (!ok) {
        for (const m of miss) m();
        throw new Bad('Sai tên đăng nhập hoặc mật khẩu.', 401);
      }
      tries.delete(from + '|' + name);
      const now = Date.now();
      db.prepare('DELETE FROM known_ips WHERE at<?').run(now - 90 * 864e5);
      db.prepare('INSERT INTO known_ips VALUES(?,?,?) ON CONFLICT(user_id,ip) DO UPDATE SET at=excluded.at').run(u.id, from, now);
      setWeak(u.id, online && String(password).length < MIN);
      return open(u.id);
    },
    user(token) {
      if (!token) return null;
      return (
        view(
          db
            .prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>? AND u.active=1')
            .get(sha(token), Date.now()),
        ) || null
      );
    },
    logout(token) {
      if (token) db.prepare('DELETE FROM sessions WHERE token=?').run(sha(token));
    },
  };
}
