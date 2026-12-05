// My Stay – không gian quản lý kỳ lưu trú & yêu cầu dịch vụ
import {
  html, raw, icon, state, api, $, $$, on, setHTML, go, qs, route, money, fmtDate, fmtDateTime, fmtPref, nowVNInput, timeAgo, imgTag, toast, loading, empty,
  withBtn, modal, closeModal, confirmDialog, bookingBadge, srBadge, CAT_ICON, demoTag, nightsBetween, stepper, bindSteppers, formData,
} from './core.js';
import { siteLayout } from './layout.js';

const CAT_DESC = { fnb: 'Gọi món, đồ uống, bữa ăn tại phòng', laundry: 'Giặt ủi, giặt khô, giặt nhanh', room: 'Dọn phòng, thay khăn, vật dụng, báo sự cố', spa: 'Spa, massage, tiện ích thư giãn', transport: 'Xe sân bay, thuê xe, đưa đón' };
const ORDER = ['new', 'received', 'confirmed', 'in_progress', 'completed'];
let pollTimer = null;
const stopPoll = () => { clearInterval(pollTimer); pollTimer = null; };
window.addEventListener('hashchange', stopPoll);

function msNav(code, active) {
  const items = [['', 'Tổng quan', 'home'], ['/services', 'Dịch vụ', 'grid'], ['/requests', 'Yêu cầu', 'list'], ['/notifications', 'Thông báo', 'bell']];
  return html`<nav class="bottom-nav" aria-label="My Stay">${items.map(([p, t, i]) => html`<a href="#/mystay/${code}${p}" class="${active === (p || '/') ? 'active' : ''}">${icon(i)}<span>${t}</span></a>`)}</nav>`;
}
function msTabs(code, active) {
  const items = [['', 'Tổng quan'], ['/services', 'Dịch vụ'], ['/requests', 'Yêu cầu của tôi'], ['/notifications', 'Thông báo'], ['/hotel', 'Khách sạn & liên hệ'], ['/help', 'Hỗ trợ']];
  return html`<div class="tabs hide-sm" role="tablist">${items.map(([p, t]) => html`<a href="#/mystay/${code}${p}" class="${active === (p || '/') ? 'active' : ''}">${t}</a>`)}</div>`;
}
async function loadStay(code) {
  const d = await api('/mystay/' + code);
  state.stay = d; return d;
}
function header(d, stays) {
  const b = d.booking; const u = state.me?.user;
  const today = d.today;
  const phase = b.status === 'checked_in' ? `Đêm thứ ${Math.min(b.nights, nightsBetween(b.checkin, today) + 1)}/${b.nights}` : today < b.checkin ? `Còn ${nightsBetween(today, b.checkin)} ngày đến ngày nhận phòng` : '';
  return html`<section class="ms-hero"><div class="container"><div class="row between">
    <div><div class="eyebrow" style="color:var(--gold-400)">${icon('sparkle', 'sm')} My Stay</div><h1 class="mb0">Xin chào, ${(u?.full_name || b.contact_name).split(' ').slice(-1)[0]}!</h1><div style="opacity:.85">${b.hotel.name} · ${phase}</div></div>
    ${stays?.length > 1 ? html`<label class="small" style="color:#fff">Kỳ lưu trú <select data-switch style="width:auto;height:38px;margin-left:6px">${stays.map((s) => html`<option value="${s.code}" ${s.code === b.code ? raw('selected') : ''}>${s.hotel.name} · ${fmtDate(s.checkin)}</option>`)}</select></label>` : ''}</div></div></section>`;
}
async function frame(code, active, body) {
  const page = siteLayout('mystay', { bottomNav: msNav(code, active) });
  setHTML(page, loading('Đang tải kỳ lưu trú…'));
  const [d, list] = await Promise.all([loadStay(code), api('/mystay')]);
  if (!d.booking.mystay_eligible) {
    return setHTML(page, html`<div class="container"><div class="card card-pad mt-lg">${empty('Booking chưa đủ điều kiện dùng My Stay', d.booking.status === 'pending' ? 'My Stay sẽ mở khi khách sạn xác nhận booking và thanh toán (nếu có) hoàn tất.' : `Trạng thái booking: ${d.booking.status_label}. My Stay chỉ dành cho booking đã xác nhận hoặc đang lưu trú.`, html`<a class="btn btn-primary" href="#/booking/${code}">Xem chi tiết booking</a>`)}</div></div>`);
  }
  setHTML(page, html`${header(d, list.stays)}<div class="container ms-card"><div class="card card-pad" style="margin-bottom:18px">${msTabs(code, active)}<div id="ms-body"></div></div></div>`);
  page.querySelector('[data-switch]')?.addEventListener('change', (e) => go('#/mystay/' + e.target.value));
  await body($('#ms-body'), d);
}

// ---------- Trang giới thiệu / danh sách kỳ lưu trú ----------
route('/mystay', async () => {
  const page = siteLayout('mystay'); setHTML(page, loading());
  const r = await api('/mystay');
  const intro = state.meta?.cms?.mystay_intro || {};
  if (r.authenticated && !r.staff && r.stays.length === 1 && r.stays[0].mystay_eligible) return go('#/mystay/' + r.stays[0].code);
  const introHtml = html`<div class="mystay-band"><div><div class="eyebrow" style="color:var(--gold-400)">My Stay</div><h1 style="color:#fff">${intro.title || 'My Stay'}</h1><p>${intro.text}</p>
      ${!r.authenticated ? html`<div class="row mt"><a class="btn btn-accent" href="#/login?next=%23%2Fmystay">Đăng nhập để mở My Stay</a><a class="btn" style="background:rgba(255,255,255,.15);color:#fff" href="#/lookup">Tra cứu bằng mã đặt phòng</a></div>
        <p class="small mt" style="opacity:.8">My Stay chỉ hiển thị dữ liệu lưu trú của chính bạn – cần đăng nhập hoặc xác minh mã đặt phòng + email.</p>` : ''}</div>
    <div class="svc-grid">${Object.entries(state.meta.categories).map(([k, t]) => html`<div class="svc-tile">${icon(CAT_ICON[k], 'lg')}<div><b>${t}</b><div class="xs" style="opacity:.8">${CAT_DESC[k]}</div></div></div>`)}<div class="svc-tile">${icon('clock', 'lg')}<div><b>Theo dõi trạng thái</b><div class="xs" style="opacity:.8">Mới gửi → Đã tiếp nhận → … → Hoàn tất</div></div></div></div></div>`;
  if (!r.authenticated) return setHTML(page, html`<div class="container section">${introHtml}
    <div class="grid g3 mt-lg">${[['1', 'Đặt phòng trên VIVIA', 'Booking hợp lệ được liên kết với tài khoản hoặc email của bạn.'], ['2', 'Mở My Stay', 'Khả dụng khi booking được xác nhận hoặc đang lưu trú.'], ['3', 'Gửi & theo dõi yêu cầu', 'Yêu cầu đi thẳng tới bộ phận phụ trách. Bạn nhận thông báo khi có cập nhật.']].map(([n, t, d]) => html`<div class="card card-pad"><span class="badge brand">Bước ${n}</span><h3 class="mt">${t}</h3><p class="small muted mb0">${d}</p></div>`)}</div></div>`);
  if (r.staff) return setHTML(page, html`<div class="container section">${introHtml}<div class="alert info mt">${icon('info')} Bạn đang đăng nhập bằng tài khoản nội bộ. My Stay dành cho khách lưu trú.</div></div>`);
  setHTML(page, html`<div class="container section"><h1>My Stay</h1><p class="muted">Chọn kỳ lưu trú để quản lý và gửi yêu cầu dịch vụ.</p>
    ${r.stays.length ? html`<div class="stack">${r.stays.map((b) => html`<div class="booking-row">${imgTag(b.hotel.image, b.hotel.name)}<div><div class="row">${bookingBadge(b.status, b.status_label)}<span class="xs muted">${b.code}</span></div><h3 class="mb0 mt">${b.hotel.name}</h3><div class="small muted">${b.room.name} · ${fmtDate(b.checkin)} → ${fmtDate(b.checkout)}</div></div>
      <div>${b.mystay_eligible ? html`<a class="btn btn-accent" href="#/mystay/${b.code}">Mở My Stay</a>` : html`<a class="btn btn-outline" href="#/booking/${b.code}">Chờ xác nhận</a>`}</div></div>`)}</div>`
      : html`<div class="card">${empty('Bạn chưa có kỳ lưu trú nào đang hoạt động', 'My Stay sẽ xuất hiện khi bạn có booking đã xác nhận.', html`<a class="btn btn-primary" href="#/hotels">Tìm khách sạn</a>`)}</div><div class="mt-lg">${introHtml}</div>`}</div>`);
});

// ---------- Tổng quan ----------
route('/mystay/:code', async ({ params }) => frame(params.code, '/', async (el, d) => {
  const b = d.booking;
  const reqs = await api(`/mystay/${b.code}/requests`);
  const open = reqs.filter((r) => ['new', 'received', 'confirming', 'confirmed', 'in_progress'].includes(r.status));
  const cats = new Set(d.services.map((s) => s.category));
  setHTML(el, html`<div class="grid g2 ms-over">
    <div><h2 style="font-size:20px">Booking hiện tại</h2><div class="row top nw">${imgTag(b.hotel.image, b.hotel.name, 'thumb')}<div><h3 class="mb0">${b.hotel.name}</h3><div class="small muted">${icon('map', 'sm')} ${b.hotel.address}</div></div></div>
      <dl class="kv mt"><dt>Mã booking</dt><dd><b>${b.code}</b> ${demoTag(b.is_demo)}</dd><dt>Trạng thái</dt><dd>${bookingBadge(b.status, b.status_label)}</dd><dt>Loại phòng</dt><dd>${b.room.name} × ${b.rooms_qty}${b.room_numbers ? html` · <b>Phòng ${b.room_numbers}</b>` : ''}</dd>
        <dt>Nhận phòng</dt><dd>${fmtDate(b.checkin, { long: true })} · ${b.hotel.checkin_time}</dd><dt>Trả phòng</dt><dd>${fmtDate(b.checkout, { long: true })} · ${b.hotel.checkout_time}</dd><dt>Số đêm</dt><dd>${b.nights} đêm · ${b.adults} người lớn${b.children ? `, ${b.children} trẻ em` : ''}</dd>
        <dt>Liên hệ khách sạn</dt><dd><a href="tel:${b.hotel.phone}">${b.hotel.phone}</a> · <a href="mailto:${b.hotel.email}">${b.hotel.email}</a></dd></dl>
      <div class="row mt"><a class="btn btn-accent" href="#/mystay/${b.code}/services">${icon('plus', 'sm')} Gửi yêu cầu dịch vụ</a><a class="btn btn-outline" href="#/booking/${b.code}">Chi tiết booking</a></div></div>
    <div><h2 style="font-size:20px">Yêu cầu đang xử lý <span class="badge gold">${open.length}</span></h2>
      ${open.length ? html`<div class="stack">${open.slice(0, 4).map((r) => html`<a class="svc-item cat-${r.category}" href="#/mystay/${b.code}/requests" style="color:inherit"><span class="svc-card" style="padding:0;border:0;background:none"><span class="si" style="width:42px;height:42px">${icon(CAT_ICON[r.category])}</span></span><div class="grow"><b class="small">${r.service_name}</b><div class="xs muted">${r.code} · ${timeAgo(r.created_at)}</div></div>${srBadge(r.status, r.status_label)}</a>`)}</div>
        <a class="btn btn-ghost btn-sm mt" href="#/mystay/${b.code}/requests">Xem tất cả yêu cầu ${icon('chevron', 'sm')}</a>` : html`<p class="small muted">Chưa có yêu cầu nào đang xử lý.</p>`}</div></div>
    <h2 style="font-size:20px" class="mt-lg">Dịch vụ của ${b.hotel.name}</h2><p class="small muted">Chỉ hiển thị dịch vụ khách sạn đang cung cấp.</p>
    ${catCards(b.code, cats)}`);
}));
function catCards(code, cats) {
  return html`<div class="svc-cards">${Object.entries(state.meta.categories).map(([k, t]) => html`<a class="svc-card cat-${k}" ${cats.has(k) ? raw(`href="#/mystay/${code}/service/${k}"`) : raw('aria-disabled="true" style="opacity:.45;pointer-events:none"')}><span class="si">${icon(CAT_ICON[k], 'lg')}</span><b>${t}</b><span class="xs muted">${cats.has(k) ? CAT_DESC[k] : 'Khách sạn chưa cung cấp'}</span></a>`)}</div>`;
}
route('/mystay/:code/services', async ({ params }) => frame(params.code, '/services', async (el, d) => {
  setHTML(el, html`<h2 style="font-size:20px">Chọn nhóm dịch vụ</h2>${catCards(params.code, new Set(d.services.map((s) => s.category)))}`);
}));

// ---------- Danh sách dịch vụ trong nhóm + biểu mẫu gửi yêu cầu ----------
route('/mystay/:code/service/:cat', async ({ params }) => frame(params.code, '/services', async (el, d) => {
  const b = d.booking; const cat = params.cat;
  const list = d.services.filter((s) => s.category === cat);
  const roomBound = ['fnb', 'laundry', 'room'].includes(cat);
  const notYet = roomBound && b.status !== 'checked_in' && d.today < b.checkin;
  setHTML(el, html`<a class="small" href="#/mystay/${b.code}/services">${icon('back', 'sm')} Tất cả dịch vụ</a>
    <div class="row mt"><span class="svc-card cat-${cat}" style="padding:0;border:0;background:none"><span class="si">${icon(CAT_ICON[cat], 'lg')}</span></span><div><h2 class="mb0" style="font-size:22px">${state.meta.categories[cat]}</h2><div class="small muted">${CAT_DESC[cat]}</div></div></div>
    ${notYet ? html`<div class="alert info mt">${icon('info')} Nhóm dịch vụ này khả dụng từ ngày nhận phòng (${fmtDate(b.checkin)}). Bạn có thể xem trước danh sách.</div>` : ''}
    ${list.length ? html`<div class="stack mt">${list.map((s) => html`<div class="svc-item">${s.image ? imgTag(s.image, s.name) : html`<span class="svc-card cat-${cat}" style="padding:0;border:0;background:none"><span class="si">${icon(CAT_ICON[cat], 'lg')}</span></span>`}
      <div class="grow"><b>${s.name}</b><div class="small muted">${s.description}</div><div class="xs muted mt">${icon('clock', 'sm')} ${s.service_hours || 'Theo giờ khách sạn'}${s.conditions ? ` · ${s.conditions}` : ''}</div></div>
      <div class="right"><div class="bold">${s.price === 0 ? 'Miễn phí' : s.price ? html`${money(s.price)}<span class="xs muted">/${s.unit}</span>` : html`<span class="badge warn">Cần báo giá</span>`}</div><button class="btn btn-primary btn-sm mt" data-svc="${s.id}" ${notYet ? raw('disabled') : ''}>Yêu cầu</button></div></div>`)}</div>`
      : empty('Khách sạn chưa cung cấp dịch vụ trong nhóm này')}`);
  on(el, '[data-svc]', 'click', (e, btn) => requestForm(b, d.services.find((s) => s.id === +btn.dataset.svc)));
}));

function requestForm(b, s) {
  const key = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random();
  const minTime = nowVNInput(30);
  const defTime = b.checkin > minTime.slice(0, 10) && s.category === 'transport' ? `${b.checkin}T10:00` : minTime;
  const isIssue = /sự cố/i.test(s.name);
  const placeholder = { transport: 'Điểm đón – điểm đến, số hiệu chuyến bay, số khách, số hành lý…', laundry: 'Loại quần áo, số lượng từng loại, lưu ý chất liệu…', fnb: 'Món, khẩu vị, dị ứng thực phẩm…', room: isIssue ? 'Mô tả sự cố: thiết bị nào, hiện tượng gì…' : 'Ghi rõ nhu cầu…', spa: 'Số người, liệu trình mong muốn, lưu ý sức khỏe…' }[s.category];
  let data = null;
  const formView = () => html`<form id="rq" novalidate><div class="alert ${s.price == null ? 'warn' : 'info'} small mb">${icon('info', 'sm')}<div><b>${s.name}</b><br>${s.price === 0 ? 'Dịch vụ miễn phí.' : s.price ? `Giá niêm yết: ${money(s.price)}/${s.unit}. Chi phí cuối cùng do khách sạn xác nhận.` : 'Dịch vụ cần báo giá – khách sạn sẽ gửi chi phí để bạn biết trước khi thực hiện.'}${s.service_hours ? html`<br>Thời gian phục vụ: ${s.service_hours}` : ''}</div></div>
    <div class="form-grid">${s.requires_time ? html`<label class="field ${s.price != null && s.unit !== 'lần' ? '' : 'full'}"><span>Thời gian mong muốn <b class="req">*</b></span><input type="datetime-local" name="preferred_time" min="${minTime}" max="${b.checkout}T23:59" value="${data?.preferred_time || defTime}"><div class="hint">Giờ Việt Nam (GMT+7)</div></label>` : ''}
      ${s.unit && s.unit !== 'lần' ? html`<div class="field"><span>Số lượng (${s.unit})</span>${stepper('quantity', data?.quantity || 1, 1, 50)}</div>` : html`<input type="hidden" name="quantity" value="1">`}
      <label class="field full"><span>Nội dung / ghi chú ${s.category === 'transport' || isIssue ? html`<b class="req">*</b>` : ''}</span><textarea name="details" maxlength="1000" placeholder="${placeholder}">${data?.details || ''}</textarea></label></div></form>`;
  const reviewView = () => html`<dl class="kv"><dt>Dịch vụ</dt><dd>${s.name}</dd><dt>Khách sạn</dt><dd>${b.hotel.name}</dd>${b.room_numbers ? html`<dt>Phòng</dt><dd>${b.room_numbers}</dd>` : ''}
    <dt>Thời gian mong muốn</dt><dd>${data.preferred_time ? fmtPref(data.preferred_time.replace('T', ' ')) : 'Sớm nhất có thể'}</dd><dt>Số lượng</dt><dd>${data.quantity}${s.unit ? ' ' + s.unit : ''}</dd>
    <dt>Ghi chú</dt><dd>${data.details || '—'}</dd><dt>Chi phí dự kiến</dt><dd>${s.price == null ? html`<span class="badge warn">Chờ khách sạn báo giá</span>` : s.price === 0 ? 'Miễn phí' : html`<b>${money(s.price * data.quantity)}</b>`}</dd></dl>
    <p class="xs muted mt">Yêu cầu được gửi tới bộ phận ${state.meta.departments[{ fnb: 'restaurant', laundry: 'laundry', room: 'housekeeping', spa: 'spa', transport: 'transport' }[s.category]]} của khách sạn. Bạn có thể theo dõi trạng thái tại “Yêu cầu của tôi”.</p>`;
  const show = (step) => {
    const m = modal({ title: step === 1 ? 'Gửi yêu cầu dịch vụ' : 'Kiểm tra lại yêu cầu', body: step === 1 ? formView() : reviewView(),
      foot: step === 1 ? html`<button class="btn btn-outline" data-close>Hủy</button><button class="btn btn-primary" data-next>Xem lại ${icon('chevron', 'sm')}</button>` : html`<button class="btn btn-outline" data-back>${icon('back', 'sm')} Sửa</button><button class="btn btn-accent" data-send>${icon('send', 'sm')} Xác nhận gửi</button>` });
    if (step === 1) {
      bindSteppers(m);
      m.querySelector('[data-next]').addEventListener('click', () => {
        const f = m.querySelector('#rq'); const v = formData(f);
        if (s.requires_time && !v.preferred_time) return toast('Vui lòng chọn thời gian mong muốn', 'err');
        if (v.preferred_time && v.preferred_time < nowVNInput(0)) return toast('Thời gian mong muốn phải ở tương lai', 'err');
        if ((s.category === 'transport' || isIssue) && !v.details.trim()) return toast('Vui lòng nhập nội dung chi tiết', 'err');
        data = { ...v, quantity: +v.quantity || 1 }; show(2);
      });
    } else {
      m.querySelector('[data-back]').addEventListener('click', () => show(1));
      m.querySelector('[data-send]').addEventListener('click', async (e) => {
        const r = await withBtn(e.target, () => api(`/mystay/${b.code}/requests`, { method: 'POST', body: { service_id: s.id, quantity: data.quantity, details: data.details, preferred_time: data.preferred_time || null, idempotency_key: key } }));
        const mm = modal({ title: 'Đã gửi yêu cầu', body: html`<div class="success-hero" style="padding:10px"><div class="tick">${icon('check', 'xl')}</div><h3>Mã yêu cầu ${r.code}</h3><p class="small muted">Yêu cầu đã chuyển tới khách sạn. Bạn sẽ nhận thông báo khi trạng thái thay đổi.</p></div>`,
          foot: html`<button class="btn btn-outline" data-close>Đóng</button><a class="btn btn-primary" href="#/mystay/${b.code}/requests">Theo dõi yêu cầu</a>` });
        mm.querySelector('a').addEventListener('click', closeModal);
      });
    }
  };
  show(1);
}

// ---------- Yêu cầu của tôi ----------
route('/mystay/:code/requests', async ({ params }) => frame(params.code, '/requests', async (el, d) => {
  let filter = 'all'; let last = {};
  const draw = (list) => {
    const shown = list.filter((r) => filter === 'all' || (filter === 'open' ? !['completed', 'rejected', 'cancelled'].includes(r.status) : ['completed', 'rejected', 'cancelled'].includes(r.status)));
    setHTML(el, html`<div class="row between"><h2 class="mb0" style="font-size:20px">Yêu cầu của tôi</h2><a class="btn btn-accent btn-sm" href="#/mystay/${params.code}/services">${icon('plus', 'sm')} Yêu cầu mới</a></div>
      <div class="row mt mb">${[['all', 'Tất cả'], ['open', 'Đang xử lý'], ['done', 'Đã kết thúc']].map(([k, t]) => html`<button class="chip ${filter === k ? 'active' : ''}" data-f="${k}">${t}</button>`)}<span class="xs muted grow right">${icon('refresh', 'sm')} Tự cập nhật mỗi 15 giây</span></div>
      ${shown.length ? html`<div class="stack">${shown.map((r) => reqCard(r, params.code))}</div>` : empty('Chưa có yêu cầu', 'Gửi yêu cầu dịch vụ từ tab Dịch vụ.')}`);
  };
  const load = async (notify) => {
    const list = await api(`/mystay/${params.code}/requests`);
    if (notify) for (const r of list) if (last[r.code] && last[r.code] !== r.status) toast(`Yêu cầu ${r.code}: ${r.status_label}`, 'info', 6000);
    last = Object.fromEntries(list.map((r) => [r.code, r.status]));
    state.reqs = list; draw(list);
  };
  await load(false);
  on(el, '[data-f]', 'click', (e, b) => { filter = b.dataset.f; draw(state.reqs); });
  on(el, '[data-cancel-req]', 'click', async (e, b) => {
    if (!(await confirmDialog({ title: 'Hủy yêu cầu ' + b.dataset.cancelReq, message: 'Bạn chắc chắn muốn hủy yêu cầu này?', ok: 'Hủy yêu cầu', danger: true }))) return;
    await withBtn(b, () => api(`/mystay/${params.code}/requests/${b.dataset.cancelReq}/cancel`, { method: 'POST', body: {} }), { success: 'Đã hủy yêu cầu' }); load(false);
  });
  on(el, '[data-rate]', 'click', async (e, b) => { const [code, n] = b.dataset.rate.split(':'); await withBtn(null, () => api(`/mystay/${params.code}/requests/${code}/rate`, { method: 'POST', body: { rating: +n } }), { success: 'Cảm ơn bạn đã đánh giá' }); load(false); });
  stopPoll(); pollTimer = setInterval(() => { if (!document.hidden) load(true).catch(() => {}); }, 15000);
}, { keepScroll: true }));
function reqCard(r, code) {
  const bad = ['rejected', 'cancelled'].includes(r.status);
  const idx = r.status === 'confirming' ? 1.5 : ORDER.indexOf(r.status);
  const order = ['new', 'received', 'confirming', 'confirmed', 'in_progress'];
  const canCancel = r.cancellable_until !== 'none' && order.indexOf(r.status) !== -1 && order.indexOf(r.status) <= ['new', 'received', 'confirming', 'confirmed'].indexOf(r.cancellable_until);
  return html`<div class="card card-pad"><div class="row between top"><div class="row nw"><span class="svc-card cat-${r.category}" style="padding:0;border:0;background:none"><span class="si" style="width:44px;height:44px">${icon(CAT_ICON[r.category])}</span></span>
      <div><b>${r.service_name}</b><div class="xs muted">${r.code} · ${r.category_label} · Gửi ${fmtDateTime(r.created_at)}</div></div></div>${srBadge(r.status, r.status_label)}</div>
    <div class="progress-steps ${bad ? 'bad' : ''}" aria-hidden="true">${ORDER.map((s, i) => html`<i class="${bad ? (i === 0 ? 'on' : '') : i <= idx ? 'on' : ''}"></i>`)}</div>
    <dl class="kv small"><dt>Thời gian mong muốn</dt><dd>${fmtPref(r.preferred_time?.replace('T', ' '))}</dd><dt>Khách sạn</dt><dd>${r.hotel_name}${r.room_number ? ` · Phòng ${r.room_number}` : ''}</dd>
      <dt>Nội dung</dt><dd>${r.quantity > 1 || r.unit !== 'lần' ? `${r.quantity} ${r.unit || ''} · ` : ''}${r.details || '—'}</dd>
      <dt>Chi phí</dt><dd>${r.confirmed_cost != null ? html`<b>${money(r.confirmed_cost)}</b> <span class="badge ok">Đã xác nhận</span>` : r.estimated_cost != null ? html`${r.estimated_cost === 0 ? 'Miễn phí' : money(r.estimated_cost)} <span class="xs muted">(dự kiến)</span>` : html`<span class="badge warn">Chờ báo giá</span>`}</dd>
      <dt>Bộ phận phụ trách</dt><dd>${r.department_label}${r.assigned_name ? ` · NV ${r.assigned_name}` : ''}</dd></dl>
    <details class="mt"><summary class="small bold">Lịch sử cập nhật (${r.history.length})</summary><ul class="timeline mt">${r.history.map((h) => html`<li><b>${h.to_label}</b> <span class="xs muted">${fmtDateTime(h.created_at)}</span>${h.note_to_guest ? html`<div class="small">${h.note_to_guest}</div>` : ''}</li>`)}</ul></details>
    <div class="row mt">${canCancel ? html`<button class="btn btn-danger-outline btn-sm" data-cancel-req="${r.code}">Hủy yêu cầu</button>` : ''}
      ${r.status === 'completed' ? (r.rating ? html`<span class="small muted">Bạn đã đánh giá ${'★'.repeat(r.rating)}</span>` : html`<span class="small">Đánh giá dịch vụ:</span>${[1, 2, 3, 4, 5].map((n) => html`<button class="btn btn-ghost btn-sm" style="padding:0 6px" data-rate="${r.code}:${n}" aria-label="${n} sao">★${n}</button>`)}`) : ''}</div></div>`;
}

// ---------- Thông báo ----------
route('/mystay/:code/notifications', async ({ params }) => frame(params.code, '/notifications', async (el) => {
  const list = await api(`/mystay/${params.code}/notifications`);
  setHTML(el, html`<h2 style="font-size:20px">Thông báo</h2>${list.length ? html`<div>${list.map((n) => html`<a class="review-item" style="display:block;color:inherit" href="${n.link || '#'}"><div class="row between"><b class="small">${n.title}</b>${n.read ? '' : html`<span class="badge gold">Mới</span>`}</div>${n.body ? html`<div class="small muted">${n.body}</div>` : ''}<div class="xs muted">${timeAgo(n.created_at)}</div></a>`)}</div>` : empty('Chưa có thông báo')}`);
  api('/me/notifications/read', { method: 'POST', body: {} }).catch(() => {});
}));

// ---------- Khách sạn & liên hệ ----------
route('/mystay/:code/hotel', async ({ params }) => frame(params.code, '/hotel', async (el, d) => {
  const b = d.booking; const p = d.hotel_extra.policies;
  setHTML(el, html`<div class="grid g2"><div><h2 style="font-size:20px">${b.hotel.name}</h2><p class="small">${icon('map', 'sm')} ${b.hotel.address}</p>
      <div class="row"><a class="btn btn-primary" href="tel:${b.hotel.phone}">${icon('phone', 'sm')} Gọi lễ tân</a><a class="btn btn-outline" href="mailto:${b.hotel.email}">${icon('mail', 'sm')} Email</a><a class="btn btn-ghost" href="#/hotel/${b.hotel.slug}">Trang khách sạn</a></div>
      <h3 class="mt-lg">Chính sách</h3><dl class="kv small"><dt>Nhận / trả phòng</dt><dd>${b.hotel.checkin_time} / ${b.hotel.checkout_time}</dd><dt>Trẻ em</dt><dd>${p.children}</dd><dt>Vật nuôi</dt><dd>${p.pets}</dd><dt>Hút thuốc</dt><dd>${p.smoking}</dd><dt>Đặt cọc</dt><dd>${p.deposit}</dd><dt>Khác</dt><dd>${p.other}</dd></dl></div>
    <div><h3>Tiện nghi</h3>${Object.entries(d.hotel_extra.amenities).map(([g, l]) => html`<h4 class="mt">${g}</h4><ul class="amen-list">${l.map((a) => html`<li>${icon('check', 'sm')}${a}</li>`)}</ul>`)}
      ${b.hotel.lat ? html`<iframe class="map-frame mt" style="height:220px" title="Bản đồ" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${b.hotel.lng - 0.01},${b.hotel.lat - 0.007},${b.hotel.lng + 0.01},${b.hotel.lat + 0.007}&layer=mapnik&marker=${b.hotel.lat},${b.hotel.lng}"></iframe>` : ''}</div></div>`);
}));

// ---------- Hỗ trợ trong My Stay ----------
route('/mystay/:code/help', async ({ params }) => frame(params.code, '/help', async (el, d) => {
  const b = d.booking;
  setHTML(el, html`<div class="grid g2"><div><h2 style="font-size:20px">Cần hỗ trợ?</h2><p class="small">Vấn đề tại khách sạn (phòng, dịch vụ): liên hệ trực tiếp lễ tân để được xử lý nhanh nhất – <a href="tel:${b.hotel.phone}">${b.hotel.phone}</a>.</p>
      <p class="small">Vấn đề với booking, thanh toán, hoặc yêu cầu chưa được khách sạn xử lý thỏa đáng: gửi cho VIVIA.</p>
      <div class="alert info small">${icon('star', 'sm')} Sau khi trả phòng, bạn có thể đánh giá kỳ lưu trú trong mục Tài khoản › Đánh giá.</div></div>
    <form id="ms-help" class="stack"><h3>Gửi yêu cầu tới VIVIA</h3>${!state.me?.user ? html`<input type="hidden" name="name" value="${b.contact_name}"><input type="hidden" name="email" value="${b.contact_email}">` : ''}
      <input type="hidden" name="booking_code" value="${b.code}"><label class="field"><span>Chủ đề</span><select name="category"><option value="service_complaint">Khiếu nại dịch vụ tại khách sạn</option><option value="mystay">Sử dụng My Stay</option><option value="booking">Booking</option><option value="payment">Thanh toán</option></select></label>
      <label class="field"><span>Tiêu đề</span><input name="subject"></label><label class="field"><span>Nội dung</span><textarea name="message"></textarea></label><button class="btn btn-primary">Gửi</button></form></div>`);
  $('#ms-help').addEventListener('submit', async (e) => {
    e.preventDefault(); const v = formData(e.target);
    if (v.subject.trim().length < 5 || v.message.trim().length < 10) return toast('Tiêu đề tối thiểu 5 ký tự và nội dung tối thiểu 10 ký tự', 'err');
    const r = await withBtn(e.target.querySelector('button'), () => api('/support/tickets', { method: 'POST', body: v }));
    toast(`Đã gửi yêu cầu ${r.code}`, 'ok'); e.target.reset();
  });
}));
