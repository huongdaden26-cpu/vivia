// API cho VIVIA Website, Tài khoản khách hàng, My Stay, Hỗ trợ
import { GET, POST, PUT, DELETE } from '../router.js';
import { all, get, run, J } from '../db.js';
import {
  bad, notFound, forbidden, unauthorized, conflict, HttpError, todayVN, nowVN, addDays, diffDays, isDate, randCode, newToken,
  hashPassword, verifyPassword, validatePassword, isEmail, isPhone, str, int, oneOf, audit, notify,
  BOOKING_STATUS, PAYMENT_STATUS, SR_STATUS, CATEGORY_LABEL, DEPT_LABEL, hotelPerms, ADMIN_PERMS, ADMIN_ROLE_LABEL,
} from '../lib.js';
import {
  validateStay, fitsCapacity, roomAvailability, planPrice, cancellationText, PAYMENT_TERMS, quote, createBooking, sandboxPay,
  cancelBooking, cancellationFee, myStayEligible, createServiceRequest, guestCancelRequest, evaluateVoucher, fmtDate,
} from '../domain.js';

export const AMENITIES = {
  wifi: 'Wi-Fi miễn phí', pool: 'Hồ bơi', spa: 'Spa', gym: 'Phòng gym', restaurant: 'Nhà hàng', bar: 'Quầy bar', parking: 'Bãi đỗ xe',
  airport_shuttle: 'Đưa đón sân bay', beach: 'Bãi biển riêng', kids_club: 'Khu vui chơi trẻ em', business_center: 'Trung tâm hội nghị',
  pet_friendly: 'Cho phép thú cưng', front_desk_24h: 'Lễ tân 24/7', laundry: 'Giặt là', elevator: 'Thang máy', kitchen: 'Bếp riêng', rooftop: 'Sân thượng',
};
export const TAGS = { luxury: 'Khách sạn cao cấp', center: 'Gần trung tâm', family: 'Dành cho gia đình', resort: 'Nghỉ dưỡng', pool: 'Có hồ bơi', spa: 'Có spa', business: 'Phù hợp công tác' };
export const TYPES = { hotel: 'Khách sạn', resort: 'Resort', homestay: 'Homestay', apartment: 'Căn hộ', villa: 'Biệt thự' };

// ---------- Tiện ích ----------
export function hotelRating(hotelId) {
  const r = get("SELECT ROUND(AVG(rating),1) avg, COUNT(*) n FROM reviews WHERE hotel_id = ? AND status = 'published'", hotelId);
  return { avg: r.avg || null, count: r.n };
}
export const ratingLabel = (x) => (x == null ? 'Chưa có đánh giá' : x >= 9 ? 'Xuất sắc' : x >= 8.5 ? 'Tuyệt vời' : x >= 8 ? 'Rất tốt' : x >= 7 ? 'Tốt' : 'Dễ chịu');
const parseHotel = (h) => ({ ...h, policies: J(h.policies, {}), amenities: J(h.amenities, {}), highlights: J(h.highlights, []), tags: J(h.tags, []), images: J(h.images, []), notify_settings: J(h.notify_settings, {}) });
const publicHotel = (h) => {
  const p = parseHotel(h);
  for (const k of ['commission_rate', 'service_commission_rate', 'rep_name', 'rep_phone', 'rep_email', 'contract_terms', 'contract_start', 'notify_settings', 'verification_status']) delete p[k];
  return p;
};
function activeSponsored(placement) {
  const t = todayVN();
  return new Set(all("SELECT hotel_id FROM ad_campaigns WHERE status IN ('scheduled','running') AND payment_status = 'paid' AND start_date <= ? AND end_date >= ? AND placement = ?", t, t, placement).map((r) => r.hotel_id));
}
function parseStay(q, required = false) {
  if (!q.checkin && !q.checkout) { if (required) throw bad('Vui lòng chọn ngày nhận và trả phòng'); return null; }
  return validateStay({ checkin: q.checkin, checkout: q.checkout, adults: q.adults ?? 2, children: q.children ?? 0, rooms: q.rooms ?? 1 });
}
/** Tính các lựa chọn phòng của một khách sạn cho kỳ lưu trú */
function hotelOffers(hotel, stay) {
  const rts = all("SELECT * FROM room_types WHERE hotel_id = ? AND status = 'active' ORDER BY base_price", hotel.id);
  const plans = all("SELECT rp.* FROM rate_plans rp JOIN room_types rt ON rt.id = rp.room_type_id WHERE rt.hotel_id = ? AND rp.status = 'active' ORDER BY rp.price_modifier_pct", hotel.id);
  return rts.map((rt) => {
    const fits = stay ? fitsCapacity(rt, stay) : true;
    const av = stay ? roomAvailability(rt, stay) : null;
    const rtPlans = plans.filter((p) => p.room_type_id === rt.id).map((p) => {
      const price = av ? planPrice(av.nightly, p) : { avg: Math.round(rt.base_price * (1 + p.price_modifier_pct / 100) / 1000) * 1000, sum: null };
      return {
        id: p.id, name: p.name, breakfast: !!p.breakfast, cancellation_type: p.cancellation_type, cancellation: cancellationText(p, stay?.checkin),
        payment_terms: p.payment_terms, payment_text: PAYMENT_TERMS[p.payment_terms], conditions: p.conditions,
        per_night: price.avg, total: stay ? price.sum * stay.rooms : null,
      };
    });
    return {
      id: rt.id, name: rt.name, description: rt.description, area: rt.area, bed_type: rt.bed_type, view: rt.view,
      max_adults: rt.max_adults, max_children: rt.max_children, images: J(rt.images, []), amenities: J(rt.amenities, []),
      fits, left: av ? av.left : null, available: av ? av.left >= stay.rooms && fits : true, plans: rtPlans,
    };
  });
}
function hotelCard(h, stay, sponsored) {
  const offers = hotelOffers(h, stay);
  const avail = offers.filter((o) => o.available);
  const allPlans = avail.flatMap((o) => o.plans.map((p) => ({ ...p, room: o.name, bed: o.bed_type, room_id: o.id, left: o.left })));
  const cheapest = allPlans.sort((a, b) => a.per_night - b.per_night)[0] || null;
  const r = hotelRating(h.id);
  const p = publicHotel(h);
  return {
    id: h.id, slug: h.slug, name: h.name, city: h.city, district: h.district, address: h.address, stars: h.stars, type: h.type,
    lat: h.lat, lng: h.lng, distance_center_km: h.distance_center_km, image: p.images[0]?.url, images: p.images.slice(0, 4),
    highlights: p.highlights, tags: p.tags, rating: r.avg, rating_label: ratingLabel(r.avg), reviews: r.count, short_description: h.short_description,
    available: !!cheapest, cheapest, rooms_left: cheapest?.left ?? null,
    has_free_cancel: allPlans.some((x) => x.cancellation_type === 'free'), has_breakfast: allPlans.some((x) => x.breakfast),
    bed_types: [...new Set(offers.map((o) => o.bed_type))], sponsored: sponsored.has(h.id), featured: !!h.featured,
    from_price: Math.min(...offers.flatMap((o) => o.plans.map((p) => p.per_night)).filter(Boolean)) || null,
  };
}

// ---------- Meta / Trang chủ / CMS ----------
GET('/api/meta', () => {
  const cms = Object.fromEntries(all("SELECT key, value FROM cms_content WHERE key IN ('footer','faq','pages','seo','why','mystay_intro','hero')").map((r) => [r.key, J(r.value)]));
  const settings = Object.fromEntries(all('SELECT key, value FROM settings').map((r) => [r.key, J(r.value, r.value)]));
  return {
    amenities: AMENITIES, tags: TAGS, types: TYPES, categories: CATEGORY_LABEL, booking_status: BOOKING_STATUS, payment_status: PAYMENT_STATUS,
    sr_status: SR_STATUS, departments: DEPT_LABEL, admin_roles: ADMIN_ROLE_LABEL, cms, today: todayVN(), now: nowVN(),
    demo_mode: settings.demo_mode !== false, payment_mode: settings.payment_mode || 'sandbox', email_integration: !!settings.email_integration,
    destinations: all('SELECT slug, name FROM destinations ORDER BY sort'),
  };
});

GET('/api/home', () => {
  const cms = Object.fromEntries(all('SELECT key, value FROM cms_content').map((r) => [r.key, J(r.value)]));
  const dests = all('SELECT d.*, (SELECT COUNT(*) FROM hotels h WHERE h.city = d.slug AND h.partner_status = \'active\') hotel_count FROM destinations d WHERE featured = 1 ORDER BY sort');
  const sponsored = activeSponsored('home_featured');
  const featIds = cms.featured_hotels?.ids || [];
  let hotels = all("SELECT * FROM hotels WHERE partner_status = 'active' AND (featured = 1 OR id IN (SELECT value FROM json_each(?)))", JSON.stringify(featIds));
  for (const id of sponsored) if (!hotels.some((h) => h.id === id)) { const h = get("SELECT * FROM hotels WHERE id = ? AND partner_status = 'active'", id); if (h) hotels.push(h); }
  const cards = hotels.map((h) => hotelCard(h, null, sponsored)).sort((a, b) => b.sponsored - a.sponsored || (b.rating || 0) - (a.rating || 0)).slice(0, 8);
  if (sponsored.size) run(`UPDATE ad_campaigns SET impressions = impressions + 1 WHERE placement = 'home_featured' AND hotel_id IN (SELECT value FROM json_each(?)) AND start_date <= ? AND end_date >= ?`, JSON.stringify([...sponsored]), todayVN(), todayVN());
  const t = todayVN();
  const promos = all("SELECT p.*, h.name hotel_name, h.slug hotel_slug FROM promotions p LEFT JOIN hotels h ON h.id = p.hotel_id WHERE p.active = 1 AND p.valid_from <= ? AND p.valid_to >= ? ORDER BY p.sponsored DESC, p.id LIMIT 6", t, t);
  const tagCounts = {};
  for (const h of all("SELECT tags FROM hotels WHERE partner_status = 'active'")) for (const tg of J(h.tags, [])) tagCounts[tg] = (tagCounts[tg] || 0) + 1;
  const testimonials = all("SELECT r.author_name, r.rating, r.title, r.content, r.created_at, r.is_demo, h.name hotel_name, h.city FROM reviews r JOIN hotels h ON h.id = r.hotel_id WHERE r.status = 'published' AND r.rating >= 9 ORDER BY r.created_at DESC LIMIT 3");
  return { hero: cms.hero, banners: cms.banners, why: cms.why, mystay_intro: cms.mystay_intro, destinations: dests, hotels: cards, promotions: promos, tag_counts: tagCounts, testimonials };
});

GET('/api/pages/:key', (ctx) => {
  const pages = J(get("SELECT value FROM cms_content WHERE key = 'pages'")?.value, {});
  const p = pages[ctx.params.key]; if (!p) throw notFound('Trang không tồn tại');
  return p;
});

// ---------- Điểm đến ----------
GET('/api/destinations', () => all("SELECT d.*, (SELECT COUNT(*) FROM hotels h WHERE h.city = d.slug AND h.partner_status = 'active') hotel_count FROM destinations d ORDER BY sort").map((d) => ({ ...d, areas: J(d.areas, []), activities: J(d.activities, []) })));
GET('/api/destinations/:slug', (ctx) => {
  const d = get('SELECT * FROM destinations WHERE slug = ?', ctx.params.slug);
  if (!d) throw notFound('Điểm đến không tồn tại');
  const sp = activeSponsored('search_top');
  const hotels = all("SELECT * FROM hotels WHERE city = ? AND partner_status = 'active'", d.slug).map((h) => hotelCard(h, null, sp)).sort((a, b) => (b.rating || 0) - (a.rating || 0));
  return { ...d, areas: J(d.areas, []), activities: J(d.activities, []), hotels };
});

// ---------- Tìm kiếm khách sạn ----------
GET('/api/hotels', (ctx) => {
  const q = ctx.query;
  const stay = parseStay(q);
  const where = ["partner_status = 'active'"]; const params = [];
  if (q.city) { where.push('city = ?'); params.push(q.city); }
  if (q.q) { where.push('(name LIKE ? OR address LIKE ? OR district LIKE ?)'); const k = `%${String(q.q).slice(0, 60)}%`; params.push(k, k, k); }
  const sponsored = activeSponsored('search_top');
  let list = all(`SELECT * FROM hotels WHERE ${where.join(' AND ')}`, ...params).map((h) => hotelCard(h, stay, sponsored));
  const total_before = list.length;
  const csv = (v) => (v ? String(v).split(',').filter(Boolean) : []);
  const price = (c) => c.cheapest?.per_night ?? c.from_price;
  if (stay && q.onlyAvailable !== '0') list = list.filter((c) => c.available);
  if (q.minPrice) list = list.filter((c) => price(c) >= Number(q.minPrice));
  if (q.maxPrice) list = list.filter((c) => price(c) <= Number(q.maxPrice));
  if (q.stars) { const s = csv(q.stars).map(Number); list = list.filter((c) => s.includes(c.stars)); }
  if (q.types) { const s = csv(q.types); list = list.filter((c) => s.includes(c.type)); }
  if (q.minRating) list = list.filter((c) => (c.rating || 0) >= Number(q.minRating));
  if (q.amenities) { const s = csv(q.amenities); list = list.filter((c) => s.every((a) => c.highlights.includes(a))); }
  if (q.tags) { const s = csv(q.tags); list = list.filter((c) => s.every((a) => c.tags.includes(a))); }
  if (q.breakfast === '1') list = list.filter((c) => c.has_breakfast);
  if (q.freeCancel === '1') list = list.filter((c) => c.has_free_cancel);
  if (q.bed) list = list.filter((c) => c.bed_types.some((b) => b.toLowerCase().includes(String(q.bed).toLowerCase())));
  if (q.maxDistance) list = list.filter((c) => c.distance_center_km != null && c.distance_center_km <= Number(q.maxDistance));
  if (q.district) list = list.filter((c) => c.district === q.district);
  const sort = q.sort || 'relevance';
  const sorters = {
    price_asc: (a, b) => price(a) - price(b), price_desc: (a, b) => price(b) - price(a),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || b.reviews - a.reviews,
    distance: (a, b) => (a.distance_center_km ?? 99) - (b.distance_center_km ?? 99),
    relevance: (a, b) => b.sponsored - a.sponsored || b.featured - a.featured || (b.rating || 0) * Math.log(2 + b.reviews) - (a.rating || 0) * Math.log(2 + a.reviews),
  };
  list.sort(sorters[sort] || sorters.relevance);
  const districts = [...new Set(all(`SELECT district FROM hotels WHERE ${where.join(' AND ')}`, ...params).map((r) => r.district).filter(Boolean))];
  const dest = q.city ? get('SELECT slug, name, lat, lng, zoom_bbox FROM destinations WHERE slug = ?', q.city) : null;
  return { total: list.length, total_before, stay, hotels: list, districts, destination: dest };
});

GET('/api/hotels/:slug', (ctx) => {
  const h = get("SELECT * FROM hotels WHERE slug = ? AND partner_status = 'active'", ctx.params.slug);
  if (!h) throw notFound('Khách sạn không tồn tại hoặc đang tạm ngừng hợp tác');
  const stay = parseStay(ctx.query);
  const r = hotelRating(h.id);
  const reviews = all("SELECT id, author_name, rating, title, content, hotel_reply, reply_at, created_at, is_demo FROM reviews WHERE hotel_id = ? AND status = 'published' ORDER BY created_at DESC LIMIT 30", h.id);
  const dist = [[9, 11, '9–10'], [7, 9, '7–8.9'], [5, 7, '5–6.9'], [0, 5, 'Dưới 5']].map(([lo, hi, label]) => ({ label, count: reviews.filter((x) => x.rating >= lo && x.rating < hi).length }));
  const services = all('SELECT id, category, name, description, image, price, unit, service_hours, conditions FROM services WHERE hotel_id = ? AND active = 1 ORDER BY category, id', h.id);
  const fav = ctx.user ? !!get('SELECT 1 FROM favorites WHERE user_id = ? AND hotel_id = ?', ctx.user.id, h.id) : false;
  const dest = get('SELECT slug, name FROM destinations WHERE slug = ?', h.city);
  return { hotel: publicHotel(h), rating: r.avg, rating_label: ratingLabel(r.avg), review_count: r.count, rating_dist: dist, reviews, stay, rooms: hotelOffers(h, stay), services, favorite: fav, destination: dest };
});

// ---------- Ưu đãi ----------
GET('/api/promotions', () => {
  const t = todayVN();
  const promos = all("SELECT p.*, h.name hotel_name, h.slug hotel_slug FROM promotions p LEFT JOIN hotels h ON h.id = p.hotel_id WHERE p.active = 1 AND p.valid_to >= ? ORDER BY p.sponsored DESC, p.valid_from", t);
  run('UPDATE promotions SET views = views + 1 WHERE active = 1 AND valid_to >= ?', t);
  return promos.map((p) => ({ ...p, upcoming: p.valid_from > t }));
});
POST('/api/promotions/:id/click', (ctx) => { run('UPDATE promotions SET clicks = clicks + 1 WHERE id = ?', Number(ctx.params.id)); });
POST('/api/vouchers/validate', (ctx) => {
  const { code, hotel_id, subtotal, checkin, checkout } = ctx.body;
  const r = evaluateVoucher(code, { hotelId: Number(hotel_id), subtotal: Number(subtotal) || 0, userId: ctx.user?.id, checkin, checkout });
  return { code: r.voucher.code, title: r.voucher.title, discount: r.discount };
});

// ---------- Xác thực ----------
const loginAttempts = new Map();
function startSession(ctx, user) {
  const token = newToken();
  run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)', token, user.id, Date.now() + 7 * 86400000);
  run('UPDATE users SET last_login_at = ? WHERE id = ?', nowVN(), user.id);
  ctx.setCookies.push(`vivia_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}${ctx.secure ? '; Secure' : ''}`);
}
export function meInfo(ctx) {
  if (!ctx.user) return { user: null, guest_bookings: ctx.guestBookingIds.length };
  const u = ctx.user;
  const out = { user: { id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, role: u.role, is_demo: !!u.is_demo } };
  if (u.role === 'hotel_staff' && ctx.staff) {
    const h = get('SELECT id, name, slug, city FROM hotels WHERE id = ?', ctx.staff.hotel_id);
    out.staff = { id: ctx.staff.id, department: ctx.staff.department, department_label: DEPT_LABEL[ctx.staff.department], hotel: h, permissions: hotelPerms(ctx.staff) };
  }
  if (u.role === 'admin') out.admin = { role: u.admin_role, role_label: ADMIN_ROLE_LABEL[u.admin_role], permissions: ADMIN_PERMS[u.admin_role] || [] };
  if (u.role === 'customer') out.unread = get('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0 AND audience = \'customer\'', u.id).n;
  return out;
}
GET('/api/auth/me', (ctx) => meInfo(ctx));
POST('/api/auth/register', (ctx) => {
  const b = ctx.body;
  const full_name = str(b.full_name, { name: 'Họ tên', required: true, min: 2, max: 100 });
  const email = String(b.email || '').trim().toLowerCase();
  if (!isEmail(email)) throw bad('Email không hợp lệ');
  const phone = b.phone ? String(b.phone).replace(/[\s.-]/g, '') : null;
  if (phone && !isPhone(phone)) throw bad('Số điện thoại không hợp lệ');
  validatePassword(b.password);
  if (!b.agree) throw bad('Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật');
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw conflict('Email đã được sử dụng. Vui lòng đăng nhập.');
  const r = run("INSERT INTO users (email, password_hash, full_name, phone, role, created_at) VALUES (?,?,?,?, 'customer', ?)", email, hashPassword(b.password), full_name, phone, nowVN());
  const id = Number(r.lastInsertRowid);
  run('INSERT INTO customers (user_id, marketing_opt_in) VALUES (?,?)', id, b.marketing ? 1 : 0);
  // Liên kết các booking đã đặt bằng email này trên trình duyệt hiện tại (đã xác minh qua tra cứu)
  for (const bid of ctx.guestBookingIds) run('UPDATE bookings SET user_id = ? WHERE id = ? AND user_id IS NULL AND contact_email = ?', id, bid, email);
  const user = get('SELECT * FROM users WHERE id = ?', id);
  startSession(ctx, user); ctx.user = user;
  audit(ctx, 'auth.register', 'user', id);
  notify({ userId: id, title: 'Chào mừng bạn đến với VIVIA!', body: 'Khám phá ưu đãi khách hàng mới tại trang Ưu đãi.', link: '#/deals' });
  return meInfo(ctx);
});
POST('/api/auth/login', (ctx) => {
  const email = String(ctx.body.email || '').trim().toLowerCase();
  const key = ctx.ip + '|' + email;
  const att = loginAttempts.get(key) || { n: 0, t: Date.now() };
  if (att.n >= 5 && Date.now() - att.t < 5 * 60_000) throw new HttpError(429, 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút.');
  const u = get('SELECT * FROM users WHERE email = ?', email);
  if (!u || !verifyPassword(String(ctx.body.password || ''), u.password_hash)) {
    loginAttempts.set(key, { n: (Date.now() - att.t > 5 * 60_000 ? 0 : att.n) + 1, t: Date.now() });
    throw unauthorized('Email hoặc mật khẩu không đúng');
  }
  if (u.status !== 'active') throw forbidden('Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ.');
  loginAttempts.delete(key);
  startSession(ctx, u); ctx.user = u;
  if (u.role === 'hotel_staff') {
    ctx.staff = get("SELECT * FROM hotel_staff WHERE user_id = ? AND status = 'active'", u.id);
    if (!ctx.staff) throw forbidden('Tài khoản nhân viên đã ngừng hoạt động');
  }
  audit(ctx, 'auth.login', 'user', u.id);
  return meInfo(ctx);
});
POST('/api/auth/logout', (ctx) => {
  if (ctx.cookies.vivia_sid) run('DELETE FROM sessions WHERE token = ?', ctx.cookies.vivia_sid);
  ctx.setCookies.push('vivia_sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0', 'vivia_ga=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
});

// ---------- Truy cập booking ----------
export function canAccessBooking(ctx, b) {
  if (!b) return false;
  if (ctx.user?.role === 'customer' && b.user_id === ctx.user.id) return true;
  return ctx.guestBookingIds.includes(b.id);
}
function grantGuest(ctx, bookingId) {
  const t = newToken();
  run('INSERT INTO guest_access (token, booking_id, expires_at) VALUES (?,?,?)', t, bookingId, Date.now() + 30 * 86400000);
  const tokens = [t, ...(ctx.cookies.vivia_ga ? ctx.cookies.vivia_ga.split('.') : [])].slice(0, 5);
  ctx.setCookies.push(`vivia_ga=${tokens.join('.')}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${ctx.secure ? '; Secure' : ''}`);
  ctx.guestBookingIds.push(bookingId);
}
export function bookingView(b) {
  const h = get('SELECT id, slug, name, address, city, phone, email, checkin_time, checkout_time, images, stars, lat, lng FROM hotels WHERE id = ?', b.hotel_id);
  const rt = get('SELECT id, name, bed_type, area, images FROM room_types WHERE id = ?', b.room_type_id);
  const pay = get('SELECT method, amount, status, is_sandbox, provider_ref, paid_at FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1', b.id);
  const refunds = all('SELECT amount, status, created_at, processed_at FROM refunds WHERE booking_id = ?', b.id);
  const guests = all('SELECT full_name, is_primary FROM booking_guests WHERE booking_id = ?', b.id);
  const policy = J(b.policy_snapshot, {});
  const review = get('SELECT id, rating, status FROM reviews WHERE booking_id = ?', b.id);
  return {
    code: b.code, status: b.status, status_label: BOOKING_STATUS[b.status], checkin: b.checkin, checkout: b.checkout, nights: b.nights,
    rooms_qty: b.rooms_qty, adults: b.adults, children: b.children, contact_name: b.contact_name, contact_email: b.contact_email, contact_phone: b.contact_phone,
    special_requests: b.special_requests, room_numbers: b.room_numbers, subtotal: b.subtotal, discount: b.discount, voucher_code: b.voucher_code, total: b.total,
    payment_method: b.payment_method, payment: pay ? { ...pay, status_label: PAYMENT_STATUS[pay.status] } : null, refunds, policy,
    cancel_reason: b.cancel_reason, cancelled_at: b.cancelled_at, cancellation_fee: b.cancellation_fee, created_at: b.created_at, is_demo: !!b.is_demo,
    hotel: { ...h, image: J(h.images, [])[0]?.url, images: undefined }, room: { ...rt, image: J(rt.images, [])[0]?.url, images: undefined }, guests,
    mystay_eligible: myStayEligible(b), can_cancel: ['pending', 'confirmed'].includes(b.status),
    cancel_fee_now: ['pending', 'confirmed'].includes(b.status) ? cancellationFee(b) : null,
    can_review: b.status === 'completed' && !review && !!b.user_id, review,
  };
}
function loadBooking(ctx, code) {
  const b = get('SELECT * FROM bookings WHERE code = ?', String(code).toUpperCase());
  if (!b || !canAccessBooking(ctx, b)) throw notFound('Không tìm thấy booking hoặc bạn không có quyền xem booking này');
  return b;
}

// ---------- Đặt phòng ----------
POST('/api/bookings/quote', (ctx) => {
  const q = quote({ ...ctx.body, userId: ctx.user?.id });
  const h = publicHotel(q.hotel);
  return {
    hotel: { id: h.id, slug: h.slug, name: h.name, address: h.address, stars: h.stars, image: h.images[0]?.url, checkin_time: h.checkin_time, checkout_time: h.checkout_time, policies: h.policies },
    room: { id: q.rt.id, name: q.rt.name, bed_type: q.rt.bed_type, area: q.rt.area, image: J(q.rt.images, [])[0]?.url },
    plan: { id: q.plan.id, name: q.plan.name, breakfast: !!q.plan.breakfast, payment_terms: q.plan.payment_terms, payment_text: PAYMENT_TERMS[q.plan.payment_terms], conditions: q.plan.conditions },
    stay: q.stay, left: q.left, nightly: q.nightly, per_night: q.perNightAvg, subtotal: q.subtotal, discount: q.discount, total: q.total, voucher: q.voucher,
    cancellation: q.cancellation, available: q.left >= q.stay.rooms,
  };
});
POST('/api/bookings', (ctx) => {
  const r = createBooking(ctx, ctx.body);
  if (!ctx.user) grantGuest(ctx, get('SELECT id FROM bookings WHERE code = ?', r.code).id);
  return r;
});
GET('/api/bookings/:code', (ctx) => bookingView(loadBooking(ctx, ctx.params.code)));
POST('/api/bookings/:code/pay', (ctx) => {
  const b = loadBooking(ctx, ctx.params.code);
  const result = oneOf(ctx.body.result, ['success', 'fail'], 'Kết quả');
  return sandboxPay(ctx, b, result);
});
POST('/api/bookings/:code/cancel', (ctx) => {
  const b = loadBooking(ctx, ctx.params.code);
  if (!ctx.body.confirm) throw bad('Vui lòng xác nhận hủy booking');
  return cancelBooking(ctx, b, { reason: str(ctx.body.reason, { max: 300 }) || 'Khách hàng yêu cầu hủy', by: 'customer' });
});

// Tra cứu booking bằng mã + email + mã xác minh
POST('/api/lookup/request', (ctx) => {
  const code = String(ctx.body.code || '').trim().toUpperCase(), email = String(ctx.body.email || '').trim().toLowerCase();
  if (!code || !isEmail(email)) throw bad('Vui lòng nhập mã đặt phòng và email hợp lệ');
  const b = get('SELECT id FROM bookings WHERE code = ? AND contact_email = ?', code, email);
  const generic = { sent: true, message: 'Nếu thông tin chính xác, mã xác minh 6 số đã được gửi tới email đặt phòng.' };
  if (!b) return generic;
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  run('INSERT OR REPLACE INTO lookup_otps (booking_id, otp, expires_at, attempts) VALUES (?,?,?,0)', b.id, otp, Date.now() + 10 * 60_000);
  const emailOn = J(get("SELECT value FROM settings WHERE key = 'email_integration'")?.value, false);
  // Chưa tích hợp email: chế độ demo hiển thị mã trực tiếp (ghi rõ trên giao diện)
  return emailOn ? generic : { ...generic, demo_otp: otp, demo_note: 'Chế độ demo: hệ thống chưa tích hợp gửi email nên mã được hiển thị trực tiếp.' };
});
POST('/api/lookup/verify', (ctx) => {
  const code = String(ctx.body.code || '').trim().toUpperCase(), email = String(ctx.body.email || '').trim().toLowerCase();
  const b = get('SELECT * FROM bookings WHERE code = ? AND contact_email = ?', code, email);
  const o = b && get('SELECT * FROM lookup_otps WHERE booking_id = ?', b.id);
  if (!o || o.expires_at < Date.now() || o.attempts >= 5) throw bad('Mã xác minh không hợp lệ hoặc đã hết hạn');
  if (o.otp !== String(ctx.body.otp || '').trim()) { run('UPDATE lookup_otps SET attempts = attempts + 1 WHERE booking_id = ?', b.id); throw bad('Mã xác minh không đúng'); }
  run('DELETE FROM lookup_otps WHERE booking_id = ?', b.id);
  grantGuest(ctx, b.id);
  audit(ctx, 'booking.lookup', 'booking', b.code);
  return { code: b.code };
});

// ---------- Tài khoản khách hàng ----------
const C = { auth: 'customer' };
GET('/api/me/profile', (ctx) => ({ ...get('SELECT id, email, full_name, phone, created_at FROM users WHERE id = ?', ctx.user.id), ...get('SELECT dob, nationality, address, marketing_opt_in, notify_email FROM customers WHERE user_id = ?', ctx.user.id) }), C);
PUT('/api/me/profile', (ctx) => {
  const b = ctx.body;
  const full_name = str(b.full_name, { name: 'Họ tên', required: true, min: 2, max: 100 });
  const phone = b.phone ? String(b.phone).replace(/[\s.-]/g, '') : null;
  if (phone && !isPhone(phone)) throw bad('Số điện thoại không hợp lệ');
  if (b.dob && !isDate(b.dob)) throw bad('Ngày sinh không hợp lệ');
  run('UPDATE users SET full_name = ?, phone = ? WHERE id = ?', full_name, phone, ctx.user.id);
  run('UPDATE customers SET dob = ?, nationality = ?, address = ?, marketing_opt_in = ?, notify_email = ? WHERE user_id = ?',
    b.dob || null, str(b.nationality, { max: 60 }), str(b.address, { max: 200 }), b.marketing_opt_in ? 1 : 0, b.notify_email ? 1 : 0, ctx.user.id);
  audit(ctx, 'account.update_profile', 'user', ctx.user.id);
}, C);
PUT('/api/me/password', (ctx) => {
  const u = get('SELECT password_hash FROM users WHERE id = ?', ctx.user.id);
  if (!verifyPassword(String(ctx.body.current || ''), u.password_hash)) throw bad('Mật khẩu hiện tại không đúng');
  validatePassword(ctx.body.next);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(ctx.body.next), ctx.user.id);
  run('DELETE FROM sessions WHERE user_id = ? AND token != ?', ctx.user.id, ctx.cookies.vivia_sid);
  audit(ctx, 'account.change_password', 'user', ctx.user.id);
}, C);
GET('/api/me/bookings', (ctx) => {
  const rows = all('SELECT * FROM bookings WHERE user_id = ? ORDER BY checkin DESC', ctx.user.id).map(bookingView);
  const t = todayVN();
  return {
    upcoming: rows.filter((b) => ['pending', 'confirmed', 'checked_in'].includes(b.status) && b.checkout >= t),
    past: rows.filter((b) => ['completed', 'no_show'].includes(b.status) || (['confirmed', 'checked_in'].includes(b.status) && b.checkout < t)),
    cancelled: rows.filter((b) => b.status === 'cancelled'),
  };
}, C);
GET('/api/me/favorites', (ctx) => all('SELECT h.* FROM favorites f JOIN hotels h ON h.id = f.hotel_id WHERE f.user_id = ? ORDER BY f.created_at DESC', ctx.user.id).map((h) => hotelCard(h, null, new Set())), C);
POST('/api/me/favorites', (ctx) => {
  const h = get("SELECT id FROM hotels WHERE id = ? AND partner_status = 'active'", Number(ctx.body.hotel_id)); if (!h) throw notFound();
  run('INSERT OR IGNORE INTO favorites (user_id, hotel_id) VALUES (?,?)', ctx.user.id, h.id); return { favorite: true };
}, C);
DELETE('/api/me/favorites/:id', (ctx) => { run('DELETE FROM favorites WHERE user_id = ? AND hotel_id = ?', ctx.user.id, Number(ctx.params.id)); return { favorite: false }; }, C);
GET('/api/me/vouchers', (ctx) => {
  const t = todayVN();
  const first = get("SELECT COUNT(*) n FROM bookings WHERE user_id = ? AND status != 'cancelled'", ctx.user.id).n === 0;
  return all('SELECT v.*, h.name hotel_name FROM vouchers v LEFT JOIN hotels h ON h.id = v.hotel_id WHERE v.active = 1 AND v.valid_to >= ? ORDER BY v.valid_to', t)
    .filter((v) => !v.new_customer_only || first).map((v) => ({ ...v, exhausted: v.usage_limit != null && v.used_count >= v.usage_limit }));
}, C);
GET('/api/me/reviews', (ctx) => {
  const written = all('SELECT r.*, h.name hotel_name, h.slug hotel_slug FROM reviews r JOIN hotels h ON h.id = r.hotel_id WHERE r.user_id = ? ORDER BY r.created_at DESC', ctx.user.id);
  const pending = all("SELECT b.code, b.checkin, b.checkout, h.name hotel_name FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE b.user_id = ? AND b.status = 'completed' AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id)", ctx.user.id);
  return { written, pending };
}, C);
POST('/api/reviews', (ctx) => {
  const b = get('SELECT * FROM bookings WHERE code = ? AND user_id = ?', String(ctx.body.booking_code || '').toUpperCase(), ctx.user.id);
  if (!b) throw notFound('Không tìm thấy booking');
  if (b.status !== 'completed') throw bad('Chỉ có thể đánh giá sau khi hoàn tất kỳ lưu trú');
  if (get('SELECT 1 FROM reviews WHERE booking_id = ?', b.id)) throw conflict('Bạn đã đánh giá kỳ lưu trú này');
  const rating = Number(ctx.body.rating);
  if (!(rating >= 1 && rating <= 10)) throw bad('Điểm đánh giá phải từ 1 đến 10');
  const content = str(ctx.body.content, { name: 'Nội dung đánh giá', required: true, min: 10, max: 2000 });
  run("INSERT INTO reviews (hotel_id, booking_id, user_id, author_name, rating, title, content, status, created_at) VALUES (?,?,?,?,?,?,?, 'pending', ?)",
    b.hotel_id, b.id, ctx.user.id, ctx.user.full_name, Math.round(rating * 10) / 10, str(ctx.body.title, { max: 120 }), content, nowVN());
  audit(ctx, 'review.create', 'booking', b.code);
  return { status: 'pending', message: 'Cảm ơn bạn! Đánh giá sẽ hiển thị sau khi được kiểm duyệt.' };
}, C);
GET('/api/me/notifications', (ctx) => {
  if (ctx.user?.role === 'customer') return all("SELECT * FROM notifications WHERE audience = 'customer' AND user_id = ? ORDER BY id DESC LIMIT 50", ctx.user.id);
  if (ctx.guestBookingIds.length) return all(`SELECT * FROM notifications WHERE audience = 'customer' AND booking_id IN (${ctx.guestBookingIds.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 50`, ...ctx.guestBookingIds);
  return [];
});
POST('/api/me/notifications/read', (ctx) => {
  if (ctx.user?.role === 'customer') run("UPDATE notifications SET read = 1 WHERE user_id = ? AND audience = 'customer'" + (ctx.body.id ? ' AND id = ?' : ''), ctx.user.id, ...(ctx.body.id ? [Number(ctx.body.id)] : []));
  else if (ctx.guestBookingIds.length) run(`UPDATE notifications SET read = 1 WHERE audience = 'customer' AND user_id IS NULL AND booking_id IN (${ctx.guestBookingIds.map(() => '?').join(',')})`, ...ctx.guestBookingIds);
});

// ---------- My Stay ----------
function myStayBookings(ctx) {
  const ids = new Set(ctx.guestBookingIds);
  const rows = ctx.user?.role === 'customer' ? all('SELECT * FROM bookings WHERE user_id = ?', ctx.user.id) : [];
  for (const id of ids) if (!rows.some((r) => r.id === id)) { const b = get('SELECT * FROM bookings WHERE id = ?', id); if (b) rows.push(b); }
  return rows;
}
GET('/api/mystay', (ctx) => {
  if (!ctx.user && !ctx.guestBookingIds.length) return { authenticated: false, stays: [] };
  if (ctx.user && ctx.user.role !== 'customer') return { authenticated: true, staff: true, stays: [] };
  const t = todayVN();
  const stays = myStayBookings(ctx).filter((b) => ['pending', 'confirmed', 'checked_in'].includes(b.status) && b.checkout >= t)
    .sort((a, b) => (a.status === 'checked_in' ? -1 : 0) - (b.status === 'checked_in' ? -1 : 0) || a.checkin.localeCompare(b.checkin)).map(bookingView);
  return { authenticated: true, stays };
});
function loadStay(ctx) {
  const b = loadBooking(ctx, ctx.params.code);
  return b;
}
GET('/api/mystay/:code', (ctx) => {
  const b = loadStay(ctx);
  const view = bookingView(b);
  const h = get('SELECT policies, amenities, description FROM hotels WHERE id = ?', b.hotel_id);
  const services = all('SELECT id, category, name, description, image, price, unit, service_hours, conditions, requires_time, cancellable_until FROM services WHERE hotel_id = ? AND active = 1 ORDER BY category, id', b.hotel_id);
  const counts = get("SELECT SUM(status IN ('new','received','confirming','confirmed','in_progress')) open, COUNT(*) total FROM service_requests WHERE booking_id = ?", b.id);
  return { booking: view, hotel_extra: { policies: J(h.policies, {}), amenities: J(h.amenities, {}), description: h.description }, services, requests: { open: counts.open || 0, total: counts.total }, today: todayVN(), now: nowVN() };
});
GET('/api/mystay/:code/requests', (ctx) => {
  const b = loadStay(ctx);
  const rows = all(`SELECT r.*, s.name service_name, s.unit, s.cancellable_until, hs.department assigned_department, u.full_name assigned_name
    FROM service_requests r JOIN services s ON s.id = r.service_id LEFT JOIN hotel_staff hs ON hs.id = r.assigned_staff_id LEFT JOIN users u ON u.id = hs.user_id
    WHERE r.booking_id = ? ORDER BY r.id DESC`, b.id);
  const hotel = get('SELECT name FROM hotels WHERE id = ?', b.hotel_id).name;
  return rows.map((r) => ({
    ...r, status_label: SR_STATUS[r.status], category_label: CATEGORY_LABEL[r.category], hotel_name: hotel,
    department_label: DEPT_LABEL[{ fnb: 'restaurant', laundry: 'laundry', room: 'housekeeping', spa: 'spa', transport: 'transport' }[r.category]],
    assigned_name: r.assigned_name ? r.assigned_name.split(' ').slice(-1)[0] : null, // chỉ hiển thị tên gọi nhân viên
    history: all('SELECT from_status, to_status, note_to_guest, created_at FROM service_request_history WHERE request_id = ? ORDER BY id', r.id).map((x) => ({ ...x, to_label: SR_STATUS[x.to_status] })),
  }));
});
POST('/api/mystay/:code/requests', (ctx) => createServiceRequest(ctx, loadStay(ctx), ctx.body));
POST('/api/mystay/:code/requests/:rcode/cancel', (ctx) => {
  const b = loadStay(ctx);
  const r = get('SELECT * FROM service_requests WHERE code = ? AND booking_id = ?', ctx.params.rcode, b.id);
  if (!r) throw notFound('Không tìm thấy yêu cầu');
  guestCancelRequest(ctx, r);
});
POST('/api/mystay/:code/requests/:rcode/rate', (ctx) => {
  const b = loadStay(ctx);
  const r = get("SELECT * FROM service_requests WHERE code = ? AND booking_id = ? AND status = 'completed'", ctx.params.rcode, b.id);
  if (!r) throw notFound('Chỉ có thể đánh giá yêu cầu đã hoàn tất');
  run('UPDATE service_requests SET rating = ? WHERE id = ?', int(ctx.body.rating, { min: 1, max: 5, name: 'Điểm', required: true }), r.id);
});
GET('/api/mystay/:code/notifications', (ctx) => {
  const b = loadStay(ctx);
  return all("SELECT * FROM notifications WHERE audience = 'customer' AND booking_id = ? ORDER BY id DESC LIMIT 50", b.id);
});

// ---------- Hỗ trợ ----------
const TICKET_CATS = ['booking', 'payment', 'cancellation', 'mystay', 'service_complaint', 'partner', 'account', 'other'];
POST('/api/support/tickets', (ctx) => {
  const b = ctx.body;
  const name = ctx.user?.full_name || str(b.name, { name: 'Họ tên', required: true, min: 2, max: 100 });
  const email = ctx.user?.email || String(b.email || '').trim().toLowerCase();
  if (!isEmail(email)) throw bad('Email không hợp lệ');
  const category = oneOf(b.category, TICKET_CATS, 'Chủ đề');
  const subject = str(b.subject, { name: 'Tiêu đề', required: true, min: 5, max: 150 });
  const message = str(b.message, { name: 'Nội dung', required: true, min: 10, max: 3000 });
  let hotelId = null;
  const bookingCode = b.booking_code ? String(b.booking_code).trim().toUpperCase() : null;
  if (bookingCode) { const bk = get('SELECT id, hotel_id, user_id, contact_email FROM bookings WHERE code = ?', bookingCode); if (bk && (bk.contact_email === email || (ctx.user && bk.user_id === ctx.user.id))) hotelId = bk.hotel_id; }
  const recent = get("SELECT COUNT(*) n FROM support_tickets WHERE email = ? AND created_at > datetime(?, '-10 minutes')", email, nowVN()).n;
  if (recent >= 3) throw new HttpError(429, 'Bạn đã gửi nhiều yêu cầu trong thời gian ngắn. Vui lòng chờ ít phút.');
  const code = 'HT' + randCode(6); const now = nowVN();
  const r = run('INSERT INTO support_tickets (code, user_id, name, email, category, subject, booking_code, hotel_id, priority, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    code, ctx.user?.id ?? null, name, email, category, subject, bookingCode, hotelId, category === 'service_complaint' ? 'high' : 'normal', now, now);
  run('INSERT INTO ticket_messages (ticket_id, author_user_id, author_name, is_staff, message, created_at) VALUES (?,?,?,0,?,?)', Number(r.lastInsertRowid), ctx.user?.id ?? null, name, message, now);
  audit(ctx, 'support.create', 'ticket', code);
  return { code };
});
POST('/api/partners/apply', (ctx) => {
  const b = ctx.body;
  const hotel = str(b.hotel_name, { name: 'Tên cơ sở lưu trú', required: true, min: 3, max: 150 });
  const name = str(b.name, { name: 'Người liên hệ', required: true, min: 2, max: 100 });
  const email = String(b.email || '').trim().toLowerCase(); if (!isEmail(email)) throw bad('Email không hợp lệ');
  const phone = String(b.phone || '').replace(/[\s.-]/g, ''); if (!isPhone(phone)) throw bad('Số điện thoại không hợp lệ');
  const city = str(b.city, { name: 'Thành phố', required: true, max: 60 });
  const rooms = int(b.rooms, { name: 'Số phòng', min: 1, max: 5000, required: true });
  const code = 'HT' + randCode(6); const now = nowVN();
  const r = run("INSERT INTO support_tickets (code, name, email, category, subject, priority, created_at, updated_at) VALUES (?,?,?, 'partner', ?, 'normal', ?, ?)", code, name, email, `Đăng ký đối tác: ${hotel}`, now, now);
  run('INSERT INTO ticket_messages (ticket_id, author_name, is_staff, message, created_at) VALUES (?,?,0,?,?)', Number(r.lastInsertRowid), name,
    `Cơ sở: ${hotel}\nThành phố: ${city}\nSố phòng: ${rooms}\nLoại hình: ${str(b.type, { max: 40 }) || '—'}\nĐiện thoại: ${phone}\nGhi chú: ${str(b.note, { max: 1000 }) || '—'}`, now);
  return { code };
});
GET('/api/me/tickets', (ctx) => all('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY id DESC', ctx.user.id), C);
GET('/api/support/tickets/:code', (ctx) => {
  const t = get('SELECT * FROM support_tickets WHERE code = ?', ctx.params.code);
  if (!t || !ctx.user || t.user_id !== ctx.user.id) throw notFound('Không tìm thấy yêu cầu hỗ trợ');
  return { ...t, messages: all('SELECT author_name, is_staff, message, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id', t.id) };
});
POST('/api/support/tickets/:code/messages', (ctx) => {
  const t = get('SELECT * FROM support_tickets WHERE code = ?', ctx.params.code);
  if (!t || !ctx.user || t.user_id !== ctx.user.id) throw notFound('Không tìm thấy yêu cầu hỗ trợ');
  if (t.status === 'closed') throw bad('Yêu cầu đã đóng');
  run('INSERT INTO ticket_messages (ticket_id, author_user_id, author_name, is_staff, message, created_at) VALUES (?,?,?,0,?,?)', t.id, ctx.user.id, ctx.user.full_name, str(ctx.body.message, { name: 'Nội dung', required: true, max: 3000 }), nowVN());
  run("UPDATE support_tickets SET status = CASE WHEN status = 'resolved' THEN 'open' ELSE status END, updated_at = ? WHERE id = ?", nowVN(), t.id);
});
