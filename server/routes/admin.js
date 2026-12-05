// API Admin Dashboard – quản trị nội bộ VIVIA, phân quyền theo admin_role
import { GET, POST, PUT, DELETE } from '../router.js';
import { all, get, run, tx, J } from '../db.js';
import {
  bad, notFound, conflict, todayVN, nowVN, addDays, isDate, randCode, hashPassword, validatePassword, isEmail, isPhone, str, int, oneOf, audit, notify,
  adminCan, BOOKING_STATUS, PAYMENT_STATUS, SR_STATUS, CATEGORY_LABEL, DEPT_LABEL, ADMIN_ROLE_LABEL, ADMIN_PERMS,
} from '../lib.js';
import { changeBookingStatus, generateReconciliations } from '../domain.js';
import { bookingView } from './public.js';

const A = (perm) => ({ auth: 'admin', perm: perm ? (ctx) => adminCan(ctx.user, perm) : undefined });
const like = (q) => `%${String(q || '').slice(0, 60)}%`;
const setting = (k, d) => J(get('SELECT value FROM settings WHERE key = ?', k)?.value, d);

// ---------- Tổng quan ----------
GET('/api/admin/overview', (ctx) => {
  const c = (sql, ...p) => get(sql, ...p).n || 0;
  const t = todayVN(), month = t.slice(0, 7);
  const out = {
    customers: c("SELECT COUNT(*) n FROM users WHERE role = 'customer'"),
    hotels: c('SELECT COUNT(*) n FROM hotels'), hotels_active: c("SELECT COUNT(*) n FROM hotels WHERE partner_status = 'active'"), hotels_pending: c("SELECT COUNT(*) n FROM hotels WHERE partner_status = 'pending'"),
    rooms: c("SELECT SUM(rt.total_rooms) n FROM room_types rt JOIN hotels h ON h.id = rt.hotel_id WHERE h.partner_status = 'active' AND rt.status = 'active'"),
    bookings: c('SELECT COUNT(*) n FROM bookings'), bookings_success: c("SELECT COUNT(*) n FROM bookings WHERE status IN ('confirmed','checked_in','completed')"),
    bookings_cancelled: c("SELECT COUNT(*) n FROM bookings WHERE status = 'cancelled'"), bookings_pending: c("SELECT COUNT(*) n FROM bookings WHERE status = 'pending'"),
    gmv: c("SELECT SUM(total) n FROM bookings WHERE status IN ('confirmed','checked_in','completed')"),
    commission_total: c("SELECT SUM(amount) n FROM commissions WHERE status = 'confirmed'"),
    commission_month: c("SELECT SUM(amount) n FROM commissions WHERE status = 'confirmed' AND period = ?", month),
    ad_revenue: c("SELECT SUM(fee) n FROM ad_campaigns WHERE payment_status = 'paid'"),
    requests: c('SELECT COUNT(*) n FROM service_requests'), requests_open: c("SELECT COUNT(*) n FROM service_requests WHERE status IN ('new','received','confirming','confirmed','in_progress')"),
    request_completion: (() => { const r = get("SELECT SUM(status = 'completed') d, SUM(status IN ('completed','rejected','cancelled')) f FROM service_requests"); return r.f ? Math.round((r.d / r.f) * 100) : 0; })(),
    avg_handle_minutes: Math.round(get("SELECT AVG((julianday(completed_at) - julianday(created_at)) * 1440) n FROM service_requests WHERE status = 'completed'").n || 0),
    tickets_open: c("SELECT COUNT(*) n FROM support_tickets WHERE status IN ('open','in_progress')"),
    reviews_pending: c("SELECT COUNT(*) n FROM reviews WHERE status = 'pending'"),
    refunds_pending: c("SELECT COUNT(*) n FROM refunds WHERE status = 'pending'"),
    series: all("SELECT substr(created_at,1,7) period, COUNT(*) bookings, SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END) gmv FROM bookings WHERE created_at >= ? GROUP BY period ORDER BY period", addDays(t, -180)),
    top_hotels: all("SELECT h.name, h.city, COUNT(b.id) bookings, SUM(CASE WHEN b.status != 'cancelled' THEN b.total ELSE 0 END) gmv FROM hotels h LEFT JOIN bookings b ON b.hotel_id = h.id GROUP BY h.id ORDER BY gmv DESC LIMIT 5"),
    recent_bookings: all('SELECT b.code, b.contact_name, b.total, b.status, b.created_at, h.name hotel_name FROM bookings b JOIN hotels h ON h.id = b.hotel_id ORDER BY b.id DESC LIMIT 6').map((b) => ({ ...b, status_label: BOOKING_STATUS[b.status] })),
  };
  return out;
}, A('overview'));

// ---------- Đối tác khách sạn ----------
GET('/api/admin/hotels', (ctx) => {
  const w = ['1=1']; const p = [];
  if (ctx.query.status) { w.push('partner_status = ?'); p.push(ctx.query.status); }
  if (ctx.query.city) { w.push('city = ?'); p.push(ctx.query.city); }
  if (ctx.query.q) { w.push('(name LIKE ? OR address LIKE ? OR rep_name LIKE ?)'); p.push(like(ctx.query.q), like(ctx.query.q), like(ctx.query.q)); }
  return all(`SELECT h.id, h.slug, h.name, h.city, h.stars, h.type, h.partner_status, h.verification_status, h.commission_rate, h.service_commission_rate, h.rep_name, h.featured, h.is_demo,
    (SELECT COUNT(*) FROM bookings b WHERE b.hotel_id = h.id) bookings, (SELECT SUM(total_rooms) FROM room_types WHERE hotel_id = h.id) rooms,
    (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.hotel_id = h.id AND r.status = 'published') rating FROM hotels h WHERE ${w.join(' AND ')} ORDER BY h.id`, ...p);
}, A('hotels'));
GET('/api/admin/hotels/:id', (ctx) => {
  const h = get('SELECT * FROM hotels WHERE id = ?', Number(ctx.params.id)); if (!h) throw notFound();
  return {
    ...h, policies: J(h.policies, {}), images: J(h.images, []),
    stats: get("SELECT COUNT(*) bookings, SUM(status = 'completed') completed, SUM(status = 'cancelled') cancelled, SUM(CASE WHEN status = 'completed' THEN total ELSE 0 END) revenue FROM bookings WHERE hotel_id = ?", h.id),
    commission: get("SELECT SUM(amount) n FROM commissions WHERE hotel_id = ? AND status = 'confirmed'", h.id).n || 0,
    staff: all('SELECT s.id, s.department, u.full_name, u.email, s.status FROM hotel_staff s JOIN users u ON u.id = s.user_id WHERE s.hotel_id = ?', h.id).map((s) => ({ ...s, department_label: DEPT_LABEL[s.department] })),
    ads: all('SELECT * FROM ad_campaigns WHERE hotel_id = ? ORDER BY id DESC', h.id),
    activity: all('SELECT action, actor_name, detail, created_at FROM audit_logs WHERE hotel_id = ? OR (entity = \'hotel\' AND entity_id = ?) ORDER BY id DESC LIMIT 30', h.id, String(h.id)),
  };
}, A('hotels'));
PUT('/api/admin/hotels/:id', (ctx) => {
  if (!adminCan(ctx.user, '*') && !['ops'].includes(ctx.user.admin_role) && !(ctx.user.admin_role === 'marketing' && Object.keys(ctx.body).every((k) => k === 'featured'))) throw bad('Bạn chỉ có quyền xem hồ sơ đối tác');
  const h = get('SELECT * FROM hotels WHERE id = ?', Number(ctx.params.id)); if (!h) throw notFound();
  const b = ctx.body;
  const cr = b.commission_rate != null ? Number(b.commission_rate) : h.commission_rate;
  if (!(cr >= 18 && cr <= 20)) throw bad('Hoa hồng đặt phòng phải trong khoảng 18–20% theo khung đàm phán');
  const scr = b.service_commission_rate != null ? Number(b.service_commission_rate) : h.service_commission_rate;
  if (!(scr >= 0 && scr <= 30)) throw bad('Hoa hồng dịch vụ phải trong khoảng 0–30%');
  if ((cr !== h.commission_rate || scr !== h.service_commission_rate) && ctx.user.admin_role !== 'super_admin') throw bad('Chỉ Quản trị cấp cao được thay đổi mức hoa hồng');
  const ps = b.partner_status ? oneOf(b.partner_status, ['pending', 'active', 'suspended', 'terminated']) : h.partner_status;
  const vs = b.verification_status ? oneOf(b.verification_status, ['unverified', 'submitted', 'verified', 'rejected']) : h.verification_status;
  if (ps === 'active' && vs !== 'verified') throw bad('Cần xác minh hồ sơ trước khi kích hoạt hợp tác');
  run(`UPDATE hotels SET partner_status=?, verification_status=?, commission_rate=?, service_commission_rate=?, rep_name=?, rep_phone=?, rep_email=?, contract_terms=?, contract_start=?, featured=? WHERE id = ?`,
    ps, vs, cr, scr, str(b.rep_name, { max: 100 }) ?? h.rep_name, b.rep_phone ?? h.rep_phone, b.rep_email ?? h.rep_email, str(b.contract_terms, { max: 3000 }) ?? h.contract_terms,
    b.contract_start ?? h.contract_start, b.featured != null ? (b.featured ? 1 : 0) : h.featured, h.id);
  audit(ctx, 'hotel.update', 'hotel', h.id, { partner_status: ps, verification_status: vs, commission_rate: cr, service_commission_rate: scr });
}, A('hotels'));
POST('/api/admin/hotels', (ctx) => {
  if (!['super_admin', 'ops'].includes(ctx.user.admin_role)) throw bad('Bạn không có quyền tạo đối tác');
  const b = ctx.body;
  const name = str(b.name, { name: 'Tên khách sạn', required: true, min: 3, max: 150 });
  const city = oneOf(b.city, all('SELECT slug FROM destinations').map((d) => d.slug), 'Thành phố');
  const email = String(b.manager_email || '').trim().toLowerCase(); if (!isEmail(email)) throw bad('Email tài khoản quản lý không hợp lệ');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw conflict('Email quản lý đã tồn tại');
  validatePassword(b.manager_password);
  const slug = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + randCode(3).toLowerCase();
  return tx(() => {
    const r = run(`INSERT INTO hotels (slug, name, city, district, address, stars, type, phone, email, rep_name, rep_phone, rep_email, commission_rate, partner_status, verification_status, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'pending','submitted',?)`, slug, name, city, str(b.district, { max: 60 }), str(b.address, { name: 'Địa chỉ', required: true, max: 200 }),
      b.stars ? int(b.stars, { min: 1, max: 5 }) : null, oneOf(b.type || 'hotel', ['hotel', 'resort', 'homestay', 'apartment', 'villa']), b.phone || null, email, str(b.rep_name, { max: 100 }), b.rep_phone || null, email, Number(setting('default_commission', 18)) || 18, nowVN());
    const hid = Number(r.lastInsertRowid);
    const u = run("INSERT INTO users (email, password_hash, full_name, role, created_at) VALUES (?,?,?, 'hotel_staff', ?)", email, hashPassword(b.manager_password), str(b.rep_name, { max: 100 }) || 'Quản lý ' + name, nowVN());
    run("INSERT INTO hotel_staff (user_id, hotel_id, department, title) VALUES (?,?, 'manager', 'Quản lý')", Number(u.lastInsertRowid), hid);
    audit(ctx, 'hotel.create', 'hotel', hid, name);
    return { id: hid };
  });
}, A('hotels'));

// ---------- Khách hàng ----------
GET('/api/admin/customers', (ctx) => all(`SELECT u.id, u.email, u.full_name, u.phone, u.status, u.created_at, u.last_login_at, u.is_demo,
  (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) bookings, (SELECT SUM(total) FROM bookings b WHERE b.user_id = u.id AND b.status = 'completed') spent,
  (SELECT COUNT(*) FROM service_requests r WHERE r.user_id = u.id) requests FROM users u WHERE u.role = 'customer' AND (u.full_name LIKE ? OR u.email LIKE ? OR IFNULL(u.phone,'') LIKE ?) ORDER BY u.id DESC LIMIT 300`,
  like(ctx.query.q), like(ctx.query.q), like(ctx.query.q)), A('customers'));
GET('/api/admin/customers/:id', (ctx) => {
  const u = get("SELECT id, email, full_name, phone, status, created_at, last_login_at FROM users WHERE id = ? AND role = 'customer'", Number(ctx.params.id)); if (!u) throw notFound();
  return {
    ...u, profile: get('SELECT * FROM customers WHERE user_id = ?', u.id),
    bookings: all('SELECT b.code, b.checkin, b.checkout, b.status, b.total, h.name hotel_name FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.user_id = ? ORDER BY b.id DESC', u.id).map((b) => ({ ...b, status_label: BOOKING_STATUS[b.status] })),
    requests: all('SELECT r.code, r.category, r.status, r.created_at, s.name service_name, h.name hotel_name FROM service_requests r JOIN services s ON s.id = r.service_id JOIN hotels h ON h.id = r.hotel_id WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 50', u.id).map((r) => ({ ...r, status_label: SR_STATUS[r.status] })),
    tickets: all('SELECT code, subject, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY id DESC', u.id),
  };
}, A('customers'));
PUT('/api/admin/customers/:id', (ctx) => {
  const u = get("SELECT * FROM users WHERE id = ? AND role = 'customer'", Number(ctx.params.id)); if (!u) throw notFound();
  const status = oneOf(ctx.body.status, ['active', 'locked'], 'Trạng thái');
  run('UPDATE users SET status = ? WHERE id = ?', status, u.id);
  if (status === 'locked') run('DELETE FROM sessions WHERE user_id = ?', u.id);
  audit(ctx, 'customer.' + status, 'user', u.id, ctx.body.reason);
}, A('customers'));

// ---------- Booking ----------
GET('/api/admin/bookings', (ctx) => {
  const q = ctx.query; const w = ['1=1']; const p = [];
  if (q.status) { w.push('b.status = ?'); p.push(q.status); }
  if (q.hotel_id) { w.push('b.hotel_id = ?'); p.push(Number(q.hotel_id)); }
  if (q.payment) { w.push('p.status = ?'); p.push(q.payment); }
  if (q.q) { w.push('(b.code LIKE ? OR b.contact_name LIKE ? OR b.contact_email LIKE ?)'); p.push(like(q.q), like(q.q), like(q.q)); }
  return all(`SELECT b.id, b.code, b.contact_name, b.contact_email, b.checkin, b.checkout, b.total, b.status, b.created_at, b.is_demo, h.name hotel_name, p.status payment_status, p.method payment_method
    FROM bookings b JOIN hotels h ON h.id = b.hotel_id LEFT JOIN payments p ON p.id = (SELECT MAX(id) FROM payments WHERE booking_id = b.id) WHERE ${w.join(' AND ')} ORDER BY b.id DESC LIMIT 400`, ...p)
    .map((b) => ({ ...b, status_label: BOOKING_STATUS[b.status], payment_label: PAYMENT_STATUS[b.payment_status] }));
}, A('bookings'));
GET('/api/admin/bookings/:code', (ctx) => {
  const b = get('SELECT * FROM bookings WHERE code = ?', ctx.params.code); if (!b) throw notFound();
  return { ...bookingView(b), id: b.id, history: all('SELECT * FROM booking_history WHERE booking_id = ? ORDER BY id', b.id), payments: all('SELECT * FROM payments WHERE booking_id = ?', b.id),
    refunds_detail: all('SELECT * FROM refunds WHERE booking_id = ?', b.id), commissions: all('SELECT * FROM commissions WHERE booking_id = ?', b.id),
    requests: all('SELECT r.code, r.status, r.category, s.name service_name, r.created_at FROM service_requests r JOIN services s ON s.id = r.service_id WHERE r.booking_id = ?', b.id).map((r) => ({ ...r, status_label: SR_STATUS[r.status] })),
    audit: all("SELECT * FROM audit_logs WHERE entity = 'booking' AND entity_id = ? ORDER BY id", b.code) };
}, A('bookings'));
POST('/api/admin/bookings/:code/cancel', (ctx) => {
  if (!['super_admin', 'ops'].includes(ctx.user.admin_role)) throw bad('Bạn không có quyền hủy booking');
  const b = get('SELECT * FROM bookings WHERE code = ?', ctx.params.code); if (!b) throw notFound();
  if (!ctx.body.note) throw bad('Vui lòng ghi lý do hủy');
  return changeBookingStatus(ctx, b, 'cancelled', { note: str(ctx.body.note, { max: 500 }) });
}, A('bookings'));

// ---------- Yêu cầu dịch vụ (toàn sàn) ----------
GET('/api/admin/requests', (ctx) => {
  const q = ctx.query; const w = ['1=1']; const p = [];
  if (q.hotel_id) { w.push('r.hotel_id = ?'); p.push(Number(q.hotel_id)); }
  if (q.category) { w.push('r.category = ?'); p.push(q.category); }
  if (q.status) { w.push('r.status = ?'); p.push(q.status); }
  const rows = all(`SELECT r.id, r.code, r.category, r.status, r.created_at, r.updated_at, r.completed_at, r.estimated_cost, r.confirmed_cost, r.rating, s.name service_name, h.name hotel_name, b.code booking_code, b.contact_name
    FROM service_requests r JOIN services s ON s.id = r.service_id JOIN hotels h ON h.id = r.hotel_id JOIN bookings b ON b.id = r.booking_id WHERE ${w.join(' AND ')} ORDER BY r.id DESC LIMIT 400`, ...p)
    .map((r) => ({ ...r, status_label: SR_STATUS[r.status], category_label: CATEGORY_LABEL[r.category] }));
  const perf = all(`SELECT h.name hotel_name, COUNT(r.id) total, SUM(r.status = 'completed') completed, SUM(r.status = 'rejected') rejected,
    SUM(r.status IN ('new') AND r.created_at < datetime(?, '-30 minutes')) overdue, ROUND(AVG(CASE WHEN r.status = 'completed' THEN (julianday(r.completed_at) - julianday(r.created_at)) * 1440 END)) avg_minutes, ROUND(AVG(r.rating),1) rating
    FROM hotels h JOIN service_requests r ON r.hotel_id = h.id GROUP BY h.id ORDER BY total DESC`, nowVN());
  const complaints = all("SELECT code, subject, status, booking_code, created_at FROM support_tickets WHERE category = 'service_complaint' ORDER BY id DESC LIMIT 20");
  return { requests: rows, performance: perf, complaints };
}, A('services'));
GET('/api/admin/requests/:id', (ctx) => {
  const r = get('SELECT r.*, s.name service_name, h.name hotel_name, b.code booking_code FROM service_requests r JOIN services s ON s.id = r.service_id JOIN hotels h ON h.id = r.hotel_id JOIN bookings b ON b.id = r.booking_id WHERE r.id = ?', Number(ctx.params.id));
  if (!r) throw notFound();
  return { ...r, status_label: SR_STATUS[r.status], category_label: CATEGORY_LABEL[r.category], history: all('SELECT * FROM service_request_history WHERE request_id = ? ORDER BY id', r.id).map((x) => ({ ...x, to_label: SR_STATUS[x.to_status] })) };
}, A('services'));

// ---------- Giao dịch, hoa hồng, đối soát ----------
GET('/api/admin/transactions', (ctx) => {
  const period = /^\d{4}-\d{2}$/.test(ctx.query.period || '') ? ctx.query.period : null;
  const pf = period ? ' AND substr(x.created_at,1,7) = ?' : ''; const pp = period ? [period] : [];
  return {
    period,
    payments: all(`SELECT x.*, b.code, h.name hotel_name FROM payments x JOIN bookings b ON b.id = x.booking_id JOIN hotels h ON h.id = b.hotel_id WHERE 1=1${pf} ORDER BY x.id DESC LIMIT 300`, ...pp).map((p) => ({ ...p, status_label: PAYMENT_STATUS[p.status] })),
    refunds: all(`SELECT x.*, b.code, h.name hotel_name FROM refunds x JOIN bookings b ON b.id = x.booking_id JOIN hotels h ON h.id = b.hotel_id WHERE 1=1${pf} ORDER BY x.id DESC`, ...pp),
    commissions: all(`SELECT x.*, h.name hotel_name, b.code booking_code, r.code request_code FROM commissions x JOIN hotels h ON h.id = x.hotel_id LEFT JOIN bookings b ON b.id = x.booking_id LEFT JOIN service_requests r ON r.id = x.service_request_id WHERE 1=1${period ? ' AND x.period = ?' : ''} ORDER BY x.id DESC LIMIT 300`, ...pp),
    ads: all(`SELECT x.*, h.name hotel_name FROM ad_campaigns x JOIN hotels h ON h.id = x.hotel_id WHERE 1=1${pf} ORDER BY x.id DESC`, ...pp),
    reconciliations: all('SELECT x.*, h.name hotel_name FROM reconciliations x JOIN hotels h ON h.id = x.hotel_id ORDER BY x.period DESC, h.name'),
    summary: {
      booking_commission: get(`SELECT SUM(amount) n FROM commissions x WHERE type = 'booking' AND status = 'confirmed'${period ? ' AND period = ?' : ''}`, ...pp).n || 0,
      service_commission: get(`SELECT SUM(amount) n FROM commissions x WHERE type = 'service' AND status = 'confirmed'${period ? ' AND period = ?' : ''}`, ...pp).n || 0,
      ad_fees: get(`SELECT SUM(fee) n FROM ad_campaigns x WHERE payment_status = 'paid'${pf}`, ...pp).n || 0,
      prepaid: get(`SELECT SUM(amount) n FROM payments x WHERE status = 'paid' AND method != 'pay_at_hotel'${pf}`, ...pp).n || 0,
      refunds_pending: get("SELECT SUM(amount) n FROM refunds WHERE status = 'pending'").n || 0,
    },
  };
}, A('transactions'));
POST('/api/admin/refunds/:id', (ctx) => {
  if (!adminCan(ctx.user, 'transactions.write')) throw bad('Bạn không có quyền xử lý hoàn tiền');
  const r = get("SELECT * FROM refunds WHERE id = ? AND status = 'pending'", Number(ctx.params.id)); if (!r) throw notFound('Khoản hoàn tiền không tồn tại hoặc đã xử lý');
  const to = oneOf(ctx.body.action, ['completed', 'rejected'], 'Thao tác');
  tx(() => {
    run('UPDATE refunds SET status = ?, processed_at = ?, processed_by = ? WHERE id = ?', to, nowVN(), ctx.user.id, r.id);
    if (to === 'completed' && r.payment_id) {
      const p = get('SELECT * FROM payments WHERE id = ?', r.payment_id);
      run('UPDATE payments SET status = ? WHERE id = ?', r.amount >= p.amount ? 'refunded' : 'partially_refunded', p.id);
    }
    const b = get('SELECT user_id, code FROM bookings WHERE id = ?', r.booking_id);
    notify({ userId: b.user_id, bookingId: r.booking_id, title: to === 'completed' ? `Đã hoàn tiền cho booking ${b.code}` : `Yêu cầu hoàn tiền booking ${b.code} cần bổ sung thông tin`, body: to === 'completed' ? `Số tiền ${new Intl.NumberFormat('vi-VN').format(r.amount)} ₫ (giao dịch sandbox)` : str(ctx.body.note, { max: 300 }), link: `#/booking/${b.code}` });
    audit(ctx, 'refund.' + to, 'refund', r.id, { amount: r.amount });
  });
}, A('transactions'));
POST('/api/admin/reconciliations/generate', (ctx) => {
  if (!adminCan(ctx.user, 'transactions.write')) throw bad('Bạn không có quyền tạo đối soát');
  const period = String(ctx.body.period || '');
  if (!/^\d{4}-\d{2}$/.test(period)) throw bad('Kỳ đối soát không hợp lệ (YYYY-MM)');
  const n = generateReconciliations(period);
  audit(ctx, 'reconciliation.generate', 'reconciliation', period, { hotels: n });
  return { generated: n };
}, A('transactions'));
PUT('/api/admin/reconciliations/:id', (ctx) => {
  if (!adminCan(ctx.user, 'transactions.write')) throw bad('Bạn không có quyền cập nhật đối soát');
  const r = get('SELECT * FROM reconciliations WHERE id = ?', Number(ctx.params.id)); if (!r) throw notFound();
  const to = oneOf(ctx.body.status, ['draft', 'sent', 'settled'], 'Trạng thái');
  const allowed = { draft: ['sent'], sent: ['draft'], confirmed: ['settled'], disputed: ['draft', 'sent'], settled: [] };
  if (!allowed[r.status].includes(to)) throw bad('Không thể chuyển trạng thái đối soát này');
  run('UPDATE reconciliations SET status = ?, note = COALESCE(?, note), updated_at = ? WHERE id = ?', to, str(ctx.body.note, { max: 1000 }), nowVN(), r.id);
  if (to === 'sent') notify({ audience: 'hotel', hotelId: r.hotel_id, title: `VIVIA đã gửi bảng đối soát kỳ ${r.period}`, body: 'Vui lòng kiểm tra và xác nhận', link: '#/hd/finance' });
  audit(ctx, 'reconciliation.' + to, 'reconciliation', r.id);
}, A('transactions'));

// ---------- Khuyến mãi, voucher, quảng cáo ----------
GET('/api/admin/promotions', () => ({
  promotions: all('SELECT p.*, h.name hotel_name FROM promotions p LEFT JOIN hotels h ON h.id = p.hotel_id ORDER BY p.id DESC'),
  vouchers: all('SELECT v.*, h.name hotel_name FROM vouchers v LEFT JOIN hotels h ON h.id = v.hotel_id ORDER BY v.id DESC'),
  ads: all('SELECT a.*, h.name hotel_name FROM ad_campaigns a JOIN hotels h ON h.id = a.hotel_id ORDER BY a.id DESC'),
  ad_package: setting('ad_package', { name: 'Gói quảng bá 30 ngày (thử nghiệm)', fee: 3000000, days: 30 }),
  hotels: all("SELECT id, name FROM hotels WHERE partner_status = 'active' ORDER BY name"),
}), A('promotions'));
function promoInput(b) {
  if (!isDate(b.valid_from) || !isDate(b.valid_to) || b.valid_to < b.valid_from) throw bad('Thời hạn không hợp lệ');
  if (b.image && !/^https:\/\/images\.unsplash\.com\//.test(b.image)) throw bad('Ảnh phải là đường dẫn https://images.unsplash.com/...');
  return {
    title: str(b.title, { name: 'Tiêu đề', required: true, max: 120 }), type: oneOf(b.type, ['new_customer', 'code', 'seasonal', 'weekend', 'hotel', 'package'], 'Loại'),
    description: str(b.description, { max: 1000 }), conditions: str(b.conditions, { name: 'Điều kiện áp dụng', required: true, max: 1000 }), discount_text: str(b.discount_text, { name: 'Mức giảm', required: true, max: 60 }),
    hotel_id: b.hotel_id ? Number(b.hotel_id) : null, voucher_code: str(b.voucher_code, { max: 30 }), valid_from: b.valid_from, valid_to: b.valid_to, image: b.image || null,
    sponsored: b.sponsored ? 1 : 0, active: b.active === false || b.active === 0 ? 0 : 1,
  };
}
POST('/api/admin/promotions', (ctx) => {
  const v = promoInput(ctx.body);
  const r = run('INSERT INTO promotions (title, type, description, conditions, discount_text, hotel_id, voucher_code, valid_from, valid_to, image, sponsored, active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    v.title, v.type, v.description, v.conditions, v.discount_text, v.hotel_id, v.voucher_code, v.valid_from, v.valid_to, v.image, v.sponsored, v.active);
  audit(ctx, 'promotion.create', 'promotion', r.lastInsertRowid, v.title);
}, A('promotions'));
PUT('/api/admin/promotions/:id', (ctx) => {
  const p = get('SELECT * FROM promotions WHERE id = ?', Number(ctx.params.id)); if (!p) throw notFound();
  const v = promoInput({ ...p, ...ctx.body });
  run('UPDATE promotions SET title=?, type=?, description=?, conditions=?, discount_text=?, hotel_id=?, voucher_code=?, valid_from=?, valid_to=?, image=?, sponsored=?, active=? WHERE id = ?',
    v.title, v.type, v.description, v.conditions, v.discount_text, v.hotel_id, v.voucher_code, v.valid_from, v.valid_to, v.image, v.sponsored, v.active, p.id);
  audit(ctx, 'promotion.update', 'promotion', p.id, v.title);
}, A('promotions'));
function voucherInput(b) {
  if (!isDate(b.valid_from) || !isDate(b.valid_to) || b.valid_to < b.valid_from) throw bad('Thời hạn không hợp lệ');
  const code = String(b.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,20}$/.test(code)) throw bad('Mã voucher gồm 4–20 ký tự chữ/số');
  const type = oneOf(b.discount_type, ['percent', 'fixed'], 'Loại giảm giá');
  return {
    code, title: str(b.title, { name: 'Tên voucher', required: true, max: 120 }), description: str(b.description, { max: 500 }), discount_type: type,
    discount_value: int(b.discount_value, { name: 'Mức giảm', required: true, min: 1, max: type === 'percent' ? 90 : 50000000 }),
    max_discount: b.max_discount ? int(b.max_discount, { min: 1000, max: 50000000 }) : null, min_order: int(b.min_order, { min: 0, max: 1e9, def: 0 }),
    hotel_id: b.hotel_id ? Number(b.hotel_id) : null, valid_from: b.valid_from, valid_to: b.valid_to, usage_limit: b.usage_limit ? int(b.usage_limit, { min: 1, max: 1e6 }) : null,
    new_customer_only: b.new_customer_only ? 1 : 0, weekend_only: b.weekend_only ? 1 : 0, funded_by: oneOf(b.funded_by || 'vivia', ['vivia', 'hotel']), active: b.active === false || b.active === 0 ? 0 : 1,
  };
}
POST('/api/admin/vouchers', (ctx) => {
  const v = voucherInput(ctx.body);
  if (get('SELECT 1 FROM vouchers WHERE code = ?', v.code)) throw conflict('Mã voucher đã tồn tại');
  run('INSERT INTO vouchers (code, title, description, discount_type, discount_value, max_discount, min_order, hotel_id, valid_from, valid_to, usage_limit, new_customer_only, weekend_only, funded_by, active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    v.code, v.title, v.description, v.discount_type, v.discount_value, v.max_discount, v.min_order, v.hotel_id, v.valid_from, v.valid_to, v.usage_limit, v.new_customer_only, v.weekend_only, v.funded_by, v.active);
  audit(ctx, 'voucher.create', 'voucher', v.code);
}, A('promotions'));
PUT('/api/admin/vouchers/:id', (ctx) => {
  const x = get('SELECT * FROM vouchers WHERE id = ?', Number(ctx.params.id)); if (!x) throw notFound();
  const v = voucherInput({ ...x, ...ctx.body, code: x.code });
  run('UPDATE vouchers SET title=?, description=?, discount_type=?, discount_value=?, max_discount=?, min_order=?, hotel_id=?, valid_from=?, valid_to=?, usage_limit=?, new_customer_only=?, weekend_only=?, funded_by=?, active=? WHERE id = ?',
    v.title, v.description, v.discount_type, v.discount_value, v.max_discount, v.min_order, v.hotel_id, v.valid_from, v.valid_to, v.usage_limit, v.new_customer_only, v.weekend_only, v.funded_by, v.active, x.id);
  audit(ctx, 'voucher.update', 'voucher', x.code);
}, A('promotions'));
POST('/api/admin/ads', (ctx) => {
  const b = ctx.body;
  const pkg = setting('ad_package', { name: 'Gói quảng bá 30 ngày (thử nghiệm)', fee: 3000000, days: 30 });
  const h = get("SELECT id FROM hotels WHERE id = ? AND partner_status = 'active'", Number(b.hotel_id)); if (!h) throw bad('Khách sạn không hợp lệ');
  if (!isDate(b.start_date)) throw bad('Ngày bắt đầu không hợp lệ');
  const placement = oneOf(b.placement || 'home_featured', ['home_featured', 'search_top'], 'Vị trí');
  const end = addDays(b.start_date, pkg.days - 1);
  if (get("SELECT 1 FROM ad_campaigns WHERE hotel_id = ? AND placement = ? AND status IN ('scheduled','running') AND NOT (end_date < ? OR start_date > ?)", h.id, placement, b.start_date, end)) throw conflict('Khách sạn đã có gói quảng bá trùng thời gian ở vị trí này');
  run('INSERT INTO ad_campaigns (hotel_id, package_name, fee, days, start_date, end_date, placement, status, payment_status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    h.id, pkg.name, pkg.fee, pkg.days, b.start_date, end, placement, b.start_date <= todayVN() ? 'running' : 'scheduled', b.paid ? 'paid' : 'unpaid', nowVN());
  audit(ctx, 'ad.create', 'ad_campaign', h.id, { placement, start: b.start_date, fee: pkg.fee });
}, A('promotions'));
PUT('/api/admin/ads/:id', (ctx) => {
  const a = get('SELECT * FROM ad_campaigns WHERE id = ?', Number(ctx.params.id)); if (!a) throw notFound();
  const status = ctx.body.status ? oneOf(ctx.body.status, ['scheduled', 'running', 'ended', 'cancelled']) : a.status;
  const pay = ctx.body.payment_status ? oneOf(ctx.body.payment_status, ['unpaid', 'paid']) : a.payment_status;
  run('UPDATE ad_campaigns SET status = ?, payment_status = ? WHERE id = ?', status, pay, a.id);
  audit(ctx, 'ad.update', 'ad_campaign', a.id, { status, pay });
}, A('promotions'));

// ---------- CMS ----------
GET('/api/admin/cms', () => ({
  content: Object.fromEntries(all('SELECT key, value, updated_at, updated_by FROM cms_content').map((r) => [r.key, { value: J(r.value), updated_at: r.updated_at, updated_by: r.updated_by }])),
  destinations: all('SELECT * FROM destinations ORDER BY sort').map((d) => ({ ...d, areas: J(d.areas, []), activities: J(d.activities, []) })),
  hotels: all("SELECT id, name, featured FROM hotels WHERE partner_status = 'active' ORDER BY name"),
}), A('cms'));
PUT('/api/admin/cms/:key', (ctx) => {
  const key = oneOf(ctx.params.key, ['hero', 'banners', 'why', 'mystay_intro', 'faq', 'footer', 'pages', 'seo', 'featured_hotels', 'articles'], 'Mục nội dung');
  const value = ctx.body.value;
  if (value == null || JSON.stringify(value).length > 200000) throw bad('Nội dung không hợp lệ');
  run('INSERT INTO cms_content (key, value, updated_at, updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by', key, JSON.stringify(value), nowVN(), ctx.user.full_name);
  audit(ctx, 'cms.update', 'cms', key);
}, A('cms'));
PUT('/api/admin/destinations/:slug', (ctx) => {
  const d = get('SELECT * FROM destinations WHERE slug = ?', ctx.params.slug); if (!d) throw notFound();
  const b = ctx.body;
  if (b.image && !/^https:\/\/images\.unsplash\.com\//.test(b.image)) throw bad('Ảnh phải là đường dẫn https://images.unsplash.com/...');
  run('UPDATE destinations SET short_description = ?, description = ?, image = ?, featured = ?, sort = ? WHERE slug = ?',
    str(b.short_description, { max: 200 }) ?? d.short_description, str(b.description, { max: 3000 }) ?? d.description, b.image || d.image, b.featured != null ? (b.featured ? 1 : 0) : d.featured, b.sort != null ? Number(b.sort) : d.sort, d.slug);
  audit(ctx, 'destination.update', 'destination', d.slug);
}, A('cms'));

// ---------- Hỗ trợ & đánh giá ----------
GET('/api/admin/tickets', (ctx) => {
  const w = ['1=1']; const p = [];
  if (ctx.query.status) { w.push('t.status = ?'); p.push(ctx.query.status); }
  if (ctx.query.category) { w.push('t.category = ?'); p.push(ctx.query.category); }
  return all(`SELECT t.*, h.name hotel_name, (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) messages FROM support_tickets t LEFT JOIN hotels h ON h.id = t.hotel_id WHERE ${w.join(' AND ')} ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, t.id DESC`, ...p);
}, A('support'));
GET('/api/admin/tickets/:code', (ctx) => {
  const t = get('SELECT t.*, h.name hotel_name FROM support_tickets t LEFT JOIN hotels h ON h.id = t.hotel_id WHERE code = ?', ctx.params.code); if (!t) throw notFound();
  return { ...t, messages: all('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id', t.id), history: all("SELECT action, actor_name, created_at FROM audit_logs WHERE entity = 'ticket' AND entity_id = ? ORDER BY id", t.code) };
}, A('support'));
POST('/api/admin/tickets/:code', (ctx) => {
  const t = get('SELECT * FROM support_tickets WHERE code = ?', ctx.params.code); if (!t) throw notFound();
  const msg = str(ctx.body.message, { max: 3000 });
  const status = ctx.body.status ? oneOf(ctx.body.status, ['open', 'in_progress', 'resolved', 'closed']) : (msg ? 'in_progress' : t.status);
  tx(() => {
    if (msg) run('INSERT INTO ticket_messages (ticket_id, author_user_id, author_name, is_staff, message, created_at) VALUES (?,?,?,1,?,?)', t.id, ctx.user.id, 'VIVIA Hỗ trợ · ' + ctx.user.full_name, msg, nowVN());
    run('UPDATE support_tickets SET status = ?, priority = COALESCE(?, priority), updated_at = ? WHERE id = ?', status, ctx.body.priority || null, nowVN(), t.id);
    if (t.user_id && msg) notify({ userId: t.user_id, title: `VIVIA đã phản hồi yêu cầu ${t.code}`, body: t.subject, link: '#/support' });
  });
  audit(ctx, msg ? 'ticket.reply' : 'ticket.status', 'ticket', t.code, { status });
}, A('support'));
GET('/api/admin/reviews', (ctx) => {
  const w = ['1=1']; const p = [];
  if (ctx.query.status) { w.push('r.status = ?'); p.push(ctx.query.status); }
  return all(`SELECT r.*, h.name hotel_name FROM reviews r JOIN hotels h ON h.id = r.hotel_id WHERE ${w.join(' AND ')} ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.id DESC LIMIT 300`, ...p);
}, A('reviews'));
PUT('/api/admin/reviews/:id', (ctx) => {
  const r = get('SELECT * FROM reviews WHERE id = ?', Number(ctx.params.id)); if (!r) throw notFound();
  const status = oneOf(ctx.body.status, ['pending', 'published', 'hidden'], 'Trạng thái');
  run('UPDATE reviews SET status = ? WHERE id = ?', status, r.id);
  if (r.user_id && status !== r.status) notify({ userId: r.user_id, title: status === 'published' ? 'Đánh giá của bạn đã được đăng' : 'Đánh giá của bạn chưa được đăng', body: status === 'hidden' ? (str(ctx.body.reason, { max: 300 }) || 'Nội dung chưa phù hợp tiêu chuẩn cộng đồng') : null, link: '#/account/reviews' });
  audit(ctx, 'review.' + status, 'review', r.id, ctx.body.reason);
}, A('reviews'));

// ---------- Báo cáo ----------
GET('/api/admin/reports', () => ({
  business: all(`SELECT substr(checkin,1,7) period, COUNT(*) bookings, SUM(status = 'cancelled') cancelled, SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END) gmv,
    (SELECT SUM(amount) FROM commissions c WHERE c.period = substr(b.checkin,1,7) AND c.status = 'confirmed') commission FROM bookings b GROUP BY period ORDER BY period`),
  by_city: all("SELECT d.name city, COUNT(b.id) bookings, SUM(CASE WHEN b.status != 'cancelled' THEN b.total ELSE 0 END) gmv FROM destinations d LEFT JOIN hotels h ON h.city = d.slug LEFT JOIN bookings b ON b.hotel_id = h.id GROUP BY d.slug ORDER BY gmv DESC"),
  marketing: {
    vouchers: all('SELECT code, title, used_count, usage_limit, (SELECT SUM(discount) FROM bookings b WHERE b.voucher_code = v.code) discount_total FROM vouchers v ORDER BY used_count DESC'),
    promotions: all('SELECT title, views, clicks, sponsored FROM promotions ORDER BY clicks DESC'),
    ads: all('SELECT h.name hotel_name, a.placement, a.impressions, a.clicks, a.fee, a.status FROM ad_campaigns a JOIN hotels h ON h.id = a.hotel_id ORDER BY a.id DESC'),
    signups: all("SELECT substr(created_at,1,7) period, COUNT(*) n FROM users WHERE role = 'customer' GROUP BY period ORDER BY period"),
  },
  hotels: all(`SELECT h.name, h.city, COUNT(DISTINCT b.id) bookings, SUM(b.status = 'cancelled') cancelled,
    (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.hotel_id = h.id AND r.status = 'published') rating,
    (SELECT COUNT(*) FROM service_requests r WHERE r.hotel_id = h.id) requests FROM hotels h LEFT JOIN bookings b ON b.hotel_id = h.id GROUP BY h.id ORDER BY bookings DESC`),
  quality: all(`SELECT category, COUNT(*) total, SUM(status = 'completed') completed, SUM(status = 'rejected') rejected, ROUND(AVG(CASE WHEN status = 'completed' THEN (julianday(completed_at) - julianday(created_at)) * 1440 END)) avg_minutes, ROUND(AVG(rating),1) rating
    FROM service_requests GROUP BY category`).map((x) => ({ ...x, category_label: CATEGORY_LABEL[x.category] })),
}), A('reports'));

// ---------- Nhân sự VIVIA, nhật ký, cài đặt ----------
const SUPER = { auth: 'admin', perm: (ctx) => ctx.user.admin_role === 'super_admin' };
GET('/api/admin/users', () => ({ users: all("SELECT id, email, full_name, admin_role, status, last_login_at, created_at FROM users WHERE role = 'admin' ORDER BY id"), roles: ADMIN_ROLE_LABEL, permissions: ADMIN_PERMS }), SUPER);
POST('/api/admin/users', (ctx) => {
  const email = String(ctx.body.email || '').trim().toLowerCase(); if (!isEmail(email)) throw bad('Email không hợp lệ');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw conflict('Email đã tồn tại');
  validatePassword(ctx.body.password);
  const role = oneOf(ctx.body.admin_role, Object.keys(ADMIN_ROLE_LABEL), 'Vai trò');
  const r = run("INSERT INTO users (email, password_hash, full_name, role, admin_role, created_at) VALUES (?,?,?, 'admin', ?, ?)", email, hashPassword(ctx.body.password), str(ctx.body.full_name, { name: 'Họ tên', required: true, max: 100 }), role, nowVN());
  audit(ctx, 'admin_user.create', 'user', r.lastInsertRowid, { email, role });
}, SUPER);
PUT('/api/admin/users/:id', (ctx) => {
  const u = get("SELECT * FROM users WHERE id = ? AND role = 'admin'", Number(ctx.params.id)); if (!u) throw notFound();
  if (u.id === ctx.user.id) throw bad('Không thể tự thay đổi quyền của chính mình');
  const role = ctx.body.admin_role ? oneOf(ctx.body.admin_role, Object.keys(ADMIN_ROLE_LABEL)) : u.admin_role;
  const status = ctx.body.status ? oneOf(ctx.body.status, ['active', 'locked']) : u.status;
  run('UPDATE users SET admin_role = ?, status = ? WHERE id = ?', role, status, u.id);
  if (status === 'locked') run('DELETE FROM sessions WHERE user_id = ?', u.id);
  audit(ctx, 'admin_user.update', 'user', u.id, { role, status });
}, SUPER);
GET('/api/admin/audit', (ctx) => {
  const w = ['1=1']; const p = [];
  if (ctx.query.q) { w.push('(action LIKE ? OR actor_name LIKE ? OR entity_id LIKE ?)'); p.push(like(ctx.query.q), like(ctx.query.q), like(ctx.query.q)); }
  return all(`SELECT * FROM audit_logs WHERE ${w.join(' AND ')} ORDER BY id DESC LIMIT 300`, ...p);
}, SUPER);
GET('/api/admin/settings', () => Object.fromEntries(all('SELECT key, value FROM settings').map((r) => [r.key, J(r.value, r.value)])), SUPER);
PUT('/api/admin/settings', (ctx) => {
  const b = ctx.body;
  if (b.ad_package) {
    const fee = int(b.ad_package.fee, { min: 0, max: 1e9, name: 'Phí gói', required: true }), days = int(b.ad_package.days, { min: 1, max: 365, name: 'Số ngày', required: true });
    run("INSERT OR REPLACE INTO settings (key, value) VALUES ('ad_package', ?)", JSON.stringify({ name: str(b.ad_package.name, { max: 100 }) || 'Gói quảng bá', fee, days }));
  }
  if (b.default_commission != null) { const v = Number(b.default_commission); if (!(v >= 18 && v <= 20)) throw bad('Hoa hồng cơ sở phải trong khoảng 18–20%'); run("INSERT OR REPLACE INTO settings (key, value) VALUES ('default_commission', ?)", String(v)); }
  if (b.support_contact) run("INSERT OR REPLACE INTO settings (key, value) VALUES ('support_contact', ?)", JSON.stringify(b.support_contact));
  audit(ctx, 'settings.update', 'settings', null, b);
}, SUPER);
