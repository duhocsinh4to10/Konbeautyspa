// Phần dùng chung cho hai công cụ chạy trên máy ở spa.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = dirname(dirname(fileURLToPath(import.meta.url))),
  DATA = process.env.KON_DATA || join(ROOT, 'backend', 'data'),
  CONF = process.env.KON_CONF || join(ROOT, 'deploy', 'may-chu.json'),
  COPIES = process.env.KON_COPIES || join(ROOT, 'sao-luu-web');
export const readConf = () => (existsSync(CONF) ? JSON.parse(readFileSync(CONF, 'utf8')) : {});
export const stamp = (t = new Date(), time) => {
  const z = n => String(n).padStart(2, '0'),
    d = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  return time ? `${d}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}` : d;
};
// Mở thử một file dữ liệu: đúng là của phần mềm, không hỏng, có tài khoản chủ spa.
export function inspect(file) {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('hỏng');
    const n = t => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
    return {
      cust: n('customers'),
      inv: n('invoices'),
      owners: db.prepare("SELECT COUNT(*) n FROM users WHERE role='chu' AND active=1").get().n,
      sample: db.prepare("SELECT value FROM settings WHERE key='sample'").get()?.value === 'true',
    };
  } catch {
    throw new Error('File này không phải dữ liệu Kon Beauty hoặc đã bị hỏng.');
  } finally {
    db?.close();
  }
}
