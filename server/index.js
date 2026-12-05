// VIVIA server – Node.js thuần (không phụ thuộc thư viện ngoài), SQLite tích hợp (node:sqlite)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, get, run } from './db.js';
import { HttpError, unauthorized, forbidden } from './lib.js';
import { seed } from './seed.js';
import { expireUnpaid } from './domain.js';
import { routes } from './router.js';
import './routes/public.js';
import './routes/hotel.js';
import './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
// Khi chạy sau proxy của nhà cung cấp hosting (Render…), lấy IP thật & giao thức từ header của proxy
const TRUST_PROXY = !!(process.env.TRUST_PROXY || process.env.RENDER);
const DB_FILE = process.env.VIVIA_DB || path.join(ROOT, 'data', 'vivia.db');

export function boot({ dbFile = DB_FILE, reset = false } = {}) {
  if (reset && dbFile !== ':memory:') for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(f, { force: true });
  openDb(dbFile);
  if (!get('SELECT 1 FROM users LIMIT 1')) seed();
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://images.unsplash.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-src https://www.openstreetmap.org; script-src 'self'; connect-src 'self'",
};

function parseCookies(h = '') {
  const o = {};
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) o[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return o;
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 2_000_000) { reject(new HttpError(413, 'Dữ liệu gửi lên quá lớn')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Dữ liệu JSON không hợp lệ')); } });
    req.on('error', reject);
  });
}

let lastExpire = 0;
export async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { ...SEC_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  try {
    if (url.pathname.startsWith('/api/')) {
      if (Date.now() - lastExpire > 60_000) { lastExpire = Date.now(); expireUnpaid(); }
      const method = req.method.toUpperCase();
      if (method !== 'GET' && !String(req.headers['content-type'] || '').includes('application/json'))
        throw new HttpError(415, 'Yêu cầu phải gửi dạng JSON'); // chống CSRF qua form
      const cookies = parseCookies(req.headers.cookie);
      const ctx = { req, res, url, query: Object.fromEntries(url.searchParams), cookies, ip: clientIp(req), secure: TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https', setCookies: [] };
      // Phiên đăng nhập
      if (cookies.vivia_sid) {
        const s = get('SELECT * FROM sessions WHERE token = ? AND expires_at > ?', cookies.vivia_sid, Date.now());
        if (s) {
          const u = get('SELECT id, email, full_name, phone, role, admin_role, status, is_demo FROM users WHERE id = ?', s.user_id);
          if (u && u.status === 'active') {
            ctx.user = u;
            if (u.role === 'hotel_staff') ctx.staff = get("SELECT * FROM hotel_staff WHERE user_id = ? AND status = 'active'", u.id);
          }
        }
      }
      // Quyền truy cập booking cho khách tra cứu không cần tài khoản
      ctx.guestBookingIds = [];
      if (cookies.vivia_ga) for (const t of cookies.vivia_ga.split('.').slice(0, 5)) {
        const g = get('SELECT booking_id FROM guest_access WHERE token = ? AND expires_at > ?', t, Date.now());
        if (g) ctx.guestBookingIds.push(g.booking_id);
      }
      for (const r of routes) {
        if (r.method !== method) continue;
        const m = r.re.exec(url.pathname);
        if (!m) continue;
        ctx.params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        if (r.opts.auth === 'customer' && ctx.user?.role !== 'customer') throw ctx.user ? forbidden('Chức năng dành cho tài khoản khách hàng') : unauthorized();
        if (r.opts.auth === 'hotel' && !ctx.staff) throw ctx.user ? forbidden('Chức năng dành cho nhân viên khách sạn') : unauthorized();
        if (r.opts.auth === 'admin' && ctx.user?.role !== 'admin') throw ctx.user ? forbidden('Chức năng dành cho quản trị VIVIA') : unauthorized();
        if (r.opts.perm && !r.opts.perm(ctx)) throw forbidden();
        ctx.body = method === 'GET' ? {} : await readBody(req);
        const out = await r.handler(ctx);
        const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
        return send(200, out ?? { ok: true }, headers);
      }
      throw new HttpError(404, 'API không tồn tại');
    }
    // File tĩnh + SPA fallback
    let p = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
    if (!p.startsWith(PUBLIC)) throw new HttpError(403, 'Forbidden');
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(PUBLIC, 'index.html');
    const ext = path.extname(p);
    res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'no-cache' });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { error: e.message, ...(e.extra || {}) });
    if (String(e.message).includes('constraint failed')) return send(400, { error: 'Dữ liệu không hợp lệ hoặc bị trùng lặp' });
    console.error(e);
    send(500, { error: 'Đã có lỗi hệ thống. Vui lòng thử lại sau.' });
  }
}

function clientIp(req) {
  if (TRUST_PROXY) { const f = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (f) return f; }
  return req.socket.remoteAddress;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const resetOnly = process.argv.includes('--reset-only');
  boot({ reset: resetOnly || process.argv.includes('--reset') });
  if (resetOnly) { console.log('Đã tạo lại cơ sở dữ liệu demo tại', DB_FILE); process.exit(0); }
  // Sao lưu tự động mỗi ngày (giữ 7 bản)
  const backup = () => {
    try {
      const dir = path.join(path.dirname(DB_FILE), 'backups'); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, `vivia-${new Date().toISOString().slice(0, 10)}.db`);
      if (!fs.existsSync(f)) { run(`VACUUM INTO '${f.replace(/'/g, "''")}'`); }
      fs.readdirSync(dir).sort().slice(0, -7).forEach((x) => fs.rmSync(path.join(dir, x)));
    } catch (e) { console.error('Backup lỗi:', e.message); }
  };
  backup(); setInterval(backup, 6 * 3600_000).unref();
  http.createServer(handle).listen(PORT, () => console.log(`VIVIA đang chạy tại http://localhost:${PORT}`));
}
