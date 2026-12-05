import crypto from 'node:crypto';
import { get, run, all, J } from './db.js';

export const TZ = 'Asia/Ho_Chi_Minh';

// ---------- Lỗi & phản hồi ----------
export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const bad = (m, extra) => new HttpError(400, m, extra);
export const notFound = (m = 'Không tìm thấy dữ liệu') => new HttpError(404, m);
export const forbidden = (m = 'Bạn không có quyền thực hiện thao tác này') => new HttpError(403, m);
export const unauthorized = (m = 'Vui lòng đăng nhập để tiếp tục') => new HttpError(401, m);
export const conflict = (m, extra) => new HttpError(409, m, extra);

// ---------- Ngày giờ theo múi giờ Việt Nam ----------
export function todayVN(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
export function nowVN() { // 'YYYY-MM-DD HH:mm:ss' giờ VN
  const d = new Date();
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')}`;
}
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
export function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function diffDays(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
export function dateRange(from, to) { const out = []; for (let d = from; d < to; d = addDays(d, 1)) out.push(d); return out; }
export const isWeekend = (d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w === 5 || w === 6; };

// ---------- Mã định danh ----------
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randCode(n) { let s = ''; const b = crypto.randomBytes(n); for (let i = 0; i < n; i++) s += ALPH[b[i] % ALPH.length]; return s; }
export const newToken = () => crypto.randomBytes(32).toString('base64url');

// ---------- Mật khẩu ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384 });
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [, saltHex, hashHex] = String(stored).split('$');
  if (!saltHex) return false;
  const h = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384 });
  const expected = Buffer.from(hashHex, 'hex');
  return expected.length === h.length && crypto.timingSafeEqual(h, expected);
}
export function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw bad('Mật khẩu cần tối thiểu 8 ký tự');
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw bad('Mật khẩu cần có cả chữ và số');
}

// ---------- Kiểm tra dữ liệu ----------
export const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim()) && s.length <= 254;
export const isPhone = (s) => typeof s === 'string' && /^(\+?84|0)\d{8,10}$/.test(s.replace(/[\s.-]/g, ''));
export function str(v, { max = 500, min = 0, name = 'Trường dữ liệu', required = false } = {}) {
  if (v == null || v === '') { if (required) throw bad(`${name} là bắt buộc`); return null; }
  if (typeof v !== 'string' && typeof v !== 'number') throw bad(`${name} không hợp lệ`);
  const s = String(v).trim();
  if (required && !s) throw bad(`${name} là bắt buộc`);
  if (s.length < min) throw bad(`${name} quá ngắn`);
  if (s.length > max) throw bad(`${name} vượt quá ${max} ký tự`);
  return s;
}
export function int(v, { min = -Infinity, max = Infinity, name = 'Giá trị', required = false, def = null } = {}) {
  if (v == null || v === '') { if (required) throw bad(`${name} là bắt buộc`); return def; }
  const n = Number(v);
  if (!Number.isFinite(n) || Math.floor(n) !== n) throw bad(`${name} phải là số nguyên`);
  if (n < min || n > max) throw bad(`${name} phải trong khoảng ${min}–${max}`);
  return n;
}
export function oneOf(v, list, name = 'Giá trị') { if (!list.includes(v)) throw bad(`${name} không hợp lệ`); return v; }

// ---------- Vai trò & quyền ----------
export const HOTEL_PERMS = {
  manager: ['overview', 'reservations', 'reservations.write', 'rooms', 'rooms.write', 'rates', 'rates.write', 'requests:*', 'requests.write', 'services', 'services.write', 'guests', 'guests.notes', 'reviews', 'reviews.reply', 'finance', 'staff', 'reports', 'settings'],
  front_desk: ['overview', 'reservations', 'reservations.write', 'rooms', 'rates', 'requests:*', 'requests.write', 'services', 'guests', 'guests.notes', 'reviews'],
  housekeeping: ['overview', 'requests:room,laundry', 'requests.write', 'rooms'],
  restaurant: ['overview', 'requests:fnb', 'requests.write', 'services'],
  laundry: ['overview', 'requests:laundry', 'requests.write', 'services'],
  spa: ['overview', 'requests:spa', 'requests.write', 'services'],
  transport: ['overview', 'requests:transport', 'requests.write', 'services'],
  accountant: ['overview', 'finance', 'reports', 'reservations'],
};
export const DEPT_LABEL = { manager: 'Quản lý', front_desk: 'Lễ tân', housekeeping: 'Buồng phòng', restaurant: 'Nhà hàng', laundry: 'Giặt là', spa: 'Spa', transport: 'Đưa đón', accountant: 'Kế toán' };
export const ADMIN_PERMS = {
  super_admin: ['*'],
  ops: ['overview', 'hotels', 'customers', 'bookings', 'services', 'support', 'reviews', 'reports'],
  finance: ['overview', 'hotels', 'bookings', 'transactions', 'transactions.write', 'reports'],
  marketing: ['overview', 'promotions', 'cms', 'reviews', 'reports', 'hotels'],
};
export const ADMIN_ROLE_LABEL = { super_admin: 'Quản trị cấp cao', ops: 'Vận hành', finance: 'Tài chính', marketing: 'Marketing' };

export function hotelPerms(staff) { return HOTEL_PERMS[staff?.department] || []; }
export function hotelCan(staff, perm) { return hotelPerms(staff).includes(perm); }
/** Nhóm dịch vụ mà bộ phận được xử lý: null = tất cả */
export function allowedCategories(staff) {
  const p = hotelPerms(staff).find((x) => x.startsWith('requests:'));
  if (!p) return [];
  const v = p.split(':')[1];
  return v === '*' ? null : v.split(',');
}
export function adminCan(user, perm) {
  const p = ADMIN_PERMS[user?.admin_role] || [];
  return p.includes('*') || p.includes(perm);
}

// ---------- Nhật ký & thông báo ----------
export function audit(ctx, action, entity, entityId, detail) {
  const u = ctx?.user;
  run(`INSERT INTO audit_logs (actor_user_id, actor_name, actor_role, hotel_id, action, entity, entity_id, detail, ip, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    u?.id ?? null, u?.full_name ?? 'Khách', u ? (u.role === 'admin' ? `admin:${u.admin_role}` : u.role === 'hotel_staff' ? `hotel:${ctx.staff?.department}` : 'customer') : 'guest',
    ctx?.staff?.hotel_id ?? null, action, entity ?? null, entityId == null ? null : String(entityId),
    detail == null ? null : (typeof detail === 'string' ? detail : JSON.stringify(detail)), ctx?.ip ?? null, nowVN());
}
export function notify({ userId = null, bookingId = null, hotelId = null, audience = 'customer', title, body = null, link = null }) {
  run(`INSERT INTO notifications (user_id, booking_id, hotel_id, audience, title, body, link, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    userId, bookingId, hotelId, audience, title, body, link, nowVN());
}

// ---------- Nhãn trạng thái ----------
export const BOOKING_STATUS = { pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', checked_in: 'Đang lưu trú', completed: 'Đã hoàn tất', cancelled: 'Đã hủy', no_show: 'Không đến' };
export const PAYMENT_STATUS = { unpaid: 'Thanh toán tại khách sạn', pending: 'Chờ thanh toán', paid: 'Đã thanh toán', failed: 'Thanh toán thất bại', refunded: 'Đã hoàn tiền', partially_refunded: 'Hoàn tiền một phần' };
export const SR_STATUS = { new: 'Mới gửi', received: 'Đã tiếp nhận', confirming: 'Đang xác nhận', confirmed: 'Đã xác nhận', in_progress: 'Đang thực hiện', completed: 'Hoàn tất', rejected: 'Từ chối', cancelled: 'Đã hủy' };
export const CATEGORY_LABEL = { fnb: 'Ăn uống', laundry: 'Giặt là', room: 'Dịch vụ phòng', spa: 'Spa & Tiện ích', transport: 'Đưa đón' };
export const CATEGORY_DEPT = { fnb: 'restaurant', laundry: 'laundry', room: 'housekeeping', spa: 'spa', transport: 'transport' };

// Chuyển trạng thái yêu cầu dịch vụ hợp lệ
export const SR_TRANSITIONS = {
  new: ['received', 'confirming', 'confirmed', 'rejected', 'cancelled'],
  received: ['confirming', 'confirmed', 'in_progress', 'rejected', 'cancelled'],
  confirming: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['in_progress', 'completed', 'cancelled'],
  in_progress: ['completed'],
  completed: [], rejected: [], cancelled: [],
};
// Chuyển trạng thái booking hợp lệ (phía khách sạn)
export const BOOKING_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['completed'],
  completed: [], cancelled: [], no_show: [],
};

export const money = (n) => (n == null ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫');
export { J, all, get, run };
