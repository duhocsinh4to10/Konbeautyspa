// Voucher, bảng giá, quy định, tài khoản, dữ liệu.
import { d, day, dk, dv, f, num, tm } from '../rules.js';
import { S, U, api, nd, owner, sync, uses } from '../store.js';
import { qrUrl } from '../slip.js';
import { $, A, F, ROLE, STAR, V, ask, dlg, done, esc, foot, go, head, tabs, toast, vTxt } from '../ui.js';
V['voucher'] = () => {
  $('main').innerHTML =
    head('Voucher', owner() ? '<button class="pri" data-act="vform">Tạo voucher</button>' : '') +
    `<table><thead><tr><th>Mã</th><th>Ưu đãi</th><th class="hide">Điều kiện</th><th class="n">Đã dùng</th><th></th></tr></thead><tbody>${
      S.vou
        .map((v, i) => {
          const e = !v.on ? 'Đang tắt' : v.exp && dk(Date.now()) > v.exp ? 'Hết hạn' : v.limit && uses(v.code) >= v.limit ? 'Hết lượt' : '';
          return `<tr class="${e ? 'off' : ''}"><td><b>${esc(v.code)}</b><br><span class="${e ? 's' : 's ok'}">${e || 'Đang dùng'}</span></td><td>${vTxt(v)}<br><small>${esc(v.name)}</small></td><td class="hide s">Từ ${d(v.min)}${v.once ? ', mỗi khách 1 lần' : ''}<br>${v.exp ? 'Hạn ' + dv(v.exp) : 'Không giới hạn ngày'}</td><td class="n">${uses(v.code)}${v.limit ? '/' + v.limit : ''}</td><td class="n">${owner() ? `<button data-act="vform" data-i="${i}">Sửa</button>` : ''}</td></tr>`;
        })
        .join('') || '<tr><td colspan="5">Chưa có voucher nào.</td></tr>'
    }</tbody></table>`;
};
export function vForm(i) {
  const v = i == null ? null : S.vou[i],
    used = v && uses(v.code),
    x = v || { code: '', name: '', t: '%', v: '', max: 0, min: 0, exp: '', limit: 0, once: false, on: true };
  dlg(
    `<form><h2 style="margin:0">${v ? 'Sửa voucher' : 'Voucher mới'}</h2><div class="f2"><label>Mã<input name="code" id="v-code" value="${esc(x.code)}" ${used ? 'readonly' : ''} placeholder="VD: TET2027"></label><label>Tên chương trình<input name="name" id="v-name" value="${esc(x.name)}"></label><label>Kiểu giảm<select name="t" id="v-t"><option value="%">Phần trăm</option><option value="đ" ${x.t === 'đ' ? 'selected' : ''}>Số tiền</option></select></label><label>Mức giảm<input name="v" id="v-v" data-money inputmode="numeric" value="${x.v ? f(x.v) : ''}"></label><label>Giảm tối đa (đ)<input name="max" id="v-max" data-money inputmode="numeric" value="${x.max ? f(x.max) : ''}" placeholder="Không giới hạn"></label><label>Hóa đơn từ (đ)<input name="min" id="v-min" data-money inputmode="numeric" value="${x.min ? f(x.min) : ''}" placeholder="0"></label><label>Hạn dùng<input type="date" name="exp" id="v-exp" value="${x.exp}"></label><label>Tổng số lượt<input name="limit" id="v-lim" data-money inputmode="numeric" value="${x.limit || ''}" placeholder="Không giới hạn"></label></div><label class="chk"><input type="checkbox" name="once" id="v-once" ${x.once ? 'checked' : ''}>Mỗi khách chỉ dùng 1 lần</label><label class="chk"><input type="checkbox" name="on" id="v-on" ${x.on ? 'checked' : ''}>Đang áp dụng</label>${used ? `<small>Mã đã dùng ${used} lần nên không đổi tên mã được.</small>` : ''}${foot('Lưu voucher')}</form>`,
    async o => {
      await done(
        'saveVoucher',
        {
          id: v?.id,
          code: o.code,
          name: o.name,
          t: o.t,
          v: num(o.v),
          max: num(o.max),
          min: num(o.min),
          exp: o.exp,
          limit: num(o.limit),
          once: !!o.once,
          on: !!o.on,
        },
        'Đã lưu voucher',
      );
    },
  );
}
// Mã QR chủ spa tải lên, hiện trên phiếu thu, màn hình cho khách và ảnh gửi Zalo.
let qrImg = '';
const qrForm = q => {
  qrImg = '';
  return `<form id="qr" class="card gap form"><h2>Mã QR trên hóa đơn</h2><div class="qrset"><div id="qr-v">${q ? `<img class="qr" src="${esc(qrUrl(q))}" alt="Mã QR đang dùng">` : '<span class="s">Chưa có mã QR</span>'}</div><div class="gap"><label>Ảnh mã QR (PNG, JPG)<input type="file" id="qr-f" accept="image/*"></label><label>Hiện trên<select name="all" id="qr-a"><option value="1">Mọi hóa đơn</option><option value="" ${q && !q.all ? 'selected' : ''}>Chỉ hóa đơn đang chờ chuyển khoản</option></select></label><label>Dòng chữ trên mã QR (không bắt buộc)<input name="cap" id="qr-c" maxlength="100" value="${esc(q?.cap)}" placeholder="Quét mã để chuyển khoản"></label></div></div><p class="err" role="alert"></p><div class="row acts">${q ? '<button type="button" data-act="qroff">Bỏ mã QR</button>' : ''}<button class="pri">Lưu mã QR</button></div></form>`;
};
// Thu nhỏ ảnh chụp lớn, đổi về PNG nền trắng để máy nào cũng đọc được.
async function readImage(file) {
  const el = await createImageBitmap(file).catch(() => {
    throw new Error('Không đọc được ảnh này. Chọn ảnh PNG hoặc JPG.');
  });
  const k = Math.min(1, 1200 / Math.max(el.width, el.height)),
    c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = Math.round(el.width * k);
  c.height = Math.round(el.height * k);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(el, 0, 0, c.width, c.height);
  const png = c.toDataURL('image/png');
  return png.length < 1.6e6 ? png : c.toDataURL('image/jpeg', 0.92);
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'qr-f') return;
  const err = $('qr').querySelector('.err'),
    file = e.target.files[0];
  err.textContent = '';
  qrImg = '';
  if (!file) return;
  try {
    const img = await readImage(file);
    if (!$('qr-v')) return;
    qrImg = img;
    $('qr-v').innerHTML = `<img class="qr" src="${img}" alt="Mã QR vừa chọn">`;
  } catch (x) {
    e.target.value = '';
    err.textContent = x.message;
  }
});
F.qr = async o => {
  if (!qrImg && !S.cfg.qr) return 'Chọn ảnh mã QR.';
  await done('saveQr', { img: qrImg || undefined, cap: o.cap, all: !!o.all }, 'Đã lưu mã QR');
};
V['cai-dat'] = () => {
  const g = S.cfg;
  $('main').innerHTML =
    head('Giá và quy định') +
    tabs('cai', [
      [
        'gia',
        'Bảng giá',
        `<div class="row sp"><h2>Dịch vụ</h2><button data-act="sform">Thêm dịch vụ</button></div><table><thead><tr><th>Dịch vụ</th><th class="hide">Nhóm</th><th class="n">Giá</th><th></th></tr></thead><tbody>${S.svcs.map((s, i) => `<tr class="${s.on ? '' : 'off'}"><td>${esc(s.n)}${s.star ? STAR : ''}<br><small>${s.min} phút${s.on ? '' : ', đang ẩn'}</small></td><td class="hide s">${esc(s.g)}</td><td class="n">${s.pmax ? f(s.p) + ' đến<br> ' : ''}${d(s.pmax || s.p)}</td><td class="n"><button data-act="sform" data-i="${i}">Sửa</button></td></tr>`).join('')}</tbody></table><div class="row sp sec"><h2>Gói liệu trình</h2><button data-act="gform">Thêm gói</button></div>${S.pkgs.length ? `<table><tbody>${S.pkgs.map((g, i) => `<tr class="${g.on ? '' : 'off'}"><td>${esc(g.n)}<br><small>${g.total} buổi${g.days ? `, dùng trong ${g.days} ngày` : ''}${g.on ? '' : ', đang ẩn'}</small></td><td class="n">${d(g.p)}</td><td class="n"><button data-act="gform" data-i="${i}">Sửa</button></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Chưa có gói nào.</p>'}`,
      ],
      [
        'diem',
        'Điểm, nạp thẻ, hạng',
        `<form id="cfg" class="card gap form"><h2>Tích điểm</h2><div class="f2"><label>Mỗi bao nhiêu tiền được 1 điểm (0 là chưa tích điểm)<input name="earn" id="c-earn" data-money inputmode="numeric" value="${g.earnPer ? f(g.earnPer) : 0}"></label><label>1 điểm trừ được bao nhiêu tiền<input name="val" id="c-val" data-money inputmode="numeric" value="${f(g.ptVal)}"></label></div><h2>Mức nạp thẻ và quà tặng</h2>${g.tiers.map((t, i) => `<div class="f2"><label>Nạp từ<input name="a${i}" id="c-a${i}" data-money inputmode="numeric" value="${f(t[0])}"></label><label>Tặng thêm (%)<input name="b${i}" id="c-b${i}" inputmode="numeric" value="${t[1]}"></label></div>`).join('')}<h2>Hạng thành viên</h2><small>Tính theo tiền đã chi trong 12 tháng gần nhất, giảm giá cho dịch vụ lẻ.</small>${g.ranks.map((t, i) => `<div class="f2 f3"><label>Hạng<input name="r${i}" id="c-r${i}" value="${esc(t[0])}"></label><label>Chi từ<input name="s${i}" id="c-s${i}" data-money inputmode="numeric" value="${f(t[1])}" ${i ? '' : 'readonly'}></label><label>Giảm %<input name="o${i}" id="c-o${i}" inputmode="numeric" value="${t[2]}"></label></div>`).join('')}<p class="err" role="alert"></p><div class="row acts"><button class="pri">Lưu quy định</button></div></form>`,
      ],
      [
        'spa',
        'Thông tin spa',
        `<form id="shop" class="card gap form"><h2>In trên phiếu thu</h2><label>Địa chỉ spa<input name="addr" id="sp-a" value="${esc(g.shop?.addr)}"></label><label>Điện thoại, Zalo<input name="phone" id="sp-p" value="${esc(g.shop?.phone)}"></label><label>Lời cảm ơn<input name="thanks" id="sp-t" value="${esc(g.shop?.thanks ?? 'Cảm ơn quý khách, hẹn gặp lại!')}"></label><p class="err" role="alert"></p><div class="row acts"><button class="pri">Lưu thông tin</button></div></form>${qrForm(g.qr)}<form id="gio" class="card gap form"><h2>Giờ mở cửa và phòng</h2><div class="f2"><label>Giờ mở cửa<input name="open" id="c-open" inputmode="numeric" value="${g.open}"></label><label>Giờ đóng cửa<input name="close" id="c-close" inputmode="numeric" value="${g.close}"></label></div><label>Phòng, ghế (cách nhau bằng dấu phẩy)<input name="rooms" id="c-rooms" value="${esc(S.rooms.join(', '))}"></label><p class="err" role="alert"></p><div class="row acts"><button class="pri">Lưu giờ và phòng</button></div></form>`,
      ],
      ['tk', 'Tài khoản', '<div class="gap form" id="users"></div>'],
      [
        'luu',
        'Sao lưu' + (!S.sample && S.bk && (S.bk.err || (!S.bk.dir && !S.bk.online) || !S.bk.code) ? ' <i>!</i>' : ''),
        '<div class="card gap form" id="safe"></div><div class="card gap form"><h2>Xóa hoặc nạp lại dữ liệu</h2><p class="s">Trước khi xóa, dữ liệu cũ được sao lưu trong thư mục backend/data/sao-luu.</p><div class="row"><button data-act="reset" data-v="0">Xóa hết để bắt đầu thật</button><button data-act="reset" data-v="1">Nạp dữ liệu mẫu</button></div></div>',
      ],
    ]);
  users();
  safe();
};
export function sForm(i) {
  const s = i == null ? null : S.svcs[i];
  dlg(
    `<form><h2 style="margin:0">${s ? 'Sửa dịch vụ' : 'Dịch vụ mới'}</h2><label>Tên dịch vụ<input name="n" id="s-n" value="${esc(s?.n)}"></label><label>Nhóm<input name="g" id="s-g" list="gl" value="${esc(s?.g)}"></label><datalist id="gl">${[...new Set(S.svcs.map(s => s.g))].map(g => `<option value="${esc(g)}">`).join('')}</datalist><label>Mô tả<input name="ds" id="s-d" value="${esc(s?.ds)}"></label><div class="f2"><label>Giá (đ)<input name="p" id="s-p" data-money inputmode="numeric" value="${s ? f(s.p) : ''}"></label><label>Giá cao nhất, nếu là khoảng giá<input name="pmax" id="s-x" data-money inputmode="numeric" value="${s?.pmax ? f(s.pmax) : ''}"></label><label>Số phút<input name="min" id="s-m" inputmode="numeric" value="${s ? s.min : 60}"></label></div><label class="chk"><input type="checkbox" name="star" id="s-st" ${s?.star ? 'checked' : ''}>Dịch vụ nổi bật</label><label class="chk"><input type="checkbox" name="on" id="s-on" ${!s || s.on ? 'checked' : ''}>Hiện ở màn hình thu ngân</label>${foot('Lưu dịch vụ')}</form>`,
    async o => {
      await done(
        'saveService',
        { id: s?.id, n: o.n, g: o.g, ds: o.ds, p: num(o.p), pmax: num(o.pmax), min: num(o.min), star: !!o.star, on: !!o.on },
        'Đã lưu dịch vụ',
      );
    },
  );
}
export function gForm(i) {
  const g = i == null ? null : S.pkgs[i];
  dlg(
    `<form><h2 style="margin:0">${g ? 'Sửa gói liệu trình' : 'Gói liệu trình mới'}</h2><label>Tên gói<input name="n" id="g-n" value="${esc(g?.n)}"></label><label>Dịch vụ mỗi buổi<select name="svc" id="g-s">${S.svcs.map(s => `<option value="${s.id}" ${s.id === g?.svc ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label><div class="f2"><label>Số buổi<input name="total" id="g-t" inputmode="numeric" value="${g?.total || 10}"></label><label>Giá cả gói<input name="p" id="g-p" data-money inputmode="numeric" value="${g ? f(g.p) : ''}"></label></div><label>Dùng trong bao nhiêu ngày (0 là không hạn)<input name="days" id="g-d" inputmode="numeric" value="${g?.days ?? 365}"></label><label class="chk"><input type="checkbox" name="on" id="g-on" ${!g || g.on ? 'checked' : ''}>Đang bán</label>${g ? '<small>Gói khách đã mua trước đó không thay đổi.</small>' : ''}${foot('Lưu gói')}</form>`,
    async o => {
      await done(
        'savePackage',
        { id: g?.id, n: o.n, svc: +o.svc, total: num(o.total), p: num(o.p), days: num(o.days), on: !!o.on },
        'Đã lưu gói',
      );
    },
  );
}
F.shop = async o => {
  await done('saveShop', { addr: o.addr, phone: o.phone, thanks: o.thanks }, 'Đã lưu thông tin trên phiếu');
};
// Hai biểu mẫu cùng lưu vào một bản quy định: phần không có trong biểu mẫu thì giữ nguyên.
const saveCfg = (x, msg) => {
  const { earnPer, ptVal, tiers, ranks, open, close } = S.cfg;
  return done('saveConfig', { earnPer, ptVal, tiers, ranks, open, close, rooms: S.rooms, ...x }, msg);
};
F.cfg = async o => {
  const n = k => num(o[k]);
  await saveCfg(
    {
      earnPer: n('earn'),
      ptVal: n('val'),
      tiers: S.cfg.tiers.map((_, i) => [n('a' + i), n('b' + i)]),
      ranks: S.cfg.ranks.map((_, i) => [o['r' + i], n('s' + i), n('o' + i)]),
    },
    'Đã lưu quy định',
  );
};
F.gio = async o => {
  await saveCfg({ open: num(o.open), close: num(o.close), rooms: o.rooms.split(',').filter(x => x.trim()) }, 'Đã lưu giờ và phòng');
};
// Sao lưu ra nơi khác và mã khôi phục mật khẩu của chủ spa.
export async function safe(b) {
  b ??= await api('/api/backup');
  if (!$('safe')) return;
  const st = !b.dir
    ? '<div class="warn"><span>Dữ liệu chỉ nằm trên máy này. Hỏng máy là mất hết. Hãy chọn USB hoặc thư mục Google Drive.</span></div>'
    : b.err
      ? `<div class="warn"><span><b>Lần sao lưu gần nhất chưa được</b><br><small>${esc(b.err)}</small></span></div>`
      : `<p class="s">Bản mới nhất: ${tm(b.at)} ngày ${day(b.at)}. Tự chép lại mỗi giờ khi phần mềm đang chạy, giữ 30 ngày.${b.same ? ' Thư mục này nằm cùng ổ đĩa với phần mềm, chỉ an toàn nếu được đồng bộ lên mạng như OneDrive, Google Drive.' : ''}</p>`;
  const web = `<h2>Sao lưu về máy ở spa</h2>${
    b.err
      ? `<div class="warn"><span><b>${b.at ? `Máy ở spa chưa lấy bản sao lưu từ ${tm(b.at)} ngày ${day(b.at)}` : 'Máy ở spa chưa lấy bản sao lưu nào'}</b><br><small>Mở máy ở spa, bấm đúp file "Lay sao luu ve may.bat". Hoặc bấm nút bên dưới để tải về ngay.</small></span></div>`
      : `<p class="s">Máy ở spa lấy bản mới nhất lúc ${tm(b.at)} ngày ${day(b.at)}. Máy tự lấy mỗi ngày khi đang bật, giữ 60 bản.</p>`
  }<div class="row"><a class="btn" href="/api/backup/file" download>Tải bản sao lưu</a></div>`;
  $('safe').innerHTML =
    `${b.online ? web : `<h2>Sao lưu ra ngoài máy</h2>${st}<form id="bk" class="gap"><label>Thư mục trên USB hoặc Google Drive<input name="dir" id="bk-d" value="${esc(b.dir)}" placeholder="Ví dụ: E:\\Kon Beauty sao luu"></label>${b.places.length ? `<div class="pills">${b.places.map(p => `<button type="button" data-act="bkpick" data-v="${esc(p.path)}">${esc(p.name)}</button>`).join('')}</div>` : ''}<p class="err" role="alert"></p><div class="row"><button class="pri">Lưu nơi sao lưu</button>${b.dir ? '<button type="button" data-act="bknow">Sao lưu ngay</button>' : ''}<a class="btn" href="/api/backup/file" download>Tải bản sao lưu</a></div></form>`}<small>Bản sao lưu có tên, số điện thoại và số dư của khách, hãy cất cẩn thận.</small><h2>Mã khôi phục mật khẩu của bạn</h2><p class="s">${b.code ? 'Đã có mã. Tạo mã mới thì mã cũ hết hiệu lực.' : 'Chưa có mã. Nếu quên mật khẩu chủ spa thì sẽ không vào được phần mềm.'}</p><div class="row"><button ${b.code ? '' : 'class="pri"'} data-act="mkcode">${b.code ? 'Tạo mã mới' : 'Tạo mã khôi phục'}</button></div>`;
}
F.bk = async o => {
  const b = await api('/api/backup', { dir: o.dir });
  await sync();
  await safe(b);
  toast(!b.dir ? 'Đã tắt sao lưu ra ngoài' : b.err ? 'Chưa sao lưu được' : 'Đã sao lưu');
};
function codeForm() {
  dlg(
    `<form><h2 style="margin:0">Tạo mã khôi phục</h2><p>Mã chỉ hiện một lần. Hãy ghi ra giấy và cất ở nhà, không để cạnh máy của spa.</p><label>Mật khẩu hiện tại của bạn<input name="password" id="rc-p" type="password" autocomplete="current-password"></label>${foot('Tạo mã')}</form>`,
    async o => {
      const { code } = await api('/api/code', { password: o.password });
      await sync();
      setTimeout(() => {
        safe();
        dlg(
          `<div class="gap"><h2 style="margin:0">Mã khôi phục của bạn</h2><p class="code">${code}</p><p>Ghi lại ngay, đóng cửa sổ này là không xem lại được. Khi quên mật khẩu: ở trang đăng nhập bấm "Quên mật khẩu".</p><div class="row"><button class="pri" data-act="close">Tôi đã ghi lại</button></div></div>`,
        );
      }, 0);
    },
  );
}
let list = [];
export async function users() {
  list = await api('/api/users');
  if (!$('users')) return;
  $('users').innerHTML =
    `<div class="row sp"><h2 style="margin:0">Tài khoản đăng nhập</h2><button data-act="uform">Thêm tài khoản</button></div><table><tbody>${list.map((u, i) => `<tr class="${u.on ? '' : 'off'}"><td>${esc(u.name)}<br><small>${esc(u.username)}, ${ROLE[u.role].toLowerCase()}${u.on ? '' : ', đã khóa'}</small>${u.weak ? '<br><span class="s">Mật khẩu ngắn, nên đổi sang loại từ 10 ký tự</span>' : ''}</td><td class="n"><button data-act="uform" data-i="${i}">Sửa</button></td></tr>`).join('')}</tbody></table>`;
}
export function uForm(i) {
  const u = i == null ? null : list[i];
  dlg(
    `<form><h2 style="margin:0">${u ? 'Sửa tài khoản' : 'Tài khoản mới'}</h2><label>Tên người dùng<input name="name" id="u-n" value="${esc(u?.name)}"></label><label>Tên đăng nhập<input name="username" id="u-u" autocomplete="off" value="${esc(u?.username)}"></label><label>Vai trò<select name="role" id="u-r"><option value="le">Lễ tân</option><option value="chu" ${u?.role === 'chu' ? 'selected' : ''}>Chủ spa</option></select></label><label>${u ? 'Mật khẩu mới (bỏ trống nếu giữ nguyên)' : `Mật khẩu, ít nhất ${S.bk?.online ? 10 : 8} ký tự`}<input name="password" id="u-p" type="password" autocomplete="new-password"></label><label class="chk"><input type="checkbox" name="on" id="u-o" ${!u || u.on ? 'checked' : ''}>Được đăng nhập</label>${foot('Lưu tài khoản')}</form>`,
    async o => {
      await api('/api/users', { id: u?.id, ...o, on: !!o.on });
      toast('Đã lưu tài khoản');
      await sync();
      go();
    },
  );
}
export function resetForm(sample) {
  dlg(
    `<form><h2 style="margin:0">${sample ? 'Nạp dữ liệu mẫu?' : 'Xóa hết để bắt đầu thật?'}</h2><p>Toàn bộ khách, hóa đơn, số dư thẻ, lịch hẹn, gói, kho, voucher và nhân viên hiện có sẽ bị xóa${sample ? ' và thay bằng dữ liệu mẫu' : '. Bảng giá trở về theo menu của spa'}. Tài khoản đăng nhập được giữ. Một bản sao lưu được tạo trước khi xóa.</p><label>Gõ XOA để xác nhận<input name="confirm" id="rs-c" autocomplete="off"></label>${foot('Xóa dữ liệu')}</form>`,
    async o => {
      await api('/api/reset', { confirm: o.confirm.trim().toUpperCase(), sample });
      await sync();
      S.draft = nd();
      U.cust = null;
      U.top.cid = null;
      toast('Đã xong');
      go();
    },
  );
}
Object.assign(A, {
  bkpick: e => {
    $('bk-d').value = e.v;
  },
  async bknow() {
    const b = await api('/api/backup', { now: true });
    await safe(b);
    toast(b.err ? 'Chưa sao lưu được' : 'Đã sao lưu');
  },
  qroff: () =>
    ask('Bỏ mã QR?', 'Hóa đơn sẽ không còn hiện mã QR. Muốn dùng lại thì tải ảnh lên lần nữa.', 'Bỏ mã QR', async () => {
      await done('saveQr', { off: true }, 'Đã bỏ mã QR');
    }),
  mkcode: () => codeForm(),
  vform: e => vForm(e.i),
  sform: e => sForm(e.i),
  gform: e => gForm(e.i),
  uform: e => uForm(e.i),
  reset: e => resetForm(e.v === '1'),
});
