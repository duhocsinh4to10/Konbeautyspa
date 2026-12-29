// Màn hình cho khách: một cửa sổ riêng chỉ có hình phiếu thu, kéo sang màn hình thứ hai.
import { no } from './rules.js';
import { due, qrOn } from './store.js';
import { qrUrl, slip } from './slip.js';

const W = 640,
  PAD = 40,
  SCALE = 2,
  INK = '#474747',
  MUT = '#6b625d';
const font = (size, weight = 400) => `${weight} ${size}px 'Noto Sans', sans-serif`;

// Ngắt dòng theo từ để tên dịch vụ dài không đè lên số tiền.
function wrap(g, s, max) {
  const lines = [''];
  for (const word of String(s).split(/\s+/)) {
    const last = lines.at(-1),
      next = last ? last + ' ' + word : word;
    if (last && g.measureText(next).width > max) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

const load = async src => {
  const el = new Image();
  el.src = src;
  await el.decode();
  return el;
};
async function draw(i) {
  const list = slip(i),
    words = list.map(x => `${x.t ?? ''} ${x.b ?? ''} ${(x.sub || []).join(' ')}`).join(' ');
  await Promise.all([400, 700].map(w => document.fonts.load(font(22, w), words)));
  const logo = await load('/img/logo.png'),
    code = list.find(x => x.qr),
    // Không tải được ảnh QR thì vẫn vẽ phần còn lại của phiếu.
    qr = code && (await load(code.qr).catch(() => null));

  const canvas = document.createElement('canvas'),
    g = canvas.getContext('2d'),
    inner = W - 2 * PAD,
    logoW = 360,
    logoH = (logoW * logo.naturalHeight) / logo.naturalWidth;
  const rows = list.map(x => {
    if (x.rule) return { ...x, h: 26 };
    if (x.qr) {
      const k = qr ? Math.min(420 / qr.naturalWidth, 560 / qr.naturalHeight) : 0;
      return { ...x, w: k * (qr?.naturalWidth || 0), ih: k * (qr?.naturalHeight || 0), h: qr ? k * qr.naturalHeight + 16 : 0 };
    }
    const size = x.big ? 28 : x.small ? 18 : 21,
      weight = x.big || x.bold ? 700 : 400;
    g.font = font(size, weight);
    const lines = wrap(g, x.t, x.b ? inner - g.measureText(x.b).width - 24 : inner),
      lh = Math.round(size * 1.5);
    g.font = font(18);
    const sub = (x.sub || []).flatMap(s => wrap(g, s, inner - 20));
    return { ...x, size, weight, lines, lh, sub, h: lines.length * lh + sub.length * 26 + (sub.length ? 6 : 0) };
  });
  const H = Math.ceil(PAD * 2 + logoH + 28 + rows.reduce((a, r) => a + r.h, 0));
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  g.scale(SCALE, SCALE);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.drawImage(logo, (W - logoW) / 2, PAD, logoW, logoH);

  let y = PAD + logoH + 28;
  g.textBaseline = 'middle';
  for (const r of rows) {
    if (r.rule) {
      g.fillStyle = '#ddd';
      g.fillRect(PAD, y + r.h / 2, inner, 1);
    } else if (r.qr) {
      if (qr) g.drawImage(qr, (W - r.w) / 2, y + 8, r.w, r.ih);
    } else {
      g.font = font(r.size, r.weight);
      g.fillStyle = r.bad ? '#8a2f1d' : r.small ? MUT : INK;
      g.textAlign = r.center ? 'center' : 'left';
      r.lines.forEach((s, n) => g.fillText(s, r.center ? W / 2 : PAD, y + n * r.lh + r.lh / 2));
      if (r.b) {
        g.textAlign = 'right';
        g.fillText(r.b, W - PAD, y + r.lh / 2);
      }
      g.font = font(18);
      g.fillStyle = MUT;
      g.textAlign = 'left';
      r.sub.forEach((s, n) => g.fillText(s, PAD, y + r.lines.length * r.lh + n * 26 + 13));
    }
    y += r.h;
  }
  return canvas;
}

// Vị trí màn hình thứ hai. Chrome và Edge hỏi quyền một lần; trình duyệt khác thì tự kéo cửa sổ sang.
async function secondScreen() {
  if (!screen.isExtended || !window.getScreenDetails) return null;
  try {
    const all = await getScreenDetails();
    return all.screens.find(x => x !== all.currentScreen) || null;
  } catch {
    return null;
  }
}

let win, shown;
// Phiếu đang chiếu tự đổi khi vừa nhận tiền.
export const refreshCustomer = i => win && !win.closed && shown === i.id && showToCustomer(i);
export async function showToCustomer(i) {
  if (!win || win.closed) {
    const x = await secondScreen(),
      at = x ? `left=${x.availLeft},top=${x.availTop},width=${x.availWidth},height=${x.availHeight}` : 'width=600,height=800';
    win = window.open('', 'kon-khach', 'popup,' + at);
    if (!win) throw new Error('Trình duyệt chặn cửa sổ mới. Cho phép cửa sổ bật lên rồi bấm lại.');
  }
  const img = (await draw(i)).toDataURL('image/png'),
    doc = win.document,
    el = doc.createElement('img');
  shown = i.id;
  doc.title = 'Kon Beauty Skincare';
  el.src = img;
  el.alt = 'Phiếu thu ' + no(i);
  el.style.cssText = 'max-width:100vw;max-height:100vh;min-width:0';
  doc.body.style.cssText = 'margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff';
  // Khách đang phải chuyển khoản và màn hình nằm ngang: đặt mã QR thật to bên cạnh phiếu cho dễ quét.
  const q = due(i) > 0 && qrOn(i),
    big = q && doc.createElement('img'),
    css = doc.createElement('style');
  css.textContent = '.big{display:none}@media (orientation:landscape){.big{display:block}.big~*,img:has(+.big){max-width:48vw!important}}';
  if (big) {
    big.className = 'big';
    big.src = new URL(qrUrl(q), location.href).href;
    big.alt = 'Mã QR của spa';
    big.style.cssText = 'width:44vw;height:86vh;object-fit:contain;margin-left:3vw';
  }
  doc.body.replaceChildren(css, el, ...(big ? [big] : []));
  // Bấm vào phiếu để phóng toàn màn hình, bấm lần nữa hoặc Esc để thoát.
  el.onclick = () => (doc.fullscreenElement ? doc.exitFullscreen() : doc.documentElement.requestFullscreen());
}

// Chép hình phiếu để dán vào Zalo. Phải gọi ngay trong cú bấm, nên đưa Promise cho bộ nhớ tạm.
// Máy khác vào bằng địa chỉ mạng nội bộ (http) không được phép chép, khi đó trả về ảnh để chép tay.
export async function copyImage(i) {
  const canvas = draw(i);
  try {
    const png = canvas.then(c => new Promise(r => c.toBlob(r, 'image/png')));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return '';
  } catch {
    return (await canvas).toDataURL('image/png');
  }
}
