// Khởi động, đăng nhập, sự kiện chung và cập nhật định kỳ.
import { VERSION, d, f, num } from './rules.js';
import { S, U, api, calc, keepDraft, nd, readDraft, sync } from './store.js';
import { $, A, F, ROLE, esc, go, showRes, submitDlg, toast } from './ui.js';
import { clist } from './views/customers.js';
import { ilist, topsum } from './views/money.js';
import { bill, chg, sum, svcs } from './views/pos.js';
import './views/pos.js';
import './views/customers.js';
import './views/money.js';
import './views/booking.js';
import './views/staff.js';
import './views/stock.js';
import './views/shift.js';
import './views/stats.js';
import './views/settings.js';
import './views/log.js';
document.addEventListener('click', async e => {
  const l = e.target.closest('#nav a, #tabs a, #dlg nav a');
  if (l) {
    U.cust = null;
    if ($('dlg').open) $('dlg').close();
    if (l.hash === location.hash) go();
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  try {
    await A[b.dataset.act]({ ...b.dataset, el: b });
  } catch (er) {
    toast(er.message);
  }
  if (S.user) keepDraft();
});
document.addEventListener('input', e => {
  const t = e.target,
    k = t.id;
  if (t.matches('[data-money]')) {
    const n = num(t.value),
      end = t.selectionStart === t.value.length;
    const r = t.value.length - t.selectionStart;
    t.value = n ? f(n) : t.value.replace(/\D/g, '') ? '0' : '';
    const p = end ? t.value.length : Math.max(0, t.value.length - r);
    t.setSelectionRange(p, p);
  }
  if (t.dataset.q) showRes(t.dataset.q, t.value);
  else if (k === 'q-svc') svcs(t.value);
  else if (k === 'q-list') clist(t.value);
  else if (k === 'q-inv') ilist(t.value);
  else if (k === 'amt') {
    U.top.pay = num(t.value);
    topsum();
  } else if (t.dataset.price) {
    const l = S.draft.lines[t.dataset.price];
    l.p = num(t.value);
    $('lp' + t.dataset.price).textContent = d(l.p * l.q);
    sum();
    keepDraft();
  } else if (k === 'pts') {
    S.draft.pts = num(t.value);
    sum();
    keepDraft();
  } else if (k === 'cnote') {
    S.draft.cnote = t.value;
    keepDraft();
  } else if (k === 'tip') {
    S.draft.tip = num(t.value);
    sum();
    keepDraft();
  } else if (k === 'code') {
    U.code = t.value;
    $('perr').textContent = '';
  } else if (k === 'stm' || k === 'sqt') {
    S.draft.split[k.slice(1)] = num(t.value);
    $('perr').textContent = '';
    sum();
    keepDraft();
  } else if (k === 'given') {
    U.given = t.value;
    $('perr').textContent = '';
    chg();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.ls) {
    S.draft.lines[t.dataset.ls].sid = +t.value;
    if ($('perr')) $('perr').textContent = '';
  } else if (t.id === 'tv') S.draft.tv = +t.value;
  else if (t.id === 'tsid') S.draft.tsid = +t.value;
  else if (t.id === 'apd' && t.value) {
    U.apd = t.value;
    go();
  } else if (t.id === 'vou') {
    S.draft.vc = t.value;
    bill();
  } else if (t.id === 'useCard') {
    S.draft.card = t.checked;
    bill();
  } else if (t.id === 'useDep') {
    S.draft.dep = t.checked;
    bill();
  } else if (t.id === 'pts') {
    const k = calc(S.draft);
    if (num(t.value) > k.pu) toast(`Hóa đơn này dùng được tối đa ${f(k.max)} điểm.`);
    S.draft.pts = k.pu;
    t.value = k.pu || '';
  } else if (t.id === 'iday' && t.value) {
    U.day = t.value;
    $('q-inv').value = '';
    ilist('');
  } else return;
  keepDraft();
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const o = Object.fromEntries(new FormData(e.target)),
    t = e.target,
    page = F[t.id],
    b = t.querySelector('.pri'),
    box = page ? t.querySelector('.err') : $('ferr');
  if (b.disabled) return;
  b.disabled = true;
  let er;
  try {
    er = page ? await page(o) : await submitDlg(o);
  } catch (x) {
    er = x.message;
  }
  b.disabled = false;
  if (er) box.textContent = er;
  else if (!page && t.isConnected) $('dlg').close();
});
// Nhớ phần "Thêm" của hóa đơn đang mở hay đóng, vì hóa đơn được vẽ lại sau mỗi thao tác.
document.addEventListener(
  'toggle',
  e => {
    if (e.target.id === 'extra') U.extra = e.target.open;
  },
  true,
);
A.rows = () => {
  U.all = true;
  if ($('q-list')) clist($('q-list').value);
  else go();
};
addEventListener('hashchange', () => {
  if (!S.user) return;
  if ($('dlg').open) $('dlg').close();
  go();
});

/* Cập nhật thay đổi từ máy kia, không làm gián đoạn khi đang gõ hoặc đang mở hộp thoại */
let dirty = false;
function redraw() {
  const a = document.activeElement;
  if ($('dlg').open || U.view === 'cai-dat' || a?.matches('input,select,textarea')) {
    dirty = true;
    return;
  }
  dirty = false;
  const q = [...document.querySelectorAll('#main [id^=q-]')].map(x => [x.id, x.value]),
    y = scrollY;
  go();
  for (const [i, v] of q)
    if (v && $(i)) {
      $(i).value = v;
      $(i).dispatchEvent(new Event('input', { bubbles: true }));
    }
  scrollTo(0, y);
}
async function tick() {
  if (S.user && !document.hidden && !stopped)
    try {
      if ((await sync()) || dirty) redraw();
      $('net').hidden = true;
    } catch (e) {
      if (e.offline) $('net').hidden = false;
    }
  setTimeout(tick, 4000);
}

/* Đăng nhập */
let min = 8;
function gate(setup, local) {
  document.body.classList.add('out');
  $('gate').innerHTML =
    `<form id="${setup ? 'setup' : 'login'}"><div class="mark"></div><h1>${setup ? 'Tạo tài khoản chủ spa' : 'Đăng nhập'}</h1>${setup && !local ? '<p>Hãy tạo tài khoản đầu tiên trên chính máy đang chạy phần mềm.</p>' : `${setup ? '<label>Tên của bạn<input name="name" id="g-name" autocomplete="name"></label>' : ''}<label>Tên đăng nhập<input name="username" id="g-user" autocomplete="username" autocapitalize="none"></label><label>Mật khẩu${setup ? `, ít nhất ${min} ký tự` : ''}<input name="password" id="g-pass" type="password" autocomplete="${setup ? 'new-password' : 'current-password'}"></label>${setup ? '<label class="chk"><input type="checkbox" name="sample" id="g-sample">Nạp dữ liệu mẫu để dùng thử trước</label>' : ''}<p class="err" role="alert"></p><button class="pri">${setup ? 'Bắt đầu' : 'Đăng nhập'}</button>${setup ? '' : '<button type="button" class="lnk" data-act="forgot">Quên mật khẩu</button>'}`}</form>`;
  $('gate').querySelector('input')?.focus();
}
F.login = async o => {
  await api('/api/login', o);
  await enter();
};
F.setup = async o => {
  await api('/api/setup', { ...o, sample: !!o.sample });
  await enter();
};
A.forgot = () => {
  $('gate').innerHTML =
    `<form id="recover"><div class="mark"></div><h1>Lấy lại mật khẩu</h1><p>Dùng mã khôi phục chủ spa đã ghi lại. Lễ tân quên mật khẩu thì nhờ chủ spa đặt lại trong Giá và quy định.</p><label>Tên đăng nhập<input name="username" id="g-user" autocomplete="username" autocapitalize="none"></label><label>Mã khôi phục<input name="code" id="g-code" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"></label><label>Mật khẩu mới, ít nhất ${min} ký tự<input name="password" id="g-pass" type="password" autocomplete="new-password"></label><p class="err" role="alert"></p><button class="pri">Đổi mật khẩu</button><button type="button" class="lnk" data-act="tologin">Quay lại đăng nhập</button></form>`;
  $('g-user').focus();
};
A.tologin = () => gate(false, true);
F.recover = async o => {
  await api('/api/recover', o);
  await enter();
  toast('Đã đổi mật khẩu. Mã cũ hết hiệu lực, hãy tạo mã khôi phục mới.');
};
async function enter() {
  S.epoch = -1;
  S.rev = 0;
  await sync();
  S.draft = nd();
  readDraft();
  $('gate').innerHTML = '';
  document.body.classList.remove('out');
  $('me').innerHTML = `<b>${esc(S.user.name)}</b><small>${ROLE[S.user.role]}</small>`;
  go();
}
function leave(m) {
  S.user = null;
  if ($('dlg').open) $('dlg').close();
  $('main').innerHTML = '';
  gate(false, true);
  if (m) $('gate').querySelector('.err').textContent = m;
}
// Máy chủ và trang web khác phiên bản: dừng lại để không ghi sai số liệu.
let stopped = false;
function outdated(v) {
  if (stopped) return;
  stopped = true;
  if ($('dlg').open) $('dlg').close();
  document.body.classList.add('out');
  $('gate').innerHTML =
    `<div class="gap" style="max-width:420px"><div class="mark"></div><h1>Phần mềm vừa được cập nhật</h1>${v > VERSION ? '' : '<p>Đóng cửa sổ đen đang chạy phần mềm, bấm đúp lại file <b>Chay phan mem.bat</b> (hoặc <b>Chay cho nhieu may.bat</b>), rồi tải lại trang này.</p>'}<button class="pri" id="again">Tải lại trang</button></div>`;
  $('again').addEventListener('click', () => location.reload());
}
addEventListener('kon-cu', e => outdated(e.detail || 0));
addEventListener('kon-logout', () => leave('Phiên đăng nhập đã hết. Đăng nhập lại.'));
A.close = () => $('dlg').close();
A.logout = async () => {
  await api('/api/logout', {});
  leave();
};
try {
  const m = await api('/api/me');
  if (m.online) min = 10;
  if (m.v !== VERSION) outdated(m.v || 0);
  else if (m.user) await enter();
  else gate(m.setup, m.local);
} catch (e) {
  $('gate').textContent = e.message;
  document.body.classList.add('out');
}
tick();
