// Đưa web lên máy chủ, cập nhật và khôi phục. Chạy bằng cách bấm đúp "Dua len mang.bat".
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { CONF, COPIES, DATA, ROOT, inspect, readConf, stamp } from './chung.mjs';

const say = (s = '') => console.log(s ? '  ' + s : ''),
  // Mỗi câu hỏi mở và đóng bàn phím riêng, để ssh tự hỏi mật khẩu mà không bị tranh phím.
  ask = (q, d = '') =>
    new Promise((ok, no) => {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      let got = false;
      rl.on('close', () => got || no(new Error('Đã dừng.')));
      rl.question(`  ${q}${d ? ` [${d}]` : ''}: `, v => {
        got = true;
        rl.close();
        ok(v.trim() || d);
      });
    }),
  yes = async q => /^(c|co|có|y|yes)$/i.test((await ask(q + ' (gõ c để đồng ý)')).normalize('NFC'));
const win = process.platform === 'win32',
  conf = readConf(),
  keep = () => writeFileSync(CONF, JSON.stringify(conf, null, 2), { mode: 0o600 }),
  KEY = join(homedir(), '.ssh', 'kon-beauty');
const SSH = ['-i', KEY, '-o', 'IdentitiesOnly=yes', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=20'];
const run = (cmd, args, o = {}) => spawnSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...o });
const ssh = (command, o = {}, extra = ['-o', 'BatchMode=yes']) =>
  run('ssh', [...SSH, ...extra, '-p', String(conf.port), `${conf.user}@${conf.ip}`, command], o);
const quiet = c => ssh(c, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

const inside = ip => /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|22[4-9]|2[3-5]\d)\./.test(ip);
async function where() {
  say('Cần địa chỉ IP và mật khẩu root, có trong email của nhà cung cấp VPS.');
  say('');
  for (;;) {
    const v = await ask('Địa chỉ IP của máy chủ', conf.ip),
      ok = /^((0|[1-9]\d{0,2})\.){3}(0|[1-9]\d{0,2})$/.test(v) && v.split('.').every(x => +x < 256);
    if (ok && (!inside(v) || process.env.KON_TEST)) {
      conf.ip = v;
      break;
    }
    say(ok ? 'Đây là địa chỉ trong mạng nội bộ. Hãy dùng IP công khai (public) của VPS.' : 'Địa chỉ IP có dạng 103.12.34.56.');
  }
  // Web mở thẳng bằng IP, không cần tên miền. Đổi site sang tên miền trong may-chu.json rồi chọn Cập nhật là dùng tên miền.
  conf.site = conf.ip;
  conf.user ||= 'root';
  conf.port ||= 22;
  conf.key ||= randomBytes(32).toString('hex');
  keep();
}
function connect() {
  if (!existsSync(KEY)) {
    mkdirSync(join(homedir(), '.ssh'), { recursive: true, mode: 0o700 });
    if (run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'kon-beauty', '-f', KEY]).status) throw new Error('Không tạo được khóa kết nối.');
  }
  const t = quiet('echo kon-ok');
  if (t.stdout?.includes('kon-ok')) return;
  if (/HOST IDENTIFICATION HAS CHANGED|Host key verification failed/.test(t.stderr || ''))
    throw new Error(
      `Máy chủ ở địa chỉ này khác với lần kết nối trước. Nếu bạn vừa cài lại hoặc đổi máy chủ, chạy lệnh: ssh-keygen -R ${conf.ip} rồi mở lại file này. Nếu không, dừng lại và hỏi nhà cung cấp.`,
    );
  if (/timed out|refused|unreachable|No route/i.test(t.stderr || '')) throw new Error('Không kết nối được máy chủ. Kiểm tra địa chỉ IP và máy chủ đã bật chưa.');
  const pub = readFileSync(KEY + '.pub', 'utf8').trim();
  if (!/^ssh-ed25519 [A-Za-z0-9+/=]+ kon-beauty$/.test(pub)) throw new Error('Khóa kết nối không đúng.');
  say('');
  say('Bây giờ nhập mật khẩu root của máy chủ (trong email nhà cung cấp VPS).');
  say('Khi gõ, màn hình không hiện chữ nào, đó là bình thường. Chỉ phải nhập một lần.');
  ssh(`umask 077; mkdir -p ~/.ssh && echo '${pub}' >> ~/.ssh/authorized_keys`, { stdio: 'inherit' }, ['-o', 'PubkeyAuthentication=no']);
  if (!quiet('echo kon-ok').stdout?.includes('kon-ok')) throw new Error('Chưa vào được máy chủ. Kiểm tra mật khẩu rồi thử lại.');
}
// Bản chụp dữ liệu để gửi đi. Bỏ phiên đăng nhập cũ.
function snapshot(from) {
  const out = join(mkdtempSync(join(tmpdir(), 'kon-')), 'du-lieu.db'),
    a = new DatabaseSync(from);
  try {
    a.prepare('VACUUM INTO ?').run(out);
  } finally {
    a.close();
  }
  const b = new DatabaseSync(out);
  b.exec('DELETE FROM sessions; VACUUM');
  b.close();
  return out;
}
async function localData() {
  const db = join(DATA, 'kon-beauty.db');
  if (!existsSync(db)) throw new Error('Chưa có dữ liệu trên máy này. Chạy "Chay phan mem.bat" và tạo tài khoản chủ spa trước.');
  for (;;) {
    const on = await fetch('http://127.0.0.1:3210/api/me', { signal: AbortSignal.timeout(2000) }).then(
      () => true,
      () => false,
    );
    if (!on || process.env.KON_TEST) break;
    say('');
    say('Phần mềm đang chạy trên máy này. Hãy đóng cửa sổ đen đang chạy phần mềm,');
    await ask('để không ai ghi thêm hóa đơn trong lúc chuyển, rồi nhấn Enter');
  }
  const out = snapshot(db),
    i = inspect(out);
  if (!i.owners) throw new Error('Chưa có tài khoản chủ spa. Chạy "Chay phan mem.bat" và tạo tài khoản trước.');
  say('');
  say(`Dữ liệu trên máy này: ${i.cust} khách, ${i.inv} hóa đơn.`);
  if (i.sample) say('CHÚ Ý: đây là dữ liệu MẪU, không phải khách thật.');
  if (!(await yes(`Đưa dữ liệu này lên máy chủ ${conf.ip}?`))) throw new Error('Đã dừng, chưa thay đổi gì.');
  mkdirSync(join(DATA, 'sao-luu'), { recursive: true });
  cpSync(out, join(DATA, 'sao-luu', `truoc-khi-len-mang-${stamp(new Date(), true)}.db`));
  return out;
}
function install(data) {
  const dir = mkdtempSync(join(tmpdir(), 'kon-')),
    pack = join(dir, 'kon');
  try {
    mkdirSync(join(pack, 'backend'), { recursive: true });
    mkdirSync(join(pack, 'deploy'));
    cpSync(join(ROOT, 'backend', 'src'), join(pack, 'backend', 'src'), { recursive: true });
    cpSync(join(ROOT, 'backend', 'package.json'), join(pack, 'backend', 'package.json'));
    cpSync(join(ROOT, 'frontend'), join(pack, 'frontend'), { recursive: true });
    // Git trên Windows có thể đổi kiểu xuống dòng, Linux không chạy được.
    writeFileSync(join(pack, 'deploy', 'cai-dat.sh'), readFileSync(join(ROOT, 'deploy', 'cai-dat.sh'), 'utf8').replace(/\r\n/g, '\n'));
    if (data) cpSync(data, join(pack, 'du-lieu.db'));
    if (run('tar', ['-czf', 'kon.tgz', 'kon'], { cwd: dir }).status) throw new Error('Không đóng gói được phần mềm.');
    say('');
    say('Đang gửi lên máy chủ và cài đặt, lần đầu mất vài phút. Đừng đóng cửa sổ này.');
    const up = 'kon-len-' + randomBytes(6).toString('hex');
    if (quiet(`umask 077; mkdir /root/${up}`).status) throw new Error('Máy chủ không cho ghi. Cần tài khoản root.');
    if (run('scp', ['-q', ...SSH, '-o', 'BatchMode=yes', '-P', String(conf.port), 'kon.tgz', `${conf.user}@${conf.ip}:/root/${up}/`], { cwd: dir }).status)
      throw new Error('Gửi lên máy chủ bị ngắt. Kiểm tra mạng rồi chạy lại.');
    const args = ['--dia-chi', conf.site, '--khoa', createHash('sha256').update(conf.key).digest('hex'), '--khoa-ssh', ...(data ? ['--du-lieu', `/root/${up}/kon/du-lieu.db`] : [])];
    const tls = process.env.KON_TEST ? process.env.KON_TEST + ' ' : '';
    const r = ssh(`cd /root/${up} && tar -xzf kon.tgz && ${tls}bash kon/deploy/cai-dat.sh ${args.join(' ')}; s=$?; rm -rf /root/${up}; exit $s`);
    if (r.status) throw new Error('Cài đặt chưa xong, xem dòng LỖI ở trên. Có thể chạy lại file này.');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
async function live() {
  say('');
  say('Đang chờ chứng chỉ HTTPS, thường dưới 1 phút.');
  for (let i = 0; i < 30; i++) {
    const o = await fetch(`https://${conf.site}/api/me`, { signal: AbortSignal.timeout(8000) })
      .then(r => r.json())
      .catch(() => null);
    if (o?.online) return true;
    await new Promise(r => setTimeout(r, 5000));
  }
  return false;
}
// Windows tự lấy bản sao lưu về máy này mỗi ngày.
function schedule() {
  if (!win) return false;
  const task = `conhost.exe --headless "${process.execPath}" "${join(ROOT, 'deploy', 'lay-sao-luu.mjs')}" --tu-dong`;
  return !run('schtasks', ['/Create', '/F', '/TN', 'Kon Beauty lay sao luu', '/SC', 'HOURLY', '/MO', '3', '/TR', task], { stdio: 'ignore' }).status;
}
const pull = () => run(process.execPath, ['--disable-warning=ExperimentalWarning', join(ROOT, 'deploy', 'lay-sao-luu.mjs')]).status === 0;

async function first() {
  say('ĐƯA WEB KON BEAUTY LÊN MẠNG');
  say('');
  await where();
  connect();
  let data = '';
  if (quiet('test -f /var/lib/kon-beauty/kon-beauty.db && echo co').stdout?.includes('co')) {
    say('');
    say('Máy chủ đã có dữ liệu từ lần chạy trước.');
    say('  1. Giữ dữ liệu đang có trên máy chủ');
    say('  2. Thay bằng dữ liệu trên máy này (bản trên máy chủ được cất lại)');
    if ((await ask('Chọn', '1')) === '2') data = await localData();
  } else data = await localData();
  try {
    install(data);
  } finally {
    if (data) rmSync(data, { force: true });
  }
  if (!(await live()))
    throw new Error(
      `Phần mềm đã cài xong nhưng chưa mở được https://${conf.site}. Kiểm tra trang quản lý VPS xem có tường lửa chặn cổng 80 và 443 không, chờ 10 phút rồi chạy lại file này, chọn 1 khi được hỏi. Trong lúc đó vẫn dùng bản trên máy này và lần sau chọn 2 nếu đã ghi thêm hóa đơn.`,
    );
  conf.done = new Date().toISOString();
  keep();
  writeFileSync(join(DATA, 'da-len-mang.txt'), `https://${conf.site}\r\n`);
  say('');
  const saved = pull(),
    auto = schedule();
  say(`XONG. Web của bạn: https://${conf.site}`);
  say('Hãy lưu địa chỉ này vào dấu trang (bookmark) trên máy và điện thoại.');
  say('Đăng nhập bằng tài khoản và mật khẩu đang dùng. Mật khẩu dưới 10 ký tự nên đổi ngay.');
  say(auto ? 'Máy này sẽ tự lấy bản sao lưu về mỗi ngày.' : 'CHÚ Ý: chưa đặt được lịch tự lấy sao lưu. Hãy bấm đúp "Lay sao luu ve may.bat" mỗi ngày.');
  if (!saved) say('CHÚ Ý: bản sao lưu đầu tiên chưa lấy được, bấm đúp "Lay sao luu ve may.bat" để thử lại.');
}
async function again() {
  say(`Web đang ở https://${conf.site}`);
  say('');
  say('  1. Cập nhật phần mềm mới lên web (dữ liệu giữ nguyên)');
  say('  2. Khôi phục dữ liệu từ một bản sao lưu');
  say('  3. Thoát');
  const v = await ask('Chọn', '3');
  if (v !== '1' && v !== '2') return;
  connect();
  say('');
  if (!pull() && !(await yes('Chưa lấy được bản sao lưu trước khi làm. Vẫn tiếp tục?'))) return;
  let data = '';
  if (v === '2') {
    say(`Các bản sao lưu nằm trong ${COPIES}`);
    const file = (await ask('Kéo thả file sao lưu .db vào đây rồi nhấn Enter')).replace(/^"(.*)"$/, '$1');
    if (!existsSync(file)) throw new Error('Không thấy file này.');
    const i = inspect(file);
    say(`Bản này có ${i.cust} khách, ${i.inv} hóa đơn. Mọi thứ ghi sau bản này sẽ không còn trên web.`);
    if ((await ask('Gõ KHOI PHUC để xác nhận')).toUpperCase() !== 'KHOI PHUC') throw new Error('Đã dừng, chưa thay đổi gì.');
    data = snapshot(file);
  }
  try {
    install(data);
  } finally {
    if (data) rmSync(data, { force: true });
  }
  say((await live()) ? `XONG. Mở lại https://${conf.site}` : `Đã cài xong nhưng chưa mở được https://${conf.site}. Kiểm tra mạng rồi thử lại.`);
}

try {
  for (const c of ['ssh', 'scp', 'tar'])
    if (run(c, c === 'tar' ? ['--version'] : ['-V'], { stdio: 'ignore' }).error)
      throw new Error(`Máy này thiếu lệnh ${c}. Vào Settings, tìm "Optional features", thêm "OpenSSH Client" rồi mở lại file này.`);
  console.log('');
  await (conf.done ? again() : first());
} catch (e) {
  say('');
  say(e.message);
  process.exitCode = 1;
}
console.log('');
