// VIVIA – Lớp dữ liệu dùng chung cho cả 4 khu vực (Website, My Stay, Hotel Dashboard, Admin)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const SCHEMA = `
PRAGMA foreign_keys = ON;

-- 1. Users – Tài khoản (khách hàng, nhân viên khách sạn, quản trị VIVIA)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('customer','hotel_staff','admin')),
  admin_role TEXT,                                   -- super_admin | ops | finance | marketing
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0
);

-- 2. Customers – Hồ sơ khách hàng
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  dob TEXT, nationality TEXT DEFAULT 'Việt Nam', address TEXT,
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  notify_email INTEGER NOT NULL DEFAULT 1
);

-- 3. Hotels – Khách sạn đối tác
CREATE TABLE IF NOT EXISTS hotels (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,                 -- slug điểm đến
  district TEXT, address TEXT NOT NULL,
  lat REAL, lng REAL,
  stars INTEGER, type TEXT NOT NULL DEFAULT 'hotel' CHECK (type IN ('hotel','resort','homestay','apartment','villa')),
  short_description TEXT, description TEXT,
  phone TEXT, email TEXT,
  checkin_time TEXT DEFAULT '14:00', checkout_time TEXT DEFAULT '12:00',
  policies TEXT NOT NULL DEFAULT '{}',          -- JSON: children, pets, smoking, deposit, other
  amenities TEXT NOT NULL DEFAULT '{}',         -- JSON: {nhóm: [tiện nghi]}
  highlights TEXT NOT NULL DEFAULT '[]',        -- JSON: tiện nghi nổi bật
  tags TEXT NOT NULL DEFAULT '[]',              -- JSON: luxury, center, family, resort, pool, spa, business
  images TEXT NOT NULL DEFAULT '[]',            -- JSON: [{url, caption}]
  logo TEXT,
  distance_center_km REAL,
  commission_rate REAL NOT NULL DEFAULT 18 CHECK (commission_rate BETWEEN 0 AND 100),
  service_commission_rate REAL NOT NULL DEFAULT 0,
  partner_status TEXT NOT NULL DEFAULT 'pending' CHECK (partner_status IN ('pending','active','suspended','terminated')),
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified','submitted','verified','rejected')),
  rep_name TEXT, rep_phone TEXT, rep_email TEXT, contract_terms TEXT, contract_start TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  instant_confirm INTEGER NOT NULL DEFAULT 1,      -- 1: booking tự xác nhận; 0: khách sạn duyệt thủ công
  notify_settings TEXT NOT NULL DEFAULT '{"new_booking":true,"new_request":true}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_demo INTEGER NOT NULL DEFAULT 0
);

-- 4. Hotel Staff – Nhân viên khách sạn (phân quyền theo bộ phận)
CREATE TABLE IF NOT EXISTS hotel_staff (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  department TEXT NOT NULL CHECK (department IN ('manager','front_desk','housekeeping','restaurant','laundry','spa','transport','accountant')),
  title TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive'))
);

-- 5. Room Types – Loại phòng
CREATE TABLE IF NOT EXISTS room_types (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  name TEXT NOT NULL, description TEXT,
  area REAL, bed_type TEXT, view TEXT,
  max_adults INTEGER NOT NULL DEFAULT 2, max_children INTEGER NOT NULL DEFAULT 1,
  total_rooms INTEGER NOT NULL DEFAULT 1 CHECK (total_rooms >= 0),
  base_price INTEGER NOT NULL CHECK (base_price >= 0),
  images TEXT NOT NULL DEFAULT '[]', amenities TEXT NOT NULL DEFAULT '[]',
  room_numbers TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','maintenance'))
);

-- 7. Rate Plans – Kế hoạch giá (chính sách hủy/thanh toán do khách sạn cấu hình)
CREATE TABLE IF NOT EXISTS rate_plans (
  id INTEGER PRIMARY KEY,
  room_type_id INTEGER NOT NULL REFERENCES room_types(id),
  name TEXT NOT NULL,
  breakfast INTEGER NOT NULL DEFAULT 0,
  cancellation_type TEXT NOT NULL CHECK (cancellation_type IN ('free','partial','non_refundable')),
  free_cancel_days INTEGER NOT NULL DEFAULT 0,     -- hủy miễn phí trước X ngày nhận phòng
  cancel_penalty_pct INTEGER NOT NULL DEFAULT 0,   -- phí hủy (%) sau mốc miễn phí
  payment_terms TEXT NOT NULL DEFAULT 'pay_at_hotel' CHECK (payment_terms IN ('pay_at_hotel','prepay','both')),
  price_modifier_pct INTEGER NOT NULL DEFAULT 0,   -- +/- % so với giá theo ngày
  conditions TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive'))
);

-- 6. Room Availability – Tình trạng & giá theo ngày
CREATE TABLE IF NOT EXISTS room_availability (
  room_type_id INTEGER NOT NULL REFERENCES room_types(id),
  date TEXT NOT NULL,
  allotment INTEGER NOT NULL CHECK (allotment >= 0),   -- số phòng mở bán
  booked INTEGER NOT NULL DEFAULT 0 CHECK (booked >= 0),
  price INTEGER NOT NULL CHECK (price >= 0),
  closed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (room_type_id, date),
  CHECK (booked <= allotment OR closed = 1 OR booked = 0)
);

-- 8. Bookings – Đặt phòng (trạng thái booking tách riêng thanh toán)
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id),           -- null = đặt không cần tài khoản
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  room_type_id INTEGER NOT NULL REFERENCES room_types(id),
  rate_plan_id INTEGER NOT NULL REFERENCES rate_plans(id),
  checkin TEXT NOT NULL, checkout TEXT NOT NULL, nights INTEGER NOT NULL,
  rooms_qty INTEGER NOT NULL DEFAULT 1, adults INTEGER NOT NULL, children INTEGER NOT NULL DEFAULT 0,
  contact_name TEXT NOT NULL, contact_email TEXT NOT NULL COLLATE NOCASE, contact_phone TEXT NOT NULL,
  special_requests TEXT, room_numbers TEXT,
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, voucher_code TEXT, total INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'VND',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','checked_in','completed','cancelled','no_show')),
  policy_snapshot TEXT NOT NULL DEFAULT '{}',
  payment_method TEXT NOT NULL,
  cancel_reason TEXT, cancelled_at TEXT, cancellation_fee INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_demo INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_bookings_hotel ON bookings(hotel_id, checkin);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);

CREATE TABLE IF NOT EXISTS booking_history (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  from_status TEXT, to_status TEXT, note TEXT,
  actor_user_id INTEGER, actor_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Booking Guests – Khách lưu trú
CREATE TABLE IF NOT EXISTS booking_guests (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0
);

-- 10. Payments – Thanh toán (không lưu thông tin thẻ)
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  method TEXT NOT NULL CHECK (method IN ('pay_at_hotel','card_sandbox','bank_transfer_sandbox','ewallet_sandbox')),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('unpaid','pending','paid','failed','refunded','partially_refunded')),
  provider TEXT NOT NULL DEFAULT 'sandbox', provider_ref TEXT,
  is_sandbox INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), paid_at TEXT
);

-- 11. Refunds – Hoàn tiền
CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY,
  payment_id INTEGER REFERENCES payments(id),
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  amount INTEGER NOT NULL, reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')), processed_at TEXT, processed_by INTEGER
);

-- 12. Services – Danh mục dịch vụ theo khách sạn
CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  category TEXT NOT NULL CHECK (category IN ('fnb','laundry','room','spa','transport')),
  name TEXT NOT NULL, description TEXT, image TEXT,
  price INTEGER,                         -- null = cần báo giá
  unit TEXT, service_hours TEXT, conditions TEXT,
  requires_time INTEGER NOT NULL DEFAULT 1,
  cancellable_until TEXT NOT NULL DEFAULT 'received' CHECK (cancellable_until IN ('none','new','received','confirmed')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 13. Service Requests – Yêu cầu dịch vụ (trạng thái độc lập booking/thanh toán)
CREATE TABLE IF NOT EXISTS service_requests (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  user_id INTEGER REFERENCES users(id),
  service_id INTEGER NOT NULL REFERENCES services(id),
  category TEXT NOT NULL,
  room_number TEXT, quantity INTEGER NOT NULL DEFAULT 1,
  details TEXT, preferred_time TEXT,
  estimated_cost INTEGER, confirmed_cost INTEGER,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','received','confirming','confirmed','in_progress','completed','rejected','cancelled')),
  assigned_staff_id INTEGER REFERENCES hotel_staff(id),
  idempotency_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT, rating INTEGER,
  is_demo INTEGER NOT NULL DEFAULT 0,
  UNIQUE (booking_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_sr_hotel ON service_requests(hotel_id, status);

-- 14. Service Request History – Lịch sử xử lý
CREATE TABLE IF NOT EXISTS service_request_history (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES service_requests(id),
  from_status TEXT, to_status TEXT,
  note TEXT, note_to_guest TEXT,
  actor_user_id INTEGER, actor_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 15. Reviews – Đánh giá
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  booking_id INTEGER UNIQUE REFERENCES bookings(id),
  user_id INTEGER REFERENCES users(id),
  author_name TEXT NOT NULL,
  rating REAL NOT NULL CHECK (rating BETWEEN 1 AND 10),
  title TEXT, content TEXT NOT NULL,
  hotel_reply TEXT, reply_at TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('pending','published','hidden')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_demo INTEGER NOT NULL DEFAULT 0
);

-- 16. Vouchers – Mã ưu đãi
CREATE TABLE IF NOT EXISTS vouchers (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  title TEXT NOT NULL, description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent','fixed')),
  discount_value INTEGER NOT NULL, max_discount INTEGER, min_order INTEGER NOT NULL DEFAULT 0,
  hotel_id INTEGER REFERENCES hotels(id),            -- null = toàn sàn
  valid_from TEXT NOT NULL, valid_to TEXT NOT NULL,
  usage_limit INTEGER, used_count INTEGER NOT NULL DEFAULT 0,
  new_customer_only INTEGER NOT NULL DEFAULT 0,
  weekend_only INTEGER NOT NULL DEFAULT 0,
  funded_by TEXT NOT NULL DEFAULT 'vivia' CHECK (funded_by IN ('vivia','hotel')),
  active INTEGER NOT NULL DEFAULT 1
);

-- 17. Promotions – Chương trình khuyến mãi / quảng bá
CREATE TABLE IF NOT EXISTS promotions (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('new_customer','code','seasonal','weekend','hotel','package')),
  description TEXT, conditions TEXT, discount_text TEXT,
  hotel_id INTEGER REFERENCES hotels(id), voucher_code TEXT,
  valid_from TEXT NOT NULL, valid_to TEXT NOT NULL,
  image TEXT, sponsored INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0
);

-- Gói quảng bá khách sạn (phí quảng bá)
CREATE TABLE IF NOT EXISTS ad_campaigns (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  package_name TEXT NOT NULL, fee INTEGER NOT NULL, days INTEGER NOT NULL,
  start_date TEXT NOT NULL, end_date TEXT NOT NULL,
  placement TEXT NOT NULL DEFAULT 'home_featured',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','running','ended','cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid')),
  impressions INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 18. Commissions – Hoa hồng (chỉ ghi nhận khi booking hoàn tất hợp lệ)
CREATE TABLE IF NOT EXISTS commissions (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  booking_id INTEGER REFERENCES bookings(id),
  service_request_id INTEGER REFERENCES service_requests(id),
  type TEXT NOT NULL CHECK (type IN ('booking','service')),
  base_amount INTEGER NOT NULL, rate REAL NOT NULL, amount INTEGER NOT NULL,
  period TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','reversed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 19. Reconciliations – Đối soát (công nợ đối tác)
CREATE TABLE IF NOT EXISTS reconciliations (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  period TEXT NOT NULL,
  bookings_count INTEGER NOT NULL DEFAULT 0,
  gross_value INTEGER NOT NULL DEFAULT 0,
  booking_commission INTEGER NOT NULL DEFAULT 0,
  service_commission INTEGER NOT NULL DEFAULT 0,
  adjustments INTEGER NOT NULL DEFAULT 0,
  collected_by_vivia INTEGER NOT NULL DEFAULT 0,   -- tiền khách trả trước qua VIVIA
  net_balance INTEGER NOT NULL DEFAULT 0,          -- >0 VIVIA phải trả KS; <0 KS phải trả VIVIA
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','confirmed','disputed','settled')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (hotel_id, period)
);

-- 20. Notifications – Thông báo
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  booking_id INTEGER REFERENCES bookings(id),       -- cho khách tra cứu không tài khoản
  hotel_id INTEGER REFERENCES hotels(id),           -- thông báo nội bộ khách sạn
  audience TEXT NOT NULL DEFAULT 'customer' CHECK (audience IN ('customer','hotel','admin')),
  title TEXT NOT NULL, body TEXT, link TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read);

-- 21. Support Tickets – Yêu cầu hỗ trợ / khiếu nại
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL, email TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('booking','payment','cancellation','mystay','service_complaint','partner','account','other')),
  subject TEXT NOT NULL, booking_code TEXT, hotel_id INTEGER REFERENCES hotels(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id),
  author_user_id INTEGER, author_name TEXT NOT NULL, is_staff INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 22. Roles & Permissions
CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('hotel','admin')),
  name TEXT NOT NULL,
  permissions TEXT NOT NULL   -- JSON array
);

-- 23. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  actor_user_id INTEGER, actor_name TEXT, actor_role TEXT,
  hotel_id INTEGER,
  action TEXT NOT NULL, entity TEXT, entity_id TEXT, detail TEXT, ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(created_at);

-- 24. CMS Content
CREATE TABLE IF NOT EXISTS cms_content (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);

-- Phụ trợ
CREATE TABLE IF NOT EXISTS destinations (
  slug TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT,
  short_description TEXT, description TEXT, image TEXT,
  lat REAL, lng REAL, zoom_bbox TEXT,
  areas TEXT NOT NULL DEFAULT '[]', activities TEXT NOT NULL DEFAULT '[]',
  featured INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, hotel_id)
);
CREATE TABLE IF NOT EXISTS guest_notes (
  id INTEGER PRIMARY KEY,
  hotel_id INTEGER NOT NULL REFERENCES hotels(id),
  guest_email TEXT NOT NULL COLLATE NOCASE,
  note TEXT NOT NULL, author_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS guest_access (       -- tra cứu booking bằng mã + email + OTP
  token TEXT PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lookup_otps (
  booking_id INTEGER PRIMARY KEY REFERENCES bookings(id),
  otp TEXT NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL
);
`;

let db;
export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  return db;
}
export const getDb = () => db;

// Helpers ngắn gọn
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

// Giao dịch nguyên tử (BEGIN IMMEDIATE khóa ghi -> chống đặt trùng)
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
}

export const J = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };
