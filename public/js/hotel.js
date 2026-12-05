// Hotel Dashboard – khách sạn quản lý phòng, giá, booking, yêu cầu dịch vụ
import {
  html, raw, icon, state, api, $, $$, on, setHTML, go, qs, route, money, num, fmtDate, fmtDateTime, fmtPref, todayVN, addDays, timeAgo, toast, loading, empty, withBtn, formData,
  modal, closeModal, confirmDialog, bookingBadge, payBadge, srBadge, CAT_ICON, demoTag, barChart, hbars, monthLabel, shortMoney, validate, R,
} from './core.js';
import { dashLayout, statTile, table, bindRows } from './dash.js';

const can = (p) => state.me?.staff?.permissions?.includes(p);
const canReq = () => state.me?.staff?.permissions?.some((p) => p.startsWith('requests:'));
const isMgr = () => state.me?.staff?.department === 'manager';
let reqTimer = null;
window.addEventListener('hashchange', () => { clearInterval(reqTimer); reqTimer = null; });

function layout(active, title) {
  if (!state.me?.user) { go('#/login' + qs({ next: location.hash })); return null; }
  if (!state.me.staff) { setHTML($('#app'), html`<div class="container"><div class="alert warn mt-lg">${icon('lock')} Hotel Dashboard chỉ dành cho nhân viên khách sạn. <a href="#/">Về trang chủ</a></div></div>`); return null; }
  const nav = [
    can('overview') && { key: 'overview', href: '#/hd', icon: 'home', text: 'Tổng quan' },
    { label: 'Vận hành' },
    can('reservations') && { key: 'reservations', href: '#/hd/reservations', icon: 'calendar', text: 'Đặt phòng' },
    canReq() && { key: 'requests', href: '#/hd/requests', icon: 'bell', text: 'Yêu cầu dịch vụ' },
    can('guests') && { key: 'guests', href: '#/hd/guests', icon: 'users', text: 'Khách hàng' },
    (can('rooms') || can('rates') || can('services')) && { label: 'Sản phẩm' },
    can('rooms') && { key: 'rooms', href: '#/hd/rooms', icon: 'bed', text: 'Quản lý phòng' },
    can('rates') && { key: 'rates', href: '#/hd/rates', icon: 'dollar', text: 'Giá & tình trạng phòng' },
    can('services') && { key: 'services', href: '#/hd/services', icon: 'grid', text: 'Danh mục dịch vụ' },
    (can('reviews') || can('finance') || can('reports')) && { label: 'Kinh doanh' },
    can('reviews') && { key: 'reviews', href: '#/hd/reviews', icon: 'star', text: 'Đánh giá' },
    can('finance') && { key: 'finance', href: '#/hd/finance', icon: 'file', text: 'Tài chính & đối soát' },
    can('reports') && { key: 'reports', href: '#/hd/reports', icon: 'chart', text: 'Báo cáo' },
    (can('staff') || can('settings')) && { label: 'Quản trị' },
    can('staff') && { key: 'staff', href: '#/hd/staff', icon: 'key', text: 'Nhân viên & phân quyền' },
    can('settings') && { key: 'settings', href: '#/hd/settings', icon: 'settings', text: 'Cài đặt khách sạn' },
  ].filter(Boolean);
  return dashLayout({ area: 'hotel', nav, active, title, subtitle: state.me.staff.hotel.name });
}
const guard = (perm, page) => { if (perm && !perm()) { setHTML(page, html`<div class="card">${empty('Không có quyền truy cập', 'Bộ phận của bạn không được phân quyền chức năng này.')}</div>`); return false; } return true; };

// ============ TỔNG QUAN ============
route('/hd', async () => {
  const page = layout('overview', 'Tổng quan'); if (!page) return;
  setHTML(page, loading());
  const d = await api('/hotel/overview');
  const b = d.bookings;
  setHTML(page, html`<div class="page-head"><div><h1>Xin chào, ${state.me.user.full_name.split(' ').slice(-1)[0]}</h1><div class="small muted">${fmtDate(todayVN(), { long: true })} · ${d.hotel.name}</div></div>
      <div class="row">${can('reservations') ? html`<a class="btn btn-outline" href="#/hd/reservations?view=arrivals">Khách đến hôm nay (${b.arriving_today})</a>` : ''}${canReq() ? html`<a class="btn btn-primary" href="#/hd/requests">Xử lý yêu cầu (${d.requests.new} mới)</a>` : ''}</div></div>
    ${can('reservations') ? html`<div class="grid g6 mb">${[['Tổng booking', b.total, '', 'calendar', '#/hd/reservations'], ['Booking mới (7 ngày)', b.new, `${b.pending} chờ xác nhận`, 'sparkle', '#/hd/reservations?status=pending'], ['Sắp nhận phòng (7 ngày)', b.arriving, `${b.arriving_today} hôm nay`, 'door', '#/hd/reservations?status=confirmed'],
      ['Đang lưu trú', b.in_house, `${b.departing_today} trả phòng hôm nay`, 'bed', '#/hd/reservations?view=in_house'], ['Đã hoàn tất', b.completed, '', 'check', '#/hd/reservations?status=completed'], ['Đã hủy', b.cancelled, '', 'x', '#/hd/reservations?status=cancelled']].map((x) => statTile(...x))}</div>` : ''}
    <div class="grid g4 mb">${statTile('Phòng đang có khách', `${num(d.rooms.occupied)} / ${num(d.rooms.total)}`, 'Theo booking đã nhận phòng', 'bed')}${statTile('Phòng còn bán đêm nay', num(d.rooms.available_tonight), `${num(d.rooms.sold_tonight)} phòng đã bán`, 'door')}
      ${statTile('Yêu cầu mới', d.requests.new, `${d.requests.processing} đang xử lý · ${d.requests.completed_today} hoàn tất hôm nay`, 'bell', '#/hd/requests')}${statTile('Công suất 30 ngày', d.occupancy_30d + '%', d.rating.avg ? `Điểm đánh giá ${String(d.rating.avg).replace('.', ',')} (${d.rating.n})` : '', 'chart')}</div>
    <div class="grid g2">
      ${d.revenue ? html`<div class="card"><div class="card-head"><h3>Doanh thu booking hoàn tất theo tháng</h3><span class="small muted">Tháng này: <b>${money(d.revenue.month)}</b></span></div><div class="card-body">${barChart({ data: d.revenue.series, label: (x) => monthLabel(x.period), value: (x) => x.revenue, format: money, title: 'Doanh thu theo tháng' })}<div class="small muted">Giá trị booking đang chờ lưu trú: ${money(d.revenue.on_books)}</div></div></div>` : ''}
      ${canReq() ? html`<div class="card"><div class="card-head"><h3>Yêu cầu cần xử lý</h3><a class="small" href="#/hd/requests">Tất cả</a></div><div class="card-body">${d.recent_requests.length ? d.recent_requests.map((r) => html`<a class="review-item row between" style="color:inherit;display:flex" href="#/hd/requests"><span class="row nw">${icon(CAT_ICON[r.category])}<span><b class="small">${r.service_name}</b><div class="xs muted">${r.code} · ${r.contact_name}${r.room_number ? ' · P.' + r.room_number : ''} · ${timeAgo(r.created_at)}</div></span></span>${srBadge(r.status)}</a>`) : html`<p class="small muted">Không có yêu cầu tồn đọng.</p>`}
        <div class="small muted mt">Thời gian xử lý trung bình: <b>${d.requests.avg_minutes} phút</b></div></div></div>` : ''}
      ${d.arrivals.length ? html`<div class="card"><div class="card-head"><h3>Khách đến / đi (2 ngày tới)</h3></div><div class="card-body">${d.arrivals.map((a) => html`<a class="review-item row between" style="display:flex;color:inherit" href="#/hd/reservations/${a.id}"><span><b class="small">${a.contact_name}</b><div class="xs muted">${a.code} · ${a.room} × ${a.rooms_qty} · ${fmtDate(a.checkin)} → ${fmtDate(a.checkout)}</div></span>${bookingBadge(a.status)}</a>`)}</div></div>` : ''}
    </div>`);
});

// ============ ĐẶT PHÒNG ============
route('/hd/reservations', async ({ query }) => {
  const page = layout('reservations', 'Đặt phòng'); if (!page || !guard(() => can('reservations'), page)) return;
  setHTML(page, loading());
  const rooms = await api('/hotel/rooms').catch(() => []);
  setHTML(page, html`<div class="page-head"><h1>Quản lý đặt phòng</h1></div>
    <div class="tabs">${[['', 'Tất cả'], ['arrivals', 'Đến hôm nay'], ['in_house', 'Đang lưu trú'], ['departures', 'Đi hôm nay']].map(([k, t]) => html`<a href="#/hd/reservations${qs({ view: k })}" class="${(query.view || '') === k ? 'active' : ''}">${t}</a>`)}</div>
    <form class="toolbar" id="flt"><input type="search" name="q" placeholder="Mã booking, tên, email, SĐT…" value="${query.q || ''}">
      <select name="status"><option value="">Mọi trạng thái</option>${Object.entries(state.meta.booking_status).map(([k, t]) => html`<option value="${k}" ${query.status === k ? raw('selected') : ''}>${t}</option>`)}</select>
      <select name="room_type_id"><option value="">Mọi loại phòng</option>${rooms.map((r) => html`<option value="${r.id}" ${String(query.room_type_id) === String(r.id) ? raw('selected') : ''}>${r.name}</option>`)}</select>
      <label class="small">Từ <input type="date" name="from" value="${query.from || ''}"></label><label class="small">Đến <input type="date" name="to" value="${query.to || ''}"></label><button class="btn btn-primary btn-sm">Lọc</button></form><div id="list">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/hd/reservations' + qs({ ...formData(e.target), view: query.view })); });
  const rows = await api('/hotel/bookings' + qs(query));
  setHTML($('#list'), html`<div class="small muted mb">${rows.length} booking</div>${table([
    { t: 'Mã', v: (r) => html`<b>${r.code}</b> ${demoTag(r.is_demo)}` }, { t: 'Khách', v: (r) => html`${r.contact_name}<div class="xs muted">${r.contact_phone}</div>` }, { t: 'Phòng', v: (r) => html`${r.room_name} × ${r.rooms_qty}${r.room_numbers ? html`<div class="xs muted">P. ${r.room_numbers}</div>` : ''}` },
    { t: 'Lưu trú', v: (r) => html`${fmtDate(r.checkin)} → ${fmtDate(r.checkout)}<div class="xs muted">${r.nights} đêm · ${r.adults + r.children} khách</div>` }, { t: 'Tổng', num: 1, v: (r) => money(r.total) },
    { t: 'Booking', v: (r) => bookingBadge(r.status, r.status_label) }, { t: 'Thanh toán', v: (r) => payBadge(r.payment_status, r.payment_label) }], rows, { onRow: 1, emptyText: 'Không có booking phù hợp' })}`);
  bindRows($('#list'), rows, (r) => go('#/hd/reservations/' + r.id));
});
route('/hd/reservations/:id', async ({ params }) => {
  const page = layout('reservations', 'Chi tiết đặt phòng'); if (!page || !guard(() => can('reservations'), page)) return;
  setHTML(page, loading());
  const b = await api('/hotel/bookings/' + params.id);
  const w = can('reservations.write');
  const act = [];
  if (w && b.status === 'pending') act.push(html`<button class="btn btn-primary" data-st="confirmed">${icon('check', 'sm')} Xác nhận booking</button>`);
  if (w && b.status === 'confirmed') act.push(html`<button class="btn btn-primary" data-checkin>${icon('door', 'sm')} Nhận phòng</button>`, html`<button class="btn btn-outline" data-st="no_show">Khách không đến</button>`);
  if (w && b.status === 'checked_in') act.push(html`<button class="btn btn-primary" data-st="completed">${icon('check', 'sm')} Trả phòng & hoàn tất</button>`);
  if (w && ['pending', 'confirmed'].includes(b.status)) act.push(html`<button class="btn btn-danger-outline" data-cancel>Hủy booking</button>`);
  const pay = b.payments[b.payments.length - 1];
  setHTML(page, html`<a class="small" href="#/hd/reservations">${icon('back', 'sm')} Danh sách đặt phòng</a>
    <div class="page-head mt"><div><h1>Booking ${b.code}</h1><div class="row mt">${bookingBadge(b.status, b.status_label)}${payBadge(pay?.status, pay?.status_label)}${pay?.is_sandbox ? html`<span class="badge warn">Sandbox</span>` : ''}${demoTag(b.is_demo)}</div></div><div class="row">${act}</div></div>
    <div class="grid g2"><div class="card card-pad"><h3>Khách hàng</h3><dl class="kv"><dt>Người đặt</dt><dd>${b.contact_name}</dd><dt>Email</dt><dd>${b.contact_email}</dd><dt>Điện thoại</dt><dd>${b.contact_phone}</dd><dt>Khách lưu trú</dt><dd>${b.guests.map((g) => g.full_name).join(', ')}</dd><dt>Yêu cầu đặc biệt</dt><dd>${b.special_requests || '—'}</dd></dl>
        ${can('guests') ? html`<a class="btn btn-ghost btn-sm mt" href="#/hd/guests?email=${encodeURIComponent(b.contact_email)}">Hồ sơ khách & lịch sử</a>` : ''}
        ${b.customer_history.length ? html`<div class="small muted mt">Đã lưu trú ${b.customer_history.length} lần khác tại khách sạn.</div>` : ''}</div>
      <div class="card card-pad"><h3>Phòng & lưu trú</h3><dl class="kv"><dt>Loại phòng</dt><dd>${b.room.name} × ${b.rooms_qty}</dd><dt>Gói giá</dt><dd>${b.policy.plan_name}${b.policy.breakfast ? ' (ăn sáng)' : ''}</dd><dt>Thời gian</dt><dd>${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${b.nights} đêm</dd><dt>Số khách</dt><dd>${b.adults} NL, ${b.children} TE</dd>
        <dt>Số phòng</dt><dd>${b.room_numbers || '—'} ${w && !['cancelled', 'completed'].includes(b.status) ? html`<button class="btn btn-ghost btn-sm" data-rooms>${icon('edit', 'sm')} Gán phòng</button>` : ''}</dd><dt>Chính sách hủy</dt><dd class="small">${b.policy.cancellation_text}</dd></dl></div>
      <div class="card card-pad"><h3>Thanh toán</h3><div class="summary-line"><span>Tạm tính</span><span>${money(b.subtotal)}</span></div>${b.discount ? html`<div class="summary-line"><span>Ưu đãi ${b.voucher_code}${b.policy.voucher_funded_by === 'vivia' ? ' (VIVIA tài trợ)' : ' (KS tài trợ)'}</span><span>−${money(b.discount)}</span></div>` : ''}<div class="summary-line total"><span>Khách trả</span><span>${money(b.total)}</span></div>
        <div class="small mt">${b.payments.map((p) => html`<div>${{ pay_at_hotel: 'Thanh toán tại khách sạn', card_sandbox: 'Thẻ (sandbox)', ewallet_sandbox: 'Ví (sandbox)', bank_transfer_sandbox: 'Chuyển khoản (sandbox)' }[p.method]}: ${payBadge(p.status, p.status_label)} ${p.provider_ref ? html`<span class="xs muted">${p.provider_ref}</span>` : ''}</div>`)}</div>
        ${b.refunds.map((r) => html`<div class="small">Hoàn tiền ${money(r.amount)} – ${r.status}</div>`)}${b.status === 'cancelled' ? html`<div class="alert err small mt">Đã hủy: ${b.cancel_reason || ''} · Phí hủy ${money(b.cancellation_fee)}</div>` : ''}
        <div class="xs muted mt">Hoa hồng VIVIA ${b.policy.commission_rate}% chỉ ghi nhận khi booking hoàn tất.</div></div>
      <div class="card card-pad"><h3>Yêu cầu dịch vụ (${b.requests.length})</h3>${b.requests.length ? b.requests.map((r) => html`<div class="row between review-item"><span class="small"><b>${r.service_name}</b><div class="xs muted">${r.code} · ${fmtDateTime(r.created_at)}</div></span>${srBadge(r.status)}</div>`) : html`<p class="small muted">Chưa có yêu cầu.</p>`}</div></div>
    <div class="card card-pad mt"><h3>Lịch sử booking</h3><ul class="timeline">${b.history.map((h) => html`<li><b>${state.meta.booking_status[h.to_status] || h.to_status}</b> <span class="xs muted">${fmtDateTime(h.created_at)} · ${h.actor_name || ''}</span>${h.note ? html`<div class="small">${h.note}</div>` : ''}</li>`)}</ul></div>`);
  const doStatus = async (status, extra = {}) => { await withBtn(null, () => api(`/hotel/bookings/${b.id}/status`, { method: 'POST', body: { status, ...extra } }), { success: 'Đã cập nhật trạng thái booking' }); go('#/hd/reservations/' + b.id); };
  on(page, '[data-st]', 'click', async (e, btn) => { const st = btn.dataset.st; if (st === 'no_show' && !(await confirmDialog({ title: 'Ghi nhận khách không đến?', message: 'Phòng sẽ không được giải phóng tự động.', danger: true }))) return; doStatus(st); });
  const roomPicker = (title, okText, then) => {
    const m = modal({ title, body: html`<label class="field"><span>Số phòng (cách nhau bởi dấu phẩy, cần ${b.rooms_qty} phòng)</span><input name="rn" value="${b.room_numbers || ''}" list="rn-list"></label><datalist id="rn-list">${b.room.room_numbers.map((n) => html`<option value="${n}">`)}</datalist><div class="xs muted mt">Phòng thuộc loại: ${b.room.room_numbers.join(', ')}</div>`, foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-ok>${okText}</button>` });
    m.querySelector('[data-ok]').addEventListener('click', () => { const v = m.querySelector('input').value.trim(); if (!v) return toast('Vui lòng nhập số phòng', 'err'); closeModal(); then(v); });
  };
  on(page, '[data-checkin]', 'click', () => roomPicker('Nhận phòng – gán số phòng', 'Xác nhận nhận phòng', (v) => doStatus('checked_in', { room_numbers: v })));
  on(page, '[data-rooms]', 'click', () => roomPicker('Gán số phòng', 'Lưu', async (v) => { await withBtn(null, () => api('/hotel/bookings/' + b.id, { method: 'PUT', body: { room_numbers: v } }), { success: 'Đã cập nhật số phòng' }); go('#/hd/reservations/' + b.id); }));
  on(page, '[data-cancel]', 'click', () => {
    const m = modal({ title: 'Hủy booking ' + b.code, body: html`<p class="small">Phí hủy theo chính sách đã lưu: <b>${money(b.cancel_fee_now)}</b>.</p><label class="field"><span>Lý do hủy *</span><textarea name="note"></textarea></label><label class="check mt"><input type="checkbox" name="waive"> Miễn phí hủy cho khách (khách sạn chấp thuận)</label>`, foot: html`<button class="btn btn-outline" data-close>Đóng</button><button class="btn btn-danger" data-ok>Hủy booking</button>` });
    m.querySelector('[data-ok]').addEventListener('click', async (e) => { const note = m.querySelector('textarea').value.trim(); if (!note) return toast('Vui lòng ghi lý do hủy', 'err'); await withBtn(e.target, () => api(`/hotel/bookings/${b.id}/status`, { method: 'POST', body: { status: 'cancelled', note, waive_fee: m.querySelector('[name=waive]').checked } }), { success: 'Đã hủy booking' }); go('#/hd/reservations/' + b.id); });
  });
});

// ============ YÊU CẦU DỊCH VỤ ============
route('/hd/requests', async ({ query }) => {
  const page = layout('requests', 'Yêu cầu dịch vụ'); if (!page || !guard(canReq, page)) return;
  const view = query.view || 'board';
  setHTML(page, html`<div class="page-head"><div><h1>Yêu cầu dịch vụ từ My Stay</h1><div class="small muted">${icon('refresh', 'sm')} Tự cập nhật mỗi 15 giây · Bộ phận: ${state.me.staff.department_label}</div></div>
    <div class="row"><a class="btn btn-sm ${view === 'board' ? 'btn-primary' : 'btn-outline'}" href="#/hd/requests${qs({ ...query, view: 'board' })}">${icon('grid', 'sm')} Bảng</a><a class="btn btn-sm ${view === 'list' ? 'btn-primary' : 'btn-outline'}" href="#/hd/requests${qs({ ...query, view: 'list' })}">${icon('list', 'sm')} Danh sách</a></div></div>
    <form class="toolbar" id="flt"><input type="search" name="q" placeholder="Mã yêu cầu, mã booking, tên khách, số phòng…" value="${query.q || ''}"><select name="category"><option value="">Mọi nhóm</option>${Object.entries(state.meta.categories).map(([k, t]) => html`<option value="${k}" ${query.category === k ? raw('selected') : ''}>${t}</option>`)}</select>
      ${view === 'list' ? html`<select name="status"><option value="">Mọi trạng thái</option><option value="open" ${query.status === 'open' ? raw('selected') : ''}>Đang mở</option>${Object.entries(state.meta.sr_status).map(([k, t]) => html`<option value="${k}" ${query.status === k ? raw('selected') : ''}>${t}</option>`)}</select>` : ''}<button class="btn btn-primary btn-sm">Lọc</button></form><div id="rq">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/hd/requests' + qs({ ...formData(e.target), view })); });
  let known = null;
  const load = async () => {
    const rows = await api('/hotel/requests' + qs({ q: query.q, category: query.category, status: view === 'list' ? query.status : '' }));
    if (known) { const fresh = rows.filter((r) => r.status === 'new' && !known.has(r.id)); if (fresh.length) toast(`${fresh.length} yêu cầu mới: ${fresh[0].service_name}`, 'info', 6000); }
    known = new Set(rows.map((r) => r.id));
    const el = $('#rq'); if (!el) return;
    if (view === 'board') {
      const cols = [['new', 'Mới gửi', ['new']], ['ack', 'Tiếp nhận / xác nhận', ['received', 'confirming', 'confirmed']], ['prog', 'Đang thực hiện', ['in_progress']], ['done', 'Đã kết thúc (gần đây)', ['completed', 'rejected', 'cancelled']]];
      const nowMs = Date.now();
      setHTML(el, html`<div class="kanban">${cols.map(([k, t, sts]) => { const items = rows.filter((r) => sts.includes(r.status)).slice(0, k === 'done' ? 12 : 100); return html`<div class="col"><h4><span>${t}</span><span class="badge">${items.length}</span></h4>
        ${items.map((r) => { const overdue = r.status === 'new' && nowMs - Date.parse(r.created_at.replace(' ', 'T') + '+07:00') > 30 * 60000; return html`<div class="kcard ${overdue ? 'overdue' : ''}" data-req="${r.id}" tabindex="0"><div class="row between nw"><b>${r.service_name}</b>${icon(CAT_ICON[r.category], 'sm')}</div>
          <div class="xs muted">${r.code} · ${r.contact_name}${r.room_number ? ' · P.' + r.room_number : ''}</div><div class="xs">${icon('clock', 'sm')} ${fmtPref(r.preferred_time?.replace('T', ' '))}</div>${r.details ? html`<div class="xs muted" style="margin-top:4px">${r.details.slice(0, 80)}</div>` : ''}
          <div class="row between mt">${srBadge(r.status, r.status_label)}<span class="xs muted">${overdue ? html`<b style="color:var(--err)">Quá 30′</b>` : timeAgo(r.created_at)}</span></div></div>`; })}</div>`; })}</div>`);
    } else {
      setHTML(el, table([{ t: 'Mã', v: (r) => html`<b>${r.code}</b>` }, { t: 'Khách / Booking', v: (r) => html`${r.contact_name}<div class="xs muted">${r.booking_code}${r.room_number ? ' · P.' + r.room_number : ''}</div>` }, { t: 'Dịch vụ', v: (r) => html`${r.service_name}<div class="xs muted">${r.category_label} · SL ${r.quantity}</div>` },
        { t: 'Gửi lúc', v: (r) => fmtDateTime(r.created_at) }, { t: 'Mong muốn', v: (r) => fmtPref(r.preferred_time?.replace('T', ' ')) }, { t: 'Chi phí', num: 1, v: (r) => (r.confirmed_cost != null ? money(r.confirmed_cost) : r.estimated_cost != null ? money(r.estimated_cost) + '*' : 'Chờ báo giá') },
        { t: 'Trạng thái', v: (r) => srBadge(r.status, r.status_label) }, { t: 'Phụ trách', v: (r) => r.assigned_name || '—' }], rows, { onRow: 1, emptyText: 'Không có yêu cầu' }));
      bindRows(el, rows, (r) => openReq(r.id, load));
    }
  };
  on(page, '[data-req]', 'click', (e, c) => openReq(+c.dataset.req, load));
  on(page, '[data-req]', 'keydown', (e, c) => { if (e.key === 'Enter') openReq(+c.dataset.req, load); });
  await load();
  clearInterval(reqTimer); reqTimer = setInterval(() => { if (!document.hidden && !$('.modal-back')) load().catch(() => {}); }, 15000);
});
async function openReq(id, reload) {
  const [r, staff] = await Promise.all([api('/hotel/requests/' + id), api('/hotel/staff-options')]);
  const NEXT = { new: ['received', 'confirming', 'confirmed', 'rejected'], received: ['confirming', 'confirmed', 'in_progress', 'rejected'], confirming: ['confirmed', 'rejected'], confirmed: ['in_progress', 'completed', 'cancelled'], in_progress: ['completed'] }[r.status] || [];
  const LABEL = { received: 'Tiếp nhận', confirming: 'Đang xác nhận / báo giá', confirmed: 'Xác nhận', in_progress: 'Bắt đầu thực hiện', completed: 'Hoàn tất', rejected: 'Từ chối', cancelled: 'Hủy' };
  const writable = state.me.staff.permissions.includes('requests.write');
  const m = modal({ title: `${r.code} – ${r.service_name}`, wide: true, body: html`<div class="grid g2"><div><dl class="kv small"><dt>Trạng thái</dt><dd>${srBadge(r.status, r.status_label)}</dd><dt>Khách</dt><dd>${r.contact_name} · ${r.contact_phone}</dd><dt>Booking</dt><dd>${r.booking_code} · ${fmtDate(r.checkin)} → ${fmtDate(r.checkout)}</dd>
      <dt>Phòng</dt><dd>${r.room_number || r.room_numbers || '—'}</dd><dt>Nhóm</dt><dd>${r.category_label}</dd><dt>Số lượng</dt><dd>${r.quantity} ${r.unit || ''}</dd><dt>Nội dung</dt><dd>${r.details || '—'}</dd>
      <dt>Gửi lúc</dt><dd>${fmtDateTime(r.created_at)}</dd><dt>Mong muốn</dt><dd>${fmtPref(r.preferred_time?.replace('T', ' '))}</dd><dt>Chi phí dự kiến</dt><dd>${r.estimated_cost == null ? 'Cần báo giá' : r.estimated_cost === 0 ? 'Miễn phí' : money(r.estimated_cost)}</dd><dt>Chi phí xác nhận</dt><dd>${r.confirmed_cost != null ? money(r.confirmed_cost) : '—'}</dd></dl>
      <h4 class="mt">Lịch sử xử lý</h4><ul class="timeline">${r.history.map((h) => html`<li><b>${h.to_label}</b> <span class="xs muted">${fmtDateTime(h.created_at)} · ${h.actor_name}</span>${h.note ? html`<div class="xs">Nội bộ: ${h.note}</div>` : ''}${h.note_to_guest ? html`<div class="xs" style="color:var(--brand-700)">Gửi khách: ${h.note_to_guest}</div>` : ''}</li>`)}</ul></div>
    <div>${writable && !['completed', 'rejected', 'cancelled'].includes(r.status) ? html`<form id="upd" class="stack"><h4>Cập nhật xử lý</h4>
      <label class="field"><span>Chuyển trạng thái</span><select name="status"><option value="">— Giữ nguyên —</option>${NEXT.map((s) => html`<option value="${s}">${LABEL[s]}</option>`)}</select></label>
      <label class="field"><span>Gửi báo giá / chi phí xác nhận (VND)</span><input type="number" name="confirmed_cost" min="0" step="1000" placeholder="${r.estimated_cost ? 'Dự kiến ' + r.estimated_cost : 'Nhập nếu có phí'}"></label>
      <label class="field"><span>Phân công nhân viên</span><select name="assigned_staff_id"><option value="">— Chưa phân công —</option>${staff.map((s) => html`<option value="${s.id}" ${s.id === r.assigned_staff_id ? raw('selected') : ''}>${s.full_name} (${s.department_label})</option>`)}</select></label>
      <label class="field"><span>Ghi chú gửi khách</span><textarea name="note_to_guest" placeholder="Khách sẽ thấy nội dung này trong My Stay (bắt buộc khi từ chối)"></textarea></label>
      <label class="field"><span>Ghi chú nội bộ</span><input name="note" placeholder="Chỉ nhân viên khách sạn thấy"></label>
      <div class="row"><button class="btn btn-primary">Lưu cập nhật</button>${NEXT.includes('received') ? html`<button type="button" class="btn btn-outline" data-quick="received">Tiếp nhận nhanh</button>` : ''}${NEXT.includes('completed') ? html`<button type="button" class="btn btn-outline" data-quick="completed">Hoàn tất nhanh</button>` : ''}</div></form>`
      : html`<div class="alert info small">${writable ? 'Yêu cầu đã kết thúc.' : 'Bạn chỉ có quyền xem.'}</div>`}</div></div>` });
  const submit = async (body, btn) => { await withBtn(btn, () => api('/hotel/requests/' + id, { method: 'POST', body }), { success: 'Đã cập nhật – khách sẽ thấy trạng thái mới trong My Stay' }); closeModal(); reload(); };
  m.querySelector('#upd')?.addEventListener('submit', (e) => {
    e.preventDefault(); const v = formData(e.target);
    if (v.status === 'rejected' && !v.note_to_guest.trim()) return toast('Vui lòng ghi lý do từ chối cho khách', 'err');
    const body = { status: v.status || undefined, note: v.note || undefined, note_to_guest: v.note_to_guest || undefined, confirmed_cost: v.confirmed_cost === '' ? undefined : +v.confirmed_cost };
    if (String(v.assigned_staff_id || '') !== String(r.assigned_staff_id || '')) body.assigned_staff_id = v.assigned_staff_id ? +v.assigned_staff_id : null;
    submit(body, e.target.querySelector('.btn-primary'));
  });
  m.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => submit({ status: b.dataset.quick }, b)));
}

// ============ QUẢN LÝ PHÒNG ============
route('/hd/rooms', async () => {
  const page = layout('rooms', 'Quản lý phòng'); if (!page || !guard(() => can('rooms'), page)) return;
  setHTML(page, loading());
  const rooms = await api('/hotel/rooms');
  const w = can('rooms.write'), wr = can('rates.write');
  const CT = { free: 'Hủy miễn phí', partial: 'Phí hủy theo %', non_refundable: 'Không hoàn tiền' }; const PT = { pay_at_hotel: 'Trả tại KS', prepay: 'Trả trước', both: 'Trả trước hoặc tại KS' };
  setHTML(page, html`<div class="page-head"><h1>Loại phòng & kế hoạch giá</h1>${w ? html`<button class="btn btn-primary" data-new>${icon('plus', 'sm')} Tạo loại phòng</button>` : ''}</div>
    <div class="stack">${rooms.map((r) => html`<div class="card"><div class="card-head"><div class="row"><h3>${r.name}</h3><span class="badge ${r.status === 'active' ? 'ok' : 'warn'}">${{ active: 'Đang bán', inactive: 'Ngừng bán', maintenance: 'Bảo trì' }[r.status]}</span></div>${w ? html`<button class="btn btn-outline btn-sm" data-edit="${r.id}">${icon('edit', 'sm')} Sửa</button>` : ''}</div>
      <div class="card-body"><div class="grid g4 small"><div><span class="muted">Diện tích</span><br><b>${r.area} m²</b></div><div><span class="muted">Giường</span><br><b>${r.bed_type}</b></div><div><span class="muted">Sức chứa</span><br><b>${r.max_adults} NL + ${r.max_children} TE</b></div><div><span class="muted">Số phòng</span><br><b>${r.total_rooms}</b> (${r.in_house} đang có khách)</div></div>
        <div class="small mt"><span class="muted">Giá cơ bản:</span> <b>${money(r.base_price)}</b> · <span class="muted">Số phòng:</span> ${r.room_numbers.join(', ') || '—'}</div><div class="row mt" style="gap:6px">${r.amenities.map((a) => html`<span class="tag">${a}</span>`)}</div>
        <h4 class="mt">Kế hoạch giá</h4>${table([{ t: 'Gói', v: (p) => html`<b>${p.name}</b>${p.conditions ? html`<div class="xs muted">${p.conditions}</div>` : ''}` }, { t: 'Bữa sáng', v: (p) => (p.breakfast ? 'Có' : 'Không') }, { t: 'Chính sách hủy', v: (p) => `${CT[p.cancellation_type]}${p.cancellation_type === 'free' ? ` trước ${p.free_cancel_days} ngày, sau đó ${p.cancel_penalty_pct}%` : p.cancellation_type === 'partial' ? ` ${p.cancel_penalty_pct}%` : ''}` },
          { t: 'Thanh toán', v: (p) => PT[p.payment_terms] }, { t: 'Điều chỉnh giá', num: 1, v: (p) => (p.price_modifier_pct > 0 ? '+' : '') + p.price_modifier_pct + '%' }, { t: 'Trạng thái', v: (p) => html`<span class="badge ${p.status === 'active' ? 'ok' : ''}">${p.status === 'active' ? 'Đang áp dụng' : 'Tạm ngừng'}</span>` },
          { t: '', v: (p) => (wr ? html`<button class="btn btn-ghost btn-sm" data-plan="${p.id}" data-rt="${r.id}">Sửa</button>` : '') }], r.plans)}
        ${wr ? html`<button class="btn btn-ghost btn-sm mt" data-newplan="${r.id}">${icon('plus', 'sm')} Thêm kế hoạch giá</button>` : ''}</div></div>`)}</div>`);
  const roomForm = (r = {}) => {
    const m = modal({ title: r.id ? 'Sửa loại phòng' : 'Tạo loại phòng', wide: true, body: html`<form id="rf" class="form-grid" novalidate><label class="field"><span>Tên loại phòng *</span><input name="name" value="${r.name || ''}"></label><label class="field"><span>Trạng thái</span><select name="status">${[['active', 'Đang bán'], ['inactive', 'Ngừng bán'], ['maintenance', 'Bảo trì']].map(([k, t]) => html`<option value="${k}" ${r.status === k ? raw('selected') : ''}>${t}</option>`)}</select></label>
      <label class="field"><span>Diện tích (m²)</span><input type="number" name="area" value="${r.area || ''}"></label><label class="field"><span>Loại giường *</span><input name="bed_type" value="${r.bed_type || ''}"></label><label class="field"><span>Hướng nhìn</span><input name="view" value="${r.view || ''}"></label>
      <label class="field"><span>Giá cơ bản / đêm (VND) *</span><input type="number" name="base_price" step="1000" value="${r.base_price || ''}"></label><label class="field"><span>Người lớn tối đa *</span><input type="number" name="max_adults" value="${r.max_adults || 2}"></label><label class="field"><span>Trẻ em tối đa</span><input type="number" name="max_children" value="${r.max_children ?? 1}"></label>
      <label class="field"><span>Tổng số phòng *</span><input type="number" name="total_rooms" value="${r.total_rooms ?? ''}"></label><label class="field"><span>Số phòng (phân tách dấu phẩy)</span><input name="room_numbers" value="${(r.room_numbers || []).join(', ')}"></label>
      <label class="field full"><span>Tiện nghi phòng (phân tách dấu phẩy)</span><input name="amenities" value="${(r.amenities || []).join(', ')}"></label><label class="field full"><span>Mô tả</span><textarea name="description">${r.description || ''}</textarea></label>
      <label class="field full"><span>Hình ảnh (mỗi dòng 1 đường dẫn https://images.unsplash.com/…)</span><textarea name="images">${(r.images || []).join('\n')}</textarea><div class="hint">Bản demo chưa hỗ trợ tải ảnh lên; dùng đường dẫn ảnh.</div></label></form>`,
      foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Lưu</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => {
      const f = m.querySelector('#rf'); if (!validate(f, { name: R.required('tên phòng'), bed_type: R.required('loại giường'), base_price: R.required('giá'), total_rooms: R.required('số phòng') })) return;
      const v = formData(f);
      await withBtn(e.target, () => api(r.id ? '/hotel/rooms/' + r.id : '/hotel/rooms', { method: r.id ? 'PUT' : 'POST', body: v }), { success: r.id ? 'Đã cập nhật loại phòng' : 'Đã tạo loại phòng – mở bán 365 ngày theo giá cơ bản' });
      closeModal(); go('#/hd/rooms');
    });
  };
  const planForm = (rtId, p = {}) => {
    const m = modal({ title: p.id ? 'Sửa kế hoạch giá' : 'Thêm kế hoạch giá', body: html`<form id="pf" class="form-grid"><label class="field full"><span>Tên gói *</span><input name="name" value="${p.name || ''}"></label>
      <label class="check"><input type="checkbox" name="breakfast" ${p.breakfast ? raw('checked') : ''}> Bao gồm bữa sáng</label><label class="field"><span>Trạng thái</span><select name="status"><option value="active">Đang áp dụng</option><option value="inactive" ${p.status === 'inactive' ? raw('selected') : ''}>Tạm ngừng</option></select></label>
      <label class="field"><span>Chính sách hủy</span><select name="cancellation_type">${Object.entries(CT).map(([k, t]) => html`<option value="${k}" ${p.cancellation_type === k ? raw('selected') : ''}>${t}</option>`)}</select></label><label class="field"><span>Hủy miễn phí trước (ngày)</span><input type="number" name="free_cancel_days" value="${p.free_cancel_days ?? 1}"></label>
      <label class="field"><span>Phí hủy (%)</span><input type="number" name="cancel_penalty_pct" value="${p.cancel_penalty_pct ?? 100}"></label><label class="field"><span>Điều kiện thanh toán</span><select name="payment_terms">${Object.entries(PT).map(([k, t]) => html`<option value="${k}" ${p.payment_terms === k ? raw('selected') : ''}>${t}</option>`)}</select></label>
      <label class="field"><span>Điều chỉnh so với giá ngày (%)</span><input type="number" name="price_modifier_pct" value="${p.price_modifier_pct ?? 0}"></label><label class="field full"><span>Điều kiện đi kèm</span><input name="conditions" value="${p.conditions || ''}"></label></form>
      <p class="xs muted">Chính sách do khách sạn quyết định. Booking đã đặt giữ nguyên chính sách tại thời điểm đặt.</p>`, foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Lưu</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { const v = formData(m.querySelector('#pf')); await withBtn(e.target, () => api(p.id ? '/hotel/plans/' + p.id : `/hotel/rooms/${rtId}/plans`, { method: p.id ? 'PUT' : 'POST', body: v }), { success: 'Đã lưu kế hoạch giá' }); closeModal(); go('#/hd/rooms'); });
  };
  on(page, '[data-new]', 'click', () => roomForm());
  on(page, '[data-edit]', 'click', (e, b) => roomForm(rooms.find((r) => r.id === +b.dataset.edit)));
  on(page, '[data-newplan]', 'click', (e, b) => planForm(+b.dataset.newplan));
  on(page, '[data-plan]', 'click', (e, b) => planForm(+b.dataset.rt, rooms.find((r) => r.id === +b.dataset.rt).plans.find((p) => p.id === +b.dataset.plan)));
});

// ============ GIÁ & TÌNH TRẠNG PHÒNG ============
route('/hd/rates', async ({ query }) => {
  const page = layout('rates', 'Giá & tình trạng phòng'); if (!page || !guard(() => can('rates'), page)) return;
  setHTML(page, loading());
  const from = query.from || todayVN();
  const d = await api('/hotel/rates' + qs({ from, days: 14 }));
  const w = can('rates.write');
  const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  setHTML(page, html`<div class="page-head"><div><h1>Giá & tình trạng phòng</h1><div class="small muted">Dữ liệu đồng bộ trực tiếp với website VIVIA. Ô sọc đỏ: đóng bán · ô vàng: đã bán hết.</div></div>
      <div class="row"><a class="btn btn-outline btn-sm" href="#/hd/rates?from=${addDays(from, -14) < todayVN() ? todayVN() : addDays(from, -14)}">‹ 14 ngày trước</a><a class="btn btn-outline btn-sm" href="#/hd/rates?from=${addDays(from, 14)}">14 ngày sau ›</a></div></div>
    <div class="card rate-grid"><table><thead><tr><th class="rt">Loại phòng</th>${d.dates.map((x) => { const wd = new Date(x + 'T00:00:00Z').getUTCDay(); return html`<th class="${wd === 5 || wd === 6 ? 'wk' : ''}">${WD[wd]}<br>${x.slice(8)}/${x.slice(5, 7)}</th>`; })}</tr></thead>
      <tbody>${d.rooms.map((r) => html`<tr><th class="rt">${r.name}<div class="xs muted">${r.total_rooms} phòng${r.status !== 'active' ? ' · NGỪNG BÁN' : ''}</div></th>${d.dates.map((x) => { const c = r.cells[x]; if (!c) return html`<td>—</td>`; const left = c.allotment - c.booked;
        return html`<td class="${c.closed ? 'closed' : left <= 0 ? 'full' : ''}" title="Mở bán ${c.allotment}, đã bán ${c.booked}"><b>${shortMoney(c.price)}</b><div class="xs">${c.closed ? 'Đóng' : `${left}/${c.allotment}`}</div></td>`; })}</tr>`)}</tbody></table></div>
    ${w ? html`<form class="card card-pad mt" id="bulk"><h3>Cập nhật hàng loạt</h3><div class="form-grid" style="grid-template-columns:repeat(4,1fr)">
      <label class="field"><span>Loại phòng</span><select name="room_type_id">${d.rooms.map((r) => html`<option value="${r.id}">${r.name}</option>`)}</select></label><label class="field"><span>Từ ngày</span><input type="date" name="from" min="${todayVN()}" value="${from}"></label><label class="field"><span>Đến ngày</span><input type="date" name="to" min="${todayVN()}" value="${addDays(from, 6)}"></label>
      <label class="field"><span>Giá mới / đêm (VND)</span><input type="number" name="price" step="1000" placeholder="Giữ nguyên"></label><label class="field"><span>Số phòng mở bán</span><input type="number" name="allotment" min="0" placeholder="Giữ nguyên"></label>
      <label class="field"><span>Trạng thái bán</span><select name="closed"><option value="">Giữ nguyên</option><option value="open">Mở bán</option><option value="close">Đóng bán</option></select></label>
      <div class="field full"><span>Áp dụng cho các ngày (theo mùa / cuối tuần)</span><div class="row">${WD.map((t, i) => html`<label class="check"><input type="checkbox" name="weekdays" data-multi value="${i}" checked> ${t}</label>`)}</div></div></div>
      <div class="row mt"><button class="btn btn-primary">Áp dụng</button><span class="xs muted">Hệ thống không cho số phòng mở bán thấp hơn số đã bán để tránh bán vượt.</span></div></form>` : ''}`);
  $('#bulk')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const v = formData(e.target);
    const body = { room_type_id: +v.room_type_id, from: v.from, to: v.to, price: v.price || null, allotment: v.allotment === '' ? null : v.allotment, closed: v.closed === '' ? null : v.closed === 'close', weekdays: v.weekdays.map(Number) };
    const r = await withBtn(e.target.querySelector('button'), () => api('/hotel/rates', { method: 'PUT', body }));
    toast(r.message, r.conflicts.length ? 'info' : 'ok', 6000); go('#/hd/rates' + qs({ from, _: Date.now() }));
  });
});

// ============ DANH MỤC DỊCH VỤ ============
route('/hd/services', async () => {
  const page = layout('services', 'Danh mục dịch vụ'); if (!page || !guard(() => can('services'), page)) return;
  setHTML(page, loading());
  const list = await api('/hotel/services');
  const w = can('services.write');
  const CU = { none: 'Không cho hủy trực tuyến', new: 'Khi mới gửi', received: 'Đến khi đã tiếp nhận', confirmed: 'Đến khi đã xác nhận' };
  setHTML(page, html`<div class="page-head"><div><h1>Danh mục dịch vụ My Stay</h1><div class="small muted">Chỉ dịch vụ đang hoạt động mới hiển thị cho khách. Giá và điều kiện do khách sạn quyết định.</div></div>${w ? html`<button class="btn btn-primary" data-new>${icon('plus', 'sm')} Thêm dịch vụ</button>` : ''}</div>
    ${Object.entries(state.meta.categories).map(([c, t]) => { const items = list.filter((s) => s.category === c); if (!items.length && !w) return ''; return html`<div class="card mb"><div class="card-head"><h3>${icon(CAT_ICON[c])} ${t}</h3><span class="small muted">${items.filter((s) => s.active).length}/${items.length} đang hoạt động</span></div>
      ${table([{ t: 'Dịch vụ', v: (s) => html`<b>${s.name}</b><div class="xs muted">${s.description || ''}</div>` }, { t: 'Giá', num: 1, v: (s) => (s.price == null ? 'Báo giá' : s.price === 0 ? 'Miễn phí' : `${money(s.price)}/${s.unit}`) }, { t: 'Giờ phục vụ', v: (s) => s.service_hours || '—' },
        { t: 'Khách được hủy', v: (s) => CU[s.cancellable_until] }, { t: 'Lượt yêu cầu', num: 1, v: (s) => s.request_count }, { t: 'Trạng thái', v: (s) => (w ? html`<label class="check"><input type="checkbox" data-toggle="${s.id}" ${s.active ? raw('checked') : ''}> ${s.active ? 'Hoạt động' : 'Tạm ngừng'}</label>` : html`<span class="badge ${s.active ? 'ok' : ''}">${s.active ? 'Hoạt động' : 'Tạm ngừng'}</span>`) },
        { t: '', v: (s) => (w ? html`<button class="btn btn-ghost btn-sm" data-edit="${s.id}">Sửa</button>` : '') }], items, { emptyText: 'Chưa có dịch vụ trong nhóm này' })}</div>`; })}`);
  const form = (s = {}) => {
    const m = modal({ title: s.id ? 'Sửa dịch vụ' : 'Thêm dịch vụ', wide: true, body: html`<form id="sf" class="form-grid"><label class="field"><span>Nhóm dịch vụ</span><select name="category">${Object.entries(state.meta.categories).map(([k, t]) => html`<option value="${k}" ${s.category === k ? raw('selected') : ''}>${t}</option>`)}</select></label><label class="field"><span>Tên dịch vụ *</span><input name="name" value="${s.name || ''}"></label>
      <label class="field"><span>Giá (VND) – để trống nếu cần báo giá</span><input type="number" name="price" min="0" step="1000" value="${s.price ?? ''}"></label><label class="field"><span>Đơn vị tính</span><input name="unit" value="${s.unit || 'lần'}"></label>
      <label class="field"><span>Thời gian phục vụ</span><input name="service_hours" value="${s.service_hours || ''}" placeholder="VD: 07:00 – 22:00"></label><label class="field"><span>Khách được hủy yêu cầu</span><select name="cancellable_until">${Object.entries(CU).map(([k, t]) => html`<option value="${k}" ${(s.cancellable_until || 'received') === k ? raw('selected') : ''}>${t}</option>`)}</select></label>
      <label class="field full"><span>Mô tả</span><textarea name="description">${s.description || ''}</textarea></label><label class="field full"><span>Điều kiện sử dụng</span><input name="conditions" value="${s.conditions || ''}"></label>
      <label class="field full"><span>Ảnh (https://images.unsplash.com/…)</span><input name="image" value="${s.image || ''}"></label>
      <label class="check"><input type="checkbox" name="requires_time" ${s.requires_time ?? 1 ? raw('checked') : ''}> Yêu cầu khách chọn thời gian</label><label class="check"><input type="checkbox" name="active" ${s.active ?? 1 ? raw('checked') : ''}> Đang hoạt động</label></form>`,
      foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Lưu</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { const v = formData(m.querySelector('#sf')); await withBtn(e.target, () => api(s.id ? '/hotel/services/' + s.id : '/hotel/services', { method: s.id ? 'PUT' : 'POST', body: v }), { success: 'Đã lưu dịch vụ' }); closeModal(); go('#/hd/services'); });
  };
  on(page, '[data-new]', 'click', () => form());
  on(page, '[data-edit]', 'click', (e, b) => form(list.find((s) => s.id === +b.dataset.edit)));
  on(page, '[data-toggle]', 'change', async (e, c) => { await withBtn(null, () => api('/hotel/services/' + c.dataset.toggle, { method: 'PUT', body: { active: c.checked } }), { success: c.checked ? 'Đã bật dịch vụ' : 'Đã tạm ngừng dịch vụ' }).catch(() => { c.checked = !c.checked; }); c.parentElement.lastChild.textContent = c.checked ? ' Hoạt động' : ' Tạm ngừng'; });
});

// ============ KHÁCH HÀNG ============
route('/hd/guests', async ({ query }) => {
  const page = layout('guests', 'Khách hàng'); if (!page || !guard(() => can('guests'), page)) return;
  setHTML(page, html`<div class="page-head"><h1>Khách hàng</h1></div><form class="toolbar" id="flt"><input type="search" name="q" placeholder="Tên, email, SĐT…" value="${query.q || ''}"><button class="btn btn-primary btn-sm">Tìm</button></form><div id="gl">${loading()}</div>`);
  $('#flt').addEventListener('submit', (e) => { e.preventDefault(); go('#/hd/guests' + qs(formData(e.target))); });
  const rows = await api('/hotel/guests' + qs({ q: query.q }));
  setHTML($('#gl'), table([{ t: 'Khách', v: (g) => html`<b>${g.name}</b>${g.in_house ? html` <span class="badge ok">Đang lưu trú</span>` : ''}<div class="xs muted">${g.email}</div>` }, { t: 'Điện thoại', v: (g) => g.phone }, { t: 'Booking', num: 1, v: (g) => g.bookings }, { t: 'Lượt lưu trú', num: 1, v: (g) => g.stays }, { t: 'Chi tiêu (hoàn tất)', num: 1, v: (g) => money(g.spent) }, { t: 'Gần nhất', v: (g) => fmtDate(g.last_checkin) }], rows, { onRow: 1 }));
  const open = async (email) => {
    const g = await api('/hotel/guests/' + encodeURIComponent(email));
    const m = modal({ title: g.name, wide: true, body: html`<div class="small muted">${g.email} · ${g.phone}</div><div class="grid g2 mt"><div><h4>Lịch sử lưu trú</h4>${g.bookings.map((b) => html`<a class="review-item row between" style="display:flex;color:inherit" href="#/hd/reservations/${b.id}"><span class="small"><b>${b.code}</b> · ${b.room_name}<div class="xs muted">${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${money(b.total)}</div></span>${bookingBadge(b.status, b.status_label)}</a>`)}
      <h4 class="mt">Yêu cầu dịch vụ</h4>${g.requests.length ? g.requests.map((r) => html`<div class="row between small review-item"><span>${r.service_name} <span class="xs muted">${fmtDateTime(r.created_at)}</span></span>${srBadge(r.status, r.status_label)}</div>`) : html`<p class="small muted">Chưa có.</p>`}</div>
      <div>${g.notes ? html`<h4>Ghi chú nội bộ</h4><p class="xs muted">Chỉ nhân viên khách sạn được phân quyền thấy. Không ghi thông tin nhạy cảm.</p><form id="gn" class="row nw"><input name="note" placeholder="VD: Khách thích phòng tầng cao"><button class="btn btn-primary btn-sm">Thêm</button></form>${g.notes.map((n) => html`<div class="review-item small">${n.note}<div class="xs muted">${n.author_name} · ${fmtDateTime(n.created_at)}</div></div>`)}` : ''}</div></div>` });
    m.querySelector('#gn')?.addEventListener('submit', async (e) => { e.preventDefault(); await withBtn(e.target.querySelector('button'), () => api(`/hotel/guests/${encodeURIComponent(email)}/notes`, { method: 'POST', body: { note: e.target.note.value } }), { success: 'Đã thêm ghi chú' }); open(email); });
  };
  bindRows($('#gl'), rows, (g) => open(g.email));
  if (query.email) open(query.email);
});

// ============ ĐÁNH GIÁ ============
route('/hd/reviews', async ({ query }) => {
  const page = layout('reviews', 'Đánh giá'); if (!page || !guard(() => can('reviews'), page)) return;
  setHTML(page, loading());
  const d = await api('/hotel/reviews' + qs(query));
  const w = can('reviews.reply');
  setHTML(page, html`<div class="page-head"><h1>Đánh giá của khách</h1><div class="row">${statTile('Điểm trung bình', d.summary.avg ? String(d.summary.avg).replace('.', ',') : '—', `${d.summary.n} đánh giá · ${d.summary.unreplied} chưa phản hồi`, 'star')}</div></div>
    <div class="row mb">${[[{}, 'Tất cả'], [{ min: 9 }, '9–10'], [{ min: 7, max: 9 }, '7–8.9'], [{ max: 7 }, 'Dưới 7'], [{ unreplied: 1 }, 'Chưa phản hồi']].map(([q, t]) => html`<a class="chip ${JSON.stringify(q) === JSON.stringify(Object.fromEntries(Object.entries(query).map(([k, v]) => [k, +v]))) ? 'active' : ''}" href="#/hd/reviews${qs(q)}">${t}</a>`)}</div>
    <div class="card card-pad">${d.reviews.length ? d.reviews.map((r) => html`<div class="review-item"><div class="row between"><span><b>${r.author_name}</b> <span class="xs muted">${fmtDate(r.created_at)}</span> ${demoTag(r.is_demo)}</span><span class="score">${String(r.rating).replace('.', ',')}</span></div>${r.title ? html`<h4 class="mt">${r.title}</h4>` : ''}<p class="small">${r.content}</p>
      ${r.hotel_reply ? html`<div class="reply"><b>Phản hồi (${fmtDate(r.reply_at)})</b><div>${r.hotel_reply}</div></div>` : w ? html`<form class="row nw" data-reply="${r.id}"><input name="reply" placeholder="Viết phản hồi công khai…"><button class="btn btn-primary btn-sm">Phản hồi</button></form>` : ''}</div>`) : empty('Không có đánh giá')}</div>`);
  on(page, '[data-reply]', 'submit', async (e, f) => { e.preventDefault(); await withBtn(f.querySelector('button'), () => api(`/hotel/reviews/${f.dataset.reply}/reply`, { method: 'POST', body: { reply: f.reply.value } }), { success: 'Đã đăng phản hồi' }); go('#/hd/reviews' + qs(query)); });
});

// ============ TÀI CHÍNH ============
route('/hd/finance', async ({ query }) => {
  const page = layout('finance', 'Tài chính & đối soát'); if (!page || !guard(() => can('finance'), page)) return;
  setHTML(page, loading());
  const d = await api('/hotel/finance' + qs({ period: query.period }));
  const canRec = ['manager', 'accountant'].includes(state.me.staff.department);
  const REC = { draft: ['Nháp', ''], sent: ['Chờ khách sạn xác nhận', 'warn'], confirmed: ['Đã xác nhận', 'info'], disputed: ['Đang khiếu nại', 'err'], settled: ['Đã thanh toán', 'ok'] };
  setHTML(page, html`<div class="page-head"><div><h1>Tài chính & đối soát</h1><div class="small muted">Hoa hồng đặt phòng ${d.rates.commission_rate}% · Hoa hồng dịch vụ ${d.rates.service_commission_rate}% · Chỉ tính trên booking hoàn tất hợp lệ</div></div>
      <form class="row" id="pf"><input type="month" name="period" value="${d.period}" style="width:auto;height:38px"><button class="btn btn-outline btn-sm">Xem kỳ</button></form></div>
    <div class="grid g4 mb">${statTile('Booking hoàn tất', d.summary.bookings, `Kỳ ${d.period}`, 'check')}${statTile('Giá trị booking', money(d.summary.gross), '', 'dollar')}${statTile('Hoa hồng VIVIA', money(d.summary.commission), 'Booking + dịch vụ', 'file')}${statTile('Khách sạn được nhận', money(d.summary.hotel_receives), 'Trước điều chỉnh', 'building')}</div>
    <div class="card mb"><div class="card-head"><h3>Bảng đối soát VIVIA</h3></div>${table([{ t: 'Kỳ', v: (r) => r.period }, { t: 'Booking', num: 1, v: (r) => r.bookings_count }, { t: 'Giá trị tính HH', num: 1, v: (r) => money(r.gross_value) }, { t: 'HH booking', num: 1, v: (r) => money(r.booking_commission) }, { t: 'HH dịch vụ', num: 1, v: (r) => money(r.service_commission) },
      { t: 'VIVIA thu hộ', num: 1, v: (r) => money(r.collected_by_vivia) }, { t: 'Phí hủy thu hộ', num: 1, v: (r) => money(r.adjustments) }, { t: 'Công nợ', num: 1, v: (r) => html`<b style="color:${r.net_balance >= 0 ? 'var(--ok)' : 'var(--err)'}">${money(Math.abs(r.net_balance))}</b><div class="xs muted">${r.net_balance >= 0 ? 'VIVIA trả KS' : 'KS trả VIVIA'}</div>` },
      { t: 'Trạng thái', v: (r) => html`<span class="badge ${REC[r.status][1]}">${REC[r.status][0]}</span>${r.note ? html`<div class="xs muted">${r.note}</div>` : ''}` }, { t: '', v: (r) => (canRec && r.status === 'sent' ? html`<div class="row nw"><button class="btn btn-primary btn-sm" data-rec="${r.id}" data-a="confirmed">Xác nhận</button><button class="btn btn-outline btn-sm" data-rec="${r.id}" data-a="disputed">Khiếu nại</button></div>` : '') }], d.reconciliations, { emptyText: 'Chưa có bảng đối soát' })}</div>
    <div class="card mb"><div class="card-head"><h3>Booking hoàn tất trong kỳ</h3></div>${table([{ t: 'Mã', v: (b) => b.code }, { t: 'Khách', v: (b) => b.contact_name }, { t: 'Trả phòng', v: (b) => fmtDate(b.checkout) }, { t: 'Thanh toán', v: (b) => (b.payment_method === 'pay_at_hotel' ? 'Tại KS' : 'Qua VIVIA (sandbox)') }, { t: 'Giá trị', num: 1, v: (b) => money(b.total) }, { t: 'Cơ sở tính HH', num: 1, v: (b) => money(b.base_amount) }, { t: 'HH', num: 1, v: (b) => `${money(b.commission)} (${b.rate}%)` }], d.completed, { emptyText: 'Không có booking hoàn tất trong kỳ' })}</div>
    <div class="grid g2"><div class="card"><div class="card-head"><h3>Hủy / hoàn tiền trong kỳ</h3></div>${table([{ t: 'Mã', v: (a) => a.code }, { t: 'Phí hủy', num: 1, v: (a) => money(a.cancellation_fee) }, { t: 'Hoàn khách', num: 1, v: (a) => (a.refund_amount ? `${money(a.refund_amount)} (${a.refund_status})` : '—') }], d.adjustments, { emptyText: 'Không có' })}</div>
      <div class="card"><div class="card-head"><h3>Hoa hồng dịch vụ</h3></div>${table([{ t: 'Yêu cầu', v: (s) => s.request_code }, { t: 'Giá trị', num: 1, v: (s) => money(s.base_amount) }, { t: 'HH', num: 1, v: (s) => money(s.amount) }], d.service_commissions, { emptyText: 'Không có' })}</div></div>
    <div class="card mt"><div class="card-head"><h3>Giao dịch thanh toán phát sinh trong kỳ</h3></div>${table([{ t: 'Booking', v: (p) => p.code }, { t: 'Phương thức', v: (p) => p.method }, { t: 'Số tiền', num: 1, v: (p) => money(p.amount) }, { t: 'Trạng thái', v: (p) => payBadge(p.status, p.status_label) }, { t: 'Thời gian', v: (p) => fmtDateTime(p.created_at) }], d.transactions)}</div>`);
  $('#pf').addEventListener('submit', (e) => { e.preventDefault(); go('#/hd/finance' + qs(formData(e.target))); });
  on(page, '[data-rec]', 'click', async (e, b) => {
    let note;
    if (b.dataset.a === 'disputed') { const r = await confirmDialog({ title: 'Khiếu nại bảng đối soát', message: 'Mô tả nội dung chưa khớp để VIVIA kiểm tra.', input: { label: 'Nội dung', required: true } }); if (!r) return; note = r.value; }
    await withBtn(b, () => api('/hotel/reconciliations/' + b.dataset.rec, { method: 'POST', body: { action: b.dataset.a, note } }), { success: 'Đã cập nhật đối soát' }); go('#/hd/finance' + qs(query));
  });
});

// ============ NHÂN VIÊN ============
route('/hd/staff', async () => {
  const page = layout('staff', 'Nhân viên & phân quyền'); if (!page || !guard(() => can('staff'), page)) return;
  setHTML(page, loading());
  const d = await api('/hotel/staff');
  const PERM = { overview: 'Tổng quan', reservations: 'Xem đặt phòng', 'reservations.write': 'Xử lý đặt phòng', rooms: 'Xem phòng', 'rooms.write': 'Sửa phòng', rates: 'Xem giá', 'rates.write': 'Sửa giá', 'requests.write': 'Xử lý yêu cầu', services: 'Xem dịch vụ', 'services.write': 'Sửa dịch vụ', guests: 'Khách hàng', 'guests.notes': 'Ghi chú khách', reviews: 'Đánh giá', 'reviews.reply': 'Phản hồi đánh giá', finance: 'Tài chính', staff: 'Nhân viên', reports: 'Báo cáo', settings: 'Cài đặt' };
  const permText = (p) => p.startsWith('requests:') ? `Yêu cầu: ${p.split(':')[1] === '*' ? 'tất cả' : p.split(':')[1].split(',').map((c) => state.meta.categories[c]).join(', ')}` : PERM[p] || p;
  setHTML(page, html`<div class="page-head"><h1>Nhân viên & phân quyền</h1><button class="btn btn-primary" data-new>${icon('plus', 'sm')} Tạo tài khoản nhân viên</button></div>
    ${table([{ t: 'Nhân viên', v: (s) => html`<b>${s.full_name}</b><div class="xs muted">${s.email}</div>` }, { t: 'Bộ phận', v: (s) => html`<select data-dept="${s.id}" ${s.user_id === state.me.user.id ? raw('disabled') : ''}>${Object.entries(d.departments).map(([k, t]) => html`<option value="${k}" ${s.department === k ? raw('selected') : ''}>${t}</option>`)}</select>` }, { t: 'Chức danh', v: (s) => s.title || '—' },
      { t: 'Đăng nhập gần nhất', v: (s) => fmtDateTime(s.last_login_at) }, { t: 'Trạng thái', v: (s) => html`<span class="badge ${s.status === 'active' ? 'ok' : ''}">${s.status === 'active' ? 'Hoạt động' : 'Ngừng'}</span>` },
      { t: '', v: (s) => (s.user_id === state.me.user.id ? html`<span class="xs muted">Bạn</span>` : html`<button class="btn btn-ghost btn-sm" data-toggle="${s.id}" data-st="${s.status === 'active' ? 'inactive' : 'active'}">${s.status === 'active' ? 'Vô hiệu hóa' : 'Kích hoạt'}</button>`) }], d.staff)}
    <div class="card card-pad mt"><h3>Ma trận quyền theo bộ phận</h3><div class="grid g2">${Object.entries(d.permissions).map(([k, perms]) => html`<div><b>${d.departments[k]}</b><div class="row mt" style="gap:4px">${perms.map((p) => html`<span class="tag">${permText(p)}</span>`)}</div></div>`)}</div></div>`);
  on(page, '[data-dept]', 'change', async (e, s) => { await withBtn(null, () => api('/hotel/staff/' + s.dataset.dept, { method: 'PUT', body: { department: s.value } }), { success: 'Đã cập nhật bộ phận' }); });
  on(page, '[data-toggle]', 'click', async (e, b) => { await withBtn(b, () => api('/hotel/staff/' + b.dataset.toggle, { method: 'PUT', body: { status: b.dataset.st } }), { success: 'Đã cập nhật' }); go('#/hd/staff'); });
  on(page, '[data-new]', 'click', () => {
    const m = modal({ title: 'Tạo tài khoản nhân viên', body: html`<form id="nf" class="stack" novalidate><label class="field"><span>Họ tên</span><input name="full_name"></label><label class="field"><span>Email đăng nhập</span><input type="email" name="email"></label>
      <label class="field"><span>Mật khẩu tạm</span><input type="text" name="password" placeholder="Tối thiểu 8 ký tự, có chữ và số"></label><label class="field"><span>Bộ phận</span><select name="department">${Object.entries(d.departments).map(([k, t]) => html`<option value="${k}">${t}</option>`)}</select></label><label class="field"><span>Chức danh</span><input name="title"></label></form>`,
      foot: html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-save>Tạo</button>` });
    m.querySelector('[data-save]').addEventListener('click', async (e) => { const f = m.querySelector('#nf'); if (!validate(f, { full_name: R.required('họ tên'), email: R.email, password: R.password })) return; await withBtn(e.target, () => api('/hotel/staff', { method: 'POST', body: formData(f) }), { success: 'Đã tạo tài khoản nhân viên' }); closeModal(); go('#/hd/staff'); });
  });
});

// ============ BÁO CÁO ============
route('/hd/reports', async () => {
  const page = layout('reports', 'Báo cáo'); if (!page || !guard(() => can('reports'), page)) return;
  setHTML(page, loading());
  const d = await api('/hotel/reports');
  setHTML(page, html`<div class="page-head"><div><h1>Báo cáo hoạt động</h1><div class="small muted">${fmtDate(d.from)} → ${fmtDate(d.to)} · Dữ liệu DEMO</div></div></div>
    <div class="grid g4 mb">${statTile('Tỷ lệ hủy', d.cancel_rate + '%', 'Theo ngày nhận phòng', 'x')}${statTile('Mức hài lòng', d.satisfaction.avg ? String(d.satisfaction.avg).replace('.', ',') + '/10' : '—', `${d.satisfaction.n} đánh giá · ${d.satisfaction.excellent || 0} xuất sắc`, 'star')}
      ${statTile('Tổng booking', num(d.monthly.reduce((a, m) => a + m.bookings, 0)), '', 'calendar')}${statTile('Đêm phòng đã bán', num(d.monthly.reduce((a, m) => a + m.room_nights, 0)), '', 'bed')}</div>
    <div class="grid g2"><div class="card"><div class="card-head"><h3>Booking theo tháng nhận phòng</h3></div><div class="card-body">${barChart({ data: d.monthly, label: (x) => monthLabel(x.period), value: (x) => x.bookings, title: 'Booking theo tháng' })}</div></div>
      <div class="card"><div class="card-head"><h3>Doanh thu (booking hoàn tất)</h3></div><div class="card-body">${barChart({ data: d.monthly, label: (x) => monthLabel(x.period), value: (x) => x.revenue, format: money, title: 'Doanh thu' })}</div></div>
      <div class="card"><div class="card-head"><h3>Công suất phòng (%)</h3></div><div class="card-body">${barChart({ data: d.occupancy, label: (x) => monthLabel(x.period), value: (x) => x.occupancy || 0, format: (v) => v + '%', title: 'Công suất' })}</div></div>
      <div class="card"><div class="card-head"><h3>Dịch vụ được yêu cầu nhiều</h3></div><div class="card-body">${d.top_services.length ? hbars(d.top_services, { label: (x) => x.name, value: (x) => x.n }) : empty('Chưa có dữ liệu')}</div></div>
      <div class="card"><div class="card-head"><h3>Thời gian xử lý yêu cầu</h3></div>${table([{ t: 'Nhóm', v: (x) => x.category_label }, { t: 'Hoàn tất', num: 1, v: (x) => x.n }, { t: 'TB phút', num: 1, v: (x) => x.avg_minutes }, { t: 'Đánh giá', num: 1, v: (x) => (x.rating ? x.rating + '/5' : '—') }], d.handling)}</div>
      <div class="card"><div class="card-head"><h3>Theo loại phòng</h3></div>${table([{ t: 'Loại phòng', v: (x) => x.name }, { t: 'Booking', num: 1, v: (x) => x.bookings }, { t: 'Đêm phòng', num: 1, v: (x) => x.room_nights }], d.by_room)}</div></div>`);
});

// ============ CÀI ĐẶT ============
route('/hd/settings', async () => {
  const page = layout('settings', 'Cài đặt khách sạn'); if (!page || !guard(() => can('settings'), page)) return;
  setHTML(page, loading());
  const h = await api('/hotel/settings');
  const P = [['children', 'Chính sách trẻ em'], ['pets', 'Chính sách vật nuôi'], ['smoking', 'Chính sách hút thuốc'], ['deposit', 'Chính sách đặt cọc'], ['cancellation', 'Ghi chú hủy & hoàn tiền'], ['other', 'Quy định khác']];
  setHTML(page, html`<div class="page-head"><h1>Cài đặt khách sạn</h1><a class="btn btn-outline btn-sm" href="#/hotel/${h.slug}" target="_blank">Xem trang trên VIVIA</a></div>
    <form id="hs" class="stack"><div class="card card-pad"><h3>Thông tin chung</h3><div class="form-grid"><label class="field"><span>Tên khách sạn</span><input value="${h.name}" disabled><div class="hint">Đổi tên cần liên hệ VIVIA để xác minh.</div></label><label class="field"><span>Địa chỉ</span><input name="address" value="${h.address}"></label>
      <label class="field"><span>Điện thoại liên hệ</span><input name="phone" value="${h.phone || ''}"></label><label class="field"><span>Email liên hệ</span><input name="email" value="${h.email || ''}"></label>
      <label class="field"><span>Giờ nhận phòng</span><input type="time" name="checkin_time" value="${h.checkin_time}"></label><label class="field"><span>Giờ trả phòng</span><input type="time" name="checkout_time" value="${h.checkout_time}"></label>
      <label class="field full"><span>Mô tả ngắn</span><input name="short_description" value="${h.short_description || ''}"></label><label class="field full"><span>Giới thiệu chi tiết</span><textarea name="description" rows="5">${h.description || ''}</textarea></label>
      <label class="field full"><span>Logo (đường dẫn)</span><input name="logo" value="${h.logo || ''}"></label></div></div>
    <div class="card card-pad"><h3>Tiện nghi nổi bật</h3><div class="grid g4">${Object.entries(h.amenity_options).map(([k, t]) => html`<label class="check"><input type="checkbox" name="highlights" data-multi value="${k}" ${h.highlights.includes(k) ? raw('checked') : ''}> ${t}</label>`)}</div></div>
    <div class="card card-pad"><h3>Chính sách</h3><div class="form-grid">${P.map(([k, t]) => html`<label class="field"><span>${t}</span><textarea name="pol_${k}" rows="2">${h.policies[k] || ''}</textarea></label>`)}</div></div>
    <div class="card card-pad"><h3>Hình ảnh</h3><p class="small muted">Mỗi dòng: đường dẫn ảnh | chú thích. Bản demo dùng ảnh từ images.unsplash.com.</p><textarea name="images" rows="6">${h.images.map((i) => `${i.url} | ${i.caption || ''}`).join('\n')}</textarea></div>
    <div class="card card-pad"><h3>Đặt phòng & thông báo</h3><label class="check"><input type="checkbox" name="instant_confirm" ${h.instant_confirm ? raw('checked') : ''}> Tự động xác nhận booking (tắt để lễ tân duyệt thủ công)</label>
      <label class="check mt"><input type="checkbox" name="n_booking" ${h.notify_settings.new_booking !== false ? raw('checked') : ''}> Thông báo khi có booking mới</label><label class="check mt"><input type="checkbox" name="n_request" ${h.notify_settings.new_request !== false ? raw('checked') : ''}> Thông báo khi có yêu cầu dịch vụ mới</label></div>
    <div><button class="btn btn-primary btn-lg">Lưu cài đặt</button></div></form>
    <div class="card card-pad mt"><h3>Hợp tác với VIVIA</h3><dl class="kv small"><dt>Trạng thái</dt><dd>${h.partner_status}</dd><dt>Hoa hồng đặt phòng</dt><dd>${h.commission_rate}%</dd><dt>Hoa hồng dịch vụ</dt><dd>${h.service_commission_rate}%</dd><dt>Điều khoản</dt><dd>${h.contract_terms || '—'}</dd></dl></div>`);
  $('#hs').addEventListener('submit', async (e) => {
    e.preventDefault(); const v = formData(e.target);
    const images = v.images.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter(([u]) => u).map(([url, caption]) => ({ url, caption }));
    const body = { ...v, images, highlights: v.highlights, policies: Object.fromEntries(P.map(([k]) => [k, v['pol_' + k]])), instant_confirm: v.instant_confirm, notify_settings: { new_booking: v.n_booking, new_request: v.n_request } };
    await withBtn(e.target.querySelector('.btn-lg'), () => api('/hotel/settings', { method: 'PUT', body }), { success: 'Đã lưu – thông tin hiển thị ngay trên website VIVIA' });
  });
});
