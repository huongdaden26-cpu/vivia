// Kiểm thử luồng nghiệp vụ chính của VIVIA (chạy: npm test)
// Mỗi lần chạy dùng CSDL trong bộ nhớ, seed dữ liệu demo, gọi API qua HTTP thật.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { boot, handle } from '../server/index.js';
import { get, all, run } from '../server/db.js';
import { todayVN, addDays } from '../server/lib.js';

let server, base;
before(async () => {
  boot({ dbFile: ':memory:' });
  server = http.createServer(handle);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/** Trình khách HTTP có lưu cookie riêng (mô phỏng một trình duyệt) */
function client() {
  const jar = new Map();
  const call = async (method, path, body, { raw = false } = {}) => {
    const headers = {};
    if (jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    if (method !== 'GET') headers['content-type'] = raw ? 'text/plain' : 'application/json';
    const res = await fetch(base + '/api' + path, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  return {
    get: (p) => call('GET', p), post: (p, b, o) => call('POST', p, b, o), put: (p, b) => call('PUT', p, b),
    login: async (email) => { const r = await call('POST', '/auth/login', { email, password: 'Demo@123' }); assert.equal(r.status, 200, `đăng nhập ${email}: ${r.data.error}`); return r; },
  };
}
const T = () => todayVN();
const contact = { name: 'Khách Kiểm Thử', email: 'kiemthu@example.com', phone: '0909000111' };
/** Tìm gói giá theo điều kiện của một khách sạn đang hoạt động */
function findPlan(where = '1=1') {
  return get(`SELECT rp.id plan_id, rt.id room_type_id, rt.hotel_id, rp.payment_terms, rp.cancellation_type FROM rate_plans rp JOIN room_types rt ON rt.id = rp.room_type_id
    JOIN hotels h ON h.id = rt.hotel_id WHERE h.partner_status = 'active' AND rt.status = 'active' AND rp.status = 'active' AND ${where} ORDER BY rp.id LIMIT 1`);
}
const bookBody = (p, ci, co, extra = {}) => ({ room_type_id: p.room_type_id, rate_plan_id: p.plan_id, checkin: ci, checkout: co, adults: 2, children: 0, rooms: 1, contact, guests: [], agree: true,
  payment_method: p.payment_terms === 'pay_at_hotel' ? 'pay_at_hotel' : 'card_sandbox', ...extra });

test('1. Tìm kiếm & lọc khách sạn theo điểm đến, sắp xếp giá', async () => {
  const c = client();
  const r = await c.get(`/hotels?city=da-nang&checkin=${addDays(T(), 30)}&checkout=${addDays(T(), 32)}&adults=2&sort=price_asc`);
  assert.equal(r.status, 200);
  const list = r.data.hotels || r.data;
  assert.ok(list.length > 0);
  assert.ok(list.every((h) => h.city === 'da-nang'));
  const prices = list.filter((h) => h.available).map((h) => h.from_price);
  assert.ok(prices.length > 1 && prices.every((x) => typeof x === 'number' && x > 0));
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b), 'giá phải tăng dần');
  // Khách sạn chờ duyệt không xuất hiện công khai
  const pending = get("SELECT slug FROM hotels WHERE partner_status = 'pending'");
  assert.equal((await c.get('/hotels/' + pending.slug)).status, 404);
});

test('2. Đặt phòng không cần đăng nhập, thanh toán sandbox, chỉ người đặt xem được booking', async () => {
  const guest = client(), stranger = client();
  const p = findPlan("rp.payment_terms IN ('prepay','both')");
  const ci = addDays(T(), 70), co = addDays(T(), 72);
  const q = await guest.post('/bookings/quote', bookBody(p, ci, co));
  assert.equal(q.status, 200); assert.equal(q.data.stay.nights, 2); assert.ok(q.data.total > 0);
  const b = await guest.post('/bookings', bookBody(p, ci, co));
  assert.equal(b.status, 200, b.data.error);
  const code = b.data.code;
  let v = await guest.get('/bookings/' + code);
  assert.equal(v.data.status, 'pending'); assert.equal(v.data.payment.status, 'pending');
  const pay = await guest.post(`/bookings/${code}/pay`, { result: 'success' });
  assert.equal(pay.status, 200);
  v = await guest.get('/bookings/' + code);
  assert.equal(v.data.payment.status, 'paid');
  assert.ok(v.data.payment.is_sandbox, 'giao dịch phải được đánh dấu sandbox');
  assert.ok([403, 404].includes((await stranger.get('/bookings/' + code)).status), 'người lạ không được xem booking');
});

test('3. Chống bán vượt: hai yêu cầu đồng thời cho phòng cuối cùng chỉ một thành công', async () => {
  const p = findPlan("rp.payment_terms IN ('pay_at_hotel','both')");
  const ci = addDays(T(), 90), co = addDays(T(), 91);
  run('UPDATE room_availability SET allotment = booked + 1, closed = 0 WHERE room_type_id = ? AND date = ?', p.room_type_id, ci);
  const body = { ...bookBody(p, ci, co), payment_method: 'pay_at_hotel' };
  const rs = await Promise.all([client().post('/bookings', body), client().post('/bookings', body), client().post('/bookings', body)]);
  assert.equal(rs.filter((r) => r.status === 200).length, 1, 'chỉ một booking được tạo');
  assert.ok(rs.filter((r) => r.status !== 200).every((r) => r.status === 409));
  const a = get('SELECT allotment, booked FROM room_availability WHERE room_type_id = ? AND date = ?', p.room_type_id, ci);
  assert.equal(a.booked, a.allotment, 'không vượt quá số phòng mở bán');
});

test('4. Hủy phòng theo chính sách đã lưu: miễn phí → hoàn toàn bộ; không hoàn tiền → mất 100%', async () => {
  const c = client();
  const free = findPlan("rp.cancellation_type = 'free' AND rp.payment_terms IN ('prepay','both')");
  const b1 = await c.post('/bookings', bookBody(free, addDays(T(), 100), addDays(T(), 102)));
  assert.equal(b1.status, 200, b1.data.error);
  await c.post(`/bookings/${b1.data.code}/pay`, { result: 'success' });
  const total1 = (await c.get('/bookings/' + b1.data.code)).data.total;
  const x1 = await c.post(`/bookings/${b1.data.code}/cancel`, { confirm: true, reason: 'Đổi lịch' });
  assert.equal(x1.status, 200, x1.data.error);
  const bk1 = get('SELECT * FROM bookings WHERE code = ?', b1.data.code);
  assert.equal(bk1.status, 'cancelled'); assert.equal(bk1.cancellation_fee, 0);
  assert.equal(get('SELECT amount FROM refunds WHERE booking_id = ?', bk1.id).amount, total1);

  const nr = findPlan("rp.cancellation_type = 'non_refundable'");
  const b2 = await c.post('/bookings', bookBody(nr, addDays(T(), 110), addDays(T(), 111)));
  assert.equal(b2.status, 200, b2.data.error);
  await c.post(`/bookings/${b2.data.code}/pay`, { result: 'success' });
  await c.post(`/bookings/${b2.data.code}/cancel`, { confirm: true });
  const bk2 = get('SELECT * FROM bookings WHERE code = ?', b2.data.code);
  assert.equal(bk2.cancellation_fee, bk2.total);
  assert.equal(get('SELECT COUNT(*) n FROM refunds WHERE booking_id = ?', bk2.id).n, 0);
  // Giải phóng phòng khi hủy
  assert.equal(get('SELECT COUNT(*) n FROM room_availability WHERE room_type_id = ? AND date = ? AND booked < 0', nr.room_type_id, addDays(T(), 110)).n, 0);
});

test('5. Tra cứu booking bằng mã + email + mã xác minh', async () => {
  const c = client();
  const r = await c.post('/lookup/request', { code: 'VVDEMO002', email: 'khach@vivia.demo' });
  assert.equal(r.status, 200); assert.match(r.data.demo_otp, /^\d{6}$/);
  assert.equal((await c.post('/lookup/verify', { code: 'VVDEMO002', email: 'khach@vivia.demo', otp: '000000' })).status, 400);
  assert.equal((await c.get('/bookings/VVDEMO002')).status === 200, false);
  assert.equal((await c.post('/lookup/verify', { code: 'VVDEMO002', email: 'khach@vivia.demo', otp: r.data.demo_otp })).status, 200);
  assert.equal((await c.get('/bookings/VVDEMO002')).status, 200);
  // Email sai không lộ thông tin tồn tại booking
  const w = await client().post('/lookup/request', { code: 'VVDEMO002', email: 'sai@example.com' });
  assert.equal(w.status, 200); assert.equal(w.data.demo_otp, undefined);
});

test('6. My Stay: chỉ chủ booking truy cập; dịch vụ gắn phòng chưa mở trước ngày nhận phòng', async () => {
  const an = client(), ha = client();
  await an.login('khach@vivia.demo'); await ha.login('khach2@vivia.demo');
  const s = await an.get('/mystay/VVDEMO001');
  assert.equal(s.status, 200);
  assert.ok(s.data.services.length > 0);
  assert.ok([403, 404].includes((await ha.get('/mystay/VVDEMO001')).status));
  const b2 = get("SELECT * FROM bookings WHERE code = 'VVDEMO002'");
  const fnb = get("SELECT id FROM services WHERE hotel_id = ? AND category = 'fnb' AND active = 1", b2.hotel_id);
  const r = await an.post('/mystay/VVDEMO002/requests', { service_id: fnb.id, quantity: 1, preferred_time: `${b2.checkin}T19:00` });
  assert.equal(r.status, 400);
});

test('7. Gửi yêu cầu dịch vụ, chống gửi trùng, khách sạn xử lý, khách thấy trạng thái mới', async () => {
  const an = client(), mgr = client(), rest = client(), hk = client();
  await an.login('khach@vivia.demo'); await mgr.login('quanly.lotus@vivia.demo'); await rest.login('nhahang.lotus@vivia.demo'); await hk.login('buongphong.lotus@vivia.demo');
  const b = get("SELECT * FROM bookings WHERE code = 'VVDEMO001'");
  const svc = get("SELECT id FROM services WHERE hotel_id = ? AND category = 'room' AND active = 1 AND requires_time = 0 ORDER BY id LIMIT 1", b.hotel_id)
    || get("SELECT id FROM services WHERE hotel_id = ? AND category = 'room' AND active = 1 ORDER BY id LIMIT 1", b.hotel_id);
  const body = { service_id: svc.id, quantity: 1, details: 'Thêm 2 khăn tắm (kiểm thử)', preferred_time: `${addDays(T(), 1) <= b.checkout ? addDays(T(), 1) : b.checkout}T09:00`, idempotency_key: 'test-key-1' };
  const r1 = await an.post('/mystay/VVDEMO001/requests', body);
  assert.equal(r1.status, 200, r1.data.error);
  const r2 = await an.post('/mystay/VVDEMO001/requests', body);
  assert.equal(r2.data.code, r1.data.code, 'cùng idempotency key trả về cùng yêu cầu');
  const r3 = await an.post('/mystay/VVDEMO001/requests', { ...body, idempotency_key: 'test-key-2' });
  assert.equal(r3.status, 409, 'gửi lại yêu cầu giống hệt trong 2 phút bị chặn');
  assert.equal(get('SELECT COUNT(*) n FROM service_requests WHERE booking_id = ? AND details = ?', b.id, body.details).n, 1);

  const req = get('SELECT id FROM service_requests WHERE code = ?', r1.data.code);
  assert.ok([403, 404].includes((await rest.get('/hotel/requests/' + req.id)).status), 'nhà hàng không thấy yêu cầu dọn phòng');
  assert.ok((await hk.get('/hotel/requests')).data.some((x) => x.id === req.id), 'buồng phòng nhận được yêu cầu');
  const u = await hk.post('/hotel/requests/' + req.id, { status: 'received', note_to_guest: 'Nhân viên sẽ lên trong 10 phút' });
  assert.equal(u.status, 200, u.data.error);
  const bad = await hk.post('/hotel/requests/' + req.id, { status: 'new' });
  assert.equal(bad.status, 400, 'không được chuyển trạng thái lùi');
  const mine = await an.get('/mystay/VVDEMO001/requests');
  const it = (mine.data.requests || mine.data).find((x) => x.code === r1.data.code);
  assert.equal(it.status, 'received');
  assert.ok(get("SELECT 1 FROM notifications WHERE user_id = ? AND title LIKE ?", b.user_id, `%${r1.data.code}%`), 'khách nhận thông báo');
});

test('8. Khách sạn chỉ xem dữ liệu của chính mình', async () => {
  const mgr = client(); await mgr.login('quanly.lotus@vivia.demo');
  const other = get("SELECT b.id FROM bookings b JOIN hotels h ON h.id = b.hotel_id WHERE h.slug != 'lotus-heritage-ha-noi' LIMIT 1");
  assert.equal((await mgr.get('/hotel/bookings/' + other.id)).status, 404);
  const list = (await mgr.get('/hotel/bookings')).data;
  const lotusId = get("SELECT id FROM hotels WHERE slug = 'lotus-heritage-ha-noi'").id;
  assert.ok(list.length > 0 && list.every((b) => get('SELECT hotel_id FROM bookings WHERE id = ?', b.id).hotel_id === lotusId));
  assert.equal((await mgr.get('/admin/overview')).status, 403);
});

test('9. Hoa hồng chỉ ghi nhận khi booking hoàn tất', async () => {
  const mgr = client(); await mgr.login('quanly.lotus@vivia.demo');
  const b = get("SELECT * FROM bookings WHERE code = 'VVDEMO007'");
  assert.equal(get('SELECT COUNT(*) n FROM commissions WHERE booking_id = ?', b.id).n, 0);
  const r = await mgr.post(`/hotel/bookings/${b.id}/status`, { status: 'completed' });
  assert.equal(r.status, 200, r.data.error);
  const c = get('SELECT * FROM commissions WHERE booking_id = ?', b.id);
  assert.ok(c); assert.equal(c.rate, get('SELECT commission_rate FROM hotels WHERE id = ?', b.hotel_id).commission_rate);
  assert.ok(c.rate >= 18 && c.rate <= 20);
  assert.equal(get("SELECT COUNT(*) n FROM commissions c JOIN bookings b ON b.id = c.booking_id WHERE b.status = 'cancelled' AND c.status = 'confirmed'").n, 0, 'booking hủy không có hoa hồng');
});

test('10. Phân quyền Admin theo vai trò và khung hoa hồng 18–20%', async () => {
  const sup = client(), ops = client(), mkt = client(), cus = client();
  await sup.login('admin@vivia.demo'); await ops.login('vanhanh@vivia.demo'); await mkt.login('marketing@vivia.demo'); await cus.login('khach@vivia.demo');
  assert.equal((await mkt.get('/admin/transactions')).status, 403);
  assert.equal((await ops.get('/admin/users')).status, 403);
  assert.equal((await cus.get('/admin/overview')).status, 403);
  assert.equal((await client().get('/admin/overview')).status, 401);
  assert.equal((await ops.put('/admin/hotels/1', { commission_rate: 19 })).status, 400, 'chỉ quản trị cấp cao đổi hoa hồng');
  assert.equal((await sup.put('/admin/hotels/1', { commission_rate: 21 })).status, 400, 'ngoài khung 18–20%');
  assert.equal((await sup.put('/admin/hotels/1', { commission_rate: 19.5 })).status, 200);
  assert.ok(get("SELECT 1 FROM audit_logs WHERE action = 'hotel.update' AND entity_id = '1'"), 'thao tác được ghi nhật ký');
  // Không kích hoạt đối tác chưa xác minh
  const pend = get("SELECT id FROM hotels WHERE partner_status = 'pending'");
  run("UPDATE hotels SET verification_status = 'submitted' WHERE id = ?", pend.id);
  assert.equal((await sup.put('/admin/hotels/' + pend.id, { partner_status: 'active' })).status, 400);
});

test('11. Ưu đãi, đánh giá và bảo mật cơ bản', async () => {
  const an = client(); await an.login('khach@vivia.demo');
  const p = findPlan("rp.payment_terms IN ('prepay','both')");
  const ci = addDays(T(), 120), co = addDays(T(), 122);
  assert.ok((await an.post('/bookings/quote', bookBody(p, ci, co, { voucher: 'VIVIANEW' }))).status >= 400, 'VIVIANEW chỉ cho khách mới');
  assert.ok((await an.post('/bookings/quote', bookBody(p, ci, co, { voucher: 'THU2026' }))).status >= 400, 'voucher hết hạn');
  // Đánh giá: chỉ booking hoàn tất, một lần
  assert.equal((await an.post('/reviews', { booking_code: 'VVDEMO002', rating: 9, content: 'Khách sạn rất tốt và sạch sẽ' })).status, 400);
  const ok = await an.post('/reviews', { booking_code: 'VVDEMO004', rating: 9, content: 'Khách sạn rất tốt và sạch sẽ' });
  assert.equal(ok.status, 200, ok.data.error); assert.equal(ok.data.status, 'pending');
  assert.equal((await an.post('/reviews', { booking_code: 'VVDEMO004', rating: 8, content: 'Gửi lần hai không được phép' })).status, 409);
  // Yêu cầu ghi không phải JSON bị từ chối (giảm rủi ro CSRF)
  assert.equal((await an.post('/me/profile', {}, { raw: true })).status, 415);
  // Giới hạn đăng nhập sai
  const x = client(); let last;
  for (let i = 0; i < 7; i++) last = await x.post('/auth/login', { email: 'khach2@vivia.demo', password: 'sai-mat-khau' });
  assert.equal(last.status, 429);
  // Không lưu dữ liệu thẻ
  const cols = all("SELECT name FROM pragma_table_info('payments')").map((c) => c.name);
  assert.ok(!cols.some((c) => /card_number|cvv|pan/i.test(c)));
});
