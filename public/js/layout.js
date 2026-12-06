import { freshApp, html, raw, icon, state, api, $, $$, on, setHTML, go, qs, money, fmtDate, todayVN, addDays, nightsBetween, stars, ratingBadge, imgTag, toast, stepper, bindSteppers, initials, timeAgo, AMENITY_ICON, withBtn } from './core.js';

const NAV = [['#/', 'Trang chủ', 'home'], ['#/hotels', 'Khách sạn', 'hotels'], ['#/destinations', 'Điểm đến', 'destinations'], ['#/deals', 'Ưu đãi', 'deals'], ['#/mystay', 'My Stay', 'mystay'], ['#/support', 'Hỗ trợ', 'support']];

export function siteLayout(active = '', { bottomNav = false } = {}) {
  const app = freshApp();
  const me = state.me || {};
  const u = me.user;
  document.body.classList.toggle('has-bottom-nav', !!bottomNav);
  setHTML(app, html`
    ${state.meta?.demo_mode ? html`<div class="demo-banner">Bản trình diễn VIVIA: dữ liệu, đánh giá và giao dịch là <b>DEMO</b>; thanh toán chạy ở chế độ <b>SANDBOX</b> (không trừ tiền thật). <a href="#/page/demo">Tài khoản demo</a></div>` : ''}
    <header class="site-header"><div class="container">
      <button class="icon-btn burger" aria-label="Mở menu" data-burger>${icon('menu')}</button>
      <a class="logo" href="#/" aria-label="VIVIA – Trang chủ"><img class="logo-img" src="/img/logo-mark.png" alt=""><img class="logo-word" src="/img/logo-word.png" alt="VIVIA"></a>
      <nav class="main-nav" aria-label="Điều hướng chính">${NAV.map(([h, t, k]) => html`<a href="${h}" class="${active === k ? 'active' : ''} ${k === 'mystay' ? 'mystay-link' : ''}">${k === 'mystay' ? icon('sparkle', 'sm') : ''} ${t}</a>`)}
        ${!u ? html`<a class="show-sm" href="#/login">Đăng nhập</a><a class="show-sm" href="#/register">Đăng ký</a>` : ''}</nav>
      <div class="header-actions">
        ${!u ? html`<a class="btn btn-ghost hide-sm" href="#/login">Đăng nhập</a><a class="btn btn-primary btn-sm" href="#/register">Đăng ký</a>` : ''}
        ${u?.role === 'customer' ? html`
          <div class="menu-wrap"><button class="icon-btn" data-notif aria-label="Thông báo">${icon('bell')}${me.unread ? html`<span class="notif-dot">${me.unread > 9 ? '9+' : me.unread}</span>` : ''}</button><div class="dropdown" id="notif-dd" style="width:340px"></div></div>` : ''}
        ${u ? html`<div class="menu-wrap"><button class="icon-btn" style="width:auto;padding:0 4px;gap:8px" data-acct aria-label="Tài khoản"><span class="avatar">${initials(u.full_name)}</span></button>
          <div class="dropdown" id="acct-dd"><div class="dd-head"><b>${u.full_name}</b><div class="xs muted">${u.email}</div>${me.staff ? html`<div class="xs muted">${me.staff.department_label} · ${me.staff.hotel?.name}</div>` : ''}${me.admin ? html`<div class="xs muted">${me.admin.role_label}</div>` : ''}</div>
          ${u.role === 'customer' ? html`<a href="#/account">${icon('user')} Tài khoản của tôi</a><a href="#/account/bookings">${icon('calendar')} Booking của tôi</a><a href="#/mystay">${icon('sparkle')} My Stay</a><a href="#/account/favorites">${icon('heart')} Yêu thích</a><a href="#/account/vouchers">${icon('tag')} Voucher</a><a href="#/account/notifications">${icon('bell')} Thông báo</a>` : ''}
          ${u.role === 'hotel_staff' ? html`<a href="#/hd">${icon('building')} Hotel Dashboard</a>` : ''}
          ${u.role === 'admin' ? html`<a href="#/admin">${icon('shield')} Admin Dashboard</a>` : ''}
          <button data-logout>${icon('logout')} Đăng xuất</button></div></div>` : ''}
      </div></div></header>
    <main id="page"></main>
    ${siteFooter()}
    ${bottomNav ? bottomNav : ''}`);
  on(app, '[data-burger]', 'click', () => $('.main-nav').classList.toggle('open'));
  on(app, '.main-nav a', 'click', () => $('.main-nav').classList.remove('open'));
  on(app, '[data-acct]', 'click', (e) => { e.stopPropagation(); $('#notif-dd')?.classList.remove('open'); $('#acct-dd').classList.toggle('open'); });
  on(app, '[data-notif]', 'click', async (e) => { e.stopPropagation(); $('#acct-dd')?.classList.remove('open'); const dd = $('#notif-dd'); dd.classList.toggle('open'); if (dd.classList.contains('open')) await loadNotifDropdown(dd); });
  on(app, '[data-logout]', 'click', logout);
  return $('#page');
}
document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) $$('.dropdown.open').forEach((d) => d.classList.remove('open')); });

async function loadNotifDropdown(dd) {
  setHTML(dd, html`<div class="dd-head"><b>Thông báo</b></div><div class="small muted" style="padding:12px">Đang tải…</div>`);
  const list = await api('/me/notifications');
  setHTML(dd, html`<div class="dd-head row between"><b>Thông báo</b><a class="xs" href="#/account/notifications">Xem tất cả</a></div>
    ${list.length ? list.slice(0, 6).map((n) => html`<a href="${n.link || '#/account/notifications'}" style="align-items:flex-start;${n.read ? '' : 'background:var(--brand-50)'}"><span class="grow"><b class="small">${n.title}</b>${n.body ? html`<div class="xs muted">${n.body}</div>` : ''}<div class="xs muted">${timeAgo(n.created_at)}</div></span></a>`) : html`<div class="small muted" style="padding:12px">Chưa có thông báo</div>`}`);
  if (list.some((n) => !n.read)) { await api('/me/notifications/read', { method: 'POST', body: {} }); state.me.unread = 0; $('[data-notif] .notif-dot')?.remove(); }
}
export async function logout() {
  await api('/auth/logout', { method: 'POST', body: {} });
  state.me = { user: null }; sessionStorage.removeItem('vivia_draft'); toast('Đã đăng xuất', 'ok'); go('#/');
}

function siteFooter() {
  const f = state.meta?.cms?.footer || {};
  return html`<footer class="site-footer"><div class="container"><div class="foot-grid">
    <div><a class="logo logo-footer" href="#/" aria-label="VIVIA – Trang chủ"><img class="logo-img" src="/img/logo-mark-light.png" alt=""><img class="logo-word" src="/img/logo-word-light.png" alt="VIVIA"></a><p class="mt small">${f.about}</p>
      <div class="row small">${(f.socials || []).map((s) => html`<a href="${s.url}" style="display:inline">${s.name}</a>`)}</div></div>
    <div><h4>VIVIA</h4><a href="#/page/about">Giới thiệu VIVIA</a><a href="#/page/contact">Liên hệ</a><a href="#/support">Trung tâm hỗ trợ</a><a href="#/lookup">Tra cứu booking</a></div>
    <div><h4>Chính sách</h4><a href="#/page/terms">Điều khoản sử dụng</a><a href="#/page/privacy">Chính sách bảo mật</a><a href="#/page/booking-policy">Chính sách đặt & hủy phòng</a></div>
    <div><h4>Đối tác</h4><a href="#/partner">Trở thành đối tác khách sạn</a><a href="#/login?next=%23%2Fhd">Đăng nhập Hotel Dashboard</a><a href="#/login?next=%23%2Fadmin">Quản trị VIVIA</a></div>
  </div><div class="copy"><span>© ${new Date().getFullYear()} VIVIA. Nền tảng trung gian – không sở hữu cơ sở lưu trú.</span><span>Giá hiển thị bằng VND · Giờ Việt Nam (GMT+7)</span></div></div></footer>`;
}

// ---------- Ô tìm kiếm dùng chung ----------
export function getStay(query = {}) {
  const saved = JSON.parse(sessionStorage.getItem('vivia_search') || '{}');
  const t = todayVN();
  let checkin = query.checkin || saved.checkin; let checkout = query.checkout || saved.checkout;
  if (!checkin || checkin < t) checkin = addDays(t, 7);
  if (!checkout || checkout <= checkin) checkout = addDays(checkin, 2);
  return { city: query.city ?? saved.city ?? '', checkin, checkout, adults: +(query.adults || saved.adults || 2), children: +(query.children ?? saved.children ?? 0), rooms: +(query.rooms || saved.rooms || 1) };
}
export const saveStay = (s) => sessionStorage.setItem('vivia_search', JSON.stringify(s));
export const stayQS = (s) => qs({ checkin: s.checkin, checkout: s.checkout, adults: s.adults, children: s.children, rooms: s.rooms });
const guestText = (s) => `${s.adults} người lớn · ${s.children} trẻ em · ${s.rooms} phòng`;

export function searchBox(s, { compact = false, showDest = true } = {}) {
  const dests = state.meta?.destinations || [];
  return html`<form class="search-box ${compact ? 'compact' : ''}" data-search novalidate>
    ${showDest ? html`<div class="sb-field sb-dest"><label for="sb-city">${icon('map', 'sm')} Điểm đến</label><select id="sb-city" name="city"><option value="">Tất cả điểm đến</option>${dests.map((d) => html`<option value="${d.slug}" ${d.slug === s.city ? raw('selected') : ''}>${d.name}</option>`)}</select></div>` : html`<input type="hidden" name="city" value="${s.city}">`}
    <div class="sb-field"><label for="sb-in">${icon('calendar', 'sm')} Nhận phòng</label><input id="sb-in" type="date" name="checkin" value="${s.checkin}" min="${todayVN()}" required></div>
    <div class="sb-field"><label for="sb-out">${icon('calendar', 'sm')} Trả phòng</label><input id="sb-out" type="date" name="checkout" value="${s.checkout}" min="${addDays(s.checkin, 1)}" required></div>
    <div class="sb-field sb-guests"><label>${icon('users', 'sm')} Khách & phòng</label><button type="button" class="sb-guest" data-guest-toggle aria-expanded="false">${guestText(s)}</button>
      <div class="guest-pop" data-guest-pop>
        <div class="row"><span><b>Người lớn</b><div class="xs muted">Từ 12 tuổi</div></span>${stepper('adults', s.adults, 1, 30)}</div>
        <div class="row"><span><b>Trẻ em</b><div class="xs muted">Dưới 12 tuổi</div></span>${stepper('children', s.children, 0, 10)}</div>
        <div class="row"><span><b>Số phòng</b></span>${stepper('rooms', s.rooms, 1, 10)}</div>
        <button type="button" class="btn btn-primary btn-sm btn-block mt" data-guest-done>Xong</button></div></div>
    <button class="btn btn-accent btn-lg" type="submit">${icon('search')} Tìm kiếm</button></form>`;
}
export function bindSearchBox(root, onSubmit) {
  const form = root.querySelector('[data-search]'); if (!form) return;
  const pop = form.querySelector('[data-guest-pop]'); const tg = form.querySelector('[data-guest-toggle]');
  const read = () => Object.fromEntries(['city', 'checkin', 'checkout', 'adults', 'children', 'rooms'].map((k) => [k, form.elements[k].value]));
  tg.addEventListener('click', () => { pop.classList.toggle('open'); tg.setAttribute('aria-expanded', pop.classList.contains('open')); });
  form.querySelector('[data-guest-done]').addEventListener('click', () => pop.classList.remove('open'));
  bindSteppers(form, () => { const v = read(); if (+v.rooms > +v.adults) { toast('Mỗi phòng cần ít nhất 1 người lớn', 'err'); } tg.textContent = guestText(v); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.sb-guests')) pop.classList.remove('open'); });
  form.elements.checkin.addEventListener('change', () => {
    const ci = form.elements.checkin.value; const co = form.elements.checkout;
    co.min = addDays(ci, 1); if (!co.value || co.value <= ci) co.value = addDays(ci, 1);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault(); const v = read();
    if (!v.checkin || !v.checkout || v.checkout <= v.checkin) return toast('Ngày trả phòng phải sau ngày nhận phòng', 'err');
    if (v.checkin < todayVN()) return toast('Ngày nhận phòng không được ở quá khứ', 'err');
    if (nightsBetween(v.checkin, v.checkout) > 30) return toast('Mỗi lần đặt tối đa 30 đêm', 'err');
    if (+v.rooms > +v.adults) return toast('Mỗi phòng cần ít nhất 1 người lớn', 'err');
    const s = { ...v, adults: +v.adults, children: +v.children, rooms: +v.rooms }; saveStay(s); onSubmit(s);
  });
}

// ---------- Thẻ khách sạn ----------
const amenLabel = (k) => state.meta?.amenities?.[k] || k;
export function hotelCard(h, s) {
  const link = `#/hotel/${h.slug}${s ? stayQS(s) : ''}`;
  const price = h.cheapest?.per_night ?? h.from_price;
  return html`<a class="hotel-card" href="${link}" data-hotel-click="${h.id}">
    <div class="hc-img">${imgTag(h.image, h.name)}${h.sponsored ? html`<span class="sponsored" title="Vị trí quảng bá trả phí">Được tài trợ</span>` : ''}</div>
    <div class="hc-body"><div class="row between nw"><span>${stars(h.stars)}</span><span class="xs muted">${state.meta?.types?.[h.type] || ''}</span></div>
      <h3>${h.name}</h3><div class="small muted">${icon('map', 'sm')} ${h.district}, ${destName(h.city)}</div>
      <div class="row" style="gap:6px">${h.highlights.slice(0, 3).map((a) => html`<span class="tag">${icon(AMENITY_ICON[a] || 'check', 'sm')}${amenLabel(a)}</span>`)}</div>
      <div class="hc-foot">${ratingBadge(h.rating, h.reviews, h.rating_label)}<div class="right"><div class="xs muted">Giá tham khảo từ</div>${price ? html`<div class="price">${money(price)}</div><div class="xs muted">/ đêm</div>` : html`<div class="small muted">Liên hệ</div>`}</div></div>
      <span class="btn btn-outline btn-sm btn-block mt">Xem chi tiết</span></div></a>`;
}
export const destName = (slug) => state.meta?.destinations?.find((d) => d.slug === slug)?.name || slug;
export function favButton(h, isFav) {
  return html`<button class="fav-btn ${isFav ? 'on' : ''}" data-fav="${h.id}" aria-pressed="${isFav ? 'true' : 'false'}" aria-label="${isFav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}">${icon('heart')}</button>`;
}
export function bindFav(root) {
  on(root, '[data-fav]', 'click', async (e, b) => {
    e.preventDefault(); e.stopPropagation();
    if (state.me?.user?.role !== 'customer') { toast('Đăng nhập tài khoản khách hàng để lưu khách sạn yêu thích', 'info'); return go('#/login' + qs({ next: location.hash })); }
    const onNow = b.classList.contains('on');
    await withBtn(null, () => (onNow ? api('/me/favorites/' + b.dataset.fav, { method: 'DELETE' }) : api('/me/favorites', { method: 'POST', body: { hotel_id: +b.dataset.fav } })));
    b.classList.toggle('on', !onNow); b.setAttribute('aria-pressed', String(!onNow)); toast(onNow ? 'Đã bỏ khỏi danh sách yêu thích' : 'Đã thêm vào yêu thích', 'ok');
  });
}
export { guestText };
