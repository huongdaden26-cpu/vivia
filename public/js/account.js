// Tài khoản khách hàng
import { html, raw, icon, state, api, $, on, setHTML, go, qs, route, money, fmtDate, fmtDateTime, timeAgo, imgTag, toast, loading, empty, withBtn, formData, validate, R, bookingBadge, payBadge, demoTag } from './core.js';
import { siteLayout, hotelCard, logout } from './layout.js';

const MENU = [['', 'Hồ sơ cá nhân', 'user'], ['/bookings', 'Booking của tôi', 'calendar'], ['/favorites', 'Yêu thích', 'heart'], ['/vouchers', 'Voucher', 'tag'], ['/reviews', 'Đánh giá', 'star'], ['/notifications', 'Thông báo', 'bell'], ['/settings', 'Cài đặt tài khoản', 'settings']];
async function shell(active, body) {
  const page = siteLayout();
  const u = state.me?.user;
  if (!u) return go('#/login' + qs({ next: location.hash }));
  if (u.role !== 'customer') return setHTML(page, html`<div class="container"><div class="alert info mt-lg">${icon('info')} Khu vực tài khoản dành cho khách hàng. <a href="${u.role === 'admin' ? '#/admin' : '#/hd'}">Đi tới trang quản trị</a></div></div>`);
  setHTML(page, html`<div class="container side-layout"><nav class="side-menu" aria-label="Tài khoản">${MENU.map(([p, t, i]) => html`<a href="#/account${p}" class="${active === p ? 'active' : ''}">${icon(i)} ${t}</a>`)}<a href="#/mystay">${icon('sparkle')} My Stay</a><a href="#" data-logout>${icon('logout')} Đăng xuất</a></nav><section id="acc">${loading()}</section></div>`);
  on(page, '[data-logout]', 'click', (e) => { e.preventDefault(); logout(); });
  await body($('#acc'));
}

route('/account', () => shell('', async (el) => {
  const p = await api('/me/profile');
  setHTML(el, html`<div class="card card-pad"><h1 style="font-size:24px">Hồ sơ cá nhân</h1><p class="small muted">Thành viên từ ${fmtDate(p.created_at)}</p>
    <form id="pf" class="form-grid mt" novalidate><label class="field"><span>Họ và tên</span><input name="full_name" value="${p.full_name}"></label><label class="field"><span>Email (dùng để đăng nhập)</span><input value="${p.email}" disabled></label>
      <label class="field"><span>Số điện thoại</span><input name="phone" type="tel" value="${p.phone || ''}"></label><label class="field"><span>Ngày sinh</span><input name="dob" type="date" value="${p.dob || ''}"></label>
      <label class="field"><span>Quốc tịch</span><input name="nationality" value="${p.nationality || ''}"></label><label class="field"><span>Địa chỉ liên hệ</span><input name="address" value="${p.address || ''}"></label>
      <label class="check full"><input type="checkbox" name="notify_email" ${p.notify_email ? raw('checked') : ''}><span>Nhận email về booking và yêu cầu dịch vụ</span></label>
      <label class="check full"><input type="checkbox" name="marketing_opt_in" ${p.marketing_opt_in ? raw('checked') : ''}><span>Nhận thông tin ưu đãi</span></label>
      <div class="full"><button class="btn btn-primary">Lưu thay đổi</button></div></form></div>`);
  $('#pf').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; if (!validate(f, { full_name: R.required('họ tên'), phone: (v) => (v ? R.phone(v) : '') })) return;
    await withBtn(f.querySelector('button'), () => api('/me/profile', { method: 'PUT', body: formData(f) }), { success: 'Đã cập nhật hồ sơ' });
    state.me.user.full_name = f.full_name.value;
  });
}));

route('/account/bookings', ({ query }) => shell('/bookings', async (el) => {
  const d = await api('/me/bookings');
  const tab = query.tab || 'upcoming';
  const list = d[tab] || [];
  setHTML(el, html`<div class="card card-pad"><div class="row between"><h1 style="font-size:24px" class="mb0">Booking của tôi</h1><a class="btn btn-outline btn-sm" href="#/lookup">Tra cứu booking khác</a></div>
    <div class="tabs mt">${[['upcoming', 'Sắp tới & đang lưu trú'], ['past', 'Lịch sử'], ['cancelled', 'Đã hủy']].map(([k, t]) => html`<a href="#/account/bookings?tab=${k}" class="${tab === k ? 'active' : ''}">${t} (${d[k].length})</a>`)}</div>
    ${list.length ? html`<div class="stack">${list.map((b) => html`<div class="booking-row">${imgTag(b.hotel.image, b.hotel.name)}<div><div class="row">${bookingBadge(b.status, b.status_label)}${payBadge(b.payment?.status, b.payment?.status_label)}${demoTag(b.is_demo)}</div>
        <h3 class="mt mb0" style="font-size:17px">${b.hotel.name}</h3><div class="small muted">${b.room.name} · ${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${b.nights} đêm</div><div class="small">Mã <b>${b.code}</b> · ${money(b.total)}</div></div>
      <div class="row" style="justify-content:flex-end">${b.mystay_eligible ? html`<a class="btn btn-accent btn-sm" href="#/mystay/${b.code}">My Stay</a>` : ''}${b.can_review ? html`<a class="btn btn-outline btn-sm" href="#/account/reviews">Đánh giá</a>` : ''}<a class="btn btn-outline btn-sm" href="#/booking/${b.code}">Chi tiết</a></div></div>`)}</div>`
      : empty(tab === 'upcoming' ? 'Chưa có chuyến đi sắp tới' : 'Không có booking', '', tab === 'upcoming' ? html`<a class="btn btn-primary" href="#/hotels">Tìm khách sạn</a>` : '')}</div>`);
}));

route('/account/favorites', () => shell('/favorites', async (el) => {
  const list = await api('/me/favorites');
  setHTML(el, html`<div class="card card-pad"><h1 style="font-size:24px">Khách sạn yêu thích</h1>${list.length ? html`<div class="grid g2">${list.map((h) => html`<div style="position:relative">${hotelCard(h, null)}<button class="btn btn-danger-outline btn-sm" style="position:absolute;top:10px;right:10px" data-unfav="${h.id}">${icon('x', 'sm')} Bỏ</button></div>`)}</div>` : empty('Chưa có khách sạn yêu thích', 'Nhấn “Lưu” trên trang khách sạn để thêm vào danh sách.', html`<a class="btn btn-primary" href="#/hotels">Khám phá</a>`)}</div>`);
  on(el, '[data-unfav]', 'click', async (e, b) => { e.preventDefault(); await withBtn(b, () => api('/me/favorites/' + b.dataset.unfav, { method: 'DELETE' }), { success: 'Đã bỏ yêu thích' }); b.parentElement.remove(); });
}));

route('/account/vouchers', () => shell('/vouchers', async (el) => {
  const list = await api('/me/vouchers');
  setHTML(el, html`<div class="card card-pad"><h1 style="font-size:24px">Voucher của tôi</h1><p class="small muted">Các mã bạn đủ điều kiện sử dụng. Nhập mã ở bước “Kiểm tra & ưu đãi” khi đặt phòng.</p>
    ${list.length ? html`<div class="stack">${list.map((v) => html`<div class="svc-item" style="${v.exhausted ? 'opacity:.55' : ''}"><span class="code-box">${v.code}</span><div class="grow"><b>${v.title}</b><div class="small muted">${v.description || ''}</div>
      <div class="xs muted">${v.discount_type === 'percent' ? `Giảm ${v.discount_value}%${v.max_discount ? `, tối đa ${money(v.max_discount)}` : ''}` : `Giảm ${money(v.discount_value)}`} · Đơn từ ${money(v.min_order)} · ${v.hotel_name ? 'Chỉ áp dụng tại ' + v.hotel_name : 'Toàn sàn'} · HSD ${fmtDate(v.valid_to)}${v.weekend_only ? ' · Cuối tuần' : ''}${v.new_customer_only ? ' · Khách hàng mới' : ''}</div></div>${v.exhausted ? html`<span class="badge">Hết lượt</span>` : ''}</div>`)}</div>` : empty('Chưa có voucher khả dụng')}</div>`);
}));

route('/account/reviews', () => shell('/reviews', async (el) => {
  const d = await api('/me/reviews');
  setHTML(el, html`<div class="card card-pad"><h1 style="font-size:24px">Đánh giá</h1>
    <h3 class="mt">Chờ bạn đánh giá</h3>${d.pending.length ? d.pending.map((b) => html`<form class="card card-pad mt" data-review="${b.code}"><b>${b.hotel_name}</b> <span class="small muted">· ${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${b.code}</span>
      <div class="form-grid mt"><label class="field"><span>Điểm (1–10)</span><select name="rating">${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => html`<option>${n}</option>`)}</select></label><label class="field"><span>Tiêu đề</span><input name="title" maxlength="120"></label>
      <label class="field full"><span>Nhận xét</span><textarea name="content" maxlength="2000" placeholder="Chia sẻ trải nghiệm của bạn (tối thiểu 10 ký tự)"></textarea></label></div><button class="btn btn-primary btn-sm mt">Gửi đánh giá</button></form>`) : html`<p class="small muted">Không có kỳ lưu trú nào chờ đánh giá. Bạn có thể đánh giá sau khi trả phòng.</p>`}
    <h3 class="mt-lg">Đánh giá đã viết</h3>${d.written.length ? d.written.map((r) => html`<div class="review-item"><div class="row between"><a href="#/hotel/${r.hotel_slug}"><b>${r.hotel_name}</b></a><span class="row"><span class="badge ${r.status === 'published' ? 'ok' : r.status === 'pending' ? 'warn' : ''}">${{ published: 'Đã đăng', pending: 'Chờ kiểm duyệt', hidden: 'Không được đăng' }[r.status]}</span><span class="score">${String(r.rating).replace('.', ',')}</span></span></div>
      ${r.title ? html`<h4 class="mt">${r.title}</h4>` : ''}<p class="small mb0">${r.content}</p><div class="xs muted">${fmtDate(r.created_at)}</div>${r.hotel_reply ? html`<div class="reply"><b>Phản hồi từ khách sạn</b><div>${r.hotel_reply}</div></div>` : ''}</div>`) : html`<p class="small muted">Chưa có đánh giá.</p>`}</div>`);
  on(el, '[data-review]', 'submit', async (e, f) => {
    e.preventDefault(); const v = formData(f); if (v.content.trim().length < 10) return toast('Nhận xét tối thiểu 10 ký tự', 'err');
    const r = await withBtn(f.querySelector('button'), () => api('/reviews', { method: 'POST', body: { ...v, booking_code: f.dataset.review } }));
    toast(r.message, 'ok'); go('#/account/reviews');
  });
}));

route('/account/notifications', () => shell('/notifications', async (el) => {
  const list = await api('/me/notifications');
  setHTML(el, html`<div class="card card-pad"><div class="row between"><h1 style="font-size:24px" class="mb0">Thông báo</h1><button class="btn btn-outline btn-sm" data-read>Đánh dấu đã đọc</button></div>
    ${list.length ? html`<div class="mt">${list.map((n) => html`<a class="review-item" style="display:block;color:inherit;${n.read ? '' : 'background:var(--brand-50);padding-left:10px;border-radius:8px'}" href="${n.link || '#/account/notifications'}"><b class="small">${n.title}</b>${n.body ? html`<div class="small muted">${n.body}</div>` : ''}<div class="xs muted">${fmtDateTime(n.created_at)}</div></a>`)}</div>` : empty('Chưa có thông báo')}</div>`);
  on(el, '[data-read]', 'click', async (e, b) => { await withBtn(b, () => api('/me/notifications/read', { method: 'POST', body: {} }), { success: 'Đã đánh dấu tất cả là đã đọc' }); state.me.unread = 0; go('#/account/notifications'); });
}));

route('/account/settings', () => shell('/settings', async (el) => {
  setHTML(el, html`<div class="card card-pad"><h1 style="font-size:24px">Cài đặt tài khoản</h1><h3 class="mt">Đổi mật khẩu</h3>
    <form id="pw" class="stack" style="max-width:420px" novalidate><label class="field"><span>Mật khẩu hiện tại</span><input type="password" name="current" autocomplete="current-password"></label>
      <label class="field"><span>Mật khẩu mới</span><input type="password" name="next" autocomplete="new-password"><div class="hint">Tối thiểu 8 ký tự, gồm chữ và số. Các phiên đăng nhập khác sẽ bị đăng xuất.</div></label><button class="btn btn-primary">Đổi mật khẩu</button></form>
    <hr class="sep"><h3>Quyền riêng tư</h3><p class="small muted">VIVIA chỉ chia sẻ thông tin cần thiết (họ tên, liên hệ, yêu cầu) với khách sạn bạn đặt phòng. Thông tin thẻ thanh toán không được lưu trên VIVIA.</p></div>`);
  $('#pw').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; if (!validate(f, { current: R.required('mật khẩu hiện tại'), next: R.password })) return;
    await withBtn(f.querySelector('button'), () => api('/me/password', { method: 'PUT', body: formData(f) }), { success: 'Đã đổi mật khẩu' }); f.reset();
  });
}));
