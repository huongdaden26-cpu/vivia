// Lõi nghiệp vụ dùng chung: giá, tình trạng phòng, đặt phòng, hủy, hoa hồng, yêu cầu dịch vụ
import { all, get, run, tx, J } from './db.js';
import {
  bad, conflict, notFound, forbidden, todayVN, nowVN, isDate, addDays, diffDays, dateRange, isWeekend,
  randCode, audit, notify, SR_TRANSITIONS, BOOKING_TRANSITIONS, SR_STATUS, BOOKING_STATUS, CATEGORY_LABEL, CATEGORY_DEPT, money,
} from './lib.js';

export const MAX_NIGHTS = 30;
export const round1000 = (n) => Math.round(n / 1000) * 1000;

export function validateStay({ checkin, checkout, adults, children = 0, rooms = 1 }) {
  if (!isDate(checkin) || !isDate(checkout)) throw bad('Ngày nhận/trả phòng không hợp lệ');
  if (checkin < todayVN()) throw bad('Ngày nhận phòng không được ở quá khứ');
  const nights = diffDays(checkin, checkout);
  if (nights < 1) throw bad('Ngày trả phòng phải sau ngày nhận phòng');
  if (nights > MAX_NIGHTS) throw bad(`Mỗi lần đặt tối đa ${MAX_NIGHTS} đêm`);
  adults = Number(adults); children = Number(children); rooms = Number(rooms);
  if (!Number.isInteger(adults) || adults < 1 || adults > 30) throw bad('Số người lớn không hợp lệ');
  if (!Number.isInteger(children) || children < 0 || children > 20) throw bad('Số trẻ em không hợp lệ');
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > 10) throw bad('Số phòng không hợp lệ');
  if (rooms > adults) throw bad('Mỗi phòng cần ít nhất 1 người lớn');
  return { checkin, checkout, nights, adults, children, rooms };
}

export function fitsCapacity(rt, { adults, children, rooms }) {
  return adults <= rt.max_adults * rooms && children <= rt.max_children * rooms && adults + children <= (rt.max_adults + rt.max_children) * rooms;
}

/** Tính tình trạng & giá theo từng đêm cho một loại phòng */
export function roomAvailability(rt, stay) {
  const days = dateRange(stay.checkin, stay.checkout);
  const rows = all('SELECT * FROM room_availability WHERE room_type_id = ? AND date >= ? AND date < ? ORDER BY date', rt.id, stay.checkin, stay.checkout);
  const map = new Map(rows.map((r) => [r.date, r]));
  let minLeft = Infinity; const nightly = [];
  for (const d of days) {
    const r = map.get(d);
    if (!r || r.closed || rt.status !== 'active') { minLeft = 0; nightly.push({ date: d, price: r?.price ?? rt.base_price, left: 0, closed: true }); continue; }
    const left = Math.max(0, r.allotment - r.booked);
    minLeft = Math.min(minLeft, left);
    nightly.push({ date: d, price: r.price, left });
  }
  return { left: minLeft === Infinity ? 0 : minLeft, nightly };
}

export function planPrice(nightly, plan) {
  const perNight = nightly.map((n) => round1000(n.price * (1 + plan.price_modifier_pct / 100)));
  const sum = perNight.reduce((a, b) => a + b, 0);
  return { perNight, sum, avg: round1000(sum / Math.max(1, perNight.length)) };
}

export function cancellationText(plan, checkin) {
  if (plan.cancellation_type === 'non_refundable') return { short: 'Không hoàn tiền', long: 'Không thể hoàn tiền khi hủy hoặc thay đổi. Phí hủy bằng 100% giá trị đặt phòng.' };
  if (plan.cancellation_type === 'free') {
    const deadline = checkin ? addDays(checkin, -plan.free_cancel_days) : null;
    return {
      short: 'Hủy miễn phí' + (deadline ? ` trước ${fmtDate(deadline)}` : ` trước ${plan.free_cancel_days} ngày`),
      long: `Hủy miễn phí trước ${plan.free_cancel_days} ngày so với ngày nhận phòng${deadline ? ` (đến hết ${fmtDate(deadline)})` : ''}. Sau thời hạn này, phí hủy là ${plan.cancel_penalty_pct}% giá trị đặt phòng.`,
      deadline,
    };
  }
  return { short: `Phí hủy ${plan.cancel_penalty_pct}%`, long: `Hủy bất kỳ lúc nào trước ngày nhận phòng với phí ${plan.cancel_penalty_pct}% giá trị đặt phòng.` };
}
export const PAYMENT_TERMS = { pay_at_hotel: 'Thanh toán tại khách sạn', prepay: 'Thanh toán trước', both: 'Thanh toán trước hoặc tại khách sạn' };
export function fmtDate(d) { const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; }

/** Kiểm tra voucher theo điều kiện cấu hình */
export function evaluateVoucher(code, { hotelId, subtotal, userId, checkin, checkout }) {
  if (!code) return null;
  const v = get('SELECT * FROM vouchers WHERE code = ? COLLATE NOCASE', String(code).trim());
  if (!v || !v.active) throw bad('Mã ưu đãi không tồn tại hoặc đã ngừng áp dụng');
  const t = todayVN();
  if (t < v.valid_from || t > v.valid_to) throw bad('Mã ưu đãi đã hết hạn hoặc chưa đến thời gian áp dụng');
  if (v.hotel_id && v.hotel_id !== hotelId) throw bad('Mã ưu đãi không áp dụng cho khách sạn này');
  if (v.usage_limit != null && v.used_count >= v.usage_limit) throw bad('Mã ưu đãi đã hết lượt sử dụng');
  if (subtotal < v.min_order) throw bad(`Mã ưu đãi áp dụng cho đơn từ ${money(v.min_order)}`);
  if (v.new_customer_only) {
    if (!userId) throw bad('Mã dành cho khách hàng mới – vui lòng đăng nhập để sử dụng');
    const c = get("SELECT COUNT(*) n FROM bookings WHERE user_id = ? AND status NOT IN ('cancelled')", userId).n;
    if (c > 0) throw bad('Mã chỉ áp dụng cho lần đặt phòng đầu tiên');
  }
  if (v.weekend_only && checkin && checkout && !dateRange(checkin, checkout).some(isWeekend)) throw bad('Mã chỉ áp dụng cho kỳ lưu trú có đêm thứ Sáu hoặc thứ Bảy');
  let discount = v.discount_type === 'percent' ? Math.floor((subtotal * v.discount_value) / 100) : v.discount_value;
  if (v.max_discount) discount = Math.min(discount, v.max_discount);
  discount = Math.min(round1000(discount), subtotal);
  return { voucher: v, discount };
}

/** Báo giá cho một lựa chọn phòng (dùng cho bước kiểm tra & tạo booking) */
export function quote({ room_type_id, rate_plan_id, voucher, userId, ...stayIn }) {
  const stay = validateStay(stayIn);
  const rt = get('SELECT * FROM room_types WHERE id = ?', Number(room_type_id));
  if (!rt) throw notFound('Loại phòng không tồn tại');
  const plan = get("SELECT * FROM rate_plans WHERE id = ? AND room_type_id = ? AND status = 'active'", Number(rate_plan_id), rt.id);
  if (!plan) throw notFound('Gói giá không tồn tại hoặc đã ngừng bán');
  const hotel = get('SELECT * FROM hotels WHERE id = ?', rt.hotel_id);
  if (!hotel || hotel.partner_status !== 'active') throw bad('Khách sạn hiện không nhận đặt phòng');
  if (!fitsCapacity(rt, stay)) throw bad(`Loại phòng này tối đa ${rt.max_adults} người lớn và ${rt.max_children} trẻ em mỗi phòng`);
  const av = roomAvailability(rt, stay);
  const price = planPrice(av.nightly, plan);
  const subtotal = price.sum * stay.rooms;
  let discount = 0, voucherInfo = null;
  if (voucher) {
    const r = evaluateVoucher(voucher, { hotelId: hotel.id, subtotal, userId, checkin: stay.checkin, checkout: stay.checkout });
    discount = r.discount; voucherInfo = { code: r.voucher.code, title: r.voucher.title, funded_by: r.voucher.funded_by };
  }
  return {
    stay, hotel, rt, plan, left: av.left, nightly: av.nightly.map((n, i) => ({ date: n.date, price: price.perNight[i], left: n.left })),
    perNightAvg: price.avg, subtotal, discount, total: subtotal - discount, voucher: voucherInfo,
    cancellation: cancellationText(plan, stay.checkin), payment_terms: plan.payment_terms,
  };
}

const PAY_METHODS = ['pay_at_hotel', 'card_sandbox', 'bank_transfer_sandbox', 'ewallet_sandbox'];

/** Tạo booking – nguyên tử, chống bán vượt số phòng */
export function createBooking(ctx, body) {
  const userId = ctx.user?.role === 'customer' ? ctx.user.id : null;
  if (ctx.user && ctx.user.role !== 'customer') throw forbidden('Tài khoản quản trị/khách sạn không thể đặt phòng. Vui lòng dùng tài khoản khách hàng.');
  const method = body.payment_method;
  if (!PAY_METHODS.includes(method)) throw bad('Vui lòng chọn phương thức thanh toán');
  const contact = body.contact || {};
  const name = String(contact.name || '').trim(), email = String(contact.email || '').trim().toLowerCase(), phone = String(contact.phone || '').replace(/[\s.-]/g, '');
  if (name.length < 2 || name.length > 100) throw bad('Vui lòng nhập họ tên người đặt phòng');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw bad('Email không hợp lệ');
  if (!/^(\+?84|0)\d{8,10}$/.test(phone)) throw bad('Số điện thoại không hợp lệ');
  const guests = (Array.isArray(body.guests) ? body.guests : []).map((g) => String(g || '').trim()).filter(Boolean).slice(0, 40);
  if (guests.some((g) => g.length > 100)) throw bad('Tên khách lưu trú quá dài');
  const special = String(body.special_requests || '').slice(0, 1000);
  if (!body.agree) throw bad('Vui lòng đồng ý với điều khoản và chính sách đặt phòng');

  return tx(() => {
    const q = quote({ ...body, userId });
    if (q.plan.payment_terms === 'prepay' && method === 'pay_at_hotel') throw bad('Gói giá này yêu cầu thanh toán trước');
    if (q.plan.payment_terms === 'pay_at_hotel' && method !== 'pay_at_hotel') throw bad('Gói giá này chỉ hỗ trợ thanh toán tại khách sạn');
    if (q.left < q.stay.rooms) throw conflict(q.left === 0 ? 'Rất tiếc, loại phòng này đã hết trong thời gian bạn chọn' : `Chỉ còn ${q.left} phòng trống cho lựa chọn này`, { left: q.left });
    // Giữ phòng: UPDATE có điều kiện từng đêm – nếu bất kỳ đêm nào không đủ thì rollback
    for (const d of dateRange(q.stay.checkin, q.stay.checkout)) {
      const r = run('UPDATE room_availability SET booked = booked + ? WHERE room_type_id = ? AND date = ? AND closed = 0 AND booked + ? <= allotment', q.stay.rooms, q.rt.id, d, q.stay.rooms);
      if (r.changes !== 1) throw conflict('Phòng vừa được khách khác đặt. Vui lòng chọn lựa chọn khác.');
    }
    const code = 'VV' + randCode(8);
    const prepaid = method !== 'pay_at_hotel';
    const status = prepaid ? 'pending' : (q.hotel.instant_confirm ? 'confirmed' : 'pending');
    const policy = {
      plan_name: q.plan.name, breakfast: !!q.plan.breakfast, cancellation_type: q.plan.cancellation_type,
      free_cancel_days: q.plan.free_cancel_days, cancel_penalty_pct: q.plan.cancel_penalty_pct, cancellation_text: q.cancellation.long,
      payment_terms: q.plan.payment_terms, voucher_funded_by: q.voucher?.funded_by || null, commission_rate: q.hotel.commission_rate,
      nightly: q.nightly.map(({ date, price }) => ({ date, price })),
    };
    const now = nowVN();
    const b = run(`INSERT INTO bookings (code, user_id, hotel_id, room_type_id, rate_plan_id, checkin, checkout, nights, rooms_qty, adults, children,
      contact_name, contact_email, contact_phone, special_requests, subtotal, discount, voucher_code, total, status, policy_snapshot, payment_method, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      code, userId, q.hotel.id, q.rt.id, q.plan.id, q.stay.checkin, q.stay.checkout, q.stay.nights, q.stay.rooms, q.stay.adults, q.stay.children,
      name, email, phone, special || null, q.subtotal, q.discount, q.voucher?.code || null, q.total, status, JSON.stringify(policy), method, now, now);
    const bookingId = Number(b.lastInsertRowid);
    const guestList = guests.length ? guests : [name];
    guestList.forEach((g, i) => run('INSERT INTO booking_guests (booking_id, full_name, is_primary) VALUES (?,?,?)', bookingId, g, i === 0 ? 1 : 0));
    run(`INSERT INTO payments (booking_id, method, amount, status, provider, is_sandbox, created_at) VALUES (?,?,?,?,?,?,?)`,
      bookingId, method, q.total, prepaid ? 'pending' : 'unpaid', prepaid ? 'sandbox' : 'hotel', prepaid ? 1 : 0, now);
    if (q.voucher) run('UPDATE vouchers SET used_count = used_count + 1 WHERE code = ? COLLATE NOCASE', q.voucher.code);
    run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?)',
      bookingId, null, status, 'Tạo đặt phòng trên VIVIA', userId, name, now);
    audit(ctx, 'booking.create', 'booking', code, { total: q.total, method });
    if (!prepaid) afterBookingPlaced(bookingId);
    return { code, status, total: q.total, prepaid };
  });
}

/** Thông báo khi booking được ghi nhận (sau khi thanh toán xong hoặc trả tại KS) */
export function afterBookingPlaced(bookingId) {
  const b = get('SELECT b.*, h.name hotel_name FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.id = ?', bookingId);
  notify({ audience: 'hotel', hotelId: b.hotel_id, bookingId: b.id, title: `Booking mới ${b.code}`, body: `${b.contact_name} · ${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${money(b.total)}`, link: `#/hd/reservations/${b.id}` });
  notify({ userId: b.user_id, bookingId: b.id, title: b.status === 'confirmed' ? 'Đặt phòng đã được xác nhận' : 'Đặt phòng đang chờ khách sạn xác nhận', body: `${b.hotel_name} · Mã ${b.code}`, link: `#/booking/${b.code}` });
}

/** Thanh toán sandbox – KHÔNG phải giao dịch thật */
export function sandboxPay(ctx, booking, result) {
  return tx(() => {
    const p = get('SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1', booking.id);
    if (!p || !p.is_sandbox) throw bad('Booking này không dùng thanh toán trực tuyến');
    if (p.status === 'paid') return { status: 'paid' };
    if (booking.status === 'cancelled') throw bad('Booking đã bị hủy do quá thời gian thanh toán');
    const now = nowVN();
    if (result === 'success') {
      run("UPDATE payments SET status = 'paid', paid_at = ?, provider_ref = ? WHERE id = ?", now, 'SBX-' + randCode(10), p.id);
      const hotel = get('SELECT instant_confirm FROM hotels WHERE id = ?', booking.hotel_id);
      const next = hotel.instant_confirm ? 'confirmed' : 'pending';
      run('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?', next, now, booking.id);
      run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_name, created_at) VALUES (?,?,?,?,?,?)', booking.id, booking.status, next, 'Thanh toán sandbox thành công', 'Hệ thống', now);
      audit(ctx, 'payment.sandbox_success', 'booking', booking.code);
      afterBookingPlaced(booking.id);
      return { status: 'paid' };
    }
    run("UPDATE payments SET status = 'failed' WHERE id = ?", p.id);
    audit(ctx, 'payment.sandbox_failed', 'booking', booking.code);
    return { status: 'failed' };
  });
}

function releaseInventory(b) {
  for (const d of dateRange(b.checkin, b.checkout)) run('UPDATE room_availability SET booked = MAX(0, booked - ?) WHERE room_type_id = ? AND date = ?', b.rooms_qty, b.room_type_id, d);
}

/** Hết hạn giữ phòng của booking chờ thanh toán (30 phút) */
export function expireUnpaid() {
  const rows = all(`SELECT b.* FROM bookings b JOIN payments p ON p.booking_id = b.id
    WHERE b.status = 'pending' AND p.status IN ('pending','failed') AND b.created_at < datetime(?, '-30 minutes')`, nowVN());
  for (const b of rows) tx(() => {
    releaseInventory(b);
    run("UPDATE bookings SET status = 'cancelled', cancel_reason = 'Quá thời gian thanh toán', cancelled_at = ?, updated_at = ? WHERE id = ?", nowVN(), nowVN(), b.id);
    run("UPDATE payments SET status = 'failed' WHERE booking_id = ? AND status = 'pending'", b.id);
    run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_name, created_at) VALUES (?,?,?,?,?,?)', b.id, 'pending', 'cancelled', 'Tự động hủy: quá 30 phút chưa thanh toán', 'Hệ thống', nowVN());
  });
}

/** Tính phí hủy theo chính sách đã lưu tại thời điểm đặt */
export function cancellationFee(b, today = todayVN()) {
  const p = J(b.policy_snapshot, {});
  if (p.cancellation_type === 'non_refundable') return b.total;
  if (p.cancellation_type === 'free' && today <= addDays(b.checkin, -(p.free_cancel_days || 0))) return 0;
  return round1000((b.total * (p.cancel_penalty_pct || 0)) / 100);
}

export function cancelBooking(ctx, b, { reason, by }) {
  if (!['pending', 'confirmed'].includes(b.status)) throw bad('Booking ở trạng thái hiện tại không thể hủy');
  return tx(() => {
    const fee = by === 'hotel' && ctx.waiveFee ? 0 : cancellationFee(b);
    const now = nowVN();
    releaseInventory(b);
    run("UPDATE bookings SET status = 'cancelled', cancel_reason = ?, cancelled_at = ?, cancellation_fee = ?, updated_at = ? WHERE id = ?", reason || null, now, fee, now, b.id);
    run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?)',
      b.id, b.status, 'cancelled', `Hủy bởi ${by === 'hotel' ? 'khách sạn' : by === 'admin' ? 'VIVIA' : 'khách hàng'}${reason ? ': ' + reason : ''}. Phí hủy: ${money(fee)}`, ctx.user?.id ?? null, ctx.user?.full_name ?? b.contact_name, now);
    // Hoàn tiền nếu đã thanh toán trước
    const p = get("SELECT * FROM payments WHERE booking_id = ? AND status = 'paid'", b.id);
    let refund = 0;
    if (p) {
      refund = Math.max(0, p.amount - fee);
      if (refund > 0) run('INSERT INTO refunds (payment_id, booking_id, amount, reason, status, created_at) VALUES (?,?,?,?,?,?)', p.id, b.id, refund, 'Hủy đặt phòng', 'pending', now);
    } else run("UPDATE payments SET status = CASE WHEN status = 'pending' THEN 'failed' ELSE status END WHERE booking_id = ?", b.id);
    // Hủy các yêu cầu dịch vụ còn mở
    for (const r of all("SELECT * FROM service_requests WHERE booking_id = ? AND status IN ('new','received','confirming','confirmed')", b.id)) {
      run("UPDATE service_requests SET status = 'cancelled', updated_at = ? WHERE id = ?", now, r.id);
      run('INSERT INTO service_request_history (request_id, from_status, to_status, note, actor_name, created_at) VALUES (?,?,?,?,?,?)', r.id, r.status, 'cancelled', 'Tự động hủy do booking bị hủy', 'Hệ thống', now);
    }
    audit(ctx, 'booking.cancel', 'booking', b.code, { by, fee, refund });
    notify({ userId: b.user_id, bookingId: b.id, title: `Booking ${b.code} đã được hủy`, body: `Phí hủy: ${money(fee)}${refund ? ` · Hoàn tiền: ${money(refund)} (đang xử lý)` : ''}`, link: `#/booking/${b.code}` });
    notify({ audience: 'hotel', hotelId: b.hotel_id, bookingId: b.id, title: `Booking ${b.code} đã bị hủy`, body: reason || '', link: `#/hd/reservations/${b.id}` });
    return { fee, refund };
  });
}

/** Chuyển trạng thái booking phía khách sạn/admin */
export function changeBookingStatus(ctx, b, to, { note, room_numbers } = {}) {
  if (!(BOOKING_TRANSITIONS[b.status] || []).includes(to)) throw bad(`Không thể chuyển từ "${BOOKING_STATUS[b.status]}" sang "${BOOKING_STATUS[to] || to}"`);
  if (to === 'cancelled') return cancelBooking(ctx, b, { reason: note, by: ctx.user?.role === 'admin' ? 'admin' : 'hotel' });
  const today = todayVN();
  if (to === 'checked_in' && today < b.checkin) throw bad('Chưa đến ngày nhận phòng');
  if (to === 'checked_in' && b.status === 'confirmed') {
    const p = get('SELECT status, method FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1', b.id);
    if (p && p.status === 'pending') throw bad('Booking chưa hoàn tất thanh toán trực tuyến');
  }
  return tx(() => {
    const now = nowVN();
    run('UPDATE bookings SET status = ?, room_numbers = COALESCE(?, room_numbers), updated_at = ? WHERE id = ?', to, room_numbers || null, now, b.id);
    run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?)',
      b.id, b.status, to, note || null, ctx.user?.id ?? null, ctx.user?.full_name ?? 'Hệ thống', now);
    if (to === 'completed') {
      // Hoa hồng chỉ ghi nhận khi booking hoàn tất hợp lệ
      const p = J(b.policy_snapshot, {});
      const base = p.voucher_funded_by === 'vivia' ? b.subtotal : b.total;
      const rate = p.commission_rate ?? get('SELECT commission_rate FROM hotels WHERE id = ?', b.hotel_id).commission_rate;
      run('INSERT INTO commissions (hotel_id, booking_id, type, base_amount, rate, amount, period, created_at) VALUES (?,?,?,?,?,?,?,?)',
        b.hotel_id, b.id, 'booking', base, rate, Math.round((base * rate) / 100), b.checkout.slice(0, 7), now);
      run("UPDATE payments SET status = 'paid', paid_at = ? WHERE booking_id = ? AND method = 'pay_at_hotel' AND status = 'unpaid'", now, b.id);
    }
    audit(ctx, 'booking.status', 'booking', b.code, { from: b.status, to });
    const msg = { confirmed: 'Khách sạn đã xác nhận đặt phòng của bạn', checked_in: 'Chào mừng bạn! Bạn đã nhận phòng – My Stay đã sẵn sàng', completed: 'Cảm ơn bạn đã lưu trú. Hãy chia sẻ đánh giá của bạn', no_show: 'Booking được ghi nhận không đến' }[to];
    if (msg) notify({ userId: b.user_id, bookingId: b.id, title: msg, body: `Mã ${b.code}`, link: to === 'completed' ? `#/account/reviews` : `#/mystay/${b.code}` });
    return { status: to };
  });
}

// ---------------- Yêu cầu dịch vụ ----------------
export function myStayEligible(b) {
  return ['confirmed', 'checked_in'].includes(b.status) && todayVN() <= b.checkout;
}
const ROOM_BOUND = ['fnb', 'laundry', 'room'];

export function createServiceRequest(ctx, b, body) {
  if (!myStayEligible(b)) throw forbidden('Booking này chưa hoặc không còn đủ điều kiện sử dụng My Stay');
  const s = get('SELECT * FROM services WHERE id = ? AND hotel_id = ?', Number(body.service_id), b.hotel_id);
  if (!s || !s.active) throw bad('Dịch vụ không tồn tại hoặc khách sạn đang tạm ngừng cung cấp');
  if (ROOM_BOUND.includes(s.category) && b.status !== 'checked_in' && todayVN() < b.checkin)
    throw bad(`Dịch vụ ${CATEGORY_LABEL[s.category]} khả dụng từ ngày nhận phòng (${fmtDate(b.checkin)})`);
  const qty = Number(body.quantity ?? 1);
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw bad('Số lượng không hợp lệ');
  const details = String(body.details || '').trim().slice(0, 1000);
  let preferred = body.preferred_time ? String(body.preferred_time) : null;
  if (s.requires_time && !preferred) throw bad('Vui lòng chọn thời gian mong muốn');
  if (preferred) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(preferred)) throw bad('Thời gian mong muốn không hợp lệ');
    const day = preferred.slice(0, 10);
    if (preferred.replace('T', ' ') < nowVN().slice(0, 16)) throw bad('Thời gian mong muốn phải ở tương lai');
    if (day > b.checkout || (s.category !== 'transport' && day < b.checkin)) throw bad('Thời gian mong muốn phải nằm trong kỳ lưu trú');
  }
  if (s.category === 'transport' && !details) throw bad('Vui lòng nhập địa điểm đón/trả và thông tin chuyến đi');
  if (s.category === 'room' && s.price == null && !details && /sự cố/i.test(s.name)) throw bad('Vui lòng mô tả sự cố');
  const key = body.idempotency_key ? String(body.idempotency_key).slice(0, 64) : null;

  return tx(() => {
    if (key) {
      const ex = get('SELECT code FROM service_requests WHERE booking_id = ? AND idempotency_key = ?', b.id, key);
      if (ex) return { code: ex.code, duplicate: true };
    }
    const dup = get(`SELECT code FROM service_requests WHERE booking_id = ? AND service_id = ? AND IFNULL(details,'') = ? AND status IN ('new','received','confirming')
      AND created_at > datetime(?, '-2 minutes')`, b.id, s.id, details, nowVN());
    if (dup) throw conflict(`Bạn vừa gửi yêu cầu tương tự (${dup.code}). Vui lòng chờ khách sạn tiếp nhận.`);
    const code = 'RQ' + randCode(7);
    const est = s.price != null ? s.price * qty : null;
    const now = nowVN();
    const roomNo = b.room_numbers ? String(b.room_numbers).split(',')[0].trim() : null;
    const r = run(`INSERT INTO service_requests (code, booking_id, hotel_id, user_id, service_id, category, room_number, quantity, details, preferred_time, estimated_cost, status, idempotency_key, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, code, b.id, b.hotel_id, b.user_id, s.id, s.category, roomNo, qty, details || null, preferred, est, 'new', key, now, now);
    run('INSERT INTO service_request_history (request_id, from_status, to_status, note, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?)',
      Number(r.lastInsertRowid), null, 'new', 'Khách gửi yêu cầu qua My Stay', ctx.user?.id ?? null, ctx.user?.full_name ?? b.contact_name, now);
    notify({ audience: 'hotel', hotelId: b.hotel_id, bookingId: b.id, title: `Yêu cầu mới ${code}: ${s.name}`, body: `${b.contact_name}${roomNo ? ' · Phòng ' + roomNo : ''}`, link: `#/hd/requests` });
    audit(ctx, 'service_request.create', 'service_request', code);
    return { code, estimated_cost: est };
  });
}

export function guestCancelRequest(ctx, r) {
  const s = get('SELECT cancellable_until FROM services WHERE id = ?', r.service_id);
  const order = ['new', 'received', 'confirming', 'confirmed'];
  const lim = s?.cancellable_until || 'received';
  const ok = lim !== 'none' && order.indexOf(r.status) !== -1 && order.indexOf(r.status) <= order.indexOf(lim);
  if (!ok) throw bad('Yêu cầu đã được khách sạn xử lý, không thể hủy trực tuyến. Vui lòng liên hệ khách sạn.');
  return tx(() => {
    const now = nowVN();
    run("UPDATE service_requests SET status = 'cancelled', updated_at = ? WHERE id = ?", now, r.id);
    run('INSERT INTO service_request_history (request_id, from_status, to_status, note, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?)', r.id, r.status, 'cancelled', 'Khách hủy yêu cầu', ctx.user?.id ?? null, ctx.user?.full_name ?? 'Khách', now);
    notify({ audience: 'hotel', hotelId: r.hotel_id, bookingId: r.booking_id, title: `Khách đã hủy yêu cầu ${r.code}`, link: '#/hd/requests' });
    audit(ctx, 'service_request.guest_cancel', 'service_request', r.code);
  });
}

/** Khách sạn cập nhật yêu cầu: trạng thái / báo giá / phân công / ghi chú */
export function hotelUpdateRequest(ctx, r, body) {
  const now = nowVN();
  return tx(() => {
    let to = body.status || null;
    const notes = [];
    if (to && to !== r.status) {
      if (!(SR_TRANSITIONS[r.status] || []).includes(to)) throw bad(`Không thể chuyển từ "${SR_STATUS[r.status]}" sang "${SR_STATUS[to] || to}"`);
      if (to === 'rejected' && !body.note_to_guest) throw bad('Vui lòng ghi lý do từ chối cho khách');
    } else to = null;
    if (body.confirmed_cost != null && body.confirmed_cost !== '') {
      const c = Number(body.confirmed_cost);
      if (!Number.isInteger(c) || c < 0 || c > 1e9) throw bad('Chi phí không hợp lệ');
      run('UPDATE service_requests SET confirmed_cost = ? WHERE id = ?', c, r.id);
      notes.push(`Báo giá: ${money(c)}`);
    }
    if (body.assigned_staff_id !== undefined) {
      const sid = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;
      if (sid && !get("SELECT 1 FROM hotel_staff WHERE id = ? AND hotel_id = ? AND status = 'active'", sid, r.hotel_id)) throw bad('Nhân viên không thuộc khách sạn');
      run('UPDATE service_requests SET assigned_staff_id = ? WHERE id = ?', sid, r.id);
      if (sid) notes.push('Phân công: ' + get('SELECT u.full_name n FROM hotel_staff s JOIN users u ON u.id = s.user_id WHERE s.id = ?', sid).n);
    }
    if (to) run(`UPDATE service_requests SET status = ?, completed_at = CASE WHEN ? = 'completed' THEN ? ELSE completed_at END WHERE id = ?`, to, to, now, r.id);
    run('UPDATE service_requests SET updated_at = ? WHERE id = ?', now, r.id);
    const noteGuest = body.note_to_guest ? String(body.note_to_guest).slice(0, 1000) : null;
    const internal = [body.note ? String(body.note).slice(0, 1000) : null, ...notes].filter(Boolean).join(' · ') || null;
    if (!to && !noteGuest && !internal) throw bad('Không có thay đổi nào');
    run('INSERT INTO service_request_history (request_id, from_status, to_status, note, note_to_guest, actor_user_id, actor_name, created_at) VALUES (?,?,?,?,?,?,?,?)',
      r.id, r.status, to || r.status, internal, noteGuest, ctx.user.id, ctx.user.full_name, now);
    if (to === 'completed') {
      const fresh = get('SELECT * FROM service_requests WHERE id = ?', r.id);
      const h = get('SELECT service_commission_rate FROM hotels WHERE id = ?', r.hotel_id);
      const base = fresh.confirmed_cost ?? fresh.estimated_cost;
      if (base && h.service_commission_rate > 0)
        run('INSERT INTO commissions (hotel_id, service_request_id, type, base_amount, rate, amount, period, created_at) VALUES (?,?,?,?,?,?,?,?)',
          r.hotel_id, r.id, 'service', base, h.service_commission_rate, Math.round((base * h.service_commission_rate) / 100), now.slice(0, 7), now);
    }
    const b = get('SELECT user_id, code FROM bookings WHERE id = ?', r.booking_id);
    if (to || noteGuest || body.confirmed_cost != null) {
      notify({ userId: b.user_id, bookingId: r.booking_id, title: to ? `Yêu cầu ${r.code}: ${SR_STATUS[to]}` : `Cập nhật từ khách sạn cho yêu cầu ${r.code}`,
        body: noteGuest || (notes.join(' · ') || null), link: `#/mystay/${b.code}/requests` });
    }
    audit(ctx, 'service_request.update', 'service_request', r.code, { from: r.status, to, notes });
    return { status: to || r.status };
  });
}

/** Lập bảng đối soát theo kỳ (YYYY-MM) cho từng khách sạn. Không ghi đè bảng đã gửi/xác nhận. */
export function generateReconciliations(period) {
  const hotels = all("SELECT id FROM hotels WHERE partner_status IN ('active','suspended')");
  let n = 0;
  tx(() => {
    for (const h of hotels) {
      const ex = get('SELECT status FROM reconciliations WHERE hotel_id = ? AND period = ?', h.id, period);
      if (ex && ex.status !== 'draft') continue;
      const bk = get("SELECT COUNT(*) n, SUM(base_amount) gross, SUM(amount) comm FROM commissions WHERE hotel_id = ? AND period = ? AND type = 'booking' AND status = 'confirmed'", h.id, period);
      const svc = get("SELECT SUM(amount) n FROM commissions WHERE hotel_id = ? AND period = ? AND type = 'service' AND status = 'confirmed'", h.id, period).n || 0;
      // Tiền khách đã trả trước qua VIVIA (sandbox) cho các booking hoàn tất trong kỳ
      const collected = get(`SELECT SUM(p.amount) n FROM payments p JOIN commissions c ON c.booking_id = p.booking_id AND c.type = 'booking'
        WHERE c.hotel_id = ? AND c.period = ? AND p.method != 'pay_at_hotel' AND p.status IN ('paid','partially_refunded')`, h.id, period).n || 0;
      // Phí hủy VIVIA đã thu hộ (booking trả trước bị hủy trong kỳ) – thuộc về khách sạn
      const fees = get(`SELECT SUM(b.cancellation_fee) n FROM bookings b JOIN payments p ON p.booking_id = b.id AND p.method != 'pay_at_hotel' AND p.status IN ('paid','partially_refunded','refunded')
        WHERE b.hotel_id = ? AND b.status = 'cancelled' AND substr(b.cancelled_at,1,7) = ?`, h.id, period).n || 0;
      if (!bk.n && !svc && !fees) continue;
      const net = collected + fees - (bk.comm || 0) - svc;
      run(`INSERT INTO reconciliations (hotel_id, period, bookings_count, gross_value, booking_commission, service_commission, adjustments, collected_by_vivia, net_balance, status, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?, 'draft', ?, ?) ON CONFLICT(hotel_id, period) DO UPDATE SET bookings_count=excluded.bookings_count, gross_value=excluded.gross_value,
        booking_commission=excluded.booking_commission, service_commission=excluded.service_commission, adjustments=excluded.adjustments,
        collected_by_vivia=excluded.collected_by_vivia, net_balance=excluded.net_balance, updated_at=excluded.updated_at`,
        h.id, period, bk.n, bk.gross || 0, bk.comm || 0, svc, fees, collected, net, nowVN(), nowVN());
      n++;
    }
  });
  return n;
}

export { CATEGORY_DEPT };
