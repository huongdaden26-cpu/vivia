// Admin Dashboard – quản trị nội bộ VIVIA
import {
  html, raw, icon, state, api, $, on, setHTML, go, qs, route, money, num, fmtDate, fmtDateTime, todayVN, timeAgo, toast, loading, empty, withBtn, formData,
  modal, closeModal, confirmDialog, bookingBadge, payBadge, srBadge, demoTag, barChart, hbars, monthLabel, validate, R,
} from './core.js';
import { dashLayout, statTile, table, bindRows } from './dash.js';

const role = () => state.me?.admin?.role;
const can = (p) => { const ps = state.me?.admin?.permissions || []; return ps.includes('*') || ps.includes(p); };
const isSuper = () => role() === 'super_admin';
const PARTNER = { pending: ['Chờ duyệt', 'warn'], active: ['Đang hợp tác', 'ok'], suspended: ['Tạm ngừng', 'err'], terminated: ['Chấm dứt', ''] };
const VERIFY = { unverified: 'Chưa xác minh', submitted: 'Đã nộp hồ sơ', verified: 'Đã xác minh', rejected: 'Từ chối' };
const TICKET_CAT = { booking: 'Đặt phòng', payment: 'Thanh toán', cancellation: 'Hủy phòng', mystay: 'My Stay', service_complaint: 'Khiếu nại dịch vụ', partner: 'Đối tác', account: 'Tài khoản', other: 'Khác' };
const TICKET_ST = { open: ['Mới', 'warn'], in_progress: ['Đang xử lý', 'info'], resolved: ['Đã giải quyết', 'ok'], closed: ['Đã đóng', ''] };
const REC = { draft: ['Nháp', ''], sent: ['Đã gửi KS', 'warn'], confirmed: ['KS đã xác nhận', 'info'], disputed: ['KS khiếu nại', 'err'], settled: ['Đã thanh toán', 'ok'] };
const METHOD = { pay_at_hotel: 'Tại khách sạn', card_sandbox: 'Thẻ (sandbox)', ewallet_sandbox: 'Ví (sandbox)', bank_transfer_sandbox: 'Chuyển khoản (sandbox)' };
const badge = ([t, c]) => html`<span class="badge ${c}">${t}</span>`;
const cityName = (s) => state.meta.destinations.find((d) => d.slug === s)?.name || s;

function layout(active, title) {
  if (!state.me?.user) { go('#/login' + qs({ next: location.hash })); return null; }
  if (!state.me.admin) { setHTML($('#app'), html`<div class="container"><div class="alert warn mt-lg">${icon('lock')} Admin Dashboard chỉ dành cho nhân sự VIVIA. <a href="#/">Về trang chủ</a></div></div>`); return null; }
  const nav = [
    { key: 'overview', href: '#/admin', icon: 'home', text: 'Tổng quan' },
    { label: 'Vận hành' },
    can('hotels') && { key: 'hotels', href: '#/admin/hotels', icon: 'building', text: 'Đối tác khách sạn' },
    can('customers') && { key: 'customers', href: '#/admin/customers', icon: 'users', text: 'Khách hàng' },
    can('bookings') && { key: 'bookings', href: '#/admin/bookings', icon: 'calendar', text: 'Booking' },
    can('services') && { key: 'services', href: '#/admin/services', icon: 'bell', text: 'Dịch vụ My Stay' },
    can('support') && { key: 'tickets', href: '#/admin/tickets', icon: 'message', text: 'Hỗ trợ khách hàng' },
    can('reviews') && { key: 'reviews', href: '#/admin/reviews', icon: 'star', text: 'Kiểm duyệt đánh giá' },
    (can('transactions') || can('promotions') || can('cms')) && { label: 'Kinh doanh' },
    can('transactions') && { key: 'transactions', href: '#/admin/transactions', icon: 'dollar', text: 'Giao dịch & hoa hồng' },
    can('promotions') && { key: 'promotions', href: '#/admin/promotions', icon: 'tag', text: 'Khuyến mãi & quảng cáo' },
    can('cms') && { key: 'cms', href: '#/admin/cms', icon: 'file', text: 'Nội dung website' },
    can('reports') && { key: 'reports', href: '#/admin/reports', icon: 'chart', text: 'Báo cáo' },
    isSuper() && { label: 'Hệ thống' },
    isSuper() && { key: 'users', href: '#/admin/users', icon: 'key', text: 'Nhân sự & phân quyền' },
    isSuper() && { key: 'audit', href: '#/admin/audit', icon: 'list', text: 'Nhật ký hệ thống' },
    isSuper() && { key: 'settings', href: '#/admin/settings', icon: 'settings', text: 'Cài đặt hệ thống' },
  ].filter(Boolean);
  return dashLayout({ area: 'admin', nav, active, title, subtitle: state.me.admin.role_label });
}
const guard = (ok, page) => { if (!ok) { setHTML(page, html`<div class="card">${empty('Không có quyền truy cập', 'Vai trò của bạn không được phân quyền chức năng này.')}</div>`); return false; } return true; };

// ============ TỔNG QUAN ============
route('/admin', async () => {
  const page = layout('overview', 'Tổng quan'); if (!page) return;
  setHTML(page, loading());
  const d = await api('/admin/overview');
  setHTML(page, html`<div class="page-head"><div><h1>Tổng quan nền tảng</h1><div class="small muted">${fmtDate(todayVN(), { long: true })} · Dữ liệu DEMO, thanh toán SANDBOX</div></div></div>
    <div class="grid g4 mb">${statTile('Khách hàng', num(d.customers), '', 'users', can('customers') ? '#/admin/customers' : '')}${statTile('Khách sạn hợp tác', `${d.hotels_active}/${d.hotels}`, `${d.hotels_pending} chờ duyệt · ${num(d.rooms)} phòng`, 'building', can('hotels') ? '#/admin/hotels' : '')}
      ${statTile('Booking', num(d.bookings), `${num(d.bookings_success)} thành công · ${num(d.bookings_cancelled)} hủy · ${d.bookings_pending} chờ`, 'calendar', can('bookings') ? '#/admin/bookings' : '')}${statTile('GMV (không tính hủy)', money(d.gmv), '', 'dollar')}</div>
    <div class="grid g4 mb">${statTile('Hoa hồng đã ghi nhận', money(d.commission_total), `Tháng này ${money(d.commission_month)}`, 'file', can('transactions') ? '#/admin/transactions' : '')}${statTile('Doanh thu quảng bá', money(d.ad_revenue), 'Gói đã thanh toán', 'tag')}
      ${statTile('Yêu cầu dịch vụ', num(d.requests), `${d.requests_open} đang mở · hoàn tất ${d.request_completion}% · TB ${d.avg_handle_minutes} phút`, 'bell', can('services') ? '#/admin/services' : '')}${statTile('Việc cần xử lý', d.tickets_open + d.reviews_pending + d.refunds_pending, `${d.tickets_open} ticket · ${d.reviews_pending} đánh giá chờ duyệt · ${d.refunds_pending} hoàn tiền`, 'alert')}</div>
    <div class="grid g2"><div class="card"><div class="card-head"><h3>GMV theo tháng đặt (6 tháng)</h3></div><div class="card-body">${barChart({ data: d.series, label: (x) => monthLabel(x.period), value: (x) => x.gmv, format: money, title: 'GMV' })}</div></div>
      <div class="card"><div class="card-head"><h3>Số booking theo tháng đặt</h3></div><div class="card-body">${barChart({ data: d.series, label: (x) => monthLabel(x.period), value: (x) => x.bookings, title: 'Booking' })}</div></div>
      <div class="card"><div class="card-head"><h3>Khách sạn dẫn đầu GMV</h3></div><div class="card-body">${hbars(d.top_hotels, { label: (x) => x.name, value: (x) => x.gmv || 0, format: money })}</div></div>
      <div class="card"><div class="card-head"><h3>Booking mới nhất</h3></div>${table([{ t: 'Mã', v: (b) => html`<b>${b.code}</b>` }, { t: 'Khách sạn', v: (b) => b.hotel_name }, { t: 'Tổng', num: 1, v: (b) => money(b.total) }, { t: '', v: (b) => bookingBadge(b.status, b.status_label) }], d.recent_bookings, { onRow: can('bookings') })}</div></div>`);
  if (can('bookings')) bindRows(page, d.recent_bookings, (b) => openBooking(b.code));
});

// ============ ĐỐI TÁC ============
route('/admin/hotels', async ({ query }) => {
  const page = layout('hotels', 'Đối tác khách sạn'); if (!page || !guard(can('hotels'), page)) return;
  setHTML(page, html`<div class="page-head"><h1>Đối tác khách sạn</h1>${['super_admin', 'ops'].includes(role()) ? html`<button class="btn btn-primary" data-new>${icon('plus', 'sm')} Thêm đối tác</button>` : ''}</div>
    <form class="toolbar" id="flt"><input type="search" name="q" placeholder="Tên, địa chỉ, người đại diện…" value="${query.q || ''}"><select name="status"><option value="">Mọi trạng thái</option>${Object.entries(PARTNER).map(([k, [t]]) => html`<option value="${k}" ${query.status === k ? raw('selected') : ''}>${t}</option>`)}</select>
      <select name="city"><option value="">Mọi điểm đến</option>${state.meta.destinations.map((d) => html`<option value="${d.slug}" ${query.city === d.slug ? raw('selected') : ''}>${d.name}</option>`)}</select><button class="btn btn-primary btn-sm">Lọc</button></form><div id="hl">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/hotels' + qs(formData(e.target))); });
  on(page, '[data-new]', 'click', newHotel);
  const rows = await api('/admin/hotels' + qs(query));
  setHTML($('#hl'), table([{ t: 'Khách sạn', v: (h) => html`<b>${h.name}</b> ${demoTag(h.is_demo)}${h.featured ? html` <span class="badge info">Nổi bật</span>` : ''}<div class="xs muted">${cityName(h.city)} · ${h.stars ? h.stars + '★' : ''} ${h.type}</div>` }, { t: 'Đại diện', v: (h) => h.rep_name || '—' },
    { t: 'Hợp tác', v: (h) => badge(PARTNER[h.partner_status]) }, { t: 'Hồ sơ', v: (h) => VERIFY[h.verification_status] }, { t: 'HH phòng / DV', num: 1, v: (h) => `${h.commission_rate}% / ${h.service_commission_rate}%` },
    { t: 'Phòng', num: 1, v: (h) => h.rooms || 0 }, { t: 'Booking', num: 1, v: (h) => h.bookings }, { t: 'Điểm', num: 1, v: (h) => h.rating ?? '—' }], rows, { onRow: 1, emptyText: 'Không có đối tác phù hợp' }));
  bindRows($('#hl'), rows, (h) => go('#/admin/hotels/' + h.id));
});
function newHotel() {
  const m = modal({ title: 'Thêm đối tác khách sạn', wide: true, body: html`<form id="nh" class="form-grid" novalidate><label class="field full"><span>Tên cơ sở lưu trú *</span><input name="name"></label>
    <label class="field"><span>Điểm đến *</span><select name="city">${state.meta.destinations.map((d) => html`<option value="${d.slug}">${d.name}</option>`)}</select></label><label class="field"><span>Quận/khu vực</span><input name="district"></label>
    <label class="field full"><span>Địa chỉ *</span><input name="address"></label><label class="field"><span>Loại hình</span><select name="type">${Object.entries(state.meta.types).map(([k, t]) => html`<option value="${k}">${t}</option>`)}</select></label><label class="field"><span>Hạng sao</span><input type="number" name="stars" min="1" max="5"></label>
    <label class="field"><span>Người đại diện</span><input name="rep_name"></label><label class="field"><span>SĐT đại diện</span><input name="rep_phone"></label><label class="field"><span>Điện thoại cơ sở</span><input name="phone"></label>
    <label class="field"><span>Email tài khoản quản lý *</span><input type="email" name="manager_email"></label><label class="field"><span>Mật khẩu tạm *</span><input name="manager_password" placeholder="≥ 8 ký tự, có chữ và số"></label></form>
    <p class="xs muted">Đối tác mới ở trạng thái "Chờ duyệt", hồ sơ "Đã nộp". Cần xác minh trước khi kích hoạt hiển thị trên website. Hoa hồng mặc định 18%.</p>`,
    foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Tạo đối tác</button>` });
  m.querySelector('[data-save]').addEventListener('click', async (e) => {
    const f = m.querySelector('#nh'); if (!validate(f, { name: R.required('tên'), address: R.required('địa chỉ'), manager_email: R.email, manager_password: R.password })) return;
    const r = await withBtn(e.target, () => api('/admin/hotels', { method: 'POST', body: formData(f) }), { success: 'Đã tạo đối tác và tài khoản quản lý' }); closeModal(); go('#/admin/hotels/' + r.id);
  });
}
route('/admin/hotels/:id', async ({ params }) => {
  const page = layout('hotels', 'Hồ sơ đối tác'); if (!page || !guard(can('hotels'), page)) return;
  setHTML(page, loading());
  const h = await api('/admin/hotels/' + params.id);
  const editable = isSuper() || role() === 'ops';
  setHTML(page, html`<a class="small" href="#/admin/hotels">${icon('back', 'sm')} Danh sách đối tác</a>
    <div class="page-head mt"><div><h1>${h.name}</h1><div class="row mt">${badge(PARTNER[h.partner_status])}<span class="badge">${VERIFY[h.verification_status]}</span>${demoTag(h.is_demo)}</div><div class="small muted mt">${h.address} · ${cityName(h.city)}</div></div>
      <div class="row">${h.partner_status === 'active' ? html`<a class="btn btn-outline btn-sm" href="#/hotel/${h.slug}" target="_blank">Xem trên website</a>` : ''}</div></div>
    <div class="grid g4 mb">${statTile('Booking', h.stats.bookings || 0, `${h.stats.completed || 0} hoàn tất · ${h.stats.cancelled || 0} hủy`, 'calendar')}${statTile('Doanh thu hoàn tất', money(h.stats.revenue || 0), '', 'dollar')}${statTile('Hoa hồng đã ghi nhận', money(h.commission), '', 'file')}${statTile('Nhân viên', h.staff.length, '', 'users')}</div>
    <div class="grid g2"><form class="card card-pad" id="hf"><h3>Hợp tác & hoa hồng</h3><div class="form-grid">
      <label class="field"><span>Trạng thái hợp tác</span><select name="partner_status" ${editable ? '' : raw('disabled')}>${Object.entries(PARTNER).map(([k, [t]]) => html`<option value="${k}" ${h.partner_status === k ? raw('selected') : ''}>${t}</option>`)}</select></label>
      <label class="field"><span>Xác minh hồ sơ</span><select name="verification_status" ${editable ? '' : raw('disabled')}>${Object.entries(VERIFY).map(([k, t]) => html`<option value="${k}" ${h.verification_status === k ? raw('selected') : ''}>${t}</option>`)}</select></label>
      <label class="field"><span>Hoa hồng đặt phòng (18–20%)</span><input type="number" name="commission_rate" min="18" max="20" step="0.5" value="${h.commission_rate}" ${isSuper() ? '' : raw('disabled')}></label>
      <label class="field"><span>Hoa hồng dịch vụ (0–30%)</span><input type="number" name="service_commission_rate" min="0" max="30" step="0.5" value="${h.service_commission_rate}" ${isSuper() ? '' : raw('disabled')}></label>
      <label class="field"><span>Người đại diện</span><input name="rep_name" value="${h.rep_name || ''}" ${editable ? '' : raw('disabled')}></label><label class="field"><span>SĐT đại diện</span><input name="rep_phone" value="${h.rep_phone || ''}" ${editable ? '' : raw('disabled')}></label>
      <label class="field"><span>Email đại diện</span><input name="rep_email" value="${h.rep_email || ''}" ${editable ? '' : raw('disabled')}></label><label class="field"><span>Ngày bắt đầu hợp đồng</span><input type="date" name="contract_start" value="${h.contract_start || ''}" ${editable ? '' : raw('disabled')}></label>
      <label class="field full"><span>Điều khoản hợp tác</span><textarea name="contract_terms" ${editable ? '' : raw('disabled')}>${h.contract_terms || ''}</textarea></label>
      <label class="check full"><input type="checkbox" name="featured" ${h.featured ? raw('checked') : ''} ${editable || role() === 'marketing' ? '' : raw('disabled')}> Hiển thị trong mục "Khách sạn nổi bật" trên trang chủ</label></div>
      <p class="xs muted">Chỉ Quản trị cấp cao được đổi mức hoa hồng. Kích hoạt hợp tác yêu cầu hồ sơ đã xác minh.</p>${editable || role() === 'marketing' ? html`<button class="btn btn-primary mt">Lưu thay đổi</button>` : ''}</form>
      <div class="stack"><div class="card"><div class="card-head"><h3>Tài khoản nhân viên</h3></div>${table([{ t: 'Họ tên', v: (s) => html`${s.full_name}<div class="xs muted">${s.email}</div>` }, { t: 'Bộ phận', v: (s) => s.department_label }, { t: '', v: (s) => s.status }], h.staff)}</div>
        <div class="card"><div class="card-head"><h3>Gói quảng bá</h3></div>${table([{ t: 'Gói', v: (a) => a.package_name }, { t: 'Thời gian', v: (a) => `${fmtDate(a.start_date)} → ${fmtDate(a.end_date)}` }, { t: 'Phí', num: 1, v: (a) => money(a.fee) }, { t: '', v: (a) => a.status }], h.ads, { emptyText: 'Chưa mua gói quảng bá' })}</div></div></div>
    <div class="card card-pad mt"><h3>Lịch sử hoạt động</h3>${h.activity.length ? html`<ul class="timeline">${h.activity.map((a) => html`<li><b>${a.action}</b> <span class="xs muted">${fmtDateTime(a.created_at)} · ${a.actor_name}</span>${a.detail ? html`<div class="xs muted">${a.detail.slice(0, 200)}</div>` : ''}</li>`)}</ul>` : html`<p class="small muted">Chưa có.</p>`}</div>`);
  $('#hf').addEventListener('submit', async (e) => {
    e.preventDefault(); const v = formData(e.target);
    const body = role() === 'marketing' ? { featured: v.featured } : { ...v, commission_rate: v.commission_rate != null ? +v.commission_rate : undefined, service_commission_rate: v.service_commission_rate != null ? +v.service_commission_rate : undefined };
    await withBtn(e.target.querySelector('.btn-primary'), () => api('/admin/hotels/' + h.id, { method: 'PUT', body }), { success: 'Đã cập nhật hồ sơ đối tác' }); go('#/admin/hotels/' + h.id);
  });
});

// ============ KHÁCH HÀNG ============
route('/admin/customers', async ({ query }) => {
  const page = layout('customers', 'Khách hàng'); if (!page || !guard(can('customers'), page)) return;
  setHTML(page, html`<div class="page-head"><h1>Khách hàng</h1></div><form class="toolbar" id="flt"><input type="search" name="q" placeholder="Tên, email, SĐT…" value="${query.q || ''}"><button class="btn btn-primary btn-sm">Tìm</button></form><div id="cl">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/customers' + qs(formData(e.target))); });
  const rows = await api('/admin/customers' + qs(query));
  setHTML($('#cl'), table([{ t: 'Khách hàng', v: (u) => html`<b>${u.full_name}</b> ${demoTag(u.is_demo)}<div class="xs muted">${u.email}</div>` }, { t: 'SĐT', v: (u) => u.phone || '—' }, { t: 'Booking', num: 1, v: (u) => u.bookings }, { t: 'Chi tiêu', num: 1, v: (u) => money(u.spent || 0) }, { t: 'Yêu cầu DV', num: 1, v: (u) => u.requests },
    { t: 'Đăng ký', v: (u) => fmtDate(u.created_at) }, { t: 'Trạng thái', v: (u) => html`<span class="badge ${u.status === 'active' ? 'ok' : 'err'}">${u.status === 'active' ? 'Hoạt động' : 'Đã khóa'}</span>` }], rows, { onRow: 1 }));
  bindRows($('#cl'), rows, async (u) => {
    const c = await api('/admin/customers/' + u.id);
    const m = modal({ title: c.full_name, wide: true, body: html`<div class="small muted">${c.email} · ${c.phone || 'Chưa có SĐT'} · Đăng ký ${fmtDate(c.created_at)} · Đăng nhập gần nhất ${c.last_login_at ? fmtDateTime(c.last_login_at) : '—'}</div>
      <div class="grid g2 mt"><div><h4>Booking (${c.bookings.length})</h4>${c.bookings.map((b) => html`<div class="row between review-item small"><span><b>${b.code}</b> · ${b.hotel_name}<div class="xs muted">${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${money(b.total)}</div></span>${bookingBadge(b.status, b.status_label)}</div>`)}</div>
      <div><h4>Yêu cầu dịch vụ</h4>${c.requests.length ? c.requests.slice(0, 10).map((r) => html`<div class="row between review-item small"><span>${r.service_name}<div class="xs muted">${r.hotel_name} · ${fmtDateTime(r.created_at)}</div></span>${srBadge(r.status, r.status_label)}</div>`) : html`<p class="small muted">Chưa có.</p>`}
        <h4 class="mt">Ticket hỗ trợ</h4>${c.tickets.length ? c.tickets.map((t) => html`<div class="small review-item">${t.code} – ${t.subject} ${badge(TICKET_ST[t.status])}</div>`) : html`<p class="small muted">Chưa có.</p>`}</div></div>`,
      foot: html`<button class="btn btn-outline" data-close>Đóng</button>${c.status === 'active' ? html`<button class="btn btn-danger" data-lock>Khóa tài khoản</button>` : html`<button class="btn btn-primary" data-unlock>Mở khóa</button>`}` });
    m.querySelector('[data-lock]')?.addEventListener('click', async () => { const r = await confirmDialog({ title: 'Khóa tài khoản ' + c.email, message: 'Khách sẽ bị đăng xuất và không thể đăng nhập. Booking hiện có không bị ảnh hưởng.', danger: true, ok: 'Khóa', input: { label: 'Lý do', required: true } }); if (!r) return; await withBtn(null, () => api('/admin/customers/' + c.id, { method: 'PUT', body: { status: 'locked', reason: r.value } }), { success: 'Đã khóa tài khoản' }); go('#/admin/customers' + qs({ ...query, _: Date.now() })); });
    m.querySelector('[data-unlock]')?.addEventListener('click', async () => { await withBtn(null, () => api('/admin/customers/' + c.id, { method: 'PUT', body: { status: 'active' } }), { success: 'Đã mở khóa' }); closeModal(); go('#/admin/customers' + qs({ ...query, _: Date.now() })); });
  });
});

// ============ BOOKING ============
route('/admin/bookings', async ({ query }) => {
  const page = layout('bookings', 'Booking'); if (!page || !guard(can('bookings'), page)) return;
  const hotels = can('hotels') ? await api('/admin/hotels').catch(() => []) : [];
  setHTML(page, html`<div class="page-head"><h1>Quản lý booking toàn sàn</h1></div>
    <form class="toolbar" id="flt"><input type="search" name="q" placeholder="Mã booking, tên, email…" value="${query.q || ''}"><select name="status"><option value="">Mọi trạng thái booking</option>${Object.entries(state.meta.booking_status).map(([k, t]) => html`<option value="${k}" ${query.status === k ? raw('selected') : ''}>${t}</option>`)}</select>
      <select name="payment"><option value="">Mọi trạng thái thanh toán</option>${Object.entries(state.meta.payment_status).map(([k, t]) => html`<option value="${k}" ${query.payment === k ? raw('selected') : ''}>${t}</option>`)}</select>
      ${hotels.length ? html`<select name="hotel_id"><option value="">Mọi khách sạn</option>${hotels.map((h) => html`<option value="${h.id}" ${String(query.hotel_id) === String(h.id) ? raw('selected') : ''}>${h.name}</option>`)}</select>` : ''}<button class="btn btn-primary btn-sm">Lọc</button></form><div id="bl">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/bookings' + qs(formData(e.target))); });
  const rows = await api('/admin/bookings' + qs(query));
  setHTML($('#bl'), html`<div class="small muted mb">${rows.length} booking (tối đa 400 gần nhất)</div>${table([{ t: 'Mã', v: (b) => html`<b>${b.code}</b> ${demoTag(b.is_demo)}` }, { t: 'Khách', v: (b) => html`${b.contact_name}<div class="xs muted">${b.contact_email}</div>` }, { t: 'Khách sạn', v: (b) => b.hotel_name },
    { t: 'Lưu trú', v: (b) => `${fmtDate(b.checkin)} → ${fmtDate(b.checkout)}` }, { t: 'Tổng', num: 1, v: (b) => money(b.total) }, { t: 'Booking', v: (b) => bookingBadge(b.status, b.status_label) }, { t: 'Thanh toán', v: (b) => html`${payBadge(b.payment_status, b.payment_label)}<div class="xs muted">${METHOD[b.payment_method] || ''}</div>` }, { t: 'Đặt lúc', v: (b) => fmtDateTime(b.created_at) }], rows, { onRow: 1 })}`);
  bindRows($('#bl'), rows, (b) => openBooking(b.code));
  if (query.code) openBooking(query.code);
});
async function openBooking(code) {
  const b = await api('/admin/bookings/' + code);
  const canCancel = ['super_admin', 'ops'].includes(role()) && ['pending', 'confirmed'].includes(b.status);
  const m = modal({ title: 'Booking ' + b.code, wide: true, body: html`<div class="row mb">${bookingBadge(b.status, b.status_label)}${b.payments.map((p) => payBadge(p.status, state.meta.payment_status[p.status]))}${demoTag(b.is_demo)}</div>
    <div class="grid g2"><dl class="kv small"><dt>Khách sạn</dt><dd>${b.hotel.name}</dd><dt>Phòng</dt><dd>${b.room.name} × ${b.rooms_qty} · ${b.policy.plan_name}</dd><dt>Lưu trú</dt><dd>${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} (${b.nights} đêm)</dd><dt>Người đặt</dt><dd>${b.contact_name} · ${b.contact_email} · ${b.contact_phone}</dd>
      <dt>Tạm tính</dt><dd>${money(b.subtotal)}</dd><dt>Giảm giá</dt><dd>${b.discount ? `${money(b.discount)} (${b.voucher_code}, ${b.policy.voucher_funded_by === 'hotel' ? 'KS tài trợ' : 'VIVIA tài trợ'})` : '—'}</dd><dt>Tổng</dt><dd><b>${money(b.total)}</b></dd><dt>Chính sách hủy</dt><dd>${b.policy.cancellation_text}</dd><dt>Hoa hồng</dt><dd>${b.commissions.length ? b.commissions.map((c) => `${money(c.amount)} (${c.rate}%, ${c.status})`).join(', ') : `Chưa ghi nhận – mức ${b.policy.commission_rate}% khi hoàn tất`}</dd></dl>
    <div><h4>Thanh toán</h4>${b.payments.map((p) => html`<div class="small">${METHOD[p.method]} · ${money(p.amount)} · ${state.meta.payment_status[p.status]} ${p.provider_ref ? html`<span class="xs muted">${p.provider_ref}</span>` : ''}</div>`)}
      ${b.refunds_detail.length ? html`<h4 class="mt">Hoàn tiền</h4>${b.refunds_detail.map((r) => html`<div class="small">${money(r.amount)} · ${r.status} · ${r.reason || ''}</div>`)}` : ''}
      <h4 class="mt">Yêu cầu dịch vụ</h4>${b.requests.length ? b.requests.map((r) => html`<div class="row between small">${r.code} · ${r.service_name} ${srBadge(r.status, r.status_label)}</div>`) : html`<p class="small muted">Không có.</p>`}</div></div>
    <h4 class="mt">Lịch sử trạng thái</h4><ul class="timeline">${b.history.map((h) => html`<li><b>${state.meta.booking_status[h.to_status] || h.to_status}</b> <span class="xs muted">${fmtDateTime(h.created_at)} · ${h.actor_name || ''}</span>${h.note ? html`<div class="xs">${h.note}</div>` : ''}</li>`)}</ul>`,
    foot: html`<button class="btn btn-outline" data-close>Đóng</button>${canCancel ? html`<button class="btn btn-danger" data-cancel>Hủy booking (hỗ trợ)</button>` : ''}` });
  m.querySelector('[data-cancel]')?.addEventListener('click', async () => {
    const r = await confirmDialog({ title: 'Hủy booking ' + b.code, message: 'Áp dụng chính sách hủy đã lưu khi đặt. Khách và khách sạn sẽ nhận thông báo; khoản hoàn (nếu có) được tạo chờ xử lý.', danger: true, ok: 'Hủy booking', input: { label: 'Lý do hủy', required: true } });
    if (!r) return; await withBtn(null, () => api(`/admin/bookings/${b.code}/cancel`, { method: 'POST', body: { note: r.value } }), { success: 'Đã hủy booking' }); go('#/admin/bookings' + qs({ _: Date.now() }));
  });
}

// ============ DỊCH VỤ MY STAY ============
route('/admin/services', async ({ query }) => {
  const page = layout('services', 'Dịch vụ My Stay'); if (!page || !guard(can('services'), page)) return;
  setHTML(page, loading());
  const d = await api('/admin/requests' + qs(query));
  setHTML(page, html`<div class="page-head"><div><h1>Giám sát yêu cầu dịch vụ</h1><div class="small muted">VIVIA giám sát chất lượng; khách sạn là bên xử lý yêu cầu.</div></div></div>
    <div class="card mb"><div class="card-head"><h3>Hiệu suất xử lý theo khách sạn</h3></div>${table([{ t: 'Khách sạn', v: (p) => p.hotel_name }, { t: 'Tổng', num: 1, v: (p) => p.total }, { t: 'Hoàn tất', num: 1, v: (p) => p.completed }, { t: 'Từ chối', num: 1, v: (p) => p.rejected },
      { t: 'Quá hạn tiếp nhận (>30′)', num: 1, v: (p) => (p.overdue ? html`<b style="color:var(--err)">${p.overdue}</b>` : 0) }, { t: 'TB phút', num: 1, v: (p) => p.avg_minutes ?? '—' }, { t: 'Đánh giá', num: 1, v: (p) => (p.rating ? p.rating + '/5' : '—') }], d.performance)}</div>
    ${d.complaints.length ? html`<div class="card mb"><div class="card-head"><h3>Khiếu nại dịch vụ</h3><a class="small" href="#/admin/tickets?category=service_complaint">Xử lý tại Hỗ trợ</a></div>${table([{ t: 'Mã', v: (t) => t.code }, { t: 'Tiêu đề', v: (t) => t.subject }, { t: 'Booking', v: (t) => t.booking_code || '—' }, { t: '', v: (t) => badge(TICKET_ST[t.status]) }], d.complaints)}</div>` : ''}
    <form class="toolbar" id="flt"><select name="category"><option value="">Mọi nhóm</option>${Object.entries(state.meta.categories).map(([k, t]) => html`<option value="${k}" ${query.category === k ? raw('selected') : ''}>${t}</option>`)}</select><select name="status"><option value="">Mọi trạng thái</option>${Object.entries(state.meta.sr_status).map(([k, t]) => html`<option value="${k}" ${query.status === k ? raw('selected') : ''}>${t}</option>`)}</select><button class="btn btn-primary btn-sm">Lọc</button></form>
    <div id="rl">${table([{ t: 'Mã', v: (r) => html`<b>${r.code}</b>` }, { t: 'Khách sạn', v: (r) => r.hotel_name }, { t: 'Dịch vụ', v: (r) => html`${r.service_name}<div class="xs muted">${r.category_label}</div>` }, { t: 'Khách / Booking', v: (r) => html`${r.contact_name}<div class="xs muted">${r.booking_code}</div>` },
      { t: 'Gửi lúc', v: (r) => fmtDateTime(r.created_at) }, { t: 'Chi phí', num: 1, v: (r) => (r.confirmed_cost != null ? money(r.confirmed_cost) : r.estimated_cost != null ? money(r.estimated_cost) : '—') }, { t: 'Trạng thái', v: (r) => srBadge(r.status, r.status_label) }], d.requests, { onRow: 1 })}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/services' + qs(formData(e.target))); });
  bindRows($('#rl'), d.requests, async (x) => {
    const r = await api('/admin/requests/' + x.id);
    modal({ title: `${r.code} – ${r.service_name}`, body: html`<dl class="kv small"><dt>Khách sạn</dt><dd>${r.hotel_name}</dd><dt>Booking</dt><dd>${r.booking_code}</dd><dt>Trạng thái</dt><dd>${srBadge(r.status, r.status_label)}</dd><dt>Nội dung</dt><dd>${r.details || '—'}</dd><dt>Đánh giá khách</dt><dd>${r.rating ? `${r.rating}/5 ${r.rating_comment || ''}` : '—'}</dd></dl>
      <h4 class="mt">Lịch sử</h4><ul class="timeline">${r.history.map((h) => html`<li><b>${h.to_label}</b> <span class="xs muted">${fmtDateTime(h.created_at)} · ${h.actor_name}</span>${h.note_to_guest ? html`<div class="xs">Gửi khách: ${h.note_to_guest}</div>` : ''}</li>`)}</ul>` });
  });
});

// ============ GIAO DỊCH ============
route('/admin/transactions', async ({ query }) => {
  const page = layout('transactions', 'Giao dịch & hoa hồng'); if (!page || !guard(can('transactions'), page)) return;
  setHTML(page, loading());
  const d = await api('/admin/transactions' + qs({ period: query.period }));
  const w = can('transactions.write');
  const tab = query.tab || 'rec';
  const prevMonth = (() => { const t = todayVN(); const y = +t.slice(0, 4), mo = +t.slice(5, 7); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; })();
  setHTML(page, html`<div class="page-head"><div><h1>Giao dịch, hoa hồng & đối soát</h1><div class="small muted">Toàn bộ giao dịch là SANDBOX – không phát sinh tiền thật.</div></div>
      <form class="row" id="pf"><input type="month" name="period" value="${d.period || ''}" style="width:auto;height:38px"><input type="hidden" name="tab" value="${tab}"><button class="btn btn-outline btn-sm">Lọc kỳ</button>${d.period ? html`<a class="btn btn-ghost btn-sm" href="#/admin/transactions?tab=${tab}">Tất cả kỳ</a>` : ''}</form></div>
    <div class="grid g5 mb">${statTile('HH đặt phòng', money(d.summary.booking_commission), d.period || 'Tất cả kỳ', 'file')}${statTile('HH dịch vụ', money(d.summary.service_commission), '', 'bell')}${statTile('Phí quảng bá', money(d.summary.ad_fees), 'Đã thanh toán', 'tag')}${statTile('Khách trả trước', money(d.summary.prepaid), 'VIVIA thu hộ', 'dollar')}${statTile('Hoàn tiền chờ xử lý', money(d.summary.refunds_pending), '', 'refresh')}</div>
    <div class="tabs">${[['rec', 'Đối soát'], ['refunds', `Hoàn tiền (${d.refunds.filter((r) => r.status === 'pending').length})`], ['commissions', 'Hoa hồng'], ['payments', 'Thanh toán'], ['ads', 'Phí quảng bá']].map(([k, t]) => html`<a href="#/admin/transactions${qs({ period: d.period, tab: k })}" class="${tab === k ? 'active' : ''}">${t}</a>`)}</div>
    <div id="tc"></div>`);
  $('#pf').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/transactions' + qs(formData(e.target))); });
  const reload = () => go('#/admin/transactions' + qs({ period: d.period, tab, _: Date.now() }));
  const tc = $('#tc');
  if (tab === 'rec') {
    setHTML(tc, html`${w ? html`<form class="card card-pad mb row" id="gen"><b>Tạo / cập nhật bảng đối soát kỳ</b><input type="month" name="period" value="${prevMonth}" style="width:auto;height:38px"><button class="btn btn-primary btn-sm">Tạo đối soát</button><span class="xs muted">Chỉ cập nhật bảng ở trạng thái Nháp. Công nợ = VIVIA thu hộ + phí hủy − hoa hồng.</span></form>` : ''}
      ${table([{ t: 'Kỳ', v: (r) => r.period }, { t: 'Khách sạn', v: (r) => r.hotel_name }, { t: 'Booking', num: 1, v: (r) => r.bookings_count }, { t: 'Giá trị', num: 1, v: (r) => money(r.gross_value) }, { t: 'HH', num: 1, v: (r) => money(r.booking_commission + r.service_commission) }, { t: 'VIVIA thu hộ', num: 1, v: (r) => money(r.collected_by_vivia) },
        { t: 'Công nợ', num: 1, v: (r) => html`<b>${money(Math.abs(r.net_balance))}</b><div class="xs muted">${r.net_balance >= 0 ? 'VIVIA trả KS' : 'KS trả VIVIA'}</div>` }, { t: 'Trạng thái', v: (r) => html`${badge(REC[r.status])}${r.note ? html`<div class="xs muted">${r.note}</div>` : ''}` },
        { t: '', v: (r) => (w ? html`<div class="row nw">${r.status === 'draft' ? html`<button class="btn btn-primary btn-sm" data-rec="${r.id}" data-to="sent">Gửi KS</button>` : ''}${['sent', 'disputed'].includes(r.status) ? html`<button class="btn btn-outline btn-sm" data-rec="${r.id}" data-to="draft">Về nháp</button>` : ''}${r.status === 'confirmed' ? html`<button class="btn btn-primary btn-sm" data-rec="${r.id}" data-to="settled">Đã thanh toán</button>` : ''}</div>` : '') }], d.reconciliations.filter((r) => !d.period || r.period === d.period), { emptyText: 'Chưa có bảng đối soát' })}`);
    $('#gen')?.addEventListener('submit', async (e) => { e.preventDefault(); const r = await withBtn(e.target.querySelector('button'), () => api('/admin/reconciliations/generate', { method: 'POST', body: formData(e.target) })); toast(`Đã tạo/cập nhật đối soát cho ${r.generated} khách sạn`, 'ok'); reload(); });
    on(tc, '[data-rec]', 'click', async (e, b) => { await withBtn(b, () => api('/admin/reconciliations/' + b.dataset.rec, { method: 'PUT', body: { status: b.dataset.to } }), { success: 'Đã cập nhật đối soát' }); reload(); });
  } else if (tab === 'refunds') {
    setHTML(tc, table([{ t: 'Booking', v: (r) => html`<b>${r.code}</b>` }, { t: 'Khách sạn', v: (r) => r.hotel_name }, { t: 'Số tiền', num: 1, v: (r) => money(r.amount) }, { t: 'Lý do', v: (r) => r.reason || '—' }, { t: 'Tạo lúc', v: (r) => fmtDateTime(r.created_at) },
      { t: 'Trạng thái', v: (r) => html`<span class="badge ${r.status === 'completed' ? 'ok' : r.status === 'pending' ? 'warn' : 'err'}">${{ pending: 'Chờ xử lý', completed: 'Đã hoàn', rejected: 'Từ chối' }[r.status]}</span>` },
      { t: '', v: (r) => (w && r.status === 'pending' ? html`<div class="row nw"><button class="btn btn-primary btn-sm" data-ref="${r.id}" data-a="completed">Xác nhận hoàn (sandbox)</button><button class="btn btn-outline btn-sm" data-ref="${r.id}" data-a="rejected">Từ chối</button></div>` : '') }], d.refunds, { emptyText: 'Không có khoản hoàn tiền' }));
    on(tc, '[data-ref]', 'click', async (e, b) => {
      let note; if (b.dataset.a === 'rejected') { const r = await confirmDialog({ title: 'Từ chối hoàn tiền', message: 'Khách sẽ nhận thông báo kèm lý do.', danger: true, input: { label: 'Lý do', required: true } }); if (!r) return; note = r.value; }
      await withBtn(b, () => api('/admin/refunds/' + b.dataset.ref, { method: 'POST', body: { action: b.dataset.a, note } }), { success: 'Đã xử lý hoàn tiền' }); reload();
    });
  } else if (tab === 'commissions') {
    setHTML(tc, table([{ t: 'Kỳ', v: (c) => c.period }, { t: 'Khách sạn', v: (c) => c.hotel_name }, { t: 'Loại', v: (c) => (c.type === 'booking' ? 'Đặt phòng' : 'Dịch vụ') }, { t: 'Tham chiếu', v: (c) => c.booking_code || c.request_code }, { t: 'Cơ sở', num: 1, v: (c) => money(c.base_amount) }, { t: 'Tỷ lệ', num: 1, v: (c) => c.rate + '%' }, { t: 'Hoa hồng', num: 1, v: (c) => money(c.amount) }, { t: '', v: (c) => c.status }], d.commissions));
  } else if (tab === 'payments') {
    setHTML(tc, table([{ t: 'Booking', v: (p) => html`<b>${p.code}</b>` }, { t: 'Khách sạn', v: (p) => p.hotel_name }, { t: 'Phương thức', v: (p) => METHOD[p.method] }, { t: 'Số tiền', num: 1, v: (p) => money(p.amount) }, { t: 'Trạng thái', v: (p) => payBadge(p.status, p.status_label) }, { t: 'Mã GD', v: (p) => p.provider_ref || '—' }, { t: 'Thời gian', v: (p) => fmtDateTime(p.created_at) }], d.payments));
  } else {
    setHTML(tc, table([{ t: 'Khách sạn', v: (a) => a.hotel_name }, { t: 'Gói', v: (a) => a.package_name }, { t: 'Thời gian', v: (a) => `${fmtDate(a.start_date)} → ${fmtDate(a.end_date)}` }, { t: 'Phí', num: 1, v: (a) => money(a.fee) }, { t: 'Thanh toán', v: (a) => html`<span class="badge ${a.payment_status === 'paid' ? 'ok' : 'warn'}">${a.payment_status === 'paid' ? 'Đã thu' : 'Chưa thu'}</span>` }], d.ads, { emptyText: 'Không có' }));
  }
});

// ============ KHUYẾN MÃI, VOUCHER, QUẢNG CÁO ============
const PROMO_TYPE = { new_customer: 'Khách hàng mới', code: 'Mã giảm giá', seasonal: 'Theo mùa', weekend: 'Cuối tuần', hotel: 'Theo khách sạn', package: 'Gói lưu trú' };
const AD_ST = { scheduled: ['Đã lên lịch', 'info'], running: ['Đang chạy', 'ok'], ended: ['Kết thúc', ''], cancelled: ['Đã hủy', 'err'] };
route('/admin/promotions', async ({ query }) => {
  const page = layout('promotions', 'Khuyến mãi & quảng cáo'); if (!page || !guard(can('promotions'), page)) return;
  setHTML(page, loading());
  const d = await api('/admin/promotions');
  const tab = query.tab || 'promos'; const t = todayVN();
  const reload = () => go('#/admin/promotions' + qs({ tab, _: Date.now() }));
  const hotelOpts = (sel) => html`<option value="">Toàn sàn</option>${d.hotels.map((h) => html`<option value="${h.id}" ${String(sel) === String(h.id) ? raw('selected') : ''}>${h.name}</option>`)}`;
  const validity = (x) => (x.valid_to < t ? html`<span class="badge">Hết hạn</span>` : x.valid_from > t ? html`<span class="badge info">Sắp diễn ra</span>` : x.active ? html`<span class="badge ok">Đang chạy</span>` : html`<span class="badge warn">Tạm tắt</span>`);
  setHTML(page, html`<div class="page-head"><h1>Khuyến mãi, voucher & quảng cáo</h1><button class="btn btn-primary" data-new>${icon('plus', 'sm')} ${{ promos: 'Tạo chương trình', vouchers: 'Tạo voucher', ads: 'Bán gói quảng bá' }[tab]}</button></div>
    <div class="tabs">${[['promos', 'Chương trình ưu đãi'], ['vouchers', 'Voucher'], ['ads', 'Gói quảng bá']].map(([k, x]) => html`<a href="#/admin/promotions?tab=${k}" class="${tab === k ? 'active' : ''}">${x}</a>`)}</div><div id="pc"></div>`);
  const pc = $('#pc');
  if (tab === 'promos') {
    setHTML(pc, table([{ t: 'Chương trình', v: (p) => html`<b>${p.title}</b>${p.sponsored ? html` <span class="badge warn">Được tài trợ</span>` : ''}<div class="xs muted">${PROMO_TYPE[p.type]} · ${p.discount_text}${p.voucher_code ? ' · Mã ' + p.voucher_code : ''}</div>` }, { t: 'Phạm vi', v: (p) => p.hotel_name || 'Toàn sàn' },
      { t: 'Thời hạn', v: (p) => `${fmtDate(p.valid_from)} → ${fmtDate(p.valid_to)}` }, { t: 'Xem / Nhấp', num: 1, v: (p) => `${num(p.views)} / ${num(p.clicks)}` }, { t: 'Trạng thái', v: validity }, { t: '', v: (p) => html`<button class="btn btn-ghost btn-sm" data-edit="${p.id}">Sửa</button>` }], d.promotions));
  } else if (tab === 'vouchers') {
    setHTML(pc, table([{ t: 'Mã', v: (v) => html`<b>${v.code}</b><div class="xs muted">${v.title}</div>` }, { t: 'Mức giảm', v: (v) => (v.discount_type === 'percent' ? `${v.discount_value}%${v.max_discount ? ' (tối đa ' + money(v.max_discount) + ')' : ''}` : money(v.discount_value)) }, { t: 'Đơn tối thiểu', num: 1, v: (v) => money(v.min_order) },
      { t: 'Phạm vi', v: (v) => html`${v.hotel_name || 'Toàn sàn'}<div class="xs muted">${v.new_customer_only ? 'Khách mới · ' : ''}${v.weekend_only ? 'Cuối tuần · ' : ''}Tài trợ: ${v.funded_by === 'vivia' ? 'VIVIA' : 'Khách sạn'}</div>` }, { t: 'Đã dùng', num: 1, v: (v) => `${v.used_count}${v.usage_limit ? '/' + v.usage_limit : ''}` },
      { t: 'Thời hạn', v: (v) => `${fmtDate(v.valid_from)} → ${fmtDate(v.valid_to)}` }, { t: 'Trạng thái', v: validity }, { t: '', v: (v) => html`<button class="btn btn-ghost btn-sm" data-edit="${v.id}">Sửa</button>` }], d.vouchers));
  } else {
    setHTML(pc, html`<div class="alert info small mb">${d.ad_package.name}: <b>${money(d.ad_package.fee)}</b> / ${d.ad_package.days} ngày. Vị trí quảng bá được gắn nhãn "Được tài trợ" trên website. Thu phí thực hiện ngoài hệ thống (bản demo chỉ ghi nhận trạng thái).</div>
      ${table([{ t: 'Khách sạn', v: (a) => a.hotel_name }, { t: 'Vị trí', v: (a) => (a.placement === 'home_featured' ? 'Trang chủ – nổi bật' : 'Đầu kết quả tìm kiếm') }, { t: 'Thời gian', v: (a) => `${fmtDate(a.start_date)} → ${fmtDate(a.end_date)}` }, { t: 'Phí', num: 1, v: (a) => money(a.fee) },
        { t: 'Hiển thị / Nhấp', num: 1, v: (a) => `${num(a.impressions)} / ${num(a.clicks)}` }, { t: 'Trạng thái', v: (a) => badge(AD_ST[a.status]) }, { t: 'Thu phí', v: (a) => html`<select data-adpay="${a.id}"><option value="unpaid">Chưa thu</option><option value="paid" ${a.payment_status === 'paid' ? raw('selected') : ''}>Đã thu</option></select>` },
        { t: '', v: (a) => (['scheduled', 'running'].includes(a.status) ? html`<button class="btn btn-ghost btn-sm" data-adcancel="${a.id}">Hủy</button>` : '') }], d.ads)}`);
    on(pc, '[data-adpay]', 'change', async (e, s) => { await withBtn(null, () => api('/admin/ads/' + s.dataset.adpay, { method: 'PUT', body: { payment_status: s.value } }), { success: 'Đã cập nhật thu phí' }); });
    on(pc, '[data-adcancel]', 'click', async (e, b) => { if (!(await confirmDialog({ title: 'Hủy gói quảng bá?', message: 'Khách sạn sẽ không còn hiển thị ở vị trí được tài trợ.', danger: true }))) return; await withBtn(b, () => api('/admin/ads/' + b.dataset.adcancel, { method: 'PUT', body: { status: 'cancelled' } }), { success: 'Đã hủy gói' }); reload(); });
  }
  const promoForm = (p = {}) => {
    const m = modal({ title: p.id ? 'Sửa chương trình' : 'Tạo chương trình ưu đãi', wide: true, body: html`<form id="f" class="form-grid"><label class="field full"><span>Tiêu đề *</span><input name="title" value="${p.title || ''}"></label>
      <label class="field"><span>Loại</span><select name="type">${Object.entries(PROMO_TYPE).map(([k, x]) => html`<option value="${k}" ${p.type === k ? raw('selected') : ''}>${x}</option>`)}</select></label><label class="field"><span>Mức giảm hiển thị *</span><input name="discount_text" value="${p.discount_text || ''}" placeholder="VD: Giảm 15%"></label>
      <label class="field"><span>Khách sạn áp dụng</span><select name="hotel_id">${hotelOpts(p.hotel_id)}</select></label><label class="field"><span>Mã voucher liên kết</span><input name="voucher_code" value="${p.voucher_code || ''}"></label>
      <label class="field"><span>Từ ngày *</span><input type="date" name="valid_from" value="${p.valid_from || t}"></label><label class="field"><span>Đến ngày *</span><input type="date" name="valid_to" value="${p.valid_to || ''}"></label>
      <label class="field full"><span>Mô tả</span><textarea name="description">${p.description || ''}</textarea></label><label class="field full"><span>Điều kiện áp dụng *</span><textarea name="conditions">${p.conditions || ''}</textarea></label>
      <label class="field full"><span>Ảnh (https://images.unsplash.com/…)</span><input name="image" value="${p.image || ''}"></label>
      <label class="check"><input type="checkbox" name="sponsored" ${p.sponsored ? raw('checked') : ''}> Nội dung được tài trợ (hiển thị nhãn)</label><label class="check"><input type="checkbox" name="active" ${p.active ?? 1 ? raw('checked') : ''}> Đang hoạt động</label></form>`,
      foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Lưu</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { await withBtn(e.target, () => api(p.id ? '/admin/promotions/' + p.id : '/admin/promotions', { method: p.id ? 'PUT' : 'POST', body: formData(m.querySelector('#f')) }), { success: 'Đã lưu chương trình' }); closeModal(); reload(); });
  };
  const voucherForm = (v = {}) => {
    const m = modal({ title: v.id ? 'Sửa voucher ' + v.code : 'Tạo voucher', wide: true, body: html`<form id="f" class="form-grid"><label class="field"><span>Mã *</span><input name="code" value="${v.code || ''}" ${v.id ? raw('disabled') : ''} style="text-transform:uppercase"></label><label class="field"><span>Tên voucher *</span><input name="title" value="${v.title || ''}"></label>
      <label class="field"><span>Loại giảm</span><select name="discount_type"><option value="percent">Phần trăm</option><option value="fixed" ${v.discount_type === 'fixed' ? raw('selected') : ''}>Số tiền cố định</option></select></label><label class="field"><span>Mức giảm *</span><input type="number" name="discount_value" value="${v.discount_value || ''}"></label>
      <label class="field"><span>Giảm tối đa (VND)</span><input type="number" name="max_discount" value="${v.max_discount || ''}"></label><label class="field"><span>Đơn tối thiểu (VND)</span><input type="number" name="min_order" value="${v.min_order ?? 0}"></label>
      <label class="field"><span>Khách sạn áp dụng</span><select name="hotel_id">${hotelOpts(v.hotel_id)}</select></label><label class="field"><span>Bên tài trợ giảm giá</span><select name="funded_by"><option value="vivia">VIVIA</option><option value="hotel" ${v.funded_by === 'hotel' ? raw('selected') : ''}>Khách sạn</option></select></label>
      <label class="field"><span>Từ ngày *</span><input type="date" name="valid_from" value="${v.valid_from || t}"></label><label class="field"><span>Đến ngày *</span><input type="date" name="valid_to" value="${v.valid_to || ''}"></label>
      <label class="field"><span>Giới hạn lượt dùng</span><input type="number" name="usage_limit" value="${v.usage_limit || ''}"></label><label class="field full"><span>Mô tả</span><input name="description" value="${v.description || ''}"></label>
      <label class="check"><input type="checkbox" name="new_customer_only" ${v.new_customer_only ? raw('checked') : ''}> Chỉ khách hàng mới</label><label class="check"><input type="checkbox" name="weekend_only" ${v.weekend_only ? raw('checked') : ''}> Chỉ lưu trú cuối tuần</label><label class="check"><input type="checkbox" name="active" ${v.active ?? 1 ? raw('checked') : ''}> Đang hoạt động</label></form>
      <p class="xs muted">Voucher do VIVIA tài trợ: hoa hồng tính trên giá trước giảm. Voucher khách sạn tài trợ: tính trên giá sau giảm.</p>`, foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Lưu</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { await withBtn(e.target, () => api(v.id ? '/admin/vouchers/' + v.id : '/admin/vouchers', { method: v.id ? 'PUT' : 'POST', body: formData(m.querySelector('#f')) }), { success: 'Đã lưu voucher' }); closeModal(); reload(); });
  };
  const adForm = () => {
    const m = modal({ title: 'Bán gói quảng bá', body: html`<form id="f" class="stack"><div class="alert info small">${d.ad_package.name} – ${money(d.ad_package.fee)} / ${d.ad_package.days} ngày</div><label class="field"><span>Khách sạn</span><select name="hotel_id">${d.hotels.map((h) => html`<option value="${h.id}">${h.name}</option>`)}</select></label>
      <label class="field"><span>Vị trí</span><select name="placement"><option value="home_featured">Trang chủ – khách sạn nổi bật</option><option value="search_top">Đầu kết quả tìm kiếm</option></select></label><label class="field"><span>Ngày bắt đầu</span><input type="date" name="start_date" min="${t}" value="${t}"></label>
      <label class="check"><input type="checkbox" name="paid"> Đã thu phí</label></form>`, foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Tạo gói</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { await withBtn(e.target, () => api('/admin/ads', { method: 'POST', body: formData(m.querySelector('#f')) }), { success: 'Đã tạo gói quảng bá' }); closeModal(); reload(); });
  };
  on(page, '[data-new]', 'click', () => (tab === 'promos' ? promoForm() : tab === 'vouchers' ? voucherForm() : adForm()));
  on(page, '[data-edit]', 'click', (e, b) => (tab === 'promos' ? promoForm(d.promotions.find((p) => p.id === +b.dataset.edit)) : voucherForm(d.vouchers.find((v) => v.id === +b.dataset.edit))));
});

// ============ CMS ============
route('/admin/cms', async ({ query }) => {
  const page = layout('cms', 'Nội dung website'); if (!page || !guard(can('cms'), page)) return;
  setHTML(page, loading());
  const d = await api('/admin/cms');
  const tab = query.tab || 'home';
  const c = (k) => d.content[k]?.value;
  const meta = (k) => (d.content[k] ? html`<span class="xs muted">Cập nhật ${fmtDateTime(d.content[k].updated_at)} · ${d.content[k].updated_by}</span>` : '');
  const save = async (key, value, btn) => { await withBtn(btn, () => api('/admin/cms/' + key, { method: 'PUT', body: { value } }), { success: 'Đã lưu – nội dung hiển thị ngay trên website' }); };
  setHTML(page, html`<div class="page-head"><h1>Quản lý nội dung website</h1><a class="btn btn-outline btn-sm" href="#/" target="_blank">Xem website</a></div>
    <div class="tabs">${[['home', 'Trang chủ'], ['destinations', 'Điểm đến'], ['faq', 'Câu hỏi thường gặp'], ['pages', 'Trang thông tin'], ['advanced', 'Nâng cao (JSON)']].map(([k, x]) => html`<a href="#/admin/cms?tab=${k}" class="${tab === k ? 'active' : ''}">${x}</a>`)}</div><div id="cc"></div>`);
  const cc = $('#cc');
  if (tab === 'home') {
    const h = c('hero') || {}, mi = c('mystay_intro') || {}, seo = c('seo') || {};
    setHTML(cc, html`<form class="card card-pad mb" id="hero"><div class="row between"><h3>Hero trang chủ</h3>${meta('hero')}</div><div class="form-grid"><label class="field full"><span>Tiêu đề</span><input name="title" value="${h.title || ''}"></label><label class="field full"><span>Mô tả</span><textarea name="subtitle">${h.subtitle || ''}</textarea></label><label class="field full"><span>Ảnh nền</span><input name="image" value="${h.image || ''}"></label></div><button class="btn btn-primary mt">Lưu hero</button></form>
      <form class="card card-pad mb" id="mi"><div class="row between"><h3>Giới thiệu My Stay</h3>${meta('mystay_intro')}</div><div class="form-grid"><label class="field full"><span>Tiêu đề</span><input name="title" value="${mi.title || ''}"></label><label class="field full"><span>Nội dung</span><textarea name="text">${mi.text || ''}</textarea></label></div><button class="btn btn-primary mt">Lưu</button></form>
      <form class="card card-pad mb" id="seo"><div class="row between"><h3>SEO cơ bản</h3>${meta('seo')}</div><div class="form-grid"><label class="field full"><span>Tiêu đề trang</span><input name="title" value="${seo.title || ''}"></label><label class="field full"><span>Mô tả</span><textarea name="description">${seo.description || ''}</textarea></label></div><button class="btn btn-primary mt">Lưu</button></form>
      <div class="card card-pad"><h3>Khách sạn nổi bật trên trang chủ</h3><p class="small muted">Bật/tắt cờ nổi bật của từng khách sạn (gói quảng bá đang chạy được ưu tiên hiển thị và gắn nhãn tài trợ).</p><div class="grid g3">${d.hotels.map((x) => html`<label class="check"><input type="checkbox" data-feat="${x.id}" ${x.featured ? raw('checked') : ''}> ${x.name}</label>`)}</div></div>`);
    const bindObj = (id, key, base) => $('#' + id).addEventListener('submit', (e) => { e.preventDefault(); save(key, { ...base, ...formData(e.target) }, e.target.querySelector('button')); });
    bindObj('hero', 'hero', h); bindObj('mi', 'mystay_intro', mi); bindObj('seo', 'seo', seo);
    on(cc, '[data-feat]', 'change', async (e, x) => { await withBtn(null, () => api('/admin/hotels/' + x.dataset.feat, { method: 'PUT', body: { featured: x.checked } }), { success: 'Đã cập nhật' }).catch(() => { x.checked = !x.checked; }); });
  } else if (tab === 'destinations') {
    setHTML(cc, html`<div class="stack">${d.destinations.map((x) => html`<form class="card card-pad" data-dest="${x.slug}"><div class="row between"><h3>${x.name}</h3><a class="small" href="#/destination/${x.slug}" target="_blank">Xem trang</a></div><div class="form-grid">
      <label class="field full"><span>Mô tả ngắn</span><input name="short_description" value="${x.short_description || ''}"></label><label class="field full"><span>Giới thiệu</span><textarea name="description">${x.description || ''}</textarea></label>
      <label class="field"><span>Ảnh</span><input name="image" value="${x.image || ''}"></label><label class="field"><span>Thứ tự</span><input type="number" name="sort" value="${x.sort}"></label><label class="check"><input type="checkbox" name="featured" ${x.featured ? raw('checked') : ''}> Hiển thị trên trang chủ</label></div><button class="btn btn-primary btn-sm mt">Lưu</button></form>`)}</div>`);
    on(cc, '[data-dest]', 'submit', async (e, f) => { e.preventDefault(); await withBtn(f.querySelector('button'), () => api('/admin/destinations/' + f.dataset.dest, { method: 'PUT', body: formData(f) }), { success: 'Đã lưu điểm đến' }); });
  } else if (tab === 'faq') {
    let faq = [...(c('faq') || [])];
    const draw = () => setHTML(cc, html`<div class="card card-pad"><div class="row between"><h3>Câu hỏi thường gặp (${faq.length})</h3>${meta('faq')}</div><div class="stack mt" id="fl">${faq.map((f, i) => html`<div class="card card-pad" data-i="${i}"><div class="form-grid"><label class="field"><span>Nhóm</span><input data-k="group" value="${f.group}"></label><label class="field"><span>Câu hỏi</span><input data-k="q" value="${f.q}"></label><label class="field full"><span>Trả lời</span><textarea data-k="a">${f.a}</textarea></label></div><button class="btn btn-ghost btn-sm" data-del="${i}">${icon('x', 'sm')} Xóa câu hỏi</button></div>`)}</div>
      <div class="row mt"><button class="btn btn-outline" data-add>${icon('plus', 'sm')} Thêm câu hỏi</button><button class="btn btn-primary" data-savefaq>Lưu FAQ</button></div></div>`);
    const collect = () => { faq = [...cc.querySelectorAll('[data-i]')].map((el) => Object.fromEntries([...el.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value.trim()]))); };
    draw();
    on(cc, '[data-add]', 'click', () => { collect(); faq.push({ group: 'Đặt phòng', q: '', a: '' }); draw(); });
    on(cc, '[data-del]', 'click', (e, b) => { collect(); faq.splice(+b.dataset.del, 1); draw(); });
    on(cc, '[data-savefaq]', 'click', (e, b) => { collect(); if (faq.some((f) => !f.q || !f.a)) return toast('Câu hỏi và trả lời không được để trống', 'err'); save('faq', faq, b); });
  } else if (tab === 'pages') {
    const pages = c('pages') || {}; const key = query.page || Object.keys(pages)[0];
    setHTML(cc, html`<div class="row mb">${Object.entries(pages).map(([k, p]) => html`<a class="chip ${k === key ? 'active' : ''}" href="#/admin/cms?tab=pages&page=${k}">${p.title}</a>`)}</div>
      <form class="card card-pad" id="pg"><div class="row between"><h3>${pages[key]?.title}</h3><a class="small" href="#/page/${key}" target="_blank">Xem trang</a></div><label class="field"><span>Tiêu đề</span><input name="title" value="${pages[key]?.title || ''}"></label><label class="field mt"><span>Nội dung (xuống dòng để tách đoạn)</span><textarea name="body" rows="14">${pages[key]?.body || ''}</textarea></label>
      <p class="xs muted">Nội dung pháp lý mẫu cần được rà soát trước khi vận hành chính thức.</p><button class="btn btn-primary mt">Lưu trang</button></form>`);
    $('#pg').addEventListener('submit', (e) => { e.preventDefault(); save('pages', { ...pages, [key]: formData(e.target) }, e.target.querySelector('button')); });
  } else {
    const keys = ['banners', 'why', 'footer', 'articles'];
    setHTML(cc, html`<div class="alert warn small mb">Chỉnh sửa trực tiếp dữ liệu JSON. Hệ thống kiểm tra cú pháp trước khi lưu.</div><div class="stack">${keys.map((k) => html`<form class="card card-pad" data-json="${k}"><div class="row between"><h3>${{ banners: 'Banner khuyến mãi', why: 'Vì sao chọn VIVIA', footer: 'Footer', articles: 'Bài viết / cẩm nang' }[k]}</h3>${meta(k)}</div><textarea name="v" rows="8" style="font-family:monospace;font-size:12px">${JSON.stringify(c(k), null, 2)}</textarea><button class="btn btn-primary btn-sm mt">Lưu</button></form>`)}</div>`);
    on(cc, '[data-json]', 'submit', (e, f) => { e.preventDefault(); let v; try { v = JSON.parse(f.v.value); } catch (err) { return toast('JSON không hợp lệ: ' + err.message, 'err'); } save(f.dataset.json, v, f.querySelector('button')); });
  }
});

// ============ HỖ TRỢ ============
route('/admin/tickets', async ({ query }) => {
  const page = layout('tickets', 'Hỗ trợ khách hàng'); if (!page || !guard(can('support'), page)) return;
  setHTML(page, loading());
  const rows = await api('/admin/tickets' + qs(query));
  setHTML(page, html`<div class="page-head"><h1>Yêu cầu hỗ trợ</h1></div>
    <form class="toolbar" id="flt"><select name="status"><option value="">Mọi trạng thái</option>${Object.entries(TICKET_ST).map(([k, [x]]) => html`<option value="${k}" ${query.status === k ? raw('selected') : ''}>${x}</option>`)}</select><select name="category"><option value="">Mọi chủ đề</option>${Object.entries(TICKET_CAT).map(([k, x]) => html`<option value="${k}" ${query.category === k ? raw('selected') : ''}>${x}</option>`)}</select><button class="btn btn-primary btn-sm">Lọc</button></form>
    <div id="tl">${table([{ t: 'Mã', v: (x) => html`<b>${x.code}</b>` }, { t: 'Tiêu đề', v: (x) => html`${x.subject}<div class="xs muted">${x.name} · ${x.email}</div>` }, { t: 'Chủ đề', v: (x) => TICKET_CAT[x.category] }, { t: 'Booking / KS', v: (x) => html`${x.booking_code || '—'}<div class="xs muted">${x.hotel_name || ''}</div>` },
      { t: 'Ưu tiên', v: (x) => html`<span class="badge ${x.priority === 'high' ? 'err' : ''}">${{ low: 'Thấp', normal: 'Thường', high: 'Cao' }[x.priority]}</span>` }, { t: 'Trạng thái', v: (x) => badge(TICKET_ST[x.status]) }, { t: 'Cập nhật', v: (x) => timeAgo(x.updated_at) }], rows, { onRow: 1, emptyText: 'Không có yêu cầu hỗ trợ' })}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/tickets' + qs(formData(e.target))); });
  const open = async (code) => {
    const x = await api('/admin/tickets/' + code);
    const m = modal({ title: `${x.code} – ${x.subject}`, wide: true, body: html`<div class="small muted mb">${x.name} · ${x.email} · ${TICKET_CAT[x.category]}${x.booking_code ? ' · Booking ' + x.booking_code : ''}${x.hotel_name ? ' · ' + x.hotel_name : ''}</div>
      <div class="stack">${x.messages.map((mm) => html`<div class="card card-pad" style="${mm.is_staff ? 'background:var(--brand-50)' : ''}"><div class="xs muted">${mm.author_name} · ${fmtDateTime(mm.created_at)}</div><div class="small" style="white-space:pre-wrap">${mm.message}</div></div>`)}</div>
      <form id="rp" class="stack mt"><label class="field"><span>Phản hồi khách hàng</span><textarea name="message" rows="3"></textarea></label><div class="row"><label class="field"><span>Trạng thái</span><select name="status">${Object.entries(TICKET_ST).map(([k, [y]]) => html`<option value="${k}" ${x.status === k ? raw('selected') : ''}>${y}</option>`)}</select></label>
        <label class="field"><span>Ưu tiên</span><select name="priority">${[['low', 'Thấp'], ['normal', 'Thường'], ['high', 'Cao']].map(([k, y]) => html`<option value="${k}" ${x.priority === k ? raw('selected') : ''}>${y}</option>`)}</select></label></div><button class="btn btn-primary">Gửi / cập nhật</button></form>
      ${x.booking_code && can('bookings') ? html`<a class="btn btn-ghost btn-sm mt" href="#/admin/bookings?code=${x.booking_code}">Mở booking ${x.booking_code}</a>` : ''}` });
    m.querySelector('#rp').addEventListener('submit', async (e) => { e.preventDefault(); const v = formData(e.target); await withBtn(e.target.querySelector('button'), () => api('/admin/tickets/' + x.code, { method: 'POST', body: v }), { success: v.message ? 'Đã gửi phản hồi – khách nhận thông báo' : 'Đã cập nhật' }); go('#/admin/tickets' + qs({ ...query, _: Date.now() })); });
  };
  bindRows($('#tl'), rows, (x) => open(x.code));
});

// ============ ĐÁNH GIÁ ============
route('/admin/reviews', async ({ query }) => {
  const page = layout('reviews', 'Kiểm duyệt đánh giá'); if (!page || !guard(can('reviews'), page)) return;
  setHTML(page, loading());
  const rows = await api('/admin/reviews' + qs(query));
  const ST = { pending: ['Chờ duyệt', 'warn'], published: ['Đã đăng', 'ok'], hidden: ['Đã ẩn', 'err'] };
  setHTML(page, html`<div class="page-head"><div><h1>Kiểm duyệt đánh giá</h1><div class="small muted">Chỉ khách có booking hoàn tất mới được đánh giá. Đánh giá mới chờ duyệt trước khi hiển thị.</div></div></div>
    <div class="row mb">${[['', 'Tất cả'], ['pending', 'Chờ duyệt'], ['published', 'Đã đăng'], ['hidden', 'Đã ẩn']].map(([k, x]) => html`<a class="chip ${(query.status || '') === k ? 'active' : ''}" href="#/admin/reviews${qs({ status: k })}">${x}</a>`)}</div>
    <div class="card card-pad">${rows.length ? rows.map((r) => html`<div class="review-item"><div class="row between"><span><b>${r.author_name}</b> → ${r.hotel_name} <span class="xs muted">${fmtDate(r.created_at)}</span> ${demoTag(r.is_demo)}</span><span class="row nw"><span class="score">${String(r.rating).replace('.', ',')}</span>${badge(ST[r.status])}</span></div>
      ${r.title ? html`<h4 class="mt">${r.title}</h4>` : ''}<p class="small">${r.content}</p><div class="row">${r.status !== 'published' ? html`<button class="btn btn-primary btn-sm" data-rv="${r.id}" data-st="published">Duyệt đăng</button>` : ''}${r.status !== 'hidden' ? html`<button class="btn btn-outline btn-sm" data-rv="${r.id}" data-st="hidden">Ẩn</button>` : ''}</div></div>`) : empty('Không có đánh giá')}</div>`);
  on(page, '[data-rv]', 'click', async (e, b) => {
    let reason; if (b.dataset.st === 'hidden') { const r = await confirmDialog({ title: 'Ẩn đánh giá', message: 'Người viết sẽ nhận thông báo kèm lý do.', input: { label: 'Lý do (vi phạm tiêu chuẩn nào)', required: true } }); if (!r) return; reason = r.value; }
    await withBtn(b, () => api('/admin/reviews/' + b.dataset.rv, { method: 'PUT', body: { status: b.dataset.st, reason } }), { success: 'Đã cập nhật đánh giá' }); go('#/admin/reviews' + qs({ ...query, _: Date.now() }));
  });
});

// ============ BÁO CÁO ============
route('/admin/reports', async () => {
  const page = layout('reports', 'Báo cáo'); if (!page || !guard(can('reports'), page)) return;
  setHTML(page, loading());
  const d = await api('/admin/reports');
  const last = d.business.slice(-12);
  setHTML(page, html`<div class="page-head"><div><h1>Báo cáo</h1><div class="small muted">Theo tháng nhận phòng · Dữ liệu DEMO</div></div></div>
    <div class="grid g2"><div class="card"><div class="card-head"><h3>GMV theo tháng</h3></div><div class="card-body">${barChart({ data: last, label: (x) => monthLabel(x.period), value: (x) => x.gmv || 0, format: money, title: 'GMV' })}</div></div>
      <div class="card"><div class="card-head"><h3>Hoa hồng ghi nhận theo tháng</h3></div><div class="card-body">${barChart({ data: last, label: (x) => monthLabel(x.period), value: (x) => x.commission || 0, format: money, title: 'Hoa hồng' })}</div></div>
      <div class="card"><div class="card-head"><h3>GMV theo điểm đến</h3></div><div class="card-body">${hbars(d.by_city, { label: (x) => x.city, value: (x) => x.gmv || 0, format: money })}</div></div>
      <div class="card"><div class="card-head"><h3>Khách hàng đăng ký mới</h3></div><div class="card-body">${barChart({ data: d.marketing.signups.slice(-12), label: (x) => monthLabel(x.period), value: (x) => x.n, title: 'Đăng ký' })}</div></div>
      <div class="card"><div class="card-head"><h3>Hiệu quả voucher</h3></div>${table([{ t: 'Mã', v: (v) => v.code }, { t: 'Đã dùng', num: 1, v: (v) => `${v.used_count}${v.usage_limit ? '/' + v.usage_limit : ''}` }, { t: 'Tổng giảm', num: 1, v: (v) => money(v.discount_total || 0) }], d.marketing.vouchers)}</div>
      <div class="card"><div class="card-head"><h3>Chương trình ưu đãi</h3></div>${table([{ t: 'Chương trình', v: (p) => html`${p.title}${p.sponsored ? html` <span class="badge warn">Tài trợ</span>` : ''}` }, { t: 'Xem', num: 1, v: (p) => num(p.views) }, { t: 'Nhấp', num: 1, v: (p) => num(p.clicks) }, { t: 'CTR', num: 1, v: (p) => (p.views ? ((p.clicks / p.views) * 100).toFixed(1) + '%' : '—') }], d.marketing.promotions)}</div>
      <div class="card"><div class="card-head"><h3>Chất lượng dịch vụ My Stay</h3></div>${table([{ t: 'Nhóm', v: (x) => x.category_label }, { t: 'Tổng', num: 1, v: (x) => x.total }, { t: 'Hoàn tất', num: 1, v: (x) => x.completed }, { t: 'Từ chối', num: 1, v: (x) => x.rejected }, { t: 'TB phút', num: 1, v: (x) => x.avg_minutes ?? '—' }, { t: 'Đánh giá', num: 1, v: (x) => (x.rating ? x.rating + '/5' : '—') }], d.quality)}</div>
      <div class="card"><div class="card-head"><h3>Hiệu suất khách sạn</h3></div>${table([{ t: 'Khách sạn', v: (h) => h.name }, { t: 'Booking', num: 1, v: (h) => h.bookings }, { t: 'Tỷ lệ hủy', num: 1, v: (h) => (h.bookings ? Math.round((h.cancelled / h.bookings) * 100) + '%' : '—') }, { t: 'Điểm', num: 1, v: (h) => h.rating ?? '—' }, { t: 'Yêu cầu DV', num: 1, v: (h) => h.requests }], d.hotels)}</div></div>
    <div class="card mt"><div class="card-head"><h3>Bảng số liệu kinh doanh theo tháng</h3></div>${table([{ t: 'Tháng', v: (x) => x.period }, { t: 'Booking', num: 1, v: (x) => x.bookings }, { t: 'Hủy', num: 1, v: (x) => x.cancelled }, { t: 'GMV', num: 1, v: (x) => money(x.gmv || 0) }, { t: 'Hoa hồng', num: 1, v: (x) => money(x.commission || 0) }], d.business)}</div>`);
});

// ============ NHÂN SỰ, NHẬT KÝ, CÀI ĐẶT ============
route('/admin/users', async () => {
  const page = layout('users', 'Nhân sự & phân quyền'); if (!page || !guard(isSuper(), page)) return;
  setHTML(page, loading());
  const d = await api('/admin/users');
  const PL = { overview: 'Tổng quan', hotels: 'Đối tác', customers: 'Khách hàng', bookings: 'Booking', services: 'Dịch vụ', support: 'Hỗ trợ', reviews: 'Đánh giá', reports: 'Báo cáo', transactions: 'Giao dịch (xem)', 'transactions.write': 'Giao dịch (xử lý)', promotions: 'Khuyến mãi', cms: 'Nội dung', '*': 'Toàn quyền' };
  setHTML(page, html`<div class="page-head"><h1>Nhân sự VIVIA & phân quyền</h1><button class="btn btn-primary" data-new>${icon('plus', 'sm')} Thêm tài khoản quản trị</button></div>
    ${table([{ t: 'Họ tên', v: (u) => html`<b>${u.full_name}</b><div class="xs muted">${u.email}</div>` }, { t: 'Vai trò', v: (u) => html`<select data-role="${u.id}" ${u.id === state.me.user.id ? raw('disabled') : ''}>${Object.entries(d.roles).map(([k, x]) => html`<option value="${k}" ${u.admin_role === k ? raw('selected') : ''}>${x}</option>`)}</select>` },
      { t: 'Đăng nhập gần nhất', v: (u) => (u.last_login_at ? fmtDateTime(u.last_login_at) : '—') }, { t: 'Trạng thái', v: (u) => html`<span class="badge ${u.status === 'active' ? 'ok' : 'err'}">${u.status === 'active' ? 'Hoạt động' : 'Đã khóa'}</span>` },
      { t: '', v: (u) => (u.id === state.me.user.id ? html`<span class="xs muted">Bạn</span>` : html`<button class="btn btn-ghost btn-sm" data-lock="${u.id}" data-st="${u.status === 'active' ? 'locked' : 'active'}">${u.status === 'active' ? 'Khóa' : 'Mở khóa'}</button>`) }], d.users)}
    <div class="card card-pad mt"><h3>Ma trận quyền theo vai trò</h3><div class="grid g2">${Object.entries(d.permissions).map(([k, ps]) => html`<div><b>${d.roles[k]}</b><div class="row mt" style="gap:4px">${ps.map((p) => html`<span class="tag">${PL[p] || p}</span>`)}</div></div>`)}</div></div>`);
  on(page, '[data-role]', 'change', async (e, s) => { await withBtn(null, () => api('/admin/users/' + s.dataset.role, { method: 'PUT', body: { admin_role: s.value } }), { success: 'Đã đổi vai trò' }); });
  on(page, '[data-lock]', 'click', async (e, b) => { await withBtn(b, () => api('/admin/users/' + b.dataset.lock, { method: 'PUT', body: { status: b.dataset.st } }), { success: 'Đã cập nhật' }); go('#/admin/users?_=' + Date.now()); });
  on(page, '[data-new]', 'click', () => {
    const m = modal({ title: 'Thêm tài khoản quản trị', body: html`<form id="f" class="stack" novalidate><label class="field"><span>Họ tên</span><input name="full_name"></label><label class="field"><span>Email</span><input type="email" name="email"></label><label class="field"><span>Mật khẩu tạm</span><input name="password"></label>
      <label class="field"><span>Vai trò</span><select name="admin_role">${Object.entries(d.roles).map(([k, x]) => html`<option value="${k}" ${k === 'ops' ? raw('selected') : ''}>${x}</option>`)}</select></label></form>`, foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Tạo</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { const f = m.querySelector('#f'); if (!validate(f, { full_name: R.required('họ tên'), email: R.email, password: R.password })) return; await withBtn(e.target, () => api('/admin/users', { method: 'POST', body: formData(f) }), { success: 'Đã tạo tài khoản' }); closeModal(); go('#/admin/users?_=' + Date.now()); });
  });
});
route('/admin/audit', async ({ query }) => {
  const page = layout('audit', 'Nhật ký hệ thống'); if (!page || !guard(isSuper(), page)) return;
  setHTML(page, html`<div class="page-head"><div><h1>Nhật ký hệ thống</h1><div class="small muted">Ghi lại thao tác quan trọng: đăng nhập, booking, thanh toán, hoàn tiền, phân quyền, nội dung…</div></div></div>
    <form class="toolbar" id="flt"><input type="search" name="q" placeholder="Hành động, người thực hiện, mã đối tượng…" value="${query.q || ''}"><button class="btn btn-primary btn-sm">Tìm</button></form><div id="al">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/admin/audit' + qs(formData(e.target))); });
  const rows = await api('/admin/audit' + qs(query));
  setHTML($('#al'), table([{ t: 'Thời gian', v: (a) => fmtDateTime(a.created_at) }, { t: 'Người thực hiện', v: (a) => html`${a.actor_name || '—'}<div class="xs muted">${a.actor_role || ''}</div>` }, { t: 'Hành động', v: (a) => html`<code>${a.action}</code>` }, { t: 'Đối tượng', v: (a) => `${a.entity || ''} ${a.entity_id || ''}` }, { t: 'Chi tiết', v: (a) => html`<span class="xs muted">${(a.detail || '').slice(0, 160)}</span>` }, { t: 'IP', v: (a) => html`<span class="xs muted">${a.ip || ''}</span>` }], rows));
});
route('/admin/settings', async () => {
  const page = layout('settings', 'Cài đặt hệ thống'); if (!page || !guard(isSuper(), page)) return;
  setHTML(page, loading());
  const s = await api('/admin/settings');
  const ap = s.ad_package || {}, sc = s.support_contact || {};
  setHTML(page, html`<div class="page-head"><h1>Cài đặt hệ thống</h1></div>
    <form id="st" class="stack"><div class="card card-pad"><h3>Hoa hồng & quảng bá</h3><div class="form-grid"><label class="field"><span>Hoa hồng cơ sở cho đối tác mới (%)</span><input type="number" name="default_commission" min="18" max="20" step="0.5" value="${s.default_commission}"><div class="hint">Khung đàm phán 18–20%. Mức riêng từng khách sạn chỉnh tại hồ sơ đối tác.</div></label>
      <label class="field"><span>Tên gói quảng bá</span><input name="ap_name" value="${ap.name || ''}"></label><label class="field"><span>Phí gói (VND)</span><input type="number" name="ap_fee" value="${ap.fee}"></label><label class="field"><span>Số ngày</span><input type="number" name="ap_days" value="${ap.days}"></label></div></div>
    <div class="card card-pad"><h3>Liên hệ hỗ trợ</h3><div class="form-grid"><label class="field"><span>Hotline</span><input name="hotline" value="${sc.hotline || ''}"></label><label class="field"><span>Email</span><input name="email" value="${sc.email || ''}"></label><label class="field"><span>Giờ hỗ trợ</span><input name="hours" value="${sc.hours || ''}"></label></div></div>
    <div class="card card-pad"><h3>Chế độ vận hành</h3><dl class="kv small"><dt>Chế độ dữ liệu</dt><dd>${s.demo_mode ? 'DEMO – dữ liệu mẫu được gắn nhãn' : 'Thật'}</dd><dt>Thanh toán</dt><dd>${s.payment_mode === 'sandbox' ? 'SANDBOX – chưa kết nối cổng thanh toán thật' : s.payment_mode}</dd><dt>Gửi email</dt><dd>${s.email_integration ? 'Đã tích hợp' : 'Chưa tích hợp – mã xác minh hiển thị trên màn hình (chỉ bản demo)'}</dd></dl>
      <p class="xs muted">Chuyển sang vận hành thật cần tích hợp cổng thanh toán, dịch vụ email/SMS và rà soát pháp lý – không thể bật từ giao diện.</p></div>
    <div><button class="btn btn-primary btn-lg">Lưu cài đặt</button></div></form>`);
  $('#st').addEventListener('submit', async (e) => {
    e.preventDefault(); const v = formData(e.target);
    await withBtn(e.target.querySelector('.btn-lg'), () => api('/admin/settings', { method: 'PUT', body: { default_commission: +v.default_commission, ad_package: { name: v.ap_name, fee: +v.ap_fee, days: +v.ap_days }, support_contact: { hotline: v.hotline, email: v.email, hours: v.hours } } }), { success: 'Đã lưu cài đặt' });
  });
});
