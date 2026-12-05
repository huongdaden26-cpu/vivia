// API Hotel Dashboard – mọi truy vấn đều giới hạn theo ctx.staff.hotel_id
import { GET, POST, PUT } from '../router.js';
import { all, get, run, tx, J } from '../db.js';
import {
  bad, notFound, forbidden, conflict, todayVN, nowVN, addDays, isDate, dateRange, randCode, hashPassword, isEmail, isPhone, str, int, oneOf, audit,
  hotelCan, allowedCategories, BOOKING_STATUS, PAYMENT_STATUS, SR_STATUS, CATEGORY_LABEL, DEPT_LABEL, HOTEL_PERMS, validatePassword,
} from '../lib.js';
import { changeBookingStatus, cancelBooking, hotelUpdateRequest, cancellationFee, fmtDate } from '../domain.js';
import { AMENITIES } from './public.js';

const H = (perm) => ({ auth: 'hotel', perm: perm ? (ctx) => hotelCan(ctx.staff, perm) : undefined });
const hid = (ctx) => ctx.staff.hotel_id;
function catFilter(ctx, alias = 'r') {
  const cats = allowedCategories(ctx.staff);
  if (cats === null) return { sql: '', params: [] };
  if (!cats.length) return { sql: ' AND 0', params: [] };
  return { sql: ` AND ${alias}.category IN (${cats.map(() => '?').join(',')})`, params: cats };
}
function ownBooking(ctx, id) {
  const b = get('SELECT * FROM bookings WHERE id = ? AND hotel_id = ?', Number(id), hid(ctx));
  if (!b) throw notFound('Không tìm thấy booking thuộc khách sạn của bạn');
  return b;
}

// ---------- Tổng quan ----------
GET('/api/hotel/overview', (ctx) => {
  const h = hid(ctx), t = todayVN(), month = t.slice(0, 7);
  const c = (sql, ...p) => get(sql, ...p).n || 0;
  const cf = catFilter(ctx);
  const showMoney = hotelCan(ctx.staff, 'finance') || hotelCan(ctx.staff, 'reservations');
  const out = {
    hotel: get('SELECT id, name, slug, city, stars, partner_status FROM hotels WHERE id = ?', h),
    bookings: {
      total: c('SELECT COUNT(*) n FROM bookings WHERE hotel_id = ?', h),
      new: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND created_at >= datetime(?, '-7 days')", h, nowVN()),
      pending: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'pending'", h),
      arriving: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'confirmed' AND checkin BETWEEN ? AND ?", h, t, addDays(t, 7)),
      arriving_today: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'confirmed' AND checkin = ?", h, t),
      in_house: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'checked_in'", h),
      departing_today: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'checked_in' AND checkout = ?", h, t),
      completed: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'completed'", h),
      cancelled: c("SELECT COUNT(*) n FROM bookings WHERE hotel_id = ? AND status = 'cancelled'", h),
    },
    rooms: {
      total: c("SELECT SUM(total_rooms) n FROM room_types WHERE hotel_id = ? AND status = 'active'", h),
      occupied: c("SELECT SUM(rooms_qty) n FROM bookings WHERE hotel_id = ? AND status = 'checked_in'", h),
      sold_tonight: c('SELECT SUM(a.booked) n FROM room_availability a JOIN room_types rt ON rt.id = a.room_type_id WHERE rt.hotel_id = ? AND a.date = ?', h, t),
      available_tonight: c("SELECT SUM(CASE WHEN a.closed = 1 THEN 0 ELSE a.allotment - a.booked END) n FROM room_availability a JOIN room_types rt ON rt.id = a.room_type_id WHERE rt.hotel_id = ? AND a.date = ? AND rt.status = 'active'", h, t),
    },
    requests: {
      new: c(`SELECT COUNT(*) n FROM service_requests r WHERE hotel_id = ? AND status = 'new'${cf.sql}`, h, ...cf.params),
      processing: c(`SELECT COUNT(*) n FROM service_requests r WHERE hotel_id = ? AND status IN ('received','confirming','confirmed','in_progress')${cf.sql}`, h, ...cf.params),
      completed_today: c(`SELECT COUNT(*) n FROM service_requests r WHERE hotel_id = ? AND status = 'completed' AND substr(completed_at,1,10) = ?${cf.sql}`, h, t, ...cf.params),
      avg_minutes: Math.round(get(`SELECT AVG((julianday(completed_at) - julianday(created_at)) * 1440) n FROM service_requests r WHERE hotel_id = ? AND status = 'completed'${cf.sql}`, h, ...cf.params).n || 0),
    },
    recent_requests: all(`SELECT r.code, r.category, r.status, r.room_number, r.created_at, s.name service_name, b.contact_name FROM service_requests r JOIN services s ON s.id = r.service_id JOIN bookings b ON b.id = r.booking_id
      WHERE r.hotel_id = ? AND r.status IN ('new','received','confirming','confirmed','in_progress')${cf.sql} ORDER BY r.id DESC LIMIT 6`, h, ...cf.params),
    arrivals: hotelCan(ctx.staff, 'reservations') ? all("SELECT b.id, b.code, b.contact_name, b.checkin, b.checkout, b.rooms_qty, b.status, rt.name room FROM bookings b JOIN room_types rt ON rt.id = b.room_type_id WHERE b.hotel_id = ? AND ((b.status IN ('confirmed','pending') AND b.checkin BETWEEN ? AND ?) OR (b.status = 'checked_in' AND b.checkout = ?)) ORDER BY b.checkin LIMIT 8", h, t, addDays(t, 2), t) : [],
  };
  if (showMoney) {
    out.revenue = {
      month: c("SELECT SUM(total) n FROM bookings WHERE hotel_id = ? AND status = 'completed' AND substr(checkout,1,7) = ?", h, month),
      on_books: c("SELECT SUM(total) n FROM bookings WHERE hotel_id = ? AND status IN ('confirmed','checked_in','pending')", h),
      series: all("SELECT substr(checkout,1,7) period, SUM(total) revenue, COUNT(*) bookings FROM bookings WHERE hotel_id = ? AND status = 'completed' AND checkout >= ? GROUP BY period ORDER BY period", h, addDays(t, -180).slice(0, 7) + '-01'),
    };
  }
  const occ = get(`SELECT SUM(a.booked) sold, SUM(a.allotment) cap FROM room_availability a JOIN room_types rt ON rt.id = a.room_type_id WHERE rt.hotel_id = ? AND a.date BETWEEN ? AND ?`, h, addDays(t, -30), t);
  out.occupancy_30d = occ.cap ? Math.round((occ.sold / occ.cap) * 100) : 0;
  out.rating = get("SELECT ROUND(AVG(rating),1) avg, COUNT(*) n FROM reviews WHERE hotel_id = ? AND status = 'published'", h);
  return out;
}, H('overview'));

GET('/api/hotel/notifications', (ctx) => all("SELECT * FROM notifications WHERE audience = 'hotel' AND hotel_id = ? ORDER BY id DESC LIMIT 30", hid(ctx)), H('overview'));
POST('/api/hotel/notifications/read', (ctx) => { run("UPDATE notifications SET read = 1 WHERE audience = 'hotel' AND hotel_id = ?", hid(ctx)); }, H('overview'));

// ---------- Đặt phòng ----------
GET('/api/hotel/bookings', (ctx) => {
  const q = ctx.query; const w = ['b.hotel_id = ?']; const p = [hid(ctx)];
  if (q.status) { w.push('b.status = ?'); p.push(q.status); }
  if (q.room_type_id) { w.push('b.room_type_id = ?'); p.push(Number(q.room_type_id)); }
  if (q.from && isDate(q.from)) { w.push('b.checkout >= ?'); p.push(q.from); }
  if (q.to && isDate(q.to)) { w.push('b.checkin <= ?'); p.push(q.to); }
  if (q.view === 'arrivals') { w.push("b.checkin = ? AND b.status IN ('confirmed','pending')"); p.push(todayVN()); }
  if (q.view === 'departures') { w.push("b.checkout = ? AND b.status = 'checked_in'"); p.push(todayVN()); }
  if (q.view === 'in_house') w.push("b.status = 'checked_in'");
  if (q.q) { w.push('(b.code LIKE ? OR b.contact_name LIKE ? OR b.contact_email LIKE ? OR b.contact_phone LIKE ?)'); const k = `%${String(q.q).slice(0, 60)}%`; p.push(k, k, k, k); }
  const rows = all(`SELECT b.id, b.code, b.contact_name, b.contact_email, b.contact_phone, b.checkin, b.checkout, b.nights, b.rooms_qty, b.adults, b.children, b.total, b.status, b.room_numbers, b.created_at, b.is_demo,
    rt.name room_name, p.status payment_status, p.method payment_method FROM bookings b JOIN room_types rt ON rt.id = b.room_type_id
    LEFT JOIN payments p ON p.id = (SELECT MAX(id) FROM payments WHERE booking_id = b.id) WHERE ${w.join(' AND ')} ORDER BY b.checkin DESC, b.id DESC LIMIT 300`, ...p);
  return rows.map((r) => ({ ...r, status_label: BOOKING_STATUS[r.status], payment_label: PAYMENT_STATUS[r.payment_status] }));
}, H('reservations'));
GET('/api/hotel/bookings/:id', (ctx) => {
  const b = ownBooking(ctx, ctx.params.id);
  const rt = get('SELECT id, name, bed_type, room_numbers FROM room_types WHERE id = ?', b.room_type_id);
  return {
    ...b, policy: J(b.policy_snapshot, {}), status_label: BOOKING_STATUS[b.status], room: { ...rt, room_numbers: J(rt.room_numbers, []) },
    guests: all('SELECT full_name, is_primary FROM booking_guests WHERE booking_id = ?', b.id),
    payments: all('SELECT * FROM payments WHERE booking_id = ?', b.id).map((p) => ({ ...p, status_label: PAYMENT_STATUS[p.status] })),
    refunds: all('SELECT * FROM refunds WHERE booking_id = ?', b.id),
    history: all('SELECT * FROM booking_history WHERE booking_id = ? ORDER BY id', b.id),
    requests: all('SELECT r.code, r.category, r.status, r.created_at, s.name service_name, r.confirmed_cost, r.estimated_cost FROM service_requests r JOIN services s ON s.id = r.service_id WHERE r.booking_id = ? ORDER BY r.id DESC', b.id),
    cancel_fee_now: ['pending', 'confirmed'].includes(b.status) ? cancellationFee(b) : null,
    customer_history: all('SELECT code, checkin, checkout, status FROM bookings WHERE hotel_id = ? AND contact_email = ? AND id != ? ORDER BY checkin DESC LIMIT 10', b.hotel_id, b.contact_email, b.id),
  };
}, H('reservations'));
POST('/api/hotel/bookings/:id/status', (ctx) => {
  const b = ownBooking(ctx, ctx.params.id);
  const to = oneOf(ctx.body.status, Object.keys(BOOKING_STATUS), 'Trạng thái');
  if (to === 'checked_in') {
    const rn = str(ctx.body.room_numbers, { max: 100 });
    if (!rn && !b.room_numbers) throw bad('Vui lòng nhập số phòng khi nhận phòng');
    ctx.body.room_numbers = rn;
  }
  if (to === 'cancelled') { ctx.waiveFee = !!ctx.body.waive_fee; if (!ctx.body.note) throw bad('Vui lòng ghi lý do hủy'); }
  return changeBookingStatus(ctx, b, to, { note: str(ctx.body.note, { max: 500 }), room_numbers: ctx.body.room_numbers });
}, H('reservations.write'));
PUT('/api/hotel/bookings/:id', (ctx) => {
  const b = ownBooking(ctx, ctx.params.id);
  if (['cancelled', 'completed'].includes(b.status)) throw bad('Không thể sửa booking đã kết thúc');
  const rn = str(ctx.body.room_numbers, { max: 100 });
  run('UPDATE bookings SET room_numbers = ?, updated_at = ? WHERE id = ?', rn, nowVN(), b.id);
  run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?)', b.id, b.status, b.status, `Cập nhật số phòng: ${rn || '—'}`, ctx.user.id, ctx.user.full_name, nowVN());
  audit(ctx, 'booking.update_rooms', 'booking', b.code, rn);
}, H('reservations.write'));

// ---------- Phòng ----------
const parseRT = (r) => ({ ...r, images: J(r.images, []), amenities: J(r.amenities, []), room_numbers: J(r.room_numbers, []) });
GET('/api/hotel/rooms', (ctx) => all('SELECT * FROM room_types WHERE hotel_id = ? ORDER BY id', hid(ctx)).map((r) => ({
  ...parseRT(r), plans: all('SELECT * FROM rate_plans WHERE room_type_id = ? ORDER BY id', r.id),
  in_house: get("SELECT IFNULL(SUM(rooms_qty),0) n FROM bookings WHERE room_type_id = ? AND status = 'checked_in'", r.id).n,
})), H('rooms'));
function roomInput(b) {
  const imgs = (Array.isArray(b.images) ? b.images : String(b.images || '').split('\n')).map((s) => String(s).trim()).filter(Boolean).slice(0, 10);
  for (const u of imgs) if (!/^https:\/\/images\.unsplash\.com\//.test(u) && !/^\/img\//.test(u)) throw bad('Ảnh phải là đường dẫn https://images.unsplash.com/... (bản demo chưa hỗ trợ tải ảnh lên)');
  return {
    name: str(b.name, { name: 'Tên phòng', required: true, min: 3, max: 100 }), description: str(b.description, { max: 1000 }),
    area: b.area ? Number(b.area) : null, bed_type: str(b.bed_type, { name: 'Loại giường', required: true, max: 60 }), view: str(b.view, { max: 60 }),
    max_adults: int(b.max_adults, { name: 'Sức chứa người lớn', min: 1, max: 12, required: true }), max_children: int(b.max_children, { name: 'Sức chứa trẻ em', min: 0, max: 8, def: 0 }),
    total_rooms: int(b.total_rooms, { name: 'Số lượng phòng', min: 0, max: 2000, required: true }), base_price: int(b.base_price, { name: 'Giá cơ bản', min: 50000, max: 200000000, required: true }),
    images: JSON.stringify(imgs), amenities: JSON.stringify((Array.isArray(b.amenities) ? b.amenities : String(b.amenities || '').split(',')).map((s) => String(s).trim()).filter(Boolean).slice(0, 30)),
    room_numbers: JSON.stringify((Array.isArray(b.room_numbers) ? b.room_numbers : String(b.room_numbers || '').split(',')).map((s) => String(s).trim()).filter(Boolean).slice(0, 2000)),
    status: oneOf(b.status || 'active', ['active', 'inactive', 'maintenance'], 'Trạng thái'),
  };
}
POST('/api/hotel/rooms', (ctx) => tx(() => {
  const v = roomInput(ctx.body);
  const r = run('INSERT INTO room_types (hotel_id, name, description, area, bed_type, view, max_adults, max_children, total_rooms, base_price, images, amenities, room_numbers, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    hid(ctx), v.name, v.description, v.area, v.bed_type, v.view, v.max_adults, v.max_children, v.total_rooms, v.base_price, v.images, v.amenities, v.room_numbers, v.status);
  const id = Number(r.lastInsertRowid);
  run("INSERT INTO rate_plans (room_type_id, name, breakfast, cancellation_type, free_cancel_days, cancel_penalty_pct, payment_terms) VALUES (?, 'Giá tiêu chuẩn', 0, 'free', 3, 100, 'both')", id);
  const t = todayVN();
  for (let i = 0; i < 365; i++) run('INSERT INTO room_availability (room_type_id, date, allotment, booked, price) VALUES (?,?,?,0,?)', id, addDays(t, i), v.total_rooms, v.base_price);
  audit(ctx, 'room_type.create', 'room_type', id, v.name);
  return { id };
}), H('rooms.write'));
PUT('/api/hotel/rooms/:id', (ctx) => {
  const rt = get('SELECT * FROM room_types WHERE id = ? AND hotel_id = ?', Number(ctx.params.id), hid(ctx)); if (!rt) throw notFound();
  const v = roomInput({ ...parseRT(rt), ...ctx.body });
  tx(() => {
    run('UPDATE room_types SET name=?, description=?, area=?, bed_type=?, view=?, max_adults=?, max_children=?, total_rooms=?, base_price=?, images=?, amenities=?, room_numbers=?, status=? WHERE id = ?',
      v.name, v.description, v.area, v.bed_type, v.view, v.max_adults, v.max_children, v.total_rooms, v.base_price, v.images, v.amenities, v.room_numbers, v.status, rt.id);
    if (v.total_rooms < rt.total_rooms) // giảm số phòng: hạ allotment tương lai nhưng không thấp hơn số đã bán
      run('UPDATE room_availability SET allotment = MAX(booked, MIN(allotment, ?)) WHERE room_type_id = ? AND date >= ?', v.total_rooms, rt.id, todayVN());
  });
  audit(ctx, 'room_type.update', 'room_type', rt.id, ctx.body);
}, H('rooms.write'));
function planInput(b) {
  return {
    name: str(b.name, { name: 'Tên gói giá', required: true, max: 80 }), breakfast: b.breakfast ? 1 : 0,
    cancellation_type: oneOf(b.cancellation_type, ['free', 'partial', 'non_refundable'], 'Chính sách hủy'),
    free_cancel_days: int(b.free_cancel_days, { min: 0, max: 60, def: 0, name: 'Số ngày hủy miễn phí' }),
    cancel_penalty_pct: int(b.cancel_penalty_pct, { min: 0, max: 100, def: 100, name: 'Phí hủy (%)' }),
    payment_terms: oneOf(b.payment_terms, ['pay_at_hotel', 'prepay', 'both'], 'Điều kiện thanh toán'),
    price_modifier_pct: int(b.price_modifier_pct, { min: -50, max: 200, def: 0, name: 'Điều chỉnh giá (%)' }),
    conditions: str(b.conditions, { max: 500 }), status: oneOf(b.status || 'active', ['active', 'inactive']),
  };
}
POST('/api/hotel/rooms/:id/plans', (ctx) => {
  const rt = get('SELECT id FROM room_types WHERE id = ? AND hotel_id = ?', Number(ctx.params.id), hid(ctx)); if (!rt) throw notFound();
  const v = planInput(ctx.body);
  const r = run('INSERT INTO rate_plans (room_type_id, name, breakfast, cancellation_type, free_cancel_days, cancel_penalty_pct, payment_terms, price_modifier_pct, conditions, status) VALUES (?,?,?,?,?,?,?,?,?,?)',
    rt.id, v.name, v.breakfast, v.cancellation_type, v.free_cancel_days, v.cancel_penalty_pct, v.payment_terms, v.price_modifier_pct, v.conditions, v.status);
  audit(ctx, 'rate_plan.create', 'rate_plan', r.lastInsertRowid, v.name);
}, H('rates.write'));
PUT('/api/hotel/plans/:id', (ctx) => {
  const p = get('SELECT rp.* FROM rate_plans rp JOIN room_types rt ON rt.id = rp.room_type_id WHERE rp.id = ? AND rt.hotel_id = ?', Number(ctx.params.id), hid(ctx)); if (!p) throw notFound();
  const v = planInput({ ...p, ...ctx.body });
  run('UPDATE rate_plans SET name=?, breakfast=?, cancellation_type=?, free_cancel_days=?, cancel_penalty_pct=?, payment_terms=?, price_modifier_pct=?, conditions=?, status=? WHERE id = ?',
    v.name, v.breakfast, v.cancellation_type, v.free_cancel_days, v.cancel_penalty_pct, v.payment_terms, v.price_modifier_pct, v.conditions, v.status, p.id);
  audit(ctx, 'rate_plan.update', 'rate_plan', p.id, v);
}, H('rates.write'));

// ---------- Giá & tình trạng phòng ----------
GET('/api/hotel/rates', (ctx) => {
  const from = isDate(ctx.query.from) ? ctx.query.from : todayVN();
  const days = Math.min(62, Math.max(7, Number(ctx.query.days) || 14));
  const to = addDays(from, days);
  const rts = all('SELECT id, name, total_rooms, base_price, status FROM room_types WHERE hotel_id = ? ORDER BY id', hid(ctx));
  return {
    from, days, dates: dateRange(from, to),
    rooms: rts.map((rt) => ({ ...rt, cells: Object.fromEntries(all('SELECT date, allotment, booked, price, closed FROM room_availability WHERE room_type_id = ? AND date >= ? AND date < ?', rt.id, from, to).map((c) => [c.date, c])) })),
  };
}, H('rates'));
PUT('/api/hotel/rates', (ctx) => {
  const b = ctx.body;
  const rt = get('SELECT * FROM room_types WHERE id = ? AND hotel_id = ?', Number(b.room_type_id), hid(ctx)); if (!rt) throw notFound('Loại phòng không tồn tại');
  if (!isDate(b.from) || !isDate(b.to) || b.to < b.from) throw bad('Khoảng ngày không hợp lệ');
  if (b.from < todayVN()) throw bad('Không thể cập nhật ngày đã qua');
  const days = dateRange(b.from, addDays(b.to, 1));
  if (days.length > 366) throw bad('Tối đa 366 ngày mỗi lần cập nhật');
  const weekdays = Array.isArray(b.weekdays) && b.weekdays.length ? b.weekdays.map(Number) : [0, 1, 2, 3, 4, 5, 6];
  const price = b.price != null && b.price !== '' ? int(b.price, { min: 50000, max: 200000000, name: 'Giá' }) : null;
  const allot = b.allotment != null && b.allotment !== '' ? int(b.allotment, { min: 0, max: 2000, name: 'Số phòng mở bán' }) : null;
  if (allot != null && allot > rt.total_rooms) throw bad(`Số phòng mở bán không vượt quá tổng số phòng (${rt.total_rooms})`);
  const closed = b.closed === true || b.closed === false ? (b.closed ? 1 : 0) : null;
  if (price == null && allot == null && closed == null) throw bad('Chưa có thay đổi nào');
  const conflicts = [];
  tx(() => {
    for (const d of days) {
      if (!weekdays.includes(new Date(d + 'T00:00:00Z').getUTCDay())) continue;
      const cur = get('SELECT * FROM room_availability WHERE room_type_id = ? AND date = ?', rt.id, d);
      if (!cur) { run('INSERT INTO room_availability (room_type_id, date, allotment, booked, price, closed) VALUES (?,?,?,0,?,?)', rt.id, d, allot ?? rt.total_rooms, price ?? rt.base_price, closed ?? 0); continue; }
      let a = allot ?? cur.allotment;
      if (a < cur.booked) { conflicts.push(d); a = cur.booked; } // không được thấp hơn số đã bán
      run('UPDATE room_availability SET allotment = ?, price = ?, closed = ? WHERE room_type_id = ? AND date = ?', a, price ?? cur.price, closed ?? cur.closed, rt.id, d);
    }
  });
  audit(ctx, 'rates.update', 'room_type', rt.id, { from: b.from, to: b.to, price, allotment: allot, closed, weekdays });
  return { updated: true, conflicts, message: conflicts.length ? `Đã cập nhật. ${conflicts.length} ngày giữ số phòng mở bán bằng số đã bán để tránh bán vượt.` : 'Đã cập nhật giá và tình trạng phòng' };
}, H('rates.write'));

// ---------- Yêu cầu dịch vụ ----------
GET('/api/hotel/requests', (ctx) => {
  const q = ctx.query; const cf = catFilter(ctx);
  const w = ['r.hotel_id = ?']; const p = [hid(ctx)];
  if (q.status === 'open') w.push("r.status IN ('new','received','confirming','confirmed','in_progress')");
  else if (q.status) { w.push('r.status = ?'); p.push(q.status); }
  if (q.category) { w.push('r.category = ?'); p.push(q.category); }
  if (q.q) { w.push('(r.code LIKE ? OR b.code LIKE ? OR b.contact_name LIKE ? OR r.room_number LIKE ?)'); const k = `%${String(q.q).slice(0, 40)}%`; p.push(k, k, k, k); }
  const rows = all(`SELECT r.*, s.name service_name, s.unit, b.code booking_code, b.contact_name, b.contact_phone, b.room_numbers, u.full_name assigned_name
    FROM service_requests r JOIN services s ON s.id = r.service_id JOIN bookings b ON b.id = r.booking_id
    LEFT JOIN hotel_staff hs ON hs.id = r.assigned_staff_id LEFT JOIN users u ON u.id = hs.user_id
    WHERE ${w.join(' AND ')}${cf.sql} ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'received' THEN 1 WHEN 'confirming' THEN 2 WHEN 'confirmed' THEN 3 WHEN 'in_progress' THEN 4 ELSE 9 END, r.id DESC LIMIT 300`, ...p, ...cf.params);
  return rows.map((r) => ({ ...r, status_label: SR_STATUS[r.status], category_label: CATEGORY_LABEL[r.category] }));
}, H());
GET('/api/hotel/requests/:id', (ctx) => {
  const cf = catFilter(ctx);
  const r = get(`SELECT r.*, s.name service_name, s.unit, s.price unit_price, b.code booking_code, b.contact_name, b.contact_phone, b.checkin, b.checkout, b.room_numbers FROM service_requests r
    JOIN services s ON s.id = r.service_id JOIN bookings b ON b.id = r.booking_id WHERE r.id = ? AND r.hotel_id = ?${cf.sql}`, Number(ctx.params.id), hid(ctx), ...cf.params);
  if (!r) throw notFound('Không tìm thấy yêu cầu thuộc phạm vi của bạn');
  return { ...r, status_label: SR_STATUS[r.status], category_label: CATEGORY_LABEL[r.category],
    history: all('SELECT * FROM service_request_history WHERE request_id = ? ORDER BY id', r.id).map((x) => ({ ...x, to_label: SR_STATUS[x.to_status] })) };
}, H());
POST('/api/hotel/requests/:id', (ctx) => {
  if (!hotelCan(ctx.staff, 'requests.write')) throw forbidden();
  const cf = catFilter(ctx);
  const r = get(`SELECT * FROM service_requests r WHERE id = ? AND hotel_id = ?${cf.sql}`, Number(ctx.params.id), hid(ctx), ...cf.params);
  if (!r) throw notFound('Không tìm thấy yêu cầu thuộc phạm vi của bạn');
  return hotelUpdateRequest(ctx, r, ctx.body);
}, H());
GET('/api/hotel/staff-options', (ctx) => all("SELECT s.id, s.department, u.full_name FROM hotel_staff s JOIN users u ON u.id = s.user_id WHERE s.hotel_id = ? AND s.status = 'active' ORDER BY s.department", hid(ctx)).map((s) => ({ ...s, department_label: DEPT_LABEL[s.department] })), H());

// ---------- Danh mục dịch vụ ----------
GET('/api/hotel/services', (ctx) => {
  const cats = allowedCategories(ctx.staff);
  return all('SELECT s.*, (SELECT COUNT(*) FROM service_requests r WHERE r.service_id = s.id) request_count FROM services s WHERE hotel_id = ? ORDER BY category, id', hid(ctx))
    .filter((s) => cats === null || cats.includes(s.category))
    .map((s) => ({ ...s, category_label: CATEGORY_LABEL[s.category], editable: hotelCan(ctx.staff, 'services.write') }));
}, H('services'));
function serviceInput(b) {
  if (b.image && !/^https:\/\/images\.unsplash\.com\//.test(b.image)) throw bad('Ảnh phải là đường dẫn https://images.unsplash.com/...');
  return {
    category: oneOf(b.category, Object.keys(CATEGORY_LABEL), 'Nhóm dịch vụ'), name: str(b.name, { name: 'Tên dịch vụ', required: true, min: 3, max: 100 }),
    description: str(b.description, { max: 1000 }), image: b.image || null,
    price: b.price === '' || b.price == null ? null : int(b.price, { min: 0, max: 100000000, name: 'Giá' }), unit: str(b.unit, { max: 40 }),
    service_hours: str(b.service_hours, { max: 60 }), conditions: str(b.conditions, { max: 500 }), requires_time: b.requires_time ? 1 : 0,
    cancellable_until: oneOf(b.cancellable_until || 'received', ['none', 'new', 'received', 'confirmed']), active: b.active === false || b.active === 0 ? 0 : 1,
  };
}
POST('/api/hotel/services', (ctx) => {
  const v = serviceInput(ctx.body);
  const r = run('INSERT INTO services (hotel_id, category, name, description, image, price, unit, service_hours, conditions, requires_time, cancellable_until, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    hid(ctx), v.category, v.name, v.description, v.image, v.price, v.unit, v.service_hours, v.conditions, v.requires_time, v.cancellable_until, v.active, nowVN());
  audit(ctx, 'service.create', 'service', r.lastInsertRowid, v.name);
  return { id: Number(r.lastInsertRowid) };
}, H('services.write'));
PUT('/api/hotel/services/:id', (ctx) => {
  const s = get('SELECT * FROM services WHERE id = ? AND hotel_id = ?', Number(ctx.params.id), hid(ctx)); if (!s) throw notFound();
  const v = serviceInput({ ...s, ...ctx.body });
  run('UPDATE services SET category=?, name=?, description=?, image=?, price=?, unit=?, service_hours=?, conditions=?, requires_time=?, cancellable_until=?, active=? WHERE id = ?',
    v.category, v.name, v.description, v.image, v.price, v.unit, v.service_hours, v.conditions, v.requires_time, v.cancellable_until, v.active, s.id);
  audit(ctx, v.active !== s.active ? (v.active ? 'service.enable' : 'service.disable') : 'service.update', 'service', s.id, v.name);
}, H('services.write'));

// ---------- Khách hàng ----------
GET('/api/hotel/guests', (ctx) => {
  const k = ctx.query.q ? `%${String(ctx.query.q).slice(0, 60)}%` : '%';
  return all(`SELECT contact_email email, MAX(contact_name) name, MAX(contact_phone) phone, COUNT(*) bookings, SUM(status = 'completed') stays,
    SUM(CASE WHEN status = 'completed' THEN total ELSE 0 END) spent, MAX(checkin) last_checkin, MAX(status = 'checked_in') in_house
    FROM bookings WHERE hotel_id = ? AND (contact_name LIKE ? OR contact_email LIKE ? OR contact_phone LIKE ?) GROUP BY contact_email ORDER BY last_checkin DESC LIMIT 300`, hid(ctx), k, k, k);
}, H('guests'));
GET('/api/hotel/guests/:email', (ctx) => {
  const email = String(ctx.params.email).toLowerCase();
  const bookings = all('SELECT b.id, b.code, b.checkin, b.checkout, b.status, b.total, rt.name room_name FROM bookings b JOIN room_types rt ON rt.id = b.room_type_id WHERE b.hotel_id = ? AND b.contact_email = ? ORDER BY b.checkin DESC', hid(ctx), email);
  if (!bookings.length) throw notFound('Không tìm thấy khách');
  const info = get('SELECT contact_name name, contact_email email, contact_phone phone FROM bookings WHERE hotel_id = ? AND contact_email = ? ORDER BY id DESC LIMIT 1', hid(ctx), email);
  return {
    ...info, bookings: bookings.map((b) => ({ ...b, status_label: BOOKING_STATUS[b.status] })),
    requests: all('SELECT r.code, r.category, r.status, r.created_at, s.name service_name FROM service_requests r JOIN services s ON s.id = r.service_id JOIN bookings b ON b.id = r.booking_id WHERE r.hotel_id = ? AND b.contact_email = ? ORDER BY r.id DESC LIMIT 50', hid(ctx), email).map((r) => ({ ...r, status_label: SR_STATUS[r.status] })),
    notes: hotelCan(ctx.staff, 'guests.notes') ? all('SELECT * FROM guest_notes WHERE hotel_id = ? AND guest_email = ? ORDER BY id DESC', hid(ctx), email) : null,
  };
}, H('guests'));
POST('/api/hotel/guests/:email/notes', (ctx) => {
  const email = String(ctx.params.email).toLowerCase();
  if (!get('SELECT 1 FROM bookings WHERE hotel_id = ? AND contact_email = ?', hid(ctx), email)) throw notFound();
  run('INSERT INTO guest_notes (hotel_id, guest_email, note, author_name, created_at) VALUES (?,?,?,?,?)', hid(ctx), email, str(ctx.body.note, { name: 'Ghi chú', required: true, max: 1000 }), ctx.user.full_name, nowVN());
  audit(ctx, 'guest.note', 'guest', email);
}, H('guests.notes'));

// ---------- Đánh giá ----------
GET('/api/hotel/reviews', (ctx) => {
  const w = ["hotel_id = ? AND status = 'published'"]; const p = [hid(ctx)];
  if (ctx.query.min) { w.push('rating >= ?'); p.push(Number(ctx.query.min)); }
  if (ctx.query.max) { w.push('rating < ?'); p.push(Number(ctx.query.max)); }
  if (ctx.query.unreplied === '1') w.push('hotel_reply IS NULL');
  return {
    summary: get("SELECT ROUND(AVG(rating),1) avg, COUNT(*) n, SUM(hotel_reply IS NULL) unreplied FROM reviews WHERE hotel_id = ? AND status = 'published'", hid(ctx)),
    reviews: all(`SELECT * FROM reviews WHERE ${w.join(' AND ')} ORDER BY created_at DESC`, ...p),
  };
}, H('reviews'));
POST('/api/hotel/reviews/:id/reply', (ctx) => {
  const r = get("SELECT * FROM reviews WHERE id = ? AND hotel_id = ? AND status = 'published'", Number(ctx.params.id), hid(ctx)); if (!r) throw notFound();
  run('UPDATE reviews SET hotel_reply = ?, reply_at = ? WHERE id = ?', str(ctx.body.reply, { name: 'Phản hồi', required: true, min: 5, max: 1500 }), nowVN(), r.id);
  if (r.user_id) run("INSERT INTO notifications (user_id, audience, title, body, link, created_at) VALUES (?, 'customer', ?, ?, ?, ?)", r.user_id, 'Khách sạn đã phản hồi đánh giá của bạn', null, '#/account/reviews', nowVN());
  audit(ctx, 'review.reply', 'review', r.id);
}, H('reviews.reply'));

// ---------- Tài chính & đối soát ----------
GET('/api/hotel/finance', (ctx) => {
  const h = hid(ctx);
  const period = /^\d{4}-\d{2}$/.test(ctx.query.period || '') ? ctx.query.period : todayVN().slice(0, 7);
  const hotel = get('SELECT commission_rate, service_commission_rate FROM hotels WHERE id = ?', h);
  const completed = all(`SELECT b.id, b.code, b.contact_name, b.checkin, b.checkout, b.total, b.subtotal, b.discount, b.payment_method, c.rate, c.amount commission, c.base_amount
    FROM bookings b JOIN commissions c ON c.booking_id = b.id AND c.type = 'booking' WHERE b.hotel_id = ? AND c.period = ? ORDER BY b.checkout`, h, period);
  const svc = all("SELECT c.*, r.code request_code FROM commissions c JOIN service_requests r ON r.id = c.service_request_id WHERE c.hotel_id = ? AND c.period = ? AND c.type = 'service'", h, period);
  const adjustments = all(`SELECT b.code, b.cancelled_at, b.cancellation_fee, b.total, rf.amount refund_amount, rf.status refund_status FROM bookings b LEFT JOIN refunds rf ON rf.booking_id = b.id
    WHERE b.hotel_id = ? AND b.status = 'cancelled' AND substr(b.cancelled_at,1,7) = ?`, h, period);
  const transactions = all(`SELECT p.*, b.code FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.hotel_id = ? AND substr(p.created_at,1,7) = ? ORDER BY p.id DESC`, h, period).map((p) => ({ ...p, status_label: PAYMENT_STATUS[p.status] }));
  const gross = completed.reduce((a, b) => a + b.total, 0);
  const comm = completed.reduce((a, b) => a + b.commission, 0) + svc.reduce((a, b) => a + b.amount, 0);
  return {
    period, rates: hotel, completed, service_commissions: svc, adjustments, transactions,
    summary: { bookings: completed.length, gross, commission: comm, hotel_receives: gross - comm },
    reconciliations: all('SELECT * FROM reconciliations WHERE hotel_id = ? ORDER BY period DESC', h),
  };
}, H('finance'));
POST('/api/hotel/reconciliations/:id', (ctx) => {
  const r = get("SELECT * FROM reconciliations WHERE id = ? AND hotel_id = ? AND status = 'sent'", Number(ctx.params.id), hid(ctx));
  if (!r) throw bad('Chỉ có thể xác nhận/khiếu nại bảng đối soát VIVIA đã gửi');
  const to = oneOf(ctx.body.action, ['confirmed', 'disputed'], 'Thao tác');
  if (to === 'disputed' && !ctx.body.note) throw bad('Vui lòng ghi rõ nội dung chưa khớp');
  run('UPDATE reconciliations SET status = ?, note = COALESCE(?, note), updated_at = ? WHERE id = ?', to, str(ctx.body.note, { max: 1000 }), nowVN(), r.id);
  audit(ctx, 'reconciliation.' + to, 'reconciliation', r.id);
}, { auth: 'hotel', perm: (ctx) => ['manager', 'accountant'].includes(ctx.staff.department) });

// ---------- Nhân viên & phân quyền ----------
GET('/api/hotel/staff', (ctx) => ({
  staff: all('SELECT s.*, u.email, u.full_name, u.phone, u.last_login_at, u.status user_status FROM hotel_staff s JOIN users u ON u.id = s.user_id WHERE s.hotel_id = ? ORDER BY s.department', hid(ctx)).map((s) => ({ ...s, department_label: DEPT_LABEL[s.department] })),
  departments: DEPT_LABEL, permissions: HOTEL_PERMS,
}), H('staff'));
POST('/api/hotel/staff', (ctx) => {
  const b = ctx.body;
  const email = String(b.email || '').trim().toLowerCase(); if (!isEmail(email)) throw bad('Email không hợp lệ');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw conflict('Email đã được sử dụng');
  const dept = oneOf(b.department, Object.keys(DEPT_LABEL), 'Bộ phận');
  validatePassword(b.password);
  return tx(() => {
    const u = run("INSERT INTO users (email, password_hash, full_name, phone, role, created_at) VALUES (?,?,?,?, 'hotel_staff', ?)", email, hashPassword(b.password), str(b.full_name, { name: 'Họ tên', required: true, min: 2, max: 100 }), b.phone || null, nowVN());
    run('INSERT INTO hotel_staff (user_id, hotel_id, department, title) VALUES (?,?,?,?)', Number(u.lastInsertRowid), hid(ctx), dept, str(b.title, { max: 60 }));
    audit(ctx, 'staff.create', 'user', u.lastInsertRowid, { email, dept });
  });
}, H('staff'));
PUT('/api/hotel/staff/:id', (ctx) => {
  const s = get('SELECT * FROM hotel_staff WHERE id = ? AND hotel_id = ?', Number(ctx.params.id), hid(ctx)); if (!s) throw notFound();
  if (s.id === ctx.staff.id) throw bad('Không thể tự thay đổi quyền của chính mình');
  const dept = ctx.body.department ? oneOf(ctx.body.department, Object.keys(DEPT_LABEL)) : s.department;
  const status = ctx.body.status ? oneOf(ctx.body.status, ['active', 'inactive']) : s.status;
  run('UPDATE hotel_staff SET department = ?, status = ?, title = COALESCE(?, title) WHERE id = ?', dept, status, str(ctx.body.title, { max: 60 }), s.id);
  if (status === 'inactive') run('DELETE FROM sessions WHERE user_id = ?', s.user_id);
  audit(ctx, 'staff.update', 'hotel_staff', s.id, { dept, status });
}, H('staff'));

// ---------- Báo cáo ----------
GET('/api/hotel/reports', (ctx) => {
  const h = hid(ctx), t = todayVN();
  const from = isDate(ctx.query.from) ? ctx.query.from : addDays(t, -180);
  const to = isDate(ctx.query.to) ? ctx.query.to : addDays(t, 60);
  const monthly = all(`SELECT substr(checkin,1,7) period, COUNT(*) bookings, SUM(status = 'cancelled') cancelled, SUM(CASE WHEN status = 'completed' THEN total ELSE 0 END) revenue, SUM(CASE WHEN status != 'cancelled' THEN nights * rooms_qty ELSE 0 END) room_nights
    FROM bookings WHERE hotel_id = ? AND checkin BETWEEN ? AND ? GROUP BY period ORDER BY period`, h, from, to);
  const occ = all(`SELECT substr(a.date,1,7) period, ROUND(100.0 * SUM(a.booked) / NULLIF(SUM(a.allotment),0), 1) occupancy FROM room_availability a JOIN room_types rt ON rt.id = a.room_type_id WHERE rt.hotel_id = ? AND a.date BETWEEN ? AND ? GROUP BY period ORDER BY period`, h, from, to);
  const tot = get("SELECT COUNT(*) n, SUM(status = 'cancelled') c FROM bookings WHERE hotel_id = ? AND checkin BETWEEN ? AND ?", h, from, to);
  return {
    from, to, monthly, occupancy: occ, cancel_rate: tot.n ? Math.round((tot.c / tot.n) * 1000) / 10 : 0,
    top_services: all("SELECT s.name, s.category, COUNT(*) n, SUM(COALESCE(r.confirmed_cost, r.estimated_cost, 0)) value FROM service_requests r JOIN services s ON s.id = r.service_id WHERE r.hotel_id = ? GROUP BY s.id ORDER BY n DESC LIMIT 8", h).map((x) => ({ ...x, category_label: CATEGORY_LABEL[x.category] })),
    handling: all("SELECT category, COUNT(*) n, ROUND(AVG((julianday(completed_at) - julianday(created_at)) * 1440)) avg_minutes, ROUND(AVG(rating),1) rating FROM service_requests WHERE hotel_id = ? AND status = 'completed' GROUP BY category", h).map((x) => ({ ...x, category_label: CATEGORY_LABEL[x.category] })),
    satisfaction: get("SELECT ROUND(AVG(rating),1) avg, COUNT(*) n, SUM(rating >= 9) excellent, SUM(rating < 7) low FROM reviews WHERE hotel_id = ? AND status = 'published'", h),
    by_room: all("SELECT rt.name, COUNT(b.id) bookings, SUM(CASE WHEN b.status != 'cancelled' THEN b.nights * b.rooms_qty ELSE 0 END) room_nights FROM room_types rt LEFT JOIN bookings b ON b.room_type_id = rt.id AND b.checkin BETWEEN ? AND ? WHERE rt.hotel_id = ? GROUP BY rt.id", from, to, h),
  };
}, H('reports'));

// ---------- Cài đặt ----------
GET('/api/hotel/settings', (ctx) => {
  const h = get('SELECT * FROM hotels WHERE id = ?', hid(ctx));
  return { ...h, policies: J(h.policies, {}), amenities: J(h.amenities, {}), highlights: J(h.highlights, []), tags: J(h.tags, []), images: J(h.images, []), notify_settings: J(h.notify_settings, {}), amenity_options: AMENITIES };
}, H('settings'));
PUT('/api/hotel/settings', (ctx) => {
  const b = ctx.body; const h = get('SELECT * FROM hotels WHERE id = ?', hid(ctx));
  const images = (Array.isArray(b.images) ? b.images : []).filter((x) => x && x.url).slice(0, 20).map((x) => ({ url: String(x.url), caption: String(x.caption || '').slice(0, 60) }));
  for (const im of images) if (!/^https:\/\/images\.unsplash\.com\//.test(im.url)) throw bad('Ảnh phải là đường dẫn https://images.unsplash.com/... (bản demo chưa hỗ trợ tải ảnh lên)');
  if (b.email && !isEmail(b.email)) throw bad('Email liên hệ không hợp lệ');
  if (b.phone && !isPhone(String(b.phone))) throw bad('Số điện thoại không hợp lệ');
  for (const k of ['checkin_time', 'checkout_time']) if (b[k] && !/^\d{2}:\d{2}$/.test(b[k])) throw bad('Giờ nhận/trả phòng không hợp lệ');
  const policies = {}; for (const k of ['children', 'pets', 'smoking', 'deposit', 'cancellation', 'other']) policies[k] = str(b.policies?.[k], { max: 1000 }) || '';
  const highlights = (Array.isArray(b.highlights) ? b.highlights : []).filter((x) => AMENITIES[x]);
  run(`UPDATE hotels SET short_description=?, description=?, phone=?, email=?, address=?, checkin_time=?, checkout_time=?, policies=?, highlights=?, images=?, logo=?, instant_confirm=?, notify_settings=? WHERE id = ?`,
    str(b.short_description, { max: 300 }) ?? h.short_description, str(b.description, { max: 5000 }) ?? h.description, b.phone || h.phone, b.email || h.email,
    str(b.address, { max: 200 }) ?? h.address, b.checkin_time || h.checkin_time, b.checkout_time || h.checkout_time, JSON.stringify(policies), JSON.stringify(highlights),
    JSON.stringify(images.length ? images : J(h.images, [])), b.logo || h.logo, b.instant_confirm ? 1 : 0, JSON.stringify(b.notify_settings || {}), h.id);
  audit(ctx, 'hotel.settings', 'hotel', h.id);
}, H('settings'));
