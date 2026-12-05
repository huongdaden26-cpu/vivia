// VIVIA – lõi giao diện dùng chung
// ---------- Template an toàn: mọi giá trị nội suy đều được escape trừ khi bọc raw() ----------
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s ?? ''));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = (v) => (v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : esc(v));
export function html(strings, ...vals) { let out = strings[0]; vals.forEach((v, i) => { out += val(v) + strings[i + 1]; }); return new Raw(out); }

// ---------- Định dạng (VND, múi giờ Việt Nam) ----------
export const TZ = 'Asia/Ho_Chi_Minh';
export const money = (n) => (n == null ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫');
export const num = (n) => new Intl.NumberFormat('vi-VN').format(n || 0);
export const shortMoney = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '') + ' tỷ' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' tr' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n || 0));
export function fmtDate(d, opts = {}) {
  if (!d) return '—';
  const [y, m, dd] = d.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, dd));
  if (opts.long) return new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(dt);
  return `${String(dd).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}
// Thời điểm lưu trên server là giờ Việt Nam dạng 'YYYY-MM-DD HH:mm:ss'
export const fmtDateTime = (s) => (s ? `${s.slice(11, 16)} · ${fmtDate(s)}` : '—');
export const fmtPref = (s) => (s ? `${s.slice(11, 16)} · ${fmtDate(s)}` : 'Sớm nhất có thể');
export function todayVN(offset = 0) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + offset * 86400000)); }
export function nowVNInput(addMin = 0) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(Date.now() + addMin * 60000));
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`;
}
export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const nightsBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function timeAgo(s) {
  if (!s) return '';
  const then = Date.parse(s.replace(' ', 'T') + '+07:00'); const m = Math.round((Date.now() - then) / 60000);
  if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`; if (m < 1440) return `${Math.floor(m / 60)} giờ trước`; return fmtDate(s);
}
export const initials = (n) => (n || '?').split(' ').filter(Boolean).slice(-2).map((x) => x[0]).join('').toUpperCase();

// ---------- API ----------
export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, { method, headers: body !== undefined || method !== 'GET' ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : method !== 'GET' ? '{}' : undefined, credentials: 'same-origin' });
  } catch { throw Object.assign(new Error('Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.'), { status: 0 }); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Đã có lỗi xảy ra'), { status: res.status, data });
  return data;
}

// ---------- Trạng thái toàn cục ----------
export const state = { me: null, meta: null };
export async function refreshMe() { state.me = await api('/auth/me'); return state.me; }

// ---------- Router (hash) ----------
const routes = [];
export function route(pattern, handler, opts = {}) {
  const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ re, keys, handler, opts });
}
export function currentRoute() {
  const h = location.hash.slice(1) || '/';
  const [path, qs] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs || '')) };
}
export const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
export const qs = (obj) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, v); const s = p.toString(); return s ? '?' + s : ''; };
let renderSeq = 0;
export async function render() {
  const seq = ++renderSeq;
  const { path, query } = currentRoute();
  closeModal();
  for (const r of routes) {
    const m = r.re.exec(path); if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    if (!r.opts.keepScroll) window.scrollTo(0, 0);
    try { await r.handler({ params, query, path, isCurrent: () => seq === renderSeq }); }
    catch (e) { console.error(e); if (seq === renderSeq) showError(e); }
    return;
  }
  showError(Object.assign(new Error('Trang bạn tìm không tồn tại.'), { status: 404 }));
}
export function showError(e) {
  const target = document.querySelector('#page') || document.querySelector('#app');
  if (e.status === 401) { go('#/login' + qs({ next: location.hash })); return; }
  target.innerHTML = html`<div class="container"><div class="empty card card-pad mt-lg">${icon(e.status === 403 ? 'lock' : 'alert', 'xl')}
    <h3>${e.status === 404 ? 'Không tìm thấy' : e.status === 403 ? 'Không có quyền truy cập' : 'Đã có lỗi xảy ra'}</h3><p>${e.message}</p>
    <div class="row" style="justify-content:center"><button class="btn btn-outline" data-retry>Thử lại</button><a class="btn btn-primary" href="#/">Về trang chủ</a></div></div></div>`.s;
  target.querySelector('[data-retry]')?.addEventListener('click', render);
}

// ---------- DOM helpers ----------
export const $ = (sel, root = document) => root.querySelector(sel);
/** Thay #app bằng phần tử mới để không tích lũy trình nghe sự kiện giữa các lần điều hướng */
export function freshApp() { const old = document.getElementById('app'); const n = old.cloneNode(false); old.replaceWith(n); return n; }
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function on(root, sel, evt, fn) { root.addEventListener(evt, (e) => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(e, t); }); }
export function setHTML(el, tpl) { el.innerHTML = tpl instanceof Raw ? tpl.s : esc(tpl); return el; }
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') { if (el.dataset.multi) { (o[el.name] ||= []); if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; }
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}
/** Chạy thao tác bất đồng bộ trên nút: trạng thái loading + báo lỗi */
export async function withBtn(btn, fn, { success } = {}) {
  if (btn) btn.classList.add('loading');
  try { const r = await fn(); if (success) toast(success, 'ok'); return r; }
  catch (e) { if (e.status === 401) { toast('Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.', 'err'); go('#/login' + qs({ next: location.hash })); } else toast(e.message, 'err'); throw e; }
  finally { if (btn) btn.classList.remove('loading'); }
}
export const imgTag = (src, alt = '', cls = '') => html`<img src="${src || ''}" alt="${alt}" class="${cls}" loading="lazy" data-fallback>`;
// Ảnh lỗi -> nền thương hiệu
document.addEventListener('error', (e) => { const t = e.target; if (t.tagName === 'IMG' && t.hasAttribute('data-fallback')) { t.style.visibility = 'hidden'; t.parentElement?.classList.add('img-fallback'); } }, true);

// ---------- Toast & modal ----------
export function toast(msg, type = 'info', ms = 4000) {
  let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast ' + type;
  setHTML(t, html`${icon(type === 'ok' ? 'check' : type === 'err' ? 'alert' : 'info')}<div>${msg}</div>`);
  box.append(t); setTimeout(() => t.remove(), ms);
}
export function modal({ title, body, foot, wide = false, onMount }) {
  closeModal();
  const back = document.createElement('div'); back.className = 'modal-back';
  setHTML(back, html`<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="modal-head"><h3>${title}</h3><button class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>${foot ? html`<div class="modal-foot">${foot}</div>` : ''}</div>`);
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close]')) closeModal(); });
  document.body.append(back); document.body.style.overflow = 'hidden';
  const m = back.querySelector('.modal');
  setTimeout(() => m.querySelector('input:not([type=hidden]),select,textarea,button:not([data-close])')?.focus(), 30);
  onMount?.(m);
  return m;
}
export function closeModal() { $$('.modal-back').forEach((m) => m.remove()); document.body.style.overflow = ''; }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
export function confirmDialog({ title, message, ok = 'Xác nhận', danger = false, input }) {
  return new Promise((resolve) => {
    const m = modal({ title, body: html`<p>${message}</p>${input ? html`<label class="field mt"><span>${input.label}${input.required ? raw(' <b class="req">*</b>') : ''}</span><textarea name="reason" rows="3" placeholder="${input.placeholder || ''}"></textarea></label>` : ''}`,
      foot: html`<button class="btn btn-outline" data-close>Hủy bỏ</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${ok}</button>` });
    m.querySelector('[data-ok]').addEventListener('click', () => {
      const v = m.querySelector('textarea')?.value.trim();
      if (input?.required && !v) { m.querySelector('textarea').classList.add('invalid'); return; }
      closeModal(); resolve(input ? { value: v } : true);
    });
    m.closest('.modal-back').addEventListener('click', (e) => { if (e.target.classList.contains('modal-back') || e.target.closest('[data-close]')) resolve(false); });
  });
}

// ---------- Biểu tượng (SVG nội tuyến) ----------
const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  bed: '<path d="M2 18V6M2 14h20v4M22 18v-6a3 3 0 0 0-3-3h-8v5"/><circle cx="6.5" cy="10.5" r="1.8"/>', map: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.3-9.2A5 5 0 0 1 12 6a5 5 0 0 1 9.3 4.8C19.5 15.4 12 20 12 20z"/>', star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>', gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9M7.5 8a2.5 2.5 0 1 1 4.5-1.5V8M16.5 8A2.5 2.5 0 1 0 12 6.5"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v3M11 10v8M15 12v6M19 7v11"/>', dollar: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  utensils: '<path d="M3 2v7a3 3 0 0 0 3 3v10M9 2v7M6 2v5M19 15V2a5 5 0 0 0-4 5v6a2 2 0 0 0 2 2h2zm0 0v7"/>', shirt: '<path d="M20.4 6.6 16 4a4 4 0 0 1-8 0L3.6 6.6a1 1 0 0 0-.5 1.2l1.2 3.6a1 1 0 0 0 1.3.6L7 11.4V20a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-8.6l1.4.6a1 1 0 0 0 1.3-.6l1.2-3.6a1 1 0 0 0-.5-1.2z"/>',
  broom: '<path d="M19 3 13 9M14.5 7.5l2 2M5 21c3 0 7-2 9-5l-4-4c-3 2-5 6-5 9z"/><path d="M9.5 14.5 7 17"/>', spa: '<path d="M12 21c-5 0-9-3-9-8 3 0 6 1 9 4 3-3 6-4 9-4 0 5-4 8-9 8z"/><path d="M12 17c-2-3-2-7 0-11 2 4 2 8 0 11z"/>',
  car: '<path d="M5 17h14M5 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0M3 17v-5l2-5h14l2 5v5"/><path d="M3 12h18"/>', wifi: '<path d="M5 12.6a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 20h.01"/>',
  pool: '<path d="M2 20c2 0 2-1.5 4-1.5S8 20 10 20s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M8 16V5a2 2 0 0 1 4 0M16 16V5a2 2 0 0 0-4 0M8 9h8M8 13h8"/>', gym: '<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>',
  coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M6 2v2M10 2v2M14 2v2"/>', parking: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  beach: '<path d="M13 4a8 8 0 0 1 8 8H5a8 8 0 0 1 8-8zM13 12v9M3 21h18"/>', child: '<circle cx="12" cy="5" r="2.5"/><path d="M8 22v-7l-2-4 6-2 6 2-2 4v7M12 9v13"/>', briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  paw: '<circle cx="6" cy="9" r="2"/><circle cx="10" cy="5" r="2"/><circle cx="14" cy="5" r="2"/><circle cx="18" cy="9" r="2"/><path d="M8 17a4 4 0 0 1 8 0c0 2-2 3-4 3s-4-1-4-3z"/>', building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>', back: '<path d="m15 18-6-6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>', layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', bar: '<path d="M18 21V10M12 21V3M6 21v-6"/>', flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.6 1.3 2.8 2.5 2.8z"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>', door: '<path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01M13 4.6v16.8a.6.6 0 0 1-.8.6L5 20V5.6a1 1 0 0 1 .8-1L12.2 3a.6.6 0 0 1 .8.6z"/>',
};
export const icon = (name, cls = '') => raw(`<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.info}</svg>`);
export const AMENITY_ICON = { wifi: 'wifi', pool: 'pool', spa: 'spa', gym: 'gym', restaurant: 'utensils', bar: 'coffee', parking: 'parking', airport_shuttle: 'plane', beach: 'beach', kids_club: 'child', business_center: 'briefcase', pet_friendly: 'paw', front_desk_24h: 'clock', laundry: 'shirt', elevator: 'building', kitchen: 'utensils', rooftop: 'building' };
export const CAT_ICON = { fnb: 'utensils', laundry: 'shirt', room: 'broom', spa: 'spa', transport: 'car' };
export const TAG_ICON = { luxury: 'sparkle', center: 'map', family: 'child', resort: 'beach', pool: 'pool', spa: 'spa', business: 'briefcase' };

// ---------- Thành phần chung ----------
export const stars = (n) => (n ? html`<span class="stars" aria-label="${n} sao">${'★'.repeat(n)}</span>` : '');
export function ratingBadge(r, count, label) {
  if (!r) return html`<span class="badge">Chưa có đánh giá</span>`;
  return html`<span class="row nw" style="gap:8px"><span class="score">${String(r).replace('.', ',')}</span><span class="small"><b>${label || ''}</b><br><span class="muted">${num(count)} đánh giá</span></span></span>`;
}
const BOOKING_CLS = { pending: 'warn', confirmed: 'info', checked_in: 'ok', completed: 'brand', cancelled: 'err', no_show: 'err' };
const PAY_CLS = { unpaid: '', pending: 'warn', paid: 'ok', failed: 'err', refunded: 'info', partially_refunded: 'info' };
const SR_CLS = { new: 'gold', received: 'info', confirming: 'warn', confirmed: 'info', in_progress: 'brand', completed: 'ok', rejected: 'err', cancelled: '' };
export const bookingBadge = (s, label) => html`<span class="badge ${BOOKING_CLS[s] || ''}"><span class="dot"></span>${label || state.meta?.booking_status?.[s] || s}</span>`;
export const payBadge = (s, label) => html`<span class="badge ${PAY_CLS[s] || ''}">${label || state.meta?.payment_status?.[s] || s}</span>`;
export const srBadge = (s, label) => html`<span class="badge ${SR_CLS[s] || ''}"><span class="dot"></span>${label || state.meta?.sr_status?.[s] || s}</span>`;
export const demoTag = (isDemo) => (isDemo ? html`<span class="demo-tag" title="Dữ liệu demo – không phải số liệu thực tế">Demo</span>` : '');
export const loading = (text = 'Đang tải dữ liệu…') => html`<div class="page-loading" role="status"><div class="spinner"></div><span>${text}</span></div>`;
export const empty = (title, text = '', action = '') => html`<div class="empty">${icon('layers')}<h3>${title}</h3>${text ? html`<p>${text}</p>` : ''}${action}</div>`;
export const priceTag = (n, sub) => html`<div class="price">${money(n)}${sub ? html` <small>${sub}</small>` : ''}</div>`;
export const pager = () => '';
export function stepper(name, value, min, max) {
  return html`<div class="stepper" data-stepper="${name}" data-min="${min}" data-max="${max}"><button type="button" data-d="-1" aria-label="Giảm" ${value <= min ? raw('disabled') : ''}>−</button><output>${value}</output><button type="button" data-d="1" aria-label="Tăng" ${value >= max ? raw('disabled') : ''}>+</button><input type="hidden" name="${name}" value="${value}"></div>`;
}
export function bindSteppers(root, onChange) {
  on(root, '[data-stepper] button', 'click', (e, b) => {
    const w = b.closest('[data-stepper]'); const inp = w.querySelector('input'); const min = +w.dataset.min, max = +w.dataset.max;
    const v = Math.min(max, Math.max(min, +inp.value + +b.dataset.d)); inp.value = v; w.querySelector('output').textContent = v;
    w.querySelector('[data-d="-1"]').disabled = v <= min; w.querySelector('[data-d="1"]').disabled = v >= max; onChange?.(w.dataset.stepper, v);
  });
}

// ---------- Biểu đồ cột đơn chuỗi (một màu, tooltip khi rê chuột, có bảng thay thế) ----------
export function barChart({ data, label, value, format = num, height = 220, title = '' }) {
  if (!data?.length) return empty('Chưa có dữ liệu', 'Dữ liệu sẽ xuất hiện khi có giao dịch phát sinh.');
  const W = 640, H = height, padL = 46, padB = 26, padT = 10;
  const max = Math.max(...data.map(value), 1);
  const step = Math.pow(10, Math.floor(Math.log10(max))); const top = Math.ceil(max / step) * step;
  const bw = (W - padL) / data.length; const barW = Math.max(6, Math.min(36, bw * 0.55));
  const ticks = [0, 0.5, 1].map((t) => top * t);
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  const bars = data.map((d, i) => {
    const v = value(d); const h = ((H - padB - padT) * v) / top; const x = padL + i * bw + (bw - barW) / 2; const y = H - padB - h;
    const r = Math.min(4, h / 2);
    const path = h > 0 ? `M${x},${H - padB} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H - padB} Z` : '';
    return raw(`<path class="bar" d="${path}"/><rect class="hit" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${H - padB - padT}" data-i="${i}"/>
      <text class="axis-text" x="${padL + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${esc(label(d))}</text>`);
  });
  const grid = ticks.map((t) => { const y = H - padB - ((H - padB - padT) * t) / top; return raw(`<line class="grid-line" x1="${padL}" x2="${W}" y1="${y}" y2="${y}"/><text class="axis-text" x="${padL - 6}" y="${y + 4}" text-anchor="end">${esc(shortMoney(t))}</text>`); });
  const tips = data.map((d) => `${label(d)}: ${format(value(d))}`);
  setTimeout(() => {
    const el = document.getElementById(id); if (!el) return;
    const tip = el.querySelector('.chart-tip');
    el.querySelectorAll('.hit').forEach((h) => {
      const show = () => { const i = +h.dataset.i; tip.textContent = tips[i]; const r = el.getBoundingClientRect(), b = h.getBoundingClientRect(); tip.style.left = (b.left - r.left + b.width / 2) + 'px'; tip.style.top = (b.top - r.top + 20) + 'px'; tip.classList.add('on'); el.querySelectorAll('.bar')[i]?.classList.add('hl'); };
      const hide = () => { tip.classList.remove('on'); el.querySelectorAll('.bar.hl').forEach((x) => x.classList.remove('hl')); };
      h.addEventListener('mouseenter', show); h.addEventListener('mouseleave', hide); h.addEventListener('click', show);
    });
    el.querySelector('[data-table]')?.addEventListener('click', (e) => { const t = el.querySelector('table'); t.hidden = !t.hidden; e.target.textContent = t.hidden ? 'Xem dạng bảng' : 'Ẩn bảng'; });
  });
  return html`<div class="chart" id="${id}"><div class="chart-tip" role="tooltip"></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">${grid}${bars}</svg>
    <div class="right"><button class="btn btn-ghost btn-sm chart-toggle" data-table>Xem dạng bảng</button></div>
    <table class="tbl" hidden><thead><tr><th>Kỳ</th><th class="num">Giá trị</th></tr></thead><tbody>${data.map((d) => html`<tr><td>${label(d)}</td><td class="num">${format(value(d))}</td></tr>`)}</tbody></table></div>`;
}
export function hbars(items, { label, value, format = num }) {
  const max = Math.max(...items.map(value), 1);
  return html`${items.map((it) => html`<div class="hbar"><span class="nowrap" style="overflow:hidden;text-overflow:ellipsis">${label(it)}</span><span class="track"><i style="width:${(value(it) / max) * 100}%"></i></span><span class="right small bold">${format(value(it))}</span></div>`)}`;
}
export const monthLabel = (p) => (p ? `T${Number(p.slice(5, 7))}/${p.slice(2, 4)}` : '');

// ---------- Kiểm tra form phía giao diện ----------
export function validate(form, rules) {
  $$('.error-text', form).forEach((e) => e.remove()); $$('.invalid', form).forEach((e) => e.classList.remove('invalid'));
  let ok = true;
  for (const [name, check] of Object.entries(rules)) {
    const el = form.elements[name]; if (!el) continue;
    const msg = check(el.value?.trim?.() ?? el.value, el);
    if (msg) { ok = false; el.classList.add('invalid'); const p = document.createElement('div'); p.className = 'error-text'; p.textContent = msg; (el.closest('.field') || el.parentElement).append(p); }
  }
  if (!ok) form.querySelector('.invalid')?.focus();
  return ok;
}
export const R = {
  required: (label) => (v) => (!v ? `Vui lòng nhập ${label}` : ''),
  email: (v) => (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'Email không hợp lệ' : ''),
  phone: (v) => (!/^(\+?84|0)\d{8,10}$/.test(String(v).replace(/[\s.-]/g, '')) ? 'Số điện thoại không hợp lệ (VD: 0901234567)' : ''),
  password: (v) => (v.length < 8 || !/[A-Za-z]/.test(v) || !/\d/.test(v) ? 'Mật khẩu tối thiểu 8 ký tự, gồm chữ và số' : ''),
};
