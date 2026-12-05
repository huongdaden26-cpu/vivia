// Khởi động ứng dụng VIVIA: tải cấu hình, phiên đăng nhập, đăng ký các khu vực và router
import { api, state, refreshMe, render, toast } from './core.js';
import './site.js';
import './mystay.js';
import './account.js';
import './hotel.js';
import './admin.js';

async function boot() {
  try {
    [state.meta] = await Promise.all([api('/meta'), refreshMe()]);
  } catch (e) {
    document.getElementById('app').innerHTML = '<div class="container"><div class="empty card card-pad mt-lg"><h3>Không thể kết nối máy chủ VIVIA</h3><p>Vui lòng kiểm tra kết nối và tải lại trang.</p><button class="btn btn-primary" id="reload">Tải lại</button></div></div>';
    document.getElementById('reload').addEventListener('click', () => location.reload());
    return;
  }
  if (state.meta.cms?.seo?.title) document.title = state.meta.cms.seo.title;
  if (!location.hash) history.replaceState(null, '', '#/');
  await render();
  // Chỉ xử lý các hash dạng "#/..." (bỏ qua neo nội trang)
  window.addEventListener('hashchange', () => { if (location.hash.startsWith('#/') || location.hash === '') render(); });
  // Đồng bộ số thông báo chưa đọc của khách hàng
  setInterval(async () => {
    if (document.hidden || state.me?.user?.role !== 'customer') return;
    try {
      const me = await api('/auth/me');
      if (!me.user) { state.me = me; return; }
      if (me.unread > (state.me.unread || 0)) {
        const dot = document.querySelector('[data-notif]');
        if (dot) { dot.querySelector('.notif-dot')?.remove(); dot.insertAdjacentHTML('beforeend', `<span class="notif-dot">${me.unread > 9 ? '9+' : me.unread}</span>`); }
        if (!location.hash.startsWith('#/mystay')) toast('Bạn có thông báo mới', 'info');
      }
      state.me.unread = me.unread;
    } catch { /* bỏ qua lỗi mạng tạm thời */ }
  }, 30000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('/sw.js').catch(() => {});
}
boot();
