// Lấy bản sao lưu từ web về máy ở spa. Windows tự chạy mỗi 3 giờ; mỗi ngày chỉ lấy một lần, trừ khi chạy tay.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { COPIES, inspect, readConf, stamp } from './chung.mjs';
const auto = process.argv.includes('--tu-dong'),
  { site, key } = readConf(),
  file = join(COPIES, `kon-beauty-${stamp()}.db`),
  tmp = join(COPIES, 'dang-tai.tmp');
try {
  if (!site || !key) throw new Error('Web chưa được đưa lên mạng từ máy này.');
  if (auto && existsSync(file)) process.exit(0);
  mkdirSync(COPIES, { recursive: true });
  const ask = async (path, o = {}) => {
    const r = await fetch(`https://${site}${path}`, { ...o, headers: { authorization: 'Bearer ' + key, ...o.headers }, signal: AbortSignal.timeout(120000) }).catch(() => {
      throw new Error('Không vào được web. Kiểm tra mạng rồi thử lại.');
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Web trả lời lỗi ${r.status}.`);
    return r;
  };
  writeFileSync(tmp, Buffer.from(await (await ask('/api/backup/pull')).arrayBuffer()));
  const i = inspect(tmp);
  renameSync(tmp, file);
  await ask('/api/backup/pulled', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  const old = readdirSync(COPIES)
    .filter(f => /^kon-beauty-\d{4}-\d\d-\d\d\.db$/.test(f))
    .sort();
  for (const f of old.slice(0, -60)) rmSync(join(COPIES, f));
  console.log(`\n  Đã lấy bản sao lưu: ${file}\n  Có ${i.cust} khách, ${i.inv} hóa đơn.\n`);
} catch (e) {
  rmSync(tmp, { force: true });
  console.error('\n  CHƯA lấy được bản sao lưu. ' + e.message + '\n');
  process.exitCode = 1;
}
