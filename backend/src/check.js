// Kiểm tra dữ liệu gửi lên. Lỗi Bad có câu chữ để hiện cho người dùng.
export class Bad extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const need = (ok, message) => {
  if (!ok) throw new Bad(message);
};
export const int = (v, message, min = 0, max = 1e10) => {
  need(Number.isSafeInteger(v) && v >= min && v <= max, message);
  return v;
};
export const text = (v, message, max = 200) => {
  const s = typeof v === 'string' ? v.trim() : '';
  need(s, message);
  need(s.length <= max, 'Nội dung quá dài.');
  return s;
};
export const note = (v, max = 500) => {
  const s = typeof v === 'string' ? v.trim() : '';
  need(s.length <= max, 'Ghi chú quá dài.');
  return s;
};
export const date = (v, message, optional) => {
  if (optional && !v) return '';
  need(typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + 'T00:00')), message);
  return v;
};
export const method = v => {
  need(['tm', 'ck', 'qt'].includes(v), 'Chọn cách thanh toán.');
  return v;
};
