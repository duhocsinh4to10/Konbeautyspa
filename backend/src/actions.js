// Mọi thao tác thay đổi dữ liệu. Máy chủ tự tính lại tiền, điểm, buổi và tồn kho, không tin số từ trình duyệt.
import { createRules, f, tm, day, dk, p2, no } from './rules.js';
import { Bad, need, int, text, note, date, method } from './check.js';
import { fillEmpty, fillSample } from './seed.js';
import { createHash } from 'node:crypto';
import { matches, secret } from './auth.js';

export const nextId = l => (l.length ? l[l.length - 1].id : 0) + 1;

// Tạo hóa đơn từ các dòng đã được kiểm tra; dùng chung cho thu ngân và dữ liệu mẫu.
export function addInvoice(S, R, x, at, u, key = null) {
  const k = R.calc(x, at),
    list = (x.pays || (k.due ? [{ m: x.m, a: k.due }] : [])).map(p => ({ m: p.m, a: p.a, at, w: x.hold && p.m === 'ck' ? 1 : 0 })),
    work = l => l.k === 'sv' || l.k === 'gd';
  const i = {
    id: nextId(S.inv),
    ts: at,
    cid: x.cid || null,
    lines: x.lines.map(l => ({
      n: l.n,
      p: l.p,
      q: l.q,
      k: l.k,
      ...(work(l) ? { sid: l.sid, c: R.St(l.sid)?.pct ?? 0 } : {}),
      ...(x.tv ? { tv: x.tv } : {}),
      ...(l.k === 'gd' ? { cp: l.cp, val: l.val } : {}),
      ...(l.k === 'mp' ? { pid: l.pid } : {}),
    })),
    sub: k.sub,
    rk: k.rd ? k.rk[0] : '',
    rd: k.rd,
    vc: k.vd ? x.vc : '',
    vd: k.vd,
    pu: k.pu,
    pd: k.pd,
    total: k.total,
    card: k.card,
    dep: k.dep,
    kid: (k.card && x.kid) || null,
    cnote: k.card ? x.cnote || '' : '',
    rest: k.rest,
    tip: k.tip,
    tsid: k.tip ? x.tsid || x.lines.find(work)?.sid || null : null,
    m: list.length > 1 ? 'nhieu' : list[0]?.m || '',
    wait: list.some(p => p.w),
    paid: null,
    pays: list,
    earn: k.earn,
    void: 0,
    given: x.given || 0,
    key,
    u,
  };
  S.inv.push(i);
  for (const l of x.lines)
    if (l.k === 'gb') {
      const g = S.pkgs.find(g => g.id === l.id);
      for (let n = 0; n < l.q; n++) {
        const e = new Date(at);
        e.setDate(e.getDate() + g.days);
        S.cp.push({
          id: nextId(S.cp),
          ts: at,
          cid: x.cid,
          n: g.n,
          svc: g.svc,
          total: g.total,
          val: Math.round(g.p / g.total),
          inv: i.id,
          exp: g.days ? dk(e) : '',
          end: null,
        });
      }
    }
  return i;
}

export function createActions(store) {
  const { S } = store,
    R = createRules(S);
  const by = (l, id, message) => {
    const x = l.find(x => x.id === id);
    need(x, message);
    return x;
  };
  const cust = id => by(S.cust, id, 'Chọn khách hàng.');
  const KIND = { inv: 'inv', top: 'top', dep: 'deps' },
    kindOf = k => {
      need(Object.hasOwn(KIND, k), 'Mục không hợp lệ.');
      return S[KIND[k]];
    };
  const requestName = q =>
    q.k === 'inv' ? no({ id: q.ref }) : `${q.k === 'top' ? 'lần nạp' : 'tiền cọc'} ${f(kindOf(q.k).find(t => t.id === q.ref).pay)} đ`;
  // Trừ thẻ Kon phải có mã PIN của thẻ, hoặc 4 số cuối điện thoại chủ thẻ nếu thẻ chưa đặt PIN. Sai 5 lần thì khóa 15 phút.
  const wrong = new Map();
  function checkCard(id, code, what = 'thẻ Kon') {
    const k = cust(id),
      now = Date.now(),
      t = (wrong.get(id) || []).filter(x => x > now - 15 * 6e4),
      v = String(code ?? '').trim();
    need(t.length < 5, 'Nhập sai mã thẻ quá nhiều lần. Thử lại sau 15 phút.');
    need(v, k.pin ? `Nhập mã PIN của ${what}.` : 'Nhập 4 số cuối điện thoại của chủ thẻ.');
    if (k.pin ? /^\d{4,6}$/.test(v) && matches(v, k.pin) : v === k.phone.slice(-4)) return wrong.delete(id);
    wrong.set(id, [...t, now]);
    throw new Bad(k.pin ? 'Mã PIN của thẻ chưa đúng.' : '4 số cuối điện thoại của chủ thẻ chưa đúng.');
  }
  const cashNow = () => R.expCash(S.shift, R.shiftSum(S.shift.from, Infinity));
  const record = (k, ref) => {
    const x = by(kindOf(k), ref, 'Không tìm thấy mục cần hủy.');
    need(!x.void, 'Mục này đã hủy rồi.');
    return x;
  };
  function doVoid(k, ref, c) {
    const x = record(k, ref);
    need(k !== 'inv' || !S.cp.some(p => p.inv === ref && R.used(p)), 'Khách đã dùng buổi trong gói mua ở hóa đơn này nên chưa hủy được.');
    need(k !== 'inv' || !S.cp.some(p => p.inv === ref && p.end), 'Gói mua ở hóa đơn này đã hoàn tiền nên không hủy được nữa.');
    x.void = c.now;
    if (x.cid) {
      need(R.pts(x.cid) >= 0, 'Khách đã dùng số điểm của hóa đơn này nên chưa hủy được.');
      need(k !== 'dep' || R.depBal(x.cid) >= 0, 'Khách đã dùng tiền cọc này nên chưa hủy được.');
      need(R.bal(x.cid) >= 0, 'Khách đã tiêu số tiền này nên chưa hủy được.');
    }
    for (const q of S.req)
      if (q.st === 'cho' && q.k === k && q.ref === ref) {
        q.st = 'duyet';
        q.by = c.user.name;
      }
    c.log('Hủy ' + requestName({ k, ref }));
  }
  const saveRow = (l, id, z) => {
    if (id) {
      Object.assign(by(l, id, 'Không tìm thấy mục cần sửa.'), z);
      return id;
    }
    const n = nextId(l);
    l.push({ id: n, ...z });
    return n;
  };

  const owner = {
    void(o, c) {
      doVoid(o.k, o.ref, c);
    },
    decide(o, c) {
      const q = by(S.req, o.id, 'Không tìm thấy yêu cầu.');
      need(q.st === 'cho', 'Yêu cầu này đã được xử lý.');
      if (o.yes === true) return doVoid(q.k, q.ref, c);
      q.st = 'tuchoi';
      q.by = c.user.name;
      c.log('Từ chối hủy ' + requestName(q));
    },
    adjust(o, c) {
      const k = cust(o.cid),
        why = text(o.why, 'Nhập lý do.'),
        was = R.bal(k.id),
        amt = int(o.v, 'Nhập số dư đúng.') - was;
      need(o.was === was, 'Số dư vừa thay đổi. Mở lại để xem số mới.');
      need(amt, 'Số dư không thay đổi.');
      S.adj.push({ id: nextId(S.adj), ts: c.now, cid: k.id, amt, why, u: c.user.name });
      c.log(`Điều chỉnh số dư ${k.name} ${amt > 0 ? '+' : '−'}${f(Math.abs(amt))} đ: ${why}`);
    },
    saveVoucher(o, c) {
      const old = o.id ? by(S.vou, o.id, 'Không tìm thấy voucher.') : null,
        code = String(o.code ?? '')
          .trim()
          .toUpperCase();
      need(/^[A-Z0-9]{3,16}$/.test(code), 'Mã gồm 3 đến 16 chữ không dấu hoặc số.');
      need(!S.vou.some(v => v !== old && v.code === code), 'Mã này đã có.');
      need(!old || old.code === code || !R.uses(old.code), 'Mã đã dùng nên không đổi tên được.');
      need(o.t === '%' || o.t === 'đ', 'Chọn kiểu giảm.');
      const v = int(o.v, 'Nhập mức giảm.', 1);
      need(o.t === 'đ' || v <= 100, 'Phần trăm giảm không quá 100.');
      saveRow(S.vou, o.id, {
        code,
        name: note(o.name, 80),
        t: o.t,
        v,
        max: o.t === '%' ? int(o.max, 'Mức giảm tối đa chưa đúng.') : 0,
        min: int(o.min, 'Mức hóa đơn tối thiểu chưa đúng.'),
        exp: date(o.exp, 'Hạn dùng chưa đúng.', true),
        limit: int(o.limit, 'Số lượt chưa đúng.'),
        once: !!o.once,
        on: !!o.on,
      });
      c.log('Lưu voucher ' + code);
    },
    saveService(o, c) {
      const z = {
        g: note(o.g, 60) || 'Khác',
        n: text(o.n, 'Nhập tên dịch vụ.', 100),
        min: int(o.min, 'Số phút từ 5 đến 600.', 5, 600),
        ds: note(o.ds, 200),
        p: int(o.p, 'Nhập giá dịch vụ.', 1),
        pmax: int(o.pmax, 'Giá cao nhất chưa đúng.'),
        star: !!o.star,
        on: !!o.on,
      };
      need(!z.pmax || z.pmax > z.p, 'Giá cao nhất phải lớn hơn giá thấp nhất.');
      saveRow(S.svcs, o.id, z);
      c.log(`Lưu dịch vụ ${z.n}, giá ${f(z.p)} đ`);
    },
    savePackage(o, c) {
      const z = {
        n: text(o.n, 'Nhập tên gói.', 100),
        svc: by(S.svcs, o.svc, 'Chọn dịch vụ.').id,
        total: int(o.total, 'Nhập số buổi và giá gói.', 1, 200),
        p: int(o.p, 'Nhập số buổi và giá gói.', 1),
        days: int(o.days, 'Số ngày chưa đúng.', 0, 3650),
        on: !!o.on,
      };
      saveRow(S.pkgs, o.id, z);
      c.log(`Lưu gói ${z.n}, giá ${f(z.p)} đ`);
    },
    saveProduct(o, c) {
      const z = {
        n: text(o.n, 'Nhập tên sản phẩm.', 100),
        unit: note(o.unit, 20) || 'cái',
        low: int(o.low, 'Mức báo sắp hết chưa đúng.', 0, 1e6),
        p: int(o.p, 'Giá bán chưa đúng.'),
        on: !!o.on,
      };
      saveRow(S.prod, o.id, z);
      c.log('Lưu sản phẩm ' + z.n);
    },
    saveStaff(o, c) {
      const z = { name: text(o.name, 'Nhập tên nhân viên.', 60), pct: int(o.pct, 'Hoa hồng từ 0 đến 100%.', 0, 100), on: !!o.on };
      saveRow(S.staff, o.id, z);
      c.log(`Lưu nhân viên ${z.name}, hoa hồng ${z.pct}%`);
    },
    cardNote(o, c) {
      const i = by(S.inv, o.id, 'Không tìm thấy hóa đơn.');
      need(i.card, 'Hóa đơn này không dùng thẻ Kon.');
      i.cnote = note(o.cnote, 200);
      c.log(`Sửa ghi chú người dùng thẻ ở ${no(i)}: ${i.cnote || 'để trống'}`);
    },
    // Khách bỏ gói giữa chừng: đóng gói lại và trả một phần tiền.
    refundPackage(o, c) {
      const key = text(o.key, 'Thiếu mã giao dịch.', 60);
      if (S.refs.some(x => x.key === key)) return;
      const p = by(S.cp, o.cp, 'Không tìm thấy gói.'),
        i = R.I(p.inv),
        n = R.left(p),
        amt = int(o.amt, 'Nhập số tiền hoàn.'),
        why = text(o.why, 'Nhập lý do.');
      need(R.live(p) && !p.end && n > 0, 'Gói này không còn buổi để hoàn.');
      need(!i.wait, 'Hóa đơn mua gói chưa nhận đủ tiền. Hủy hóa đơn thay vì hoàn tiền.');
      need(o.left === n, 'Số buổi còn lại vừa thay đổi. Mở lại để xem.');
      need(amt <= R.refundable(p).net, `Số tiền hoàn không quá ${f(R.refundable(p).net)} đ, là số khách đã trả cho gói.`);
      need(['tm', 'ck', 'the'].includes(o.m), 'Chọn cách trả lại tiền.');
      need(o.m !== 'tm' || amt <= cashNow(), 'Tiền mặt trong két không đủ để hoàn.');
      const pts = o.m === 'the' || !i.total ? 0 : Math.max(0, Math.min(R.pts(p.cid), Math.floor((i.earn * amt) / i.total)));
      S.refs.push({
        id: nextId(S.refs),
        ts: c.now,
        cid: p.cid,
        k: 'goi',
        cp: p.id,
        left: n,
        kid: o.m === 'the' && i.card ? i.kid || null : null,
        amt,
        m: o.m,
        pts,
        why,
        key,
        u: c.user.name,
      });
      p.end = c.now;
      c.log(`Hoàn ${f(amt)} đ cho ${n} buổi còn lại của ${p.n}, khách ${R.C(p.cid).name}: ${why}`);
    },
    // Trả lại tiền cọc, hoặc giữ lại khi khách bỏ hẹn (keep).
    closeDeposit(o, c) {
      const key = text(o.key, 'Thiếu mã giao dịch.', 60);
      if (S.refs.some(x => x.key === key)) return;
      const k = cust(o.cid),
        amt = int(o.amt, 'Nhập số tiền.', 1),
        why = text(o.why, 'Nhập lý do.'),
        keep = o.keep === true;
      need(amt <= R.depBal(k.id), 'Số tiền nhiều hơn tiền cọc khách đang gửi.');
      need(keep || ['tm', 'ck', 'the'].includes(o.m), 'Chọn cách trả lại tiền.');
      need(keep || o.m !== 'tm' || amt <= cashNow(), 'Tiền mặt trong két không đủ để hoàn.');
      S.refs.push({
        id: nextId(S.refs),
        ts: c.now,
        cid: k.id,
        k: keep ? 'giu' : 'coc',
        cp: null,
        left: null,
        kid: null,
        amt,
        m: keep ? '' : o.m,
        pts: 0,
        why,
        key,
        u: c.user.name,
      });
      c.log(`${keep ? 'Giữ lại' : 'Hoàn'} tiền cọc ${f(amt)} đ của ${k.name}: ${why}`);
    },
    saveShop(o, c) {
      S.cfg.shop = { addr: note(o.addr, 200), phone: note(o.phone, 60), thanks: note(o.thanks, 200) };
      c.log('Sửa thông tin trên phiếu thu');
    },
    // Ảnh mã QR hiện trên hóa đơn. Không gửi img là giữ ảnh cũ, chỉ sửa chữ hoặc chỗ hiện.
    saveQr(o, c) {
      if (o.off === true) {
        S.cfg.qr = null;
        store.blob.put('qr', null);
        return c.log('Bỏ mã QR trên hóa đơn');
      }
      let v = S.cfg.qr?.v;
      if (o.img) {
        const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(String(o.img)),
          raw = m && Buffer.from(m[2], 'base64'),
          head = raw?.subarray(0, 4).toString('hex');
        need(raw && (m[1] === 'png' ? head === '89504e47' : head.startsWith('ffd8ff')), 'File này không phải ảnh PNG hoặc JPG.');
        need(raw.length <= 1.4e6, 'Ảnh quá lớn. Chọn ảnh nhỏ hơn.');
        v = createHash('sha256').update(raw).digest('hex').slice(0, 16);
        store.blob.put('qr', o.img);
      }
      need(v, 'Chọn ảnh mã QR.');
      S.cfg.qr = { v, cap: note(o.cap, 100), all: !!o.all };
      c.log(o.img ? 'Đổi mã QR trên hóa đơn' : 'Sửa cách hiện mã QR trên hóa đơn');
    },
    saveConfig(o, c) {
      need(
        Array.isArray(o.tiers) &&
          Array.isArray(o.ranks) &&
          Array.isArray(o.rooms) &&
          o.tiers.length <= 10 &&
          o.ranks.length &&
          o.ranks.length <= 10,
        'Quy định chưa đúng.',
      );
      const tiers = o.tiers
        .map(t => [int(t[0], 'Mức nạp phải lớn hơn 0.', 1), int(t[1], 'Quà tặng không quá 100%.', 0, 100)])
        .sort((a, b) => a[0] - b[0]);
      const ranks = o.ranks
        .map((t, i) => [
          text(t[0], 'Mỗi hạng cần có tên.', 40),
          i ? int(t[1], 'Mức chi của hạng chưa đúng.', 1) : 0,
          int(t[2], 'Mức giảm theo hạng không quá 100%.', 0, 100),
        ])
        .sort((a, b) => a[1] - b[1]);
      const rooms = [...new Set(o.rooms.map(r => text(r, 'Tên phòng không được trống.', 40)))];
      need(rooms.length, 'Cần ít nhất một phòng hoặc ghế.');
      const open = int(o.open, 'Giờ mở cửa chưa đúng.', 0, 23),
        close = int(o.close, 'Giờ đóng cửa phải sau giờ mở cửa.', open + 1, 24);
      S.cfg = {
        ...S.cfg,
        earnPer: int(o.earnPer, 'Mức tích điểm chưa đúng.'),
        ptVal: int(o.ptVal, 'Giá trị điểm phải lớn hơn 0.', 1),
        tiers,
        ranks,
        open,
        close,
      };
      S.rooms = rooms;
      c.log('Sửa quy định tích điểm, nạp thẻ, hạng, phòng');
    },
  };

  const all = {
    pay(o, c) {
      const key = text(o.key, 'Thiếu mã giao dịch.', 60),
        done = S.inv.find(i => i.key === key);
      if (done) return { id: done.id };
      const cid = o.cid ? cust(o.cid).id : null;
      need(Array.isArray(o.lines) && o.lines.length && o.lines.length <= 50, 'Hóa đơn chưa có dịch vụ.');
      const cat = { sv: S.svcs, gb: S.pkgs, mp: S.prod },
        q = {};
      const lines = o.lines.map(l => {
        const n = int(l.q, 'Số lượng chưa đúng.', 1, 1000),
          sid =
            l.k === 'sv' || l.k === 'gd'
              ? by(
                  S.staff.filter(s => s.on),
                  l.sid,
                  'Chọn nhân viên làm cho từng dịch vụ.',
                ).id
              : null,
          tag = l.k + '|' + (l.cp || l.id);
        q[tag] = (q[tag] || 0) + n;
        if (l.k === 'gd') {
          const p = by(R.usable(cid, c.now), l.cp, 'Gói liệu trình không còn dùng được.');
          need(q[tag] <= R.left(p), p.n + ': không còn đủ buổi.');
          return { k: 'gd', cp: p.id, n: p.n + ' (1 buổi)', p: 0, q: n, val: p.val, sid };
        }
        need(cat[l.k], 'Dòng hóa đơn không hợp lệ.');
        const x = by(cat[l.k], l.id, 'Mục này không còn trong bảng giá.');
        need(x.on && x.p > 0, x.n + ' đang tạm ẩn, không bán được.');
        need(l.k !== 'gb' || cid, 'Chọn khách để lưu gói liệu trình.');
        need(l.k !== 'mp' || q[tag] <= R.stock(x.id), x.n + ': trong kho không còn đủ.');
        const p = l.k === 'sv' && x.pmax ? int(l.p, `Nhập giá ${x.n} từ ${f(x.p)} đ đến ${f(x.pmax)} đ.`, x.p, x.pmax) : x.p;
        return { k: l.k, id: x.id, n: x.n, p, q: n, sid, pid: l.k === 'mp' ? x.id : undefined };
      });
      const x = {
        cid,
        lines,
        vc: typeof o.vc === 'string' ? o.vc : '',
        pts: int(o.pts, 'Số điểm chưa đúng.'),
        card: !!o.card,
        dep: !!o.dep,
        kid: o.kid && o.kid !== cid ? cust(o.kid).id : null,
        cnote: note(o.cnote, 200),
        m: method(o.m),
        tip: int(o.tip, 'Tiền tip chưa đúng.', 0, 1e8),
        tv: o.tv ? by(S.staff, o.tv, 'Chọn nhân viên tư vấn.').id : null,
        tsid: o.tsid ? by(S.staff, o.tsid, 'Chọn nhân viên nhận tip.').id : null,
      };
      const k = R.calc(x, c.now);
      need(!k.err, `Voucher ${x.vc}: ${k.err.toLowerCase()}. Bỏ voucher để thanh toán.`);
      need(!k.tip || x.tsid || lines.some(l => l.sid), 'Chọn nhân viên nhận tip.');
      need(o.total === k.total && o.due === k.due, 'Giá, điểm hoặc số dư vừa thay đổi. Xem lại số tiền rồi thanh toán.');
      need(o.depAmt === undefined || o.depAmt === k.dep, 'Tiền cọc vừa thay đổi. Xem lại số tiền rồi thanh toán.');
      if (Array.isArray(o.pays) && o.pays.length) {
        x.pays = o.pays.map(p => ({ m: method(p?.m), a: int(p.a, 'Số tiền từng cách trả chưa đúng.', 1) }));
        need(new Set(x.pays.map(p => p.m)).size === x.pays.length, 'Mỗi cách trả chỉ ghi một lần.');
        need(x.pays.reduce((a, p) => a + p.a, 0) === k.due, 'Các khoản khách trả cộng lại chưa bằng số phải thu.');
      }
      x.hold = true;
      const cash = x.pays ? x.pays.find(p => p.m === 'tm')?.a || 0 : x.m === 'tm' ? k.due : 0;
      if (o.given && cash) x.given = int(o.given, 'Tiền khách đưa chưa đúng.', cash);
      if (k.card) checkCard(x.kid || cid, o.code);
      const i = addInvoice(S, R, x, c.now, c.user.name, key),
        a = S.appt.find(a => a.id === o.ap && a.cid === cid);
      if (a && (a.st === 'cho' || a.st === 'den')) a.st = 'xong';
      c.log(`Thanh toán ${no(i)}, ${f(i.total)} đ${i.wait ? `, chờ chuyển khoản ${f(R.due(i))} đ` : ''}`);
      return { id: i.id };
    },
    // Xác nhận đã nhận tiền của hóa đơn chờ chuyển khoản; khách đổi ý thì ghi cách trả khác.
    settle(o, c) {
      const k = o.k || 'inv',
        x = by(kindOf(k), o.id, 'Không tìm thấy khoản này.'),
        m = method(o.m),
        a = k === 'inv' ? R.due(x) : x.pay;
      need(!x.void, k === 'inv' ? 'Hóa đơn này đã hủy.' : 'Khoản này đã hủy.');
      need(x.wait, 'Khoản này đã được xác nhận nhận tiền rồi.');
      if (k === 'inv') {
        x.pays = R.pays(x).map(p => (p.w ? { ...p, m, at: c.now, w: 0 } : p));
        x.m = x.pays.length > 1 ? 'nhieu' : m;
      } else x.m = m;
      x.wait = false;
      x.paid = c.now;
      c.log(
        `${{ tm: 'Đã nhận tiền mặt', ck: 'Đã nhận chuyển khoản', qt: 'Đã quẹt thẻ' }[m]} ${f(a)} đ cho ${requestName({ k, ref: x.id })}`,
      );
    },
    topup(o, c) {
      const key = text(o.key, 'Thiếu mã giao dịch.', 60);
      if (S.top.some(t => t.key === key)) return;
      const k = cust(o.cid),
        m = method(o.m),
        pay = int(o.pay, 'Số tiền nạp từ 10.000 đ đến 500.000.000 đ.', 1e4, 5e8),
        bonus = R.bonus(pay);
      need(o.bonus === bonus, 'Mức quà tặng vừa thay đổi. Xem lại rồi nạp.');
      S.top.push({ id: nextId(S.top), ts: c.now, cid: k.id, pay, bonus, m, wait: m === 'ck', paid: null, void: 0, key, u: c.user.name });
      c.log(`Nạp thẻ ${f(pay)} đ cho ${k.name}${m === 'ck' ? ', chờ chuyển khoản' : ''}`);
    },
    deposit(o, c) {
      const key = text(o.key, 'Thiếu mã giao dịch.', 60);
      if (S.deps.some(x => x.key === key)) return;
      const k = cust(o.cid),
        m = method(o.m),
        pay = int(o.pay, 'Số tiền cọc từ 10.000 đ đến 500.000.000 đ.', 1e4, 5e8);
      S.deps.push({
        id: nextId(S.deps),
        ts: c.now,
        cid: k.id,
        pay,
        m,
        wait: m === 'ck',
        paid: null,
        note: note(o.note, 200),
        void: 0,
        key,
        u: c.user.name,
      });
      c.log(`Nhận cọc ${f(pay)} đ của ${k.name}${m === 'ck' ? ', chờ chuyển khoản' : ''}`);
    },
    // Đặt, đổi hoặc bỏ mã PIN thẻ. Lễ tân đổi được khi khách đọc đúng mã cũ; chủ spa đặt lại được khi khách quên.
    setPin(o, c) {
      const k = cust(o.cid),
        pin = String(o.pin ?? '');
      need(pin === '' || /^\d{4,6}$/.test(pin), 'Mã PIN gồm 4 đến 6 số.');
      need(pin || k.pin, 'Thẻ này chưa có mã PIN.');
      if (c.user.role !== 'chu') checkCard(k.id, o.old);
      k.pin = pin ? secret(pin) : '';
      c.log(`${pin ? 'Đặt' : 'Bỏ'} mã PIN thẻ của ${k.name}`);
    },
    requestVoid(o, c) {
      record(o.k, o.ref);
      need(!S.req.some(q => q.st === 'cho' && q.k === o.k && q.ref === o.ref), 'Yêu cầu này đang chờ chủ spa duyệt.');
      const q = {
        id: nextId(S.req),
        ts: c.now,
        k: o.k,
        ref: o.ref,
        why: text(o.why, 'Nhập lý do hủy.'),
        u: c.user.name,
        st: 'cho',
        by: '',
      };
      S.req.push(q);
      c.log(`Xin hủy ${requestName(q)}: ${q.why}`);
    },
    saveCustomer(o, c) {
      const name = text(o.name, 'Nhập họ tên khách.', 80),
        phone = String(o.phone ?? '')
          .replace(/\D/g, '')
          .replace(/^84(?=\d{9}$)/, '0');
      need(/^0\d{9}$/.test(phone), 'Số điện thoại cần đủ 10 số, bắt đầu bằng 0.');
      const dup = S.cust.find(x => x.phone === phone && x.id !== o.id);
      need(!dup, 'Số này đã có trong hồ sơ của ' + dup?.name + '.');
      const id = saveRow(S.cust, o.id, {
        name,
        phone,
        dob: date(o.dob, 'Ngày sinh chưa đúng.', true),
        note: note(o.note),
        ...(o.id ? {} : { since: c.now, called: null, pin: '' }),
      });
      c.log((o.id ? 'Sửa hồ sơ ' : 'Thêm khách ') + name);
      return { id };
    },
    called(o, c) {
      const k = cust(o.id);
      k.called = c.now;
      c.log('Đã liên hệ ' + k.name);
    },
    stockMove(o, c) {
      const p = by(S.prod, o.pid, 'Không tìm thấy sản phẩm.'),
        have = R.stock(p.id),
        T = { in: 'Nhập hàng', out: 'Dùng tại spa', count: 'Kiểm kê' }[o.kind];
      need(T, 'Thao tác kho không hợp lệ.');
      need(o.kind !== 'count' || c.user.role === 'chu', 'Chỉ chủ spa được kiểm kê.');
      const v = int(o.q, 'Nhập số lượng.', o.kind === 'count' ? 0 : 1, 1e6);
      need(o.kind !== 'out' || v <= have, `Trong kho chỉ còn ${have} ${p.unit}.`);
      const q = o.kind === 'in' ? v : o.kind === 'out' ? -v : v - have;
      need(q, 'Số đếm khớp với phần mềm, không cần sửa.');
      const w = note(o.why, 200),
        why = T + (w ? ': ' + w : '');
      S.moves.push({ id: nextId(S.moves), ts: c.now, pid: p.id, q, why, u: c.user.name });
      c.log(`${why}, ${p.n} ${q > 0 ? '+' : '−'}${Math.abs(q)} ${p.unit}`);
    },
    saveAppt(o, c) {
      const old = o.id ? by(S.appt, o.id, 'Không tìm thấy lịch hẹn.') : null;
      need(!old || old.st === 'cho' || old.st === 'den', 'Lịch hẹn này đã kết thúc.');
      const k = cust(o.cid),
        v = by(S.svcs, o.svc, 'Chọn dịch vụ.'),
        d = date(o.date, 'Chọn ngày và giờ.');
      need(/^\d\d:\d\d$/.test(o.time), 'Chọn ngày và giờ.');
      const s = by(S.staff, o.sid, 'Chọn nhân viên.');
      const ts = +new Date(d + 'T' + o.time),
        end = ts + v.min * 6e4,
        op = +new Date(d + 'T' + p2(S.cfg.open) + ':00'),
        cl = op + (S.cfg.close - S.cfg.open) * 36e5;
      need(!isNaN(ts), 'Chọn ngày và giờ.');
      need(ts >= op && end <= cl, `Spa mở cửa ${S.cfg.open}:00 đến ${S.cfg.close}:00, dịch vụ này kéo dài ${v.min} phút.`);
      need((old && old.ts === ts) || ts >= c.now - 36e5, 'Giờ hẹn này đã qua.');
      const hit = S.appt.filter(a => a !== old && a.st !== 'huy' && a.st !== 'vang' && a.ts < end && a.ts + a.min * 6e4 > ts),
        say = a => `${tm(a.ts)} đến ${tm(a.ts + a.min * 6e4)} (${R.C(a.cid)?.name})`,
        clash = (fn, who) => {
          const h = hit.find(fn);
          if (h) throw new Bad(`${who} từ ${say(h)}.`);
        };
      clash(a => a.sid === s.id, s.name + ' đã có khách');
      clash(a => a.cid === k.id, 'Khách này đã có lịch');
      let room = o.room;
      if (room) {
        need(S.rooms.includes(room) || old?.room === room, 'Chọn phòng.');
        clash(a => a.room === room, room + ' đã có khách');
      } else {
        room = S.rooms.find(r => !hit.some(a => a.room === r));
        need(room, 'Giờ này không còn phòng trống.');
      }
      saveRow(S.appt, o.id, { ts, min: v.min, cid: k.id, sid: s.id, room, svc: v.id, note: note(o.note), st: old?.st || 'cho' });
      c.log(`${old ? 'Đổi' : 'Đặt'} lịch ${k.name}, ${tm(ts)} ${day(ts)}`);
      return { room };
    },
    apptStatus(o, c) {
      const a = by(S.appt, o.id, 'Không tìm thấy lịch hẹn.'),
        T = { den: 'khách đã đến', huy: 'đã hủy hẹn', vang: 'khách không đến' }[o.st];
      need(T && (a.st === 'cho' || a.st === 'den'), 'Lịch hẹn này đã kết thúc.');
      a.st = o.st;
      c.log(`Lịch hẹn ${R.C(a.cid).name} ${tm(a.ts)} ${day(a.ts)}: ${T}`);
    },
    expense(o, c) {
      const amt = int(o.amt, 'Nhập số tiền.', 1),
        why = text(o.why, 'Nhập lý do chi.');
      need(amt <= cashNow(), 'Số tiền chi nhiều hơn tiền mặt đang có.');
      S.outs.push({ id: nextId(S.outs), ts: c.now, amt, why, u: c.user.name });
      c.log(`Chi tiền mặt ${f(amt)} đ: ${why}`);
    },
    closeShift(o, c) {
      const s = S.shift;
      need(o.from === s.from, 'Ca này vừa được chốt trên máy khác.');
      const sum = R.shiftSum(s.from, c.now),
        exp = R.expCash(s, sum),
        count = int(o.count, 'Nhập số tiền đếm được.'),
        keep = int(o.keep, 'Nhập số tiền để lại.'),
        why = note(o.note);
      need(count === exp || why, `${count > exp ? 'Thừa' : 'Thiếu'} ${f(Math.abs(count - exp))} đ. Ghi lý do rồi chốt ca.`);
      need(keep <= count, 'Tiền để lại không thể nhiều hơn tiền đếm được.');
      S.shifts.push({ id: nextId(S.shifts), from: s.from, to: c.now, open: s.open, o: sum, exp, count, keep, note: why, u: c.user.name });
      S.shift = { from: c.now, open: keep };
      c.log(`Chốt ca, lệch ${f(count - exp)} đ`);
      return { take: count - keep };
    },
  };

  return {
    run(name, data, user) {
      const fn = Object.hasOwn(all, name) ? all[name] : Object.hasOwn(owner, name) ? owner[name] : null;
      if (!fn) throw new Bad('Thao tác không tồn tại.', 404);
      if (Object.hasOwn(owner, name) && user.role !== 'chu') throw new Bad('Chỉ chủ spa được làm thao tác này.', 403);
      need(data && typeof data === 'object' && !Array.isArray(data), 'Dữ liệu gửi lên chưa đúng.');
      return store.tx(() => {
        const now = Math.max(Date.now(), S.shift.from);
        return fn(data, { user, now, log: t => S.log.push({ id: nextId(S.log), ts: now, u: user.name, t }) });
      });
    },
    reset(sample, user) {
      const file = store.backup('truoc-khi-xoa'),
        { shop, bk, qr } = S.cfg;
      store.replace(() => {
        (sample ? fillSample : fillEmpty)(S);
        if (shop) S.cfg.shop = shop;
        if (bk) S.cfg.bk = bk;
        if (qr) S.cfg.qr = qr;
        S.log.push({ id: nextId(S.log), ts: Date.now(), u: user.name, t: sample ? 'Nạp dữ liệu mẫu' : 'Xóa dữ liệu để bắt đầu mới' });
      });
      return file;
    },
  };
}
