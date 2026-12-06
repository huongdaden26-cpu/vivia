// Khung giao diện dùng chung cho Hotel Dashboard & Admin Dashboard
import { freshApp, html, icon, state, $, on, setHTML, go, qs, initials, api, timeAgo, toast } from './core.js';
import { logout } from './layout.js';

let notifTimer = null; let lastNotif = null;
export function dashLayout({ area, nav, active, title, subtitle = '' }) {
  const me = state.me; const u = me.user;
  const app = freshApp();
  document.body.classList.remove('has-bottom-nav');
  setHTML(app, html`<div class="dash ${area}">
    <aside class="dash-side" id="dash-side"><a class="logo" href="${area === 'hotel' ? '#/hd' : '#/admin'}"><img class="logo-img" src="/img/logo-mark-light.png" alt=""><span><img class="logo-word" src="/img/logo-word-light.png" alt="VIVIA"><small>${area === 'hotel' ? 'HOTEL DASHBOARD' : 'ADMIN DASHBOARD'}</small></span></a>
      ${area === 'hotel' ? html`<div class="small" style="padding:0 10px 12px;color:#fff"><b>${me.staff.hotel.name}</b><div class="xs" style="color:#CFC9B6">${me.staff.department_label}</div></div>` : html`<div class="small" style="padding:0 10px 12px;color:#fff"><div class="xs" style="color:#CFC9B6">${me.admin.role_label}</div></div>`}
      <nav>${nav.map((n) => (n.label ? html`<div class="nav-label">${n.label}</div>` : html`<a href="${n.href}" class="${active === n.key ? 'active' : ''}">${icon(n.icon)} ${n.text}${n.count ? html`<span class="count">${n.count}</span>` : ''}</a>`))}</nav>
      <div class="side-foot"><a href="#/" style="color:#D9DED1">${icon('eye', 'sm')} Xem website VIVIA</a>${state.meta?.demo_mode ? html`<div class="xs mt" style="color:#E6D0A5">Dữ liệu DEMO · Thanh toán SANDBOX</div>` : ''}</div></aside>
    <div class="dash-main"><header class="dash-top"><button class="icon-btn dash-burger" data-side aria-label="Menu">${icon('menu')}</button>
      <div class="grow"><b>${title}</b>${subtitle ? html`<span class="small muted"> · ${subtitle}</span>` : ''}</div>
      ${area === 'hotel' ? html`<div class="menu-wrap"><button class="icon-btn" data-hnotif aria-label="Thông báo khách sạn">${icon('bell')}<span class="notif-dot" id="hn-dot" hidden></span></button><div class="dropdown" id="hn-dd" style="width:340px"></div></div>` : ''}
      <div class="menu-wrap"><button class="icon-btn" style="width:auto;gap:8px;padding:0 6px" data-um><span class="avatar">${initials(u.full_name)}</span><span class="small hide-sm">${u.full_name}</span></button>
        <div class="dropdown" id="um-dd"><div class="dd-head"><b>${u.full_name}</b><div class="xs muted">${u.email}</div></div><a href="#/">${icon('home')} Website VIVIA</a><button data-logout>${icon('logout')} Đăng xuất</button></div></div></header>
      <main class="dash-content" id="page"></main></div></div>`);
  on(app, '[data-side]', 'click', () => $('#dash-side').classList.toggle('open'));
  on(app, '.dash-side nav a', 'click', () => $('#dash-side').classList.remove('open'));
  on(app, '[data-um]', 'click', (e) => { e.stopPropagation(); $('#um-dd').classList.toggle('open'); });
  on(app, '[data-logout]', 'click', logout);
  if (area === 'hotel') {
    on(app, '[data-hnotif]', 'click', async (e) => { e.stopPropagation(); const dd = $('#hn-dd'); dd.classList.toggle('open'); if (dd.classList.contains('open')) { await drawNotif(dd); api('/hotel/notifications/read', { method: 'POST', body: {} }).then(() => { $('#hn-dot').hidden = true; }); } });
    pollHotelNotif();
  }
  return $('#page');
}
async function drawNotif(dd) {
  const list = await api('/hotel/notifications');
  setHTML(dd, html`<div class="dd-head"><b>Thông báo khách sạn</b></div>${list.length ? list.slice(0, 8).map((n) => html`<a href="${n.link || '#/hd'}" style="align-items:flex-start;${n.read ? '' : 'background:var(--brand-50)'}"><span><b class="small">${n.title}</b>${n.body ? html`<div class="xs muted">${n.body}</div>` : ''}<div class="xs muted">${timeAgo(n.created_at)}</div></span></a>`) : html`<div class="small muted" style="padding:12px">Chưa có thông báo</div>`}`);
}
function pollHotelNotif() {
  const tick = async () => {
    if (!location.hash.startsWith('#/hd') || !state.me?.staff) { clearInterval(notifTimer); notifTimer = null; return; }
    try {
      const list = await api('/hotel/notifications');
      const unread = list.filter((n) => !n.read).length; const dot = $('#hn-dot');
      if (dot) { dot.hidden = !unread; dot.textContent = unread > 9 ? '9+' : unread; }
      if (lastNotif !== null && list[0] && list[0].id > lastNotif) toast(`${list[0].title}`, 'info', 6000);
      lastNotif = list[0]?.id ?? 0;
    } catch {}
  };
  tick(); if (!notifTimer) notifTimer = setInterval(tick, 15000);
}
export const statTile = (label, value, sub = '', ic = 'chart', href = '') => html`<div class="stat">${href ? html`<a href="${href}">` : ''}<div class="s-label">${icon(ic, 'sm')} ${label}</div><div class="s-value">${value}</div>${sub ? html`<div class="s-sub">${sub}</div>` : ''}${href ? html`</a>` : ''}</div>`;
export function table(cols, rows, { onRow, emptyText = 'Không có dữ liệu' } = {}) {
  if (!rows.length) return html`<div class="table-wrap"><div class="empty">${icon('layers')}<p>${emptyText}</p></div></div>`;
  return html`<div class="table-wrap"><table class="tbl"><thead><tr>${cols.map((c) => html`<th class="${c.num ? 'num' : ''}">${c.t}</th>`)}</tr></thead>
    <tbody>${rows.map((r, i) => html`<tr class="${onRow ? 'click' : ''}" ${onRow ? html`data-row="${i}" tabindex="0"` : ''}>${cols.map((c) => html`<td class="${c.num ? 'num' : ''}">${c.v(r)}</td>`)}</tr>`)}</tbody></table></div>`;
}
export function bindRows(root, rows, fn) {
  on(root, 'tr[data-row]', 'click', (e, tr) => { if (e.target.closest('button,a,select,input')) return; fn(rows[+tr.dataset.row]); });
  on(root, 'tr[data-row]', 'keydown', (e, tr) => { if (e.key === 'Enter') fn(rows[+tr.dataset.row]); });
}
