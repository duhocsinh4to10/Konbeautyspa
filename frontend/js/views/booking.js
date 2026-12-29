// Lịch hẹn theo nhân viên và phòng.
import { d, day, dk, dv, p2, tm } from '../rules.js';
import { C, S, St, U, act, bal, depBal, nd, usable } from '../store.js';
import { $, A, AP, V, ask, close, dlg, esc, foot, go, head, nav, picker, toast } from '../ui.js';
import { pkLine } from '../views/pos.js';
V['lich-hen'] = () => {
  const g = S.cfg,
    t0 = +new Date(U.apd + 'T00:00'),
    H = g.close - g.open,
    l = S.appt.filter(a => dk(a.ts) === U.apd && a.st !== 'huy' && a.st !== 'vang'),
    st = S.staff.filter(s => s.on || l.some(a => a.sid === s.id)),
    y = ts => (ts - t0) / 36e5 - g.open,
    now = Date.now(),
    wd = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][new Date(t0).getDay()],
    off = S.appt.filter(a => dk(a.ts) === U.apd && (a.st === 'huy' || a.st === 'vang'));
  $('main').innerHTML =
    head('Lịch hẹn', '<button class="pri" data-act="apnew">Đặt lịch mới</button>') +
    `<div class="bar sp"><div class="row"><button data-act="apday" data-v="-1" aria-label="Ngày trước">‹</button><button data-act="apday" data-v="0">Hôm nay</button><button data-act="apday" data-v="1" aria-label="Ngày sau">›</button><input type="date" id="apd" aria-label="Chọn ngày" value="${U.apd}" style="width:auto"></div><div class="key"><span><i class="cho"></i>Chờ khách</span><span><i class="den"></i>Đã đến</span><span><i class="xong"></i>Đã xong</span></div></div><h2>${wd}, ${dv(U.apd)}: ${l.length} lịch hẹn</h2><div class="scroll"><div class="board" style="--k:${st.length};--h:${H}"><b></b>${st.map(s => `<b>${esc(s.name)}</b>`).join('')}<div class="lane t">${Array.from({ length: H }, (_, i) => `<span style="top:${i * 64 + (i ? -10 : 0)}px">${g.open + i}:00</span>`).join('')}</div>${st
      .map(
        s =>
          `<div class="lane">${Array.from({ length: H * 2 }, (_, i) => {
            const t = p2(g.open + (i >> 1)) + ':' + (i % 2 ? '30' : '00');
            return `<button class="slot" tabindex="-1" style="top:${i * 32}px" data-act="apnew" data-sid="${s.id}" data-t="${t}" aria-label="Đặt lịch ${t} với ${esc(s.name)}"></button>`;
          }).join('')}${l
            .filter(a => a.sid === s.id)
            .map(
              a =>
                `<button class="ap ${a.st}" data-act="apopen" data-id="${a.id}" style="top:${y(a.ts) * 64 + 2}px;height:${(a.min / 60) * 64 - 4}px"><b>${esc(C(a.cid)?.name)}</b><span>${tm(a.ts)}, ${esc(a.room)}</span>${a.min > 45 ? `<span>${esc(S.svcs.find(v => v.id === a.svc)?.n)}</span>` : ''}</button>`,
            )
            .join('')}${U.apd === dk(now) && y(now) > 0 && y(now) < H ? `<div class="now" style="top:${y(now) * 64}px"></div>` : ''}</div>`,
      )
      .join(
        '',
      )}</div></div>${off.length ? `<h2 style="margin-top:28px">Đã hủy hoặc không đến</h2>${off.map(a => `<p>${tm(a.ts)} ${esc(C(a.cid)?.name)}: ${AP[a.st].toLowerCase()}</p>`).join('')}` : ''}<p class="s" style="margin-top:12px">Bấm vào ô trống để đặt lịch, bấm vào lịch hẹn để đổi, hủy hoặc lập hóa đơn.</p>`;
};
export const grab = () => {
  const q = $('dlg').querySelector('form');
  if (q) Object.assign(U.ap, Object.fromEntries(new FormData(q)));
};
export function apForm() {
  const x = U.ap,
    op = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  dlg(
    `<form><h2 style="margin:0">${x.id ? 'Đổi lịch hẹn' : 'Đặt lịch mới'}</h2><div id="pk-ap">${picker('ap', x.cid)}</div><label>Dịch vụ<select name="svc" id="ap-svc"><option value="">Chọn dịch vụ</option>${op(
      S.svcs.filter(s => s.on || s.id === +x.svc).map(s => [s.id, `${s.n}, ${s.min} phút`]),
      x.svc,
    )}</select></label><div class="f2"><label>Ngày<input type="date" name="date" id="ap-date" value="${x.date}"></label><label>Giờ bắt đầu<input type="time" name="time" id="ap-time" step="900" value="${x.time}"></label><label>Nhân viên<select name="sid" id="ap-sid"><option value="">Chọn</option>${op(
      S.staff.filter(s => s.on || s.id === +x.sid).map(s => [s.id, s.name]),
      x.sid,
    )}</select></label><label>Phòng<select name="room" id="ap-room"><option value="">Tự chọn phòng trống</option>${op(
      S.rooms.map(r => [r, r]),
      x.room,
    )}</select></label></div><label>Ghi chú<input name="note" id="ap-note" value="${esc(x.note)}"></label>${foot('Lưu lịch hẹn')}</form>`,
    async o => {
      const r = await act('saveAppt', {
        id: x.id || undefined,
        cid: x.cid,
        svc: +o.svc,
        sid: +o.sid,
        date: o.date,
        time: o.time,
        room: o.room,
        note: o.note,
      });
      toast(`Đã lưu lịch ${o.time}, ${r.room}`);
      U.apd = o.date;
      setTimeout(() => nav('lich-hen'), 0);
    },
  );
}
export function apOpen(a) {
  const c = C(a.cid),
    v = S.svcs.find(s => s.id === a.svc),
    act = a.st === 'cho' || a.st === 'den';
  dlg(
    `<div class="gap"><div><h2 style="margin:0">${esc(c.name)}</h2><small>${esc(c.phone)}, ${AP[a.st].toLowerCase()}</small></div><dl><dt>Dịch vụ</dt><dd>${esc(v?.n)}</dd><dt>Thời gian</dt><dd>${tm(a.ts)} đến ${tm(a.ts + a.min * 6e4)}, ${day(a.ts)}</dd><dt>Nhân viên</dt><dd>${esc(St(a.sid)?.name)}</dd><dt>Phòng</dt><dd>${esc(a.room)}</dd>${depBal(c.id) ? `<dt>Tiền cọc đang gửi</dt><dd>${d(depBal(c.id))}</dd>` : ''}</dl>${a.note || c.note ? `<p class="who">${esc([a.note, c.note].filter(Boolean).join('. '))}</p>` : ''}${act ? `<div class="row"><button data-act="apedit" data-id="${a.id}">Đổi lịch</button><button data-act="depnew" data-id="${c.id}">Nhận cọc</button><button class="lnk" data-act="apst" data-v="huy" data-id="${a.id}">Hủy hẹn</button><button class="lnk" data-act="apst" data-v="vang" data-id="${a.id}">Khách không đến</button></div>` : ''}<div class="row acts"><button data-act="close">Đóng</button>${act ? `${a.st === 'cho' ? `<button data-act="apst" data-v="den" data-id="${a.id}">Khách đã đến</button>` : ''}<button class="pri" data-act="apbill" data-id="${a.id}">Lập hóa đơn</button>` : ''}</div></div>`,
  );
}

Object.assign(A, {
  apform: apForm,
  grab,
  apday: e => {
    const x = new Date(U.apd + 'T00:00');
    x.setDate(x.getDate() + +e.v);
    U.apd = e.v === '0' ? dk(Date.now()) : dk(x);
    go();
  },
  apnew: e => {
    U.ap = {
      id: 0,
      cid: +e.cid || null,
      date: e.cid ? dk(Date.now()) : U.apd,
      time: e.t || '',
      sid: +e.sid || 0,
      svc: 0,
      room: '',
      note: '',
    };
    apForm();
  },
  apopen: e => apOpen(S.appt.find(a => a.id === +e.id)),
  apedit: e => {
    const a = S.appt.find(a => a.id === +e.id);
    U.ap = { id: a.id, cid: a.cid, date: dk(a.ts), time: tm(a.ts), sid: a.sid, svc: a.svc, room: a.room, note: a.note };
    apForm();
  },
  apst: async e => {
    await act('apptStatus', { id: +e.id, st: e.v });
    close();
    go();
  },
  apbill(e) {
    const a = S.appt.find(a => a.id === +e.id),
      run = async () => {
        const v = S.svcs.find(s => s.id === a.svc),
          p = usable(a.cid).find(p => p.svc === a.svc);
        U.code = '';
        S.draft = {
          ...nd(),
          cid: a.cid,
          card: bal(a.cid) > 0,
          dep: depBal(a.cid) > 0,
          ap: a.id,
          lines: [p ? pkLine(p, a.sid) : { id: v.id, n: v.n, p: v.pmax ? 0 : v.p, q: 1, k: 'sv', sid: a.sid }],
        };
        if (a.st === 'cho') await act('apptStatus', { id: a.id, st: 'den' });
        setTimeout(() => nav('thu-ngan'), 0);
      };
    if (S.draft.lines.length)
      ask(
        'Thay hóa đơn đang làm dở?',
        'Màn hình thu ngân đang có một hóa đơn chưa thanh toán. Tiếp tục sẽ bỏ hóa đơn đó.',
        'Thay hóa đơn',
        run,
      );
    else run().then(close);
  },
});
