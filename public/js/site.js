import {
  html, raw, icon, state, api, $, $$, on, setHTML, go, qs, route, money, num, fmtDate, fmtDateTime, todayVN, addDays, nightsBetween, stars, ratingBadge, imgTag, toast,
  loading, empty, withBtn, formData, validate, R, refreshMe, bookingBadge, payBadge, AMENITY_ICON, CAT_ICON, TAG_ICON, modal, closeModal, confirmDialog, demoTag, timeAgo,
} from './core.js';
import { siteLayout, searchBox, bindSearchBox, getStay, saveStay, stayQS, hotelCard, destName, favButton, bindFav, guestText } from './layout.js';

const amen = (k) => state.meta?.amenities?.[k] || k;

// ============ TRANG CHỦ ============
route('/', async () => {
  const page = siteLayout('home');
  setHTML(page, loading());
  const d = await api('/home');
  const s = getStay({});
  const hero = d.hero || {};
  const NEED = [['luxury', 'Khách sạn cao cấp'], ['center', 'Gần trung tâm'], ['family', 'Dành cho gia đình'], ['resort', 'Nghỉ dưỡng'], ['pool', 'Có hồ bơi'], ['spa', 'Có spa'], ['business', 'Phù hợp công tác']];
  setHTML(page, html`
    <section class="hero" style="background-image:url('${hero.image}')"><div class="container">
      <div class="eyebrow" style="color:var(--gold-400)">Nền tảng đặt phòng & trải nghiệm lưu trú</div>
      <h1>${hero.title}</h1><p class="lead">${hero.subtitle}</p>
      <div class="row"><a class="btn btn-accent btn-lg" href="#/hotels">${hero.cta || 'Khám phá khách sạn'}</a><a class="btn btn-lg" style="background:rgba(255,255,255,.15);color:#fff" href="#/mystay">${icon('sparkle')} Tìm hiểu My Stay</a></div>
      ${searchBox(s)}</div></section>

    <section class="section"><div class="container">
      <div class="section-head"><div><div class="eyebrow">Điểm đến nổi bật</div><h2>Bạn muốn đi đâu tiếp theo?</h2></div><a href="#/destinations">Xem tất cả ${icon('chevron', 'sm')}</a></div>
      <div class="grid g6">${d.destinations.map((x) => html`<a class="dest-card" href="#/destination/${x.slug}">${imgTag(x.image, x.name)}<div class="dc-body"><h3>${x.name}</h3><p>${x.short_description}</p><p class="mt bold">${x.hotel_count ? `${x.hotel_count} chỗ nghỉ` : 'Sắp có chỗ nghỉ'}</p></div></a>`)}</div>
    </div></section>

    <section class="section alt"><div class="container">
      <div class="section-head"><div><div class="eyebrow">Được VIVIA đề xuất</div><h2>Khách sạn nổi bật</h2><p>Lựa chọn từ đánh giá của khách lưu trú. Vị trí có nhãn “Được tài trợ” là quảng bá trả phí.</p></div><a href="#/hotels">Xem thêm ${icon('chevron', 'sm')}</a></div>
      <div class="grid g4">${d.hotels.map((h) => hotelCard(h, null))}</div>
    </div></section>

    <section class="section"><div class="container">
      <div class="section-head"><div><div class="eyebrow">Ưu đãi & khuyến mãi</div><h2>Tiết kiệm hơn cho chuyến đi</h2></div><a href="#/deals">Tất cả ưu đãi ${icon('chevron', 'sm')}</a></div>
      <div class="grid g3">${d.promotions.slice(0, 3).map(promoCard)}</div>
    </div></section>

    <section class="section alt"><div class="container">
      <div class="section-head"><div><div class="eyebrow">Theo nhu cầu</div><h2>Tìm chỗ nghỉ phù hợp với bạn</h2></div></div>
      <div class="grid g4">${NEED.map(([k, t]) => html`<a class="need-card" href="#/hotels${qs({ tags: k })}"><span class="ni">${icon(TAG_ICON[k], 'lg')}</span><span><b>${t}</b><div class="small muted">${d.tag_counts[k] || 0} chỗ nghỉ</div></span></a>`)}</div>
    </div></section>

    <section class="section"><div class="container"><div class="mystay-band">
      <div><div class="eyebrow" style="color:var(--gold-400)">Khác biệt của VIVIA</div><h2>${d.mystay_intro?.title}</h2><p>${d.mystay_intro?.text}</p>
        <ol class="small" style="opacity:.9;padding-left:18px"><li>Đặt phòng trên VIVIA</li><li>Mở My Stay khi booking được xác nhận</li><li>Chọn dịch vụ, gửi yêu cầu và theo dõi trạng thái</li></ol>
        <a class="btn btn-accent mt" href="#/mystay">Khám phá My Stay ${icon('chevron', 'sm')}</a></div>
      <div class="svc-grid">${Object.entries(state.meta.categories).map(([k, t]) => html`<div class="svc-tile">${icon(CAT_ICON[k], 'lg')}<div><b>${t}</b><div class="xs" style="opacity:.8">${{ fnb: 'Gọi món, bữa sáng tại phòng', laundry: 'Giặt ủi, giặt khô', room: 'Dọn phòng, vật dụng, báo sự cố', spa: 'Massage, chăm sóc, tiện ích', transport: 'Đón tiễn sân bay, thuê xe' }[k]}</div></div></div>`)}
        <div class="svc-tile">${icon('bell', 'lg')}<div><b>Thông báo trạng thái</b><div class="xs" style="opacity:.8">Biết yêu cầu đang ở bước nào</div></div></div></div>
    </div></div></section>

    <section class="section alt"><div class="container">
      <div class="section-head"><div><div class="eyebrow">Vì sao chọn VIVIA</div><h2>Đồng hành trọn hành trình lưu trú</h2></div></div>
      <div class="grid g3">${(d.why || []).map((w) => html`<div class="why-item"><span class="wi">${icon(w.icon)}</span><div><b>${w.title}</b><p class="small muted">${w.text}</p></div></div>`)}</div>
    </div></section>

    ${d.testimonials.length ? html`<section class="section"><div class="container">
      <div class="section-head"><div><div class="eyebrow">Khách hàng nói gì</div><h2>Đánh giá từ khách lưu trú</h2></div>${demoTag(true)}</div>
      <div class="grid g3">${d.testimonials.map((t) => html`<div class="quote-card"><div class="row between"><span class="score">${String(t.rating).replace('.', ',')}</span>${demoTag(t.is_demo)}</div><h4 class="mt">${t.title}</h4><p class="small">“${t.content}”</p><div class="small muted">${t.author_name} · ${t.hotel_name}</div></div>`)}</div>
    </div></section>` : ''}`);
  bindSearchBox(page, (st) => go('#/hotels' + qs(st)));
  bindPromoCodes(page);
});

export function promoCard(p) {
  return html`<div class="promo-card"><div class="pc-img" style="background-image:url('${p.image || ''}')"><span class="pc-disc">${p.discount_text}</span>${p.sponsored ? html`<span class="sponsored" style="position:absolute;top:10px;right:10px">Được tài trợ</span>` : ''}</div>
    <div class="pc-body"><div class="row"><span class="badge brand">${{ new_customer: 'Khách hàng mới', code: 'Mã giảm giá', seasonal: 'Theo mùa', weekend: 'Cuối tuần', hotel: 'Khuyến mãi khách sạn', package: 'Gói kết hợp' }[p.type]}</span>${p.upcoming ? html`<span class="badge warn">Sắp diễn ra</span>` : ''}</div>
      <h3 style="font-size:17px">${p.title}</h3><p class="small muted mb0">${p.description}</p>
      <div class="small"><b>Áp dụng:</b> ${p.hotel_name ? html`<a href="#/hotel/${p.hotel_slug}">${p.hotel_name}</a>` : 'Tất cả khách sạn đối tác'}</div>
      <div class="small"><b>Thời hạn:</b> ${fmtDate(p.valid_from)} – ${fmtDate(p.valid_to)}</div>
      <details class="small"><summary>Điều kiện áp dụng</summary><p class="mt">${p.conditions}</p></details>
      <div class="row between" style="margin-top:auto">${p.voucher_code ? html`<button class="code-box" data-code="${p.voucher_code}" data-promo="${p.id}" title="Sao chép mã">${icon('tag', 'sm')} ${p.voucher_code}</button>` : html`<span class="small muted">Không cần mã</span>`}
        ${p.hotel_slug ? html`<a class="btn btn-outline btn-sm" href="#/hotel/${p.hotel_slug}" data-promo="${p.id}">Xem khách sạn</a>` : html`<a class="btn btn-outline btn-sm" href="#/hotels" data-promo="${p.id}">Đặt ngay</a>`}</div></div></div>`;
}
function bindPromoCodes(root) {
  on(root, '[data-promo]', 'click', (e, b) => { api(`/promotions/${b.dataset.promo}/click`, { method: 'POST', body: {} }).catch(() => {}); });
  on(root, '[data-code]', 'click', async (e, b) => { try { await navigator.clipboard.writeText(b.dataset.code); toast(`Đã sao chép mã ${b.dataset.code}`, 'ok'); } catch { toast(`Mã ưu đãi: ${b.dataset.code}`, 'info'); } });
}

// ============ DANH SÁCH KHÁCH SẠN ============
route('/hotels', async ({ query }) => {
  const page = siteLayout('hotels');
  const s = getStay(query);
  const f = { ...query };
  const csv = (k) => (f[k] ? String(f[k]).split(',') : []);
  const meta = state.meta;
  setHTML(page, html`<div style="background:#fff;border-bottom:1px solid var(--line);padding:14px 0"><div class="container">${searchBox(s, { compact: true })}</div></div>
    <div class="container"><div class="listing">
      <aside class="filters card card-pad" id="filters" aria-label="Bộ lọc">
        <div class="row between"><h3 class="mb0">Bộ lọc</h3><div class="row"><button class="btn btn-ghost btn-sm" data-clear>Xóa lọc</button><button class="icon-btn show-sm" data-close-filters aria-label="Đóng">${icon('x')}</button></div></div>
        <form id="filter-form">
          <div class="fgroup"><h4>Giá mỗi đêm (VND)</h4><div class="row nw"><input type="number" name="minPrice" placeholder="Từ" min="0" step="100000" value="${f.minPrice || ''}"><span>–</span><input type="number" name="maxPrice" placeholder="Đến" min="0" step="100000" value="${f.maxPrice || ''}"></div>
            <div class="row mt" style="gap:6px">${[['', 1000000, '< 1 triệu'], [1000000, 2500000, '1–2,5 tr'], [2500000, '', '> 2,5 tr']].map(([a, b, t]) => html`<button type="button" class="chip" data-price="${a}|${b}">${t}</button>`)}</div></div>
          <div class="fgroup"><h4>Hạng sao</h4>${[5, 4, 3].map((n) => html`<label class="check"><input type="checkbox" name="stars" data-multi value="${n}" ${csv('stars').includes(String(n)) ? raw('checked') : ''}>${stars(n)}</label>`)}</div>
          <div class="fgroup"><h4>Loại hình lưu trú</h4>${Object.entries(meta.types).map(([k, t]) => html`<label class="check"><input type="checkbox" name="types" data-multi value="${k}" ${csv('types').includes(k) ? raw('checked') : ''}>${t}</label>`)}</div>
          <div class="fgroup"><h4>Điểm đánh giá</h4>${[['', 'Tất cả'], ['9', 'Xuất sắc 9+'], ['8', 'Rất tốt 8+'], ['7', 'Tốt 7+']].map(([v, t]) => html`<label class="check"><input type="radio" name="minRating" value="${v}" ${String(f.minRating || '') === v ? raw('checked') : ''}>${t}</label>`)}</div>
          <div class="fgroup"><h4>Khoảng cách đến trung tâm</h4><select name="maxDistance"><option value="">Bất kỳ</option>${[1, 3, 5, 10].map((k) => html`<option value="${k}" ${String(f.maxDistance) === String(k) ? raw('selected') : ''}>Dưới ${k} km</option>`)}</select>
            <div id="district-wrap"></div></div>
          <div class="fgroup"><h4>Lựa chọn đặt phòng</h4><label class="check"><input type="checkbox" name="breakfast" ${f.breakfast === '1' ? raw('checked') : ''}>Có ăn sáng</label><label class="check"><input type="checkbox" name="freeCancel" ${f.freeCancel === '1' ? raw('checked') : ''}>Hủy miễn phí</label></div>
          <div class="fgroup"><h4>Loại giường</h4><select name="bed"><option value="">Bất kỳ</option>${['King', 'Queen', 'giường đơn'].map((b) => html`<option value="${b}" ${f.bed === b ? raw('selected') : ''}>${b === 'giường đơn' ? '2 giường đơn' : 'Giường ' + b}</option>`)}</select></div>
          <div class="fgroup"><h4>Tiện nghi</h4>${['pool', 'spa', 'restaurant', 'gym', 'beach', 'airport_shuttle', 'parking', 'kids_club', 'pet_friendly', 'business_center'].map((k) => html`<label class="check"><input type="checkbox" name="amenities" data-multi value="${k}" ${csv('amenities').includes(k) ? raw('checked') : ''}>${amen(k)}</label>`)}</div>
          <div class="fgroup"><h4>Theo nhu cầu</h4>${Object.entries(meta.tags).map(([k, t]) => html`<label class="check"><input type="checkbox" name="tags" data-multi value="${k}" ${csv('tags').includes(k) ? raw('checked') : ''}>${t}</label>`)}</div>
          <button class="btn btn-primary btn-block show-sm" type="button" data-close-filters>Xem kết quả</button>
        </form></aside>
      <section aria-live="polite"><div class="row between mb"><div><h1 style="font-size:22px" class="mb0" id="res-title">Đang tìm…</h1><div class="small muted">${fmtDate(s.checkin)} → ${fmtDate(s.checkout)} · ${nightsBetween(s.checkin, s.checkout)} đêm · ${guestText(s)}</div></div>
        <div class="row"><button class="btn btn-outline btn-sm show-sm" data-open-filters>${icon('list', 'sm')} Bộ lọc</button>
          <label class="sr-only" for="sort">Sắp xếp</label><select id="sort" style="width:auto;height:38px"><option value="relevance">Phù hợp nhất</option><option value="price_asc">Giá thấp đến cao</option><option value="price_desc">Giá cao đến thấp</option><option value="rating">Đánh giá cao nhất</option><option value="distance">Gần trung tâm nhất</option></select>
          <div class="row" style="gap:0"><button class="btn btn-sm ${f.view !== 'map' ? 'btn-primary' : 'btn-outline'}" data-view="list">${icon('list', 'sm')} Danh sách</button><button class="btn btn-sm ${f.view === 'map' ? 'btn-primary' : 'btn-outline'}" data-view="map">${icon('map', 'sm')} Bản đồ</button></div></div></div>
        <div id="results">${loading('Đang tìm khách sạn phù hợp…')}</div></section>
    </div></div>`);
  $('#sort').value = f.sort || 'relevance';
  const apply = (extra = {}) => {
    const fd = formData($('#filter-form'));
    const q = { city: s.city, ...stayFields(s), sort: $('#sort').value, view: f.view, minPrice: fd.minPrice, maxPrice: fd.maxPrice, stars: fd.stars?.join(','), types: fd.types?.join(','), minRating: fd.minRating,
      maxDistance: fd.maxDistance, district: fd.district, breakfast: fd.breakfast ? 1 : '', freeCancel: fd.freeCancel ? 1 : '', bed: fd.bed, amenities: fd.amenities?.join(','), tags: fd.tags?.join(','), ...extra };
    history.replaceState(null, '', '#/hotels' + qs(q)); Object.assign(f, q); load();
  };
  $('#filter-form').addEventListener('change', () => apply());
  $('#sort').addEventListener('change', () => apply());
  on(page, '[data-price]', 'click', (e, b) => { const [a, c] = b.dataset.price.split('|'); $('#filter-form').elements.minPrice.value = a; $('#filter-form').elements.maxPrice.value = c; apply(); });
  on(page, '[data-view]', 'click', (e, b) => { f.view = b.dataset.view; $$('[data-view]').forEach((x) => x.className = `btn btn-sm ${x === b ? 'btn-primary' : 'btn-outline'}`); apply({ view: b.dataset.view }); });
  on(page, '[data-clear]', 'click', () => go('#/hotels' + qs({ city: s.city, ...stayFields(s) })));
  on(page, '[data-open-filters]', 'click', () => $('#filters').classList.add('open'));
  on(page, '[data-close-filters]', 'click', () => $('#filters').classList.remove('open'));
  bindSearchBox(page, (st) => go('#/hotels' + qs({ ...st })));
  bindFav(page);
  let seq = 0;
  async function load() {
    const my = ++seq; const box = $('#results'); box.style.opacity = .5;
    try {
      const r = await api('/hotels' + qs({ ...f, ...stayFields(s), city: s.city }));
      if (my !== seq) return; box.style.opacity = 1;
      $('#res-title').textContent = `${s.city ? destName(s.city) + ': ' : ''}tìm thấy ${r.total} chỗ nghỉ`;
      const dw = $('#district-wrap');
      if (r.districts.length > 1 && !dw.dataset.done) { dw.dataset.done = 1; setHTML(dw, html`<h4 class="mt">Khu vực</h4><select name="district"><option value="">Tất cả khu vực</option>${r.districts.map((d) => html`<option ${f.district === d ? raw('selected') : ''}>${d}</option>`)}</select>`); }
      if (!r.hotels.length) return setHTML(box, html`<div class="card">${empty('Không có chỗ nghỉ phù hợp', r.total_before ? 'Thử nới lỏng bộ lọc hoặc đổi ngày lưu trú – một số khách sạn đã hết phòng trong thời gian bạn chọn.' : 'Thử chọn điểm đến hoặc ngày khác.', html`<button class="btn btn-outline" data-clear>Xóa bộ lọc</button>`)}</div>`);
      if (f.view === 'map') return setHTML(box, mapView(r, s));
      setHTML(box, html`<div class="stack">${r.hotels.map((h) => listCard(h, s))}</div>`);
    } catch (e) { box.style.opacity = 1; setHTML(box, html`<div class="alert err">${icon('alert')} ${e.message}</div>`); }
  }
  load();
});
const stayFields = (s) => ({ checkin: s.checkin, checkout: s.checkout, adults: s.adults, children: s.children, rooms: s.rooms });

function listCard(h, s) {
  const c = h.cheapest; const nights = nightsBetween(s.checkin, s.checkout);
  const link = `#/hotel/${h.slug}${stayQS(s)}`;
  return html`<article class="list-card"><a class="lc-img" href="${link}" aria-label="${h.name}">${imgTag(h.image, h.name)}${h.sponsored ? html`<span class="sponsored" style="position:absolute;top:10px;left:10px">Được tài trợ</span>` : ''}${favButton(h, false)}</a>
    <div class="lc-body"><div class="row" style="gap:8px">${stars(h.stars)}<span class="xs muted">${state.meta.types[h.type]}</span></div>
      <h3><a href="${link}">${h.name}</a></h3>
      <div class="small muted">${icon('map', 'sm')} ${h.address}${h.distance_center_km != null ? ` · cách trung tâm ${String(h.distance_center_km).replace('.', ',')} km` : ''}</div>
      <div class="row" style="gap:6px">${h.highlights.slice(0, 5).map((a) => html`<span class="tag">${icon(AMENITY_ICON[a] || 'check', 'sm')}${amen(a)}</span>`)}</div>
      ${c ? html`<div class="small mt"><b>${c.room}</b> · ${c.bed}</div>
        <div class="small" style="color:${c.cancellation_type === 'free' ? 'var(--ok)' : 'var(--ink-700)'}">${icon(c.cancellation_type === 'free' ? 'check' : 'info', 'sm')} ${c.cancellation.short}${c.breakfast ? ' · Có bữa sáng' : ''}</div>
        ${h.has_free_cancel && c.cancellation_type !== 'free' ? html`<div class="xs muted">Có lựa chọn hủy miễn phí với giá khác</div>` : ''}
        ${h.rooms_left != null && h.rooms_left <= 3 ? html`<div class="small" style="color:var(--err)">Chỉ còn ${h.rooms_left} phòng với giá này</div>` : ''}` : html`<div class="alert warn small mt">Hết phòng trong thời gian bạn chọn</div>`}</div>
    <div class="lc-side">${ratingBadge(h.rating, h.reviews, h.rating_label)}
      <div>${c ? html`<div class="xs muted">${nights} đêm · ${s.rooms} phòng</div><div class="price">${money(c.total)}</div><div class="xs muted">${money(c.per_night)} / đêm</div>` : ''}
        <div class="row mt" style="justify-content:flex-end;gap:6px"><a class="btn btn-outline btn-sm" href="${link}">Xem chi tiết</a>${c ? html`<a class="btn btn-accent btn-sm" href="${link}&room=${c.room_id}&focus=rooms">Chọn phòng</a>` : ''}</div></div></div></article>`;
}
function mapView(r, s) {
  const pts = r.hotels.filter((h) => h.lat && h.lng);
  if (!pts.length) return empty('Chưa có dữ liệu vị trí', 'Các khách sạn này chưa có tọa độ hợp lệ.');
  const lat = pts.map((h) => h.lat), lng = pts.map((h) => h.lng);
  const pad = 0.02; const bbox = [Math.min(...lng) - pad, Math.min(...lat) - pad, Math.max(...lng) + pad, Math.max(...lat) + pad].join(',');
  const first = pts[0];
  return html`<div class="grid" style="grid-template-columns:1fr;gap:14px"><iframe class="map-frame" title="Bản đồ khách sạn" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${first.lat},${first.lng}"></iframe>
    <div class="small muted">Bản đồ OpenStreetMap. Nhấn vào khách sạn để xem vị trí chi tiết.</div>
    <div class="map-pins">${pts.map((h, i) => html`<a class="card card-pad row between" href="#/hotel/${h.slug}${stayQS(s)}&focus=location"><span class="row nw"><span class="badge brand">${i + 1}</span><b>${h.name}</b><span class="small muted">${h.district}</span></span><span class="row nw">${h.cheapest ? html`<b>${money(h.cheapest.per_night)}</b><span class="xs muted">/đêm</span>` : html`<span class="small muted">Hết phòng</span>`}</span></a>`)}</div></div>`;
}

// ============ CHI TIẾT KHÁCH SẠN ============
route('/hotel/:slug', async ({ params, query }) => {
  const page = siteLayout('hotels');
  setHTML(page, loading());
  const s = getStay(query);
  const d = await api(`/hotels/${params.slug}` + stayQS(s));
  const h = d.hotel; const nights = nightsBetween(s.checkin, s.checkout);
  document.title = `${h.name} – VIVIA`;
  const imgs = h.images;
  const CAT_NOTE = { fnb: 'Ăn uống', laundry: 'Giặt là', room: 'Dịch vụ phòng', spa: 'Spa & tiện ích', transport: 'Đưa đón' };
  const svcByCat = d.services.reduce((a, x) => ((a[x.category] ||= []).push(x), a), {});
  const pol = h.policies || {};
  setHTML(page, html`
    <div class="container" style="padding-top:18px">
      <nav class="small muted mb" aria-label="Breadcrumb"><a href="#/">Trang chủ</a> › <a href="#/hotels${qs({ city: h.city })}">${destName(h.city)}</a> › ${h.name}</nav>
      <div class="row between top mb"><div class="grow"><div class="row" style="gap:8px">${stars(h.stars)}<span class="badge">${state.meta.types[h.type]}</span>${demoTag(h.is_demo)}</div>
        <h1 style="font-size:clamp(24px,3vw,32px);margin:6px 0">${h.name}</h1><div class="muted">${icon('map', 'sm')} ${h.address}</div></div>
        <div class="row">${ratingBadge(d.rating, d.review_count, d.rating_label)}<button class="btn btn-outline btn-sm" data-fav="${h.id}" aria-pressed="${d.favorite}">${icon('heart', 'sm')} ${d.favorite ? 'Đã lưu' : 'Lưu'}</button><a class="btn btn-accent" href="#rooms">Chọn phòng</a></div></div>
      <div class="gallery">${imgs.slice(0, 5).map((im, i) => html`<figure data-lightbox="${i}">${imgTag(im.url, im.caption || h.name)}${im.caption ? html`<figcaption>${im.caption}</figcaption>` : ''}</figure>`)}</div>
    </div>
    <nav class="subnav mt" aria-label="Mục trên trang"><div class="container"><a href="#overview">Tổng quan</a><a href="#rooms">Phòng & giá</a><a href="#amenities">Tiện nghi</a><a href="#location">Vị trí</a><a href="#policies">Chính sách</a><a href="#services">Dịch vụ lưu trú</a><a href="#reviews">Đánh giá</a></div></nav>
    <div class="container" style="padding-top:24px"><div class="detail-grid"><div class="stack" style="--gap:24px">
      <section id="overview" class="card card-pad"><h2>Tổng quan</h2><p class="bold">${h.short_description}</p><p class="prose">${h.description}</p>
        <div class="row">${h.highlights.map((a) => html`<span class="tag">${icon(AMENITY_ICON[a] || 'check', 'sm')}${amen(a)}</span>`)}</div></section>

      <section id="rooms" class="card card-pad"><div class="row between"><h2 class="mb0">Phòng & giá</h2><span class="small muted">${fmtDate(s.checkin)} → ${fmtDate(s.checkout)} · ${nights} đêm · ${guestText(s)}</span></div>
        <div class="mt">${searchBox({ ...s, city: h.city }, { compact: true, showDest: false })}</div>
        <div class="stack mt">${d.rooms.map((r) => roomCard(r, s, nights, query.room))}</div></section>

      <section id="amenities" class="card card-pad"><h2>Tiện nghi khách sạn</h2>${Object.entries(h.amenities).map(([g, list]) => html`<h4 class="mt">${g}</h4><ul class="amen-list">${list.map((a) => html`<li>${icon('check', 'sm')}${a}</li>`)}</ul>`)}</section>

      <section id="location" class="card card-pad"><h2>Vị trí</h2><p>${icon('map', 'sm')} ${h.address}${h.distance_center_km != null ? ` · Cách trung tâm ${String(h.distance_center_km).replace('.', ',')} km` : ''}</p>
        ${h.lat && h.lng ? html`<iframe class="map-frame" title="Bản đồ vị trí ${h.name}" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${h.lng - 0.012},${h.lat - 0.008},${h.lng + 0.012},${h.lat + 0.008}&layer=mapnik&marker=${h.lat},${h.lng}"></iframe>` : html`<div class="alert info">Khách sạn chưa cung cấp tọa độ bản đồ.</div>`}</section>

      <section id="policies" class="card card-pad"><h2>Chính sách khách sạn</h2><dl class="kv">
        <dt>Nhận phòng</dt><dd>Từ ${h.checkin_time}</dd><dt>Trả phòng</dt><dd>Trước ${h.checkout_time}</dd>
        <dt>Trẻ em</dt><dd>${pol.children || '—'}</dd><dt>Vật nuôi</dt><dd>${pol.pets || '—'}</dd><dt>Hút thuốc</dt><dd>${pol.smoking || '—'}</dd>
        <dt>Đặt cọc</dt><dd>${pol.deposit || '—'}</dd><dt>Hủy & hoàn tiền</dt><dd>${pol.cancellation || 'Theo gói giá đã chọn'}</dd><dt>Quy định khác</dt><dd>${pol.other || '—'}</dd></dl></section>

      <section id="services" class="card card-pad"><h2>Dịch vụ trong thời gian lưu trú</h2>
        <p class="muted">Sau khi đặt phòng, bạn có thể gửi yêu cầu các dịch vụ dưới đây qua <a href="#/mystay">My Stay</a>. Danh sách do khách sạn cung cấp; thời gian và khả năng phục vụ sẽ được khách sạn xác nhận khi bạn gửi yêu cầu.</p>
        ${Object.keys(svcByCat).length ? html`<div class="grid g2">${Object.entries(svcByCat).map(([c, list]) => html`<div class="svc-item cat-${c}" style="align-items:flex-start"><span class="svc-card" style="padding:0;border:0;background:none"><span class="si">${icon(CAT_ICON[c], 'lg')}</span></span>
          <div><b>${CAT_NOTE[c]}</b><ul class="small muted" style="margin:6px 0 0;padding-left:18px">${list.map((x) => html`<li>${x.name}${x.price === 0 ? ' · Miễn phí' : x.price ? ` · ${money(x.price)}/${x.unit}` : ' · Báo giá khi yêu cầu'}</li>`)}</ul></div></div>`)}</div>` : html`<div class="alert info">Khách sạn chưa cấu hình dịch vụ trên My Stay.</div>`}</section>

      <section id="reviews" class="card card-pad"><div class="row between"><h2 class="mb0">Đánh giá của khách hàng</h2>${demoTag(d.reviews.some((r) => r.is_demo))}</div>
        ${d.review_count ? html`<div class="grid g2 mt"><div class="row">${ratingBadge(d.rating, d.review_count, d.rating_label)}</div><div>${d.rating_dist.map((x) => html`<div class="row nw small"><span style="width:60px">${x.label}</span><div class="bar-mini grow"><i style="width:${(x.count / Math.max(1, d.reviews.length)) * 100}%"></i></div><span style="width:24px" class="right">${x.count}</span></div>`)}</div></div>
          <div class="mt">${d.reviews.map((r) => html`<div class="review-item"><div class="row between"><div class="row"><span class="avatar">${r.author_name[0]}</span><div><b>${r.author_name}</b><div class="xs muted">${fmtDate(r.created_at)}</div></div></div><span class="score">${String(r.rating).replace('.', ',')}</span></div>
            ${r.title ? html`<h4 class="mt">${r.title}</h4>` : ''}<p class="small mb0">${r.content}</p>${r.hotel_reply ? html`<div class="reply"><b>Phản hồi từ khách sạn</b><div>${r.hotel_reply}</div></div>` : ''}</div>`)}</div>`
          : empty('Chưa có đánh giá', 'Đánh giá chỉ được gửi bởi khách đã hoàn tất kỳ lưu trú.')}</section>
    </div>
    <aside class="sticky-side"><div class="card card-pad"><h3>Đặt phòng tại ${h.name}</h3>
      <div class="small muted">${fmtDate(s.checkin)} → ${fmtDate(s.checkout)} · ${nights} đêm</div>
      ${(() => { const all = d.rooms.filter((r) => r.available).flatMap((r) => r.plans); const min = all.sort((a, b) => a.per_night - b.per_night)[0]; return min ? html`<div class="mt"><span class="xs muted">Giá từ</span><div class="price">${money(min.per_night)} <small>/ đêm</small></div></div><a class="btn btn-accent btn-block mt" href="#rooms">Xem phòng trống</a>` : html`<div class="alert warn mt">Hết phòng trong ngày bạn chọn. Hãy đổi ngày lưu trú.</div>`; })()}
      <hr class="sep"><div class="small"><div class="row nw">${icon('phone', 'sm')} ${h.phone}</div><div class="row nw mt">${icon('mail', 'sm')} ${h.email}</div><div class="row nw mt">${icon('clock', 'sm')} Nhận phòng ${h.checkin_time} · Trả phòng ${h.checkout_time}</div></div>
      <div class="alert info small mt">${icon('sparkle', 'sm')} Đặt qua VIVIA để dùng My Stay gửi yêu cầu dịch vụ trong kỳ lưu trú.</div></div></aside>
    </div></div>`);
  bindSearchBox(page, (st) => go(`#/hotel/${h.slug}` + stayQS(st) + '&focus=rooms'));
  on(page, '[data-fav]', 'click', async (e, b) => {
    if (state.me?.user?.role !== 'customer') { toast('Đăng nhập tài khoản khách hàng để lưu khách sạn', 'info'); return go('#/login' + qs({ next: location.hash })); }
    const isOn = b.getAttribute('aria-pressed') === 'true';
    await withBtn(b, () => (isOn ? api('/me/favorites/' + h.id, { method: 'DELETE' }) : api('/me/favorites', { method: 'POST', body: { hotel_id: h.id } })));
    b.setAttribute('aria-pressed', String(!isOn)); setHTML(b, html`${icon('heart', 'sm')} ${isOn ? 'Lưu' : 'Đã lưu'}`); toast(isOn ? 'Đã bỏ yêu thích' : 'Đã lưu vào yêu thích', 'ok');
  });
  on(page, '[data-lightbox]', 'click', (e, f) => { let i = +f.dataset.lightbox; const show = () => modal({ title: `${h.name} (${i + 1}/${imgs.length})`, wide: true, body: html`<div class="lightbox">${imgTag(imgs[i].url.replace('w=1200', 'w=1600'), imgs[i].caption)}<p class="center small muted mt">${imgs[i].caption}</p></div>`, foot: html`<button class="btn btn-outline" data-prev>‹ Trước</button><button class="btn btn-outline" data-next>Sau ›</button>`, onMount: (m) => { m.querySelector('[data-prev]').onclick = () => { i = (i - 1 + imgs.length) % imgs.length; show(); }; m.querySelector('[data-next]').onclick = () => { i = (i + 1) % imgs.length; show(); }; } }); show(); });
  on(page, '[data-book]', 'click', (e, b) => {
    const qty = +(b.closest('.rc-body').querySelector('[data-qty]')?.value || s.rooms);
    const st = { ...s, rooms: qty };
    if (st.rooms > st.adults) return toast('Mỗi phòng cần ít nhất 1 người lớn – hãy tăng số người lớn', 'err');
    sessionStorage.setItem('vivia_draft', JSON.stringify({ hotel_slug: h.slug, room_type_id: +b.dataset.room, rate_plan_id: +b.dataset.plan, ...st, step: 1 }));
    go('#/book');
  });
  if (query.focus || query.room) setTimeout(() => $('#' + (query.focus === 'location' ? 'location' : 'rooms'))?.scrollIntoView({ behavior: 'smooth' }), 250);
  on(page, '.subnav a, a[href="#rooms"]', 'click', (e, a) => { e.preventDefault(); $(a.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth' }); });
});

function roomCard(r, s, nights, highlight) {
  return html`<div class="room-card" style="${String(r.id) === String(highlight) ? 'border-color:var(--brand-600);box-shadow:0 0 0 3px var(--brand-100)' : ''}"><div class="rc-img">${imgTag(r.images[0], r.name)}</div>
    <div class="rc-body"><div class="row between"><h3 class="mb0">${r.name}</h3>${r.left != null ? (r.left === 0 ? html`<span class="badge err">Hết phòng</span>` : r.left <= 3 ? html`<span class="badge warn">Chỉ còn ${r.left} phòng</span>` : html`<span class="badge ok">Còn ${r.left} phòng</span>`) : ''}</div>
      <div class="row small muted mt" style="gap:14px"><span>${icon('layers', 'sm')} ${r.area} m²</span><span>${icon('bed', 'sm')} ${r.bed_type}</span><span>${icon('users', 'sm')} Tối đa ${r.max_adults} người lớn, ${r.max_children} trẻ em/phòng</span>${r.view ? html`<span>${icon('eye', 'sm')} ${r.view}</span>` : ''}</div>
      <div class="row mt" style="gap:6px">${r.amenities.slice(0, 6).map((a) => html`<span class="tag">${a}</span>`)}</div>
      ${!r.fits ? html`<div class="alert warn small mt">Không đủ sức chứa cho ${guestText(s)}. Hãy tăng số phòng hoặc chọn loại phòng khác.</div>` : ''}
      ${r.fits && r.left > 0 ? html`<div class="row small mt"><label for="q${r.id}">Số phòng:</label><select id="q${r.id}" data-qty style="width:auto;height:34px">${Array.from({ length: Math.min(r.left, 10) }, (_, i) => i + 1).map((n) => html`<option ${n === s.rooms ? raw('selected') : ''} ${n < s.rooms ? '' : ''}>${n}</option>`)}</select><span class="xs muted">Giá tổng theo số phòng đã chọn khi tìm kiếm</span></div>` : ''}
      ${r.plans.map((p) => html`<div class="plan-row"><div><b>${p.name}</b>
          <div class="small" style="color:${p.cancellation_type === 'free' ? 'var(--ok)' : p.cancellation_type === 'non_refundable' ? 'var(--err)' : 'var(--warn)'}">${icon(p.cancellation_type === 'free' ? 'check' : 'info', 'sm')} ${p.cancellation.short}</div>
          <div class="small muted">${p.breakfast ? '☕ Bao gồm bữa sáng' : 'Không gồm bữa sáng'} · ${p.payment_text}</div>
          <details class="xs muted"><summary>Chi tiết chính sách</summary>${p.cancellation.long}${p.conditions ? html`<br>${p.conditions}` : ''}</details></div>
        <div class="right"><div class="price">${money(p.per_night)}</div><div class="xs muted">/ đêm${p.total ? html` · <b>${money(p.total)}</b> cho ${nights} đêm, ${s.rooms} phòng` : ''}</div></div>
        <div>${r.available ? html`<button class="btn btn-accent" data-book data-room="${r.id}" data-plan="${p.id}">Chọn phòng</button>` : html`<button class="btn" disabled>Không khả dụng</button>`}</div></div>`)}
    </div></div>`;
}

// ============ ĐIỂM ĐẾN ============
route('/destinations', async () => {
  const page = siteLayout('destinations'); setHTML(page, loading());
  const list = await api('/destinations');
  setHTML(page, html`<div class="container section"><div class="eyebrow">Điểm đến</div><h1>Khám phá Việt Nam cùng VIVIA</h1><p class="muted">Chọn điểm đến để xem khu vực lưu trú nổi bật, gợi ý khách sạn và hoạt động du lịch.</p>
    <div class="grid g3 mt">${list.map((d) => html`<a class="dest-card" style="aspect-ratio:4/3" href="#/destination/${d.slug}">${imgTag(d.image, d.name)}<div class="dc-body"><h3>${d.name}</h3><p>${d.short_description}</p><p class="mt bold">${d.hotel_count} chỗ nghỉ · ${d.region}</p></div></a>`)}</div></div>`);
});
route('/destination/:slug', async ({ params }) => {
  const page = siteLayout('destinations'); setHTML(page, loading());
  const d = await api('/destinations/' + params.slug);
  const s = { ...getStay({}), city: d.slug };
  const NEED = Object.entries(state.meta.tags);
  setHTML(page, html`<section class="hero" style="min-height:380px;background-image:url('${d.image}')"><div class="container"><div class="eyebrow" style="color:var(--gold-400)">${d.region}</div><h1>${d.name}</h1><p class="lead">${d.short_description}</p>${searchBox(s)}</div></section>
    <div class="container section"><div class="detail-grid"><div class="stack">
      <div class="card card-pad"><h2>Giới thiệu</h2><p>${d.description}</p></div>
      <div class="card card-pad"><div class="row between"><h2 class="mb0">Gợi ý khách sạn</h2><a href="#/hotels${qs({ city: d.slug })}">Xem tất cả ${icon('chevron', 'sm')}</a></div>
        <div class="row mt" style="gap:6px"><span class="small muted">Lọc theo nhu cầu:</span>${NEED.map(([k, t]) => html`<a class="chip" href="#/hotels${qs({ city: d.slug, tags: k })}">${icon(TAG_ICON[k], 'sm')} ${t}</a>`)}</div>
        ${d.hotels.length ? html`<div class="grid g2 mt">${d.hotels.slice(0, 6).map((h) => hotelCard(h, null))}</div>` : empty('Chưa có khách sạn đối tác', 'VIVIA đang mở rộng đối tác tại điểm đến này.')}</div></div>
    <aside class="stack"><div class="card card-pad"><h3>Khu vực lưu trú nổi bật</h3><ul class="small" style="padding-left:18px">${d.areas.map((a) => html`<li>${a}</li>`)}</ul></div>
      <div class="card card-pad"><h3>Hoạt động & địa điểm</h3><ul class="small" style="padding-left:18px">${d.activities.map((a) => html`<li>${a}</li>`)}</ul></div>
      ${d.lat ? html`<div class="card card-pad"><h3>Bản đồ</h3><iframe class="map-frame" style="height:240px" title="Bản đồ ${d.name}" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=${d.lng - 0.08},${d.lat - 0.05},${d.lng + 0.08},${d.lat + 0.05}&layer=mapnik"></iframe></div>` : ''}</aside></div></div>`);
  bindSearchBox(page, (st) => go('#/hotels' + qs(st)));
});

// ============ ƯU ĐÃI ============
route('/deals', async () => {
  const page = siteLayout('deals'); setHTML(page, loading());
  const list = await api('/promotions');
  const TYPES = { '': 'Tất cả', new_customer: 'Khách hàng mới', code: 'Mã giảm giá', seasonal: 'Theo mùa', weekend: 'Cuối tuần', hotel: 'Khuyến mãi khách sạn', package: 'Gói kết hợp' };
  const draw = (t) => setHTML($('#deal-list'), list.filter((p) => !t || p.type === t).length ? html`<div class="grid g3">${list.filter((p) => !t || p.type === t).map(promoCard)}</div>` : empty('Chưa có ưu đãi thuộc nhóm này'));
  setHTML(page, html`<div class="container section"><div class="eyebrow">Ưu đãi & khuyến mãi</div><h1>Ưu đãi đang áp dụng</h1>
    <p class="muted">Mỗi ưu đãi ghi rõ điều kiện, thời hạn, khách sạn áp dụng và mức giảm. Nhập mã ở bước kiểm tra đặt phòng. Nội dung có nhãn “Được tài trợ” là quảng bá trả phí.</p>
    <div class="row mt mb" id="deal-tabs">${Object.entries(TYPES).map(([k, t], i) => html`<button class="chip ${i === 0 ? 'active' : ''}" data-t="${k}">${t}</button>`)}</div><div id="deal-list"></div></div>`);
  draw('');
  on(page, '[data-t]', 'click', (e, b) => { $$('#deal-tabs .chip').forEach((c) => c.classList.toggle('active', c === b)); draw(b.dataset.t); });
  bindPromoCodes(page);
});

// ============ QUY TRÌNH ĐẶT PHÒNG ============
route('/book', async () => {
  const draft = JSON.parse(sessionStorage.getItem('vivia_draft') || 'null');
  const page = siteLayout('hotels');
  if (!draft) return setHTML(page, html`<div class="container">${empty('Chưa chọn phòng', 'Hãy tìm khách sạn và chọn phòng để bắt đầu đặt.', html`<a class="btn btn-primary" href="#/hotels">Tìm khách sạn</a>`)}</div>`);
  setHTML(page, loading('Đang kiểm tra phòng trống và giá…'));
  const me = state.me?.user;
  if (me && me.role !== 'customer') return setHTML(page, html`<div class="container"><div class="alert warn mt-lg">${icon('alert')} Bạn đang đăng nhập bằng tài khoản ${me.role === 'admin' ? 'quản trị' : 'nhân viên khách sạn'}. Vui lòng đăng xuất và dùng tài khoản khách hàng (hoặc đặt không cần tài khoản) để đặt phòng.</div></div>`);
  let q;
  const getQuote = async () => { q = await api('/bookings/quote', { method: 'POST', body: { room_type_id: draft.room_type_id, rate_plan_id: draft.rate_plan_id, checkin: draft.checkin, checkout: draft.checkout, adults: draft.adults, children: draft.children, rooms: draft.rooms, voucher: draft.voucher } }); };
  try { await getQuote(); } catch (e) {
    if (draft.voucher) { const bad = draft.voucher; delete draft.voucher; sessionStorage.setItem('vivia_draft', JSON.stringify(draft)); toast(`Mã ${bad} không còn áp dụng: ${e.message}`, 'err'); await getQuote(); }
    else return setHTML(page, html`<div class="container"><div class="card card-pad mt-lg">${empty('Không thể tiếp tục đặt phòng', e.message, html`<a class="btn btn-primary" href="#/hotel/${draft.hotel_slug}${stayQS(draft)}">Chọn lại phòng</a>`)}</div></div>`);
  }
  if (!draft.contact && me) draft.contact = { name: me.full_name, email: me.email, phone: me.phone || '' };
  draft.contact ||= { name: '', email: '', phone: '' };
  const save = () => sessionStorage.setItem('vivia_draft', JSON.stringify(draft));
  const STEPS = ['Chọn phòng', 'Thông tin khách', 'Kiểm tra & ưu đãi', 'Thanh toán'];
  const draw = () => {
    const st = draft.step || 1;
    const sum = summary();
    setHTML(page, html`<div class="container"><ol class="steps" aria-label="Các bước đặt phòng">${STEPS.map((t, i) => html`${i ? raw('<span class="sep"></span>') : ''}<li class="${i < st ? 'done' : i === st ? 'current' : ''}" ${i === st ? raw('aria-current="step"') : ''}>${t}</li>`)}</ol>
      ${!q.available ? html`<div class="alert err mb">${icon('alert')} Rất tiếc, lựa chọn này vừa hết phòng (còn ${q.left}). <a href="#/hotel/${q.hotel.slug}${stayQS(draft)}">Chọn phòng khác</a></div>` : q.left <= 3 ? html`<div class="alert warn mb">${icon('flame')} Chỉ còn ${q.left} phòng cho lựa chọn này.</div>` : ''}
      <div class="detail-grid" style="padding-bottom:40px"><div>${st === 1 ? stepGuest() : st === 2 ? stepReview() : stepPay()}</div><aside class="sticky-side">${sum}</aside></div></div>`);
    bind();
  };
  const summary = () => html`<div class="card"><div style="aspect-ratio:16/8;background:var(--brand-100)">${imgTag(q.room.image || q.hotel.image, q.room.name)}</div><div class="card-body">
    <div>${stars(q.hotel.stars)}</div><h3 class="mb0">${q.hotel.name}</h3><div class="xs muted">${q.hotel.address}</div><hr class="sep">
    <div class="small"><b>${q.room.name}</b> × ${q.stay.rooms}<div class="muted">${q.plan.name}</div><div class="muted">${q.room.bed_type} · ${q.room.area} m²</div></div>
    <div class="grid g2 mt small"><div><span class="muted xs">Nhận phòng</span><br><b>${fmtDate(q.stay.checkin, { long: true })}</b><br><span class="xs muted">Từ ${q.hotel.checkin_time}</span></div><div><span class="muted xs">Trả phòng</span><br><b>${fmtDate(q.stay.checkout, { long: true })}</b><br><span class="xs muted">Trước ${q.hotel.checkout_time}</span></div></div>
    <div class="small mt">${q.stay.nights} đêm · ${q.stay.adults} người lớn${q.stay.children ? `, ${q.stay.children} trẻ em` : ''}</div><hr class="sep">
    <details class="small"><summary>Giá theo từng đêm</summary>${q.nightly.map((n) => html`<div class="summary-line"><span>${fmtDate(n.date)}</span><span>${money(n.price)} × ${q.stay.rooms}</span></div>`)}</details>
    <div class="summary-line"><span>Tạm tính</span><span>${money(q.subtotal)}</span></div>
    ${q.discount ? html`<div class="summary-line" style="color:var(--ok)"><span>Ưu đãi ${q.voucher.code}</span><span>−${money(q.discount)}</span></div>` : ''}
    <div class="summary-line total"><span>Tổng cộng</span><span>${money(q.total)}</span></div>
    <div class="xs muted">Giá do khách sạn cung cấp, tính bằng VND.</div>
    <div class="alert ${q.plan.payment_terms === 'prepay' ? 'warn' : 'info'} small mt">${icon('info', 'sm')}<div><b>${q.cancellation.short}</b><br>${q.cancellation.long}<br><b>Thanh toán:</b> ${q.plan.payment_text}</div></div></div></div>`;
  const stepGuest = () => html`<form class="card card-pad" id="guest-form" novalidate><h2>Thông tin người đặt phòng</h2>
    ${!me ? html`<div class="alert info small mb">${icon('user', 'sm')} <span>Bạn có thể đặt không cần tài khoản. <a href="#/login?next=%23%2Fbook">Đăng nhập</a> để quản lý booking và dùng ưu đãi khách hàng mới dễ hơn.</span></div>` : ''}
    <div class="form-grid"><label class="field full"><span>Họ và tên <b class="req">*</b></span><input name="name" autocomplete="name" value="${draft.contact.name}"></label>
      <label class="field"><span>Email <b class="req">*</b></span><input name="email" type="email" autocomplete="email" value="${draft.contact.email}"><div class="hint">Xác nhận đặt phòng và mã tra cứu gửi tới email này</div></label>
      <label class="field"><span>Số điện thoại <b class="req">*</b></span><input name="phone" type="tel" autocomplete="tel" value="${draft.contact.phone}"></label></div>
    <h3 class="mt-lg">Khách lưu trú</h3><p class="small muted">Tên khách nhận phòng (mỗi phòng ít nhất 1 người). Để trống nếu người đặt cũng là người lưu trú.</p>
    <div class="form-grid">${Array.from({ length: q.stay.rooms }, (_, i) => html`<label class="field"><span>Khách phòng ${i + 1}</span><input name="guest${i}" value="${draft.guests?.[i] || ''}" placeholder="Họ tên khách"></label>`)}</div>
    <label class="field mt"><span>Yêu cầu đặc biệt (không bắt buộc)</span><textarea name="special" maxlength="1000" placeholder="VD: phòng tầng cao, giường phụ… Khách sạn sẽ cố gắng đáp ứng nhưng không đảm bảo.">${draft.special || ''}</textarea></label>
    <div class="row between mt"><a class="btn btn-ghost" href="#/hotel/${q.hotel.slug}${stayQS(draft)}">${icon('back', 'sm')} Đổi phòng</a><button class="btn btn-primary btn-lg">Tiếp tục ${icon('chevron', 'sm')}</button></div></form>`;
  const stepReview = () => html`<div class="card card-pad"><h2>Kiểm tra thông tin đặt phòng</h2>
    <dl class="kv"><dt>Người đặt</dt><dd>${draft.contact.name}</dd><dt>Email</dt><dd>${draft.contact.email}</dd><dt>Điện thoại</dt><dd>${draft.contact.phone}</dd>
      <dt>Khách lưu trú</dt><dd>${(draft.guests || []).filter(Boolean).join(', ') || draft.contact.name}</dd>${draft.special ? html`<dt>Yêu cầu đặc biệt</dt><dd>${draft.special}</dd>` : ''}
      <dt>Phòng</dt><dd>${q.room.name} × ${q.stay.rooms} – ${q.plan.name}</dd><dt>Thời gian</dt><dd>${fmtDate(q.stay.checkin)} → ${fmtDate(q.stay.checkout)} (${q.stay.nights} đêm)</dd></dl>
    <button class="btn btn-ghost btn-sm mt" data-step="1">${icon('edit', 'sm')} Sửa thông tin</button>
    <hr class="sep"><h3>Mã ưu đãi</h3>
    ${q.voucher ? html`<div class="alert ok">${icon('check')} <div class="grow">Đã áp dụng <b>${q.voucher.code}</b> – ${q.voucher.title}: giảm ${money(q.discount)}</div><button class="btn btn-sm btn-outline" data-rm-voucher>Bỏ mã</button></div>`
      : html`<form class="row nw" id="voucher-form"><input name="code" placeholder="Nhập mã ưu đãi" style="text-transform:uppercase" maxlength="20"><button class="btn btn-outline">Áp dụng</button></form>${me ? html`<a class="small" href="#/account/vouchers" target="_blank">Xem voucher của tôi</a>` : ''}`}
    <div class="row between mt-lg"><button class="btn btn-ghost" data-step="1">${icon('back', 'sm')} Quay lại</button><button class="btn btn-primary btn-lg" data-step="3" ${!q.available ? raw('disabled') : ''}>Tiếp tục thanh toán ${icon('chevron', 'sm')}</button></div></div>`;
  const stepPay = () => {
    const terms = q.plan.payment_terms;
    const opts = [['pay_at_hotel', 'Thanh toán tại khách sạn', 'Trả trực tiếp cho khách sạn khi nhận/trả phòng.', terms !== 'prepay'],
      ['card_sandbox', 'Thẻ tín dụng / ghi nợ (SANDBOX)', 'Mô phỏng cổng thanh toán – không nhập và không lưu thông tin thẻ, không trừ tiền thật.', terms !== 'pay_at_hotel'],
      ['ewallet_sandbox', 'Ví điện tử (SANDBOX)', 'Mô phỏng thanh toán ví điện tử.', terms !== 'pay_at_hotel'],
      ['bank_transfer_sandbox', 'Chuyển khoản ngân hàng (SANDBOX)', 'Mô phỏng xác nhận chuyển khoản.', terms !== 'pay_at_hotel']];
    const cur = draft.payment_method && opts.find((o) => o[0] === draft.payment_method && o[3]) ? draft.payment_method : opts.find((o) => o[3])[0];
    return html`<form class="card card-pad" id="pay-form"><h2>Phương thức thanh toán</h2>
      <div class="alert sandbox small mb">${icon('alert', 'sm')}<div><b>Chế độ SANDBOX:</b> VIVIA chưa tích hợp cổng thanh toán thật. Giao dịch trực tuyến chỉ mô phỏng và được ghi rõ trạng thái “sandbox”.</div></div>
      <div class="stack">${opts.map(([k, t, d, ok]) => html`<label class="pay-option ${ok ? '' : 'disabled'}"><input type="radio" name="method" value="${k}" ${k === cur ? raw('checked') : ''} ${ok ? '' : raw('disabled')}><span><b>${t}</b><div class="small muted">${ok ? d : `Gói giá “${q.plan.name}” không hỗ trợ phương thức này.`}</div></span></label>`)}</div>
      <label class="check mt-lg"><input type="checkbox" name="agree" ${draft.agree ? raw('checked') : ''}><span>Tôi đã đọc và đồng ý với <a href="#/page/terms" target="_blank">Điều khoản sử dụng</a>, <a href="#/page/booking-policy" target="_blank">Chính sách đặt & hủy phòng</a> và chính sách hủy của gói giá đã chọn.</span></label>
      <div class="row between mt-lg"><button type="button" class="btn btn-ghost" data-step="2">${icon('back', 'sm')} Quay lại</button><button class="btn btn-accent btn-lg" ${!q.available ? raw('disabled') : ''}>${icon('lock', 'sm')} Xác nhận đặt phòng · ${money(q.total)}</button></div></form>`;
  };
  const bind = () => {
    on(page, '[data-step]', 'click', (e, b) => { draft.step = +b.dataset.step; save(); draw(); window.scrollTo(0, 0); });
    $('#guest-form')?.addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      if (!validate(f, { name: R.required('họ tên'), email: R.email, phone: R.phone })) return;
      const v = formData(f);
      draft.contact = { name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim() }; draft.guests = Array.from({ length: q.stay.rooms }, (_, i) => v['guest' + i]?.trim() || ''); draft.special = v.special;
      draft.step = 2; save(); draw(); window.scrollTo(0, 0);
    });
    $('#voucher-form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const code = e.target.code.value.trim().toUpperCase(); if (!code) return;
      const prev = draft.voucher; draft.voucher = code;
      try { await withBtn(e.target.querySelector('button'), getQuote); save(); toast('Đã áp dụng mã ưu đãi', 'ok'); draw(); } catch { draft.voucher = prev; }
    });
    on(page, '[data-rm-voucher]', 'click', async () => { delete draft.voucher; save(); await getQuote(); draw(); });
    $('#pay-form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const v = formData(e.target);
      draft.payment_method = v.method; draft.agree = v.agree; save();
      if (!v.agree) return toast('Vui lòng đồng ý với điều khoản và chính sách', 'err');
      const btn = e.target.querySelector('.btn-accent');
      try {
        const r = await withBtn(btn, () => api('/bookings', { method: 'POST', body: { room_type_id: draft.room_type_id, rate_plan_id: draft.rate_plan_id, checkin: draft.checkin, checkout: draft.checkout, adults: draft.adults, children: draft.children, rooms: draft.rooms, voucher: draft.voucher, contact: draft.contact, guests: draft.guests, special_requests: draft.special, payment_method: v.method, agree: true } }));
        sessionStorage.removeItem('vivia_draft');
        go(r.prepaid ? `#/pay/${r.code}` : `#/booking/${r.code}?new=1`);
      } catch (err) { if (err.status === 409) { await getQuote().catch(() => {}); draw(); } }
    });
  };
  draw();
});

// Trang mô phỏng cổng thanh toán sandbox
route('/pay/:code', async ({ params }) => {
  const page = siteLayout(); setHTML(page, loading());
  const b = await api('/bookings/' + params.code);
  if (b.payment?.status === 'paid') return go(`#/booking/${b.code}`);
  const METHOD = { card_sandbox: 'Thẻ tín dụng / ghi nợ', ewallet_sandbox: 'Ví điện tử', bank_transfer_sandbox: 'Chuyển khoản ngân hàng' };
  setHTML(page, html`<div class="container" style="max-width:560px;padding:40px 20px"><div class="card card-pad">
    <div class="alert sandbox mb">${icon('alert')}<div><b>CỔNG THANH TOÁN SANDBOX</b><br>Đây là môi trường thử nghiệm. Không nhập thông tin thẻ thật – không có giao dịch tiền thật nào được thực hiện.</div></div>
    <h2>Thanh toán booking ${b.code}</h2><dl class="kv"><dt>Khách sạn</dt><dd>${b.hotel.name}</dd><dt>Phương thức</dt><dd>${METHOD[b.payment_method]}</dd><dt>Số tiền</dt><dd class="price">${money(b.total)}</dd><dt>Trạng thái</dt><dd>${payBadge(b.payment.status, b.payment.status_label)}</dd></dl>
    ${b.status === 'cancelled' ? html`<div class="alert err mt">Booking đã bị hủy (quá thời gian giữ phòng 30 phút). Vui lòng đặt lại.</div>` : html`
    ${b.payment.status === 'failed' ? html`<div class="alert err mt">${icon('alert')} Lần thanh toán trước thất bại. Bạn có thể thử lại trong thời gian giữ phòng (30 phút).</div>` : html`<p class="small muted mt">Phòng đang được giữ trong 30 phút để bạn hoàn tất thanh toán.</p>`}
    <div class="grid g2 mt"><button class="btn btn-primary btn-lg" data-pay="success">${icon('check')} Mô phỏng thành công</button><button class="btn btn-danger-outline btn-lg" data-pay="fail">${icon('x')} Mô phỏng thất bại</button></div>`}
    <p class="xs muted mt center">Khi tích hợp cổng thanh toán thật, bước này sẽ chuyển sang trang của nhà cung cấp thanh toán.</p></div></div>`);
  on(page, '[data-pay]', 'click', async (e, btn) => {
    const r = await withBtn(btn, () => api(`/bookings/${b.code}/pay`, { method: 'POST', body: { result: btn.dataset.pay } }));
    if (r.status === 'paid') { toast('Thanh toán sandbox thành công', 'ok'); go(`#/booking/${b.code}?new=1`); } else { toast('Thanh toán sandbox thất bại – bạn có thể thử lại', 'err'); go(`#/pay/${b.code}`); }
  });
});

// ============ XÁC NHẬN / CHI TIẾT BOOKING ============
route('/booking/:code', async ({ params, query }) => {
  const page = siteLayout(); setHTML(page, loading());
  if (!state.me?.user && !state.me?.guest_bookings) await refreshMe().catch(() => {});
  let b;
  try { b = await api('/bookings/' + params.code); } catch (e) {
    if (e.status === 404) return setHTML(page, html`<div class="container"><div class="card card-pad mt-lg">${empty('Không xem được booking này', 'Booking không tồn tại hoặc bạn chưa xác minh quyền truy cập. Hãy đăng nhập đúng tài khoản hoặc tra cứu bằng mã đặt phòng và email.', html`<div class="row" style="justify-content:center"><a class="btn btn-primary" href="#/lookup${qs({ code: params.code })}">Tra cứu booking</a><a class="btn btn-outline" href="#/login${qs({ next: location.hash })}">Đăng nhập</a></div>`)}</div></div>`);
    throw e;
  }
  const isNew = query.new === '1';
  setHTML(page, html`<div class="container" style="max-width:900px;padding-bottom:40px">
    ${isNew ? html`<div class="success-hero"><div class="tick">${icon('check', 'xl')}</div><h1>${b.status === 'confirmed' ? 'Đặt phòng thành công!' : 'Đã ghi nhận đặt phòng'}</h1>
      <p class="muted">${b.status === 'confirmed' ? 'Khách sạn đã xác nhận booking của bạn.' : 'Booking đang chờ khách sạn xác nhận. Bạn sẽ nhận thông báo khi có kết quả.'} Mã đặt phòng: <b>${b.code}</b></p></div>` : html`<h1 class="mt-lg">Booking ${b.code}</h1>`}
    ${!state.me?.user && isNew ? html`<div class="alert info mb">${icon('info')} <span>Bạn đã đặt không cần tài khoản. Lưu lại mã <b>${b.code}</b> – bạn có thể <a href="#/lookup">tra cứu booking</a> bằng mã và email bất kỳ lúc nào, hoặc <a href="#/register">tạo tài khoản</a> để quản lý dễ hơn.</span></div>` : ''}
    <div class="card"><div class="card-head"><div class="row">${bookingBadge(b.status, b.status_label)}${payBadge(b.payment?.status, b.payment?.status_label)}${b.payment?.is_sandbox ? html`<span class="badge warn">Sandbox</span>` : ''}${demoTag(b.is_demo)}</div><span class="small muted">Đặt lúc ${fmtDateTime(b.created_at)}</span></div>
      <div class="card-body"><div class="grid g2"><div class="row top nw">${imgTag(b.hotel.image, b.hotel.name, 'thumb')}<div><h3 class="mb0">${b.hotel.name}</h3><div class="small muted">${b.hotel.address}</div><div class="small mt">${icon('phone', 'sm')} ${b.hotel.phone} · ${icon('mail', 'sm')} ${b.hotel.email}</div></div></div>
        <dl class="kv"><dt>Mã đặt phòng</dt><dd><b>${b.code}</b></dd><dt>Loại phòng</dt><dd>${b.room.name} × ${b.rooms_qty}</dd><dt>Gói giá</dt><dd>${b.policy.plan_name}${b.policy.breakfast ? ' (có bữa sáng)' : ''}</dd>
          <dt>Nhận phòng</dt><dd>${fmtDate(b.checkin, { long: true })} · từ ${b.hotel.checkin_time}</dd><dt>Trả phòng</dt><dd>${fmtDate(b.checkout, { long: true })} · trước ${b.hotel.checkout_time}</dd>
          <dt>Số khách</dt><dd>${b.adults} người lớn${b.children ? `, ${b.children} trẻ em` : ''} · ${b.nights} đêm</dd><dt>Khách lưu trú</dt><dd>${b.guests.map((g) => g.full_name).join(', ')}</dd>
          ${b.room_numbers ? html`<dt>Số phòng</dt><dd>${b.room_numbers}</dd>` : ''}</dl></div>
        <hr class="sep"><div class="grid g2"><div><h4>Thanh toán</h4>
          <div class="summary-line"><span>Tạm tính</span><span>${money(b.subtotal)}</span></div>${b.discount ? html`<div class="summary-line" style="color:var(--ok)"><span>Ưu đãi ${b.voucher_code}</span><span>−${money(b.discount)}</span></div>` : ''}
          <div class="summary-line total"><span>Tổng tiền</span><span>${money(b.total)}</span></div><div class="small mt">Tình trạng thanh toán: ${payBadge(b.payment?.status, b.payment?.status_label)}</div>
          ${b.refunds.map((r) => html`<div class="small mt">Hoàn tiền ${money(r.amount)}: <b>${r.status === 'completed' ? 'Đã hoàn' : r.status === 'pending' ? 'Đang xử lý' : 'Từ chối'}</b></div>`)}
          ${b.status === 'cancelled' ? html`<div class="alert err small mt">Đã hủy lúc ${fmtDateTime(b.cancelled_at)}. ${b.cancel_reason || ''} Phí hủy: ${money(b.cancellation_fee)}</div>` : ''}</div>
          <div><h4>Chính sách hủy</h4><p class="small">${b.policy.cancellation_text}</p>${b.can_cancel ? html`<p class="small">Phí hủy nếu hủy bây giờ: <b>${money(b.cancel_fee_now)}</b></p>` : ''}</div></div></div>
      <div class="card-head" style="border-top:1px solid var(--line);border-bottom:0"><div class="row">
        ${b.mystay_eligible ? html`<a class="btn btn-accent" href="#/mystay/${b.code}">${icon('sparkle')} Truy cập My Stay</a>` : b.status === 'pending' ? html`<span class="small muted">My Stay sẽ mở khi booking được xác nhận.</span>` : ''}
        ${b.payment?.status === 'pending' || (b.payment?.status === 'failed' && b.status === 'pending') ? html`<a class="btn btn-primary" href="#/pay/${b.code}">Hoàn tất thanh toán</a>` : ''}
        ${b.can_review ? html`<a class="btn btn-outline" href="#/account/reviews">${icon('star')} Viết đánh giá</a>` : ''}
        <a class="btn btn-ghost" href="#/hotel/${b.hotel.slug}">Xem khách sạn</a></div>
        ${b.can_cancel ? html`<button class="btn btn-danger-outline" data-cancel>Hủy booking</button>` : ''}</div></div></div>`);
  on(page, '[data-cancel]', 'click', async () => {
    const r = await confirmDialog({ title: 'Hủy booking ' + b.code, message: raw(`Phí hủy theo chính sách: <b>${money(b.cancel_fee_now)}</b>.${b.payment?.status === 'paid' ? ` Khoản hoàn dự kiến: <b>${money(Math.max(0, b.total - b.cancel_fee_now))}</b>.` : ''} Thao tác này không thể hoàn tác.`), ok: 'Xác nhận hủy', danger: true, input: { label: 'Lý do hủy (không bắt buộc)' } });
    if (!r) return;
    await withBtn(null, () => api(`/bookings/${b.code}/cancel`, { method: 'POST', body: { confirm: true, reason: r.value } }), { success: 'Đã hủy booking' });
    go(`#/booking/${b.code}`);
  });
});

// ============ TRA CỨU BOOKING ============
route('/lookup', async ({ query }) => {
  const page = siteLayout();
  setHTML(page, html`<div class="container auth-wrap"><div class="card card-pad"><h1 style="font-size:24px">Tra cứu booking</h1><p class="muted small">Không cần tài khoản. Nhập mã đặt phòng và email đã dùng khi đặt, sau đó xác minh bằng mã 6 số.</p>
    <form id="lk1" novalidate class="stack"><label class="field"><span>Mã đặt phòng</span><input name="code" value="${query.code || ''}" placeholder="VD: VVABC12345" style="text-transform:uppercase"></label>
      <label class="field"><span>Email đặt phòng</span><input name="email" type="email"></label><button class="btn btn-primary btn-block">Gửi mã xác minh</button></form>
    <form id="lk2" novalidate class="stack" hidden><div id="otp-note"></div><label class="field"><span>Mã xác minh 6 số</span><input name="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label><button class="btn btn-primary btn-block">Xác minh & xem booking</button></form>
    <p class="small muted mt">Demo: thử mã <b>VVDEMO001</b> với email <b>khach@vivia.demo</b>.</p></div></div>`);
  let cur;
  $('#lk1').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; if (!validate(f, { code: R.required('mã đặt phòng'), email: R.email })) return;
    cur = { code: f.code.value.trim().toUpperCase(), email: f.email.value.trim() };
    const r = await withBtn(f.querySelector('button'), () => api('/lookup/request', { method: 'POST', body: cur }));
    f.hidden = true; $('#lk2').hidden = false;
    setHTML($('#otp-note'), html`<div class="alert info small">${r.message}</div>${r.demo_otp ? html`<div class="alert sandbox small mt">${icon('info', 'sm')}<div>${r.demo_note}<br>Mã xác minh: <b style="font-size:18px;letter-spacing:.2em">${r.demo_otp}</b></div></div>` : ''}`);
    $('#lk2').otp.focus();
  });
  $('#lk2').addEventListener('submit', async (e) => {
    e.preventDefault(); const r = await withBtn(e.target.querySelector('button'), () => api('/lookup/verify', { method: 'POST', body: { ...cur, otp: e.target.otp.value } }));
    await refreshMe(); toast('Xác minh thành công', 'ok'); go(`#/booking/${r.code}`);
  });
});

// ============ ĐĂNG NHẬP / ĐĂNG KÝ ============
const DEMO_ACCOUNTS = [['Khách hàng', 'khach@vivia.demo'], ['Khách hàng 2', 'khach2@vivia.demo'], ['KS – Quản lý', 'quanly.lotus@vivia.demo'], ['KS – Lễ tân', 'letan.lotus@vivia.demo'], ['KS – Buồng phòng', 'buongphong.lotus@vivia.demo'], ['KS – Nhà hàng', 'nhahang.lotus@vivia.demo'], ['KS – Kế toán', 'ketoan.lotus@vivia.demo'], ['Admin cấp cao', 'admin@vivia.demo'], ['Admin vận hành', 'vanhanh@vivia.demo'], ['Admin tài chính', 'taichinh@vivia.demo'], ['Admin marketing', 'marketing@vivia.demo']];
export function landingFor(me) { return me.user.role === 'admin' ? '#/admin' : me.user.role === 'hotel_staff' ? '#/hd' : '#/account'; }
route('/login', async ({ query }) => {
  const page = siteLayout();
  setHTML(page, html`<div class="container auth-wrap"><div class="card card-pad"><h1 style="font-size:26px">Đăng nhập</h1><p class="muted small">Một tài khoản cho khách hàng, nhân viên khách sạn và quản trị VIVIA – quyền truy cập theo vai trò.</p>
    <form id="login" class="stack" novalidate><label class="field"><span>Email</span><input name="email" type="email" autocomplete="username"></label>
      <label class="field"><span>Mật khẩu</span><input name="password" type="password" autocomplete="current-password"></label><button class="btn btn-primary btn-block btn-lg">Đăng nhập</button></form>
    <p class="small center mt">Chưa có tài khoản? <a href="#/register${qs({ next: query.next })}">Đăng ký</a> · <a href="#/lookup">Tra cứu booking không cần tài khoản</a></p></div>
    ${state.meta?.demo_mode ? html`<div class="card card-pad mt"><h4>Tài khoản demo (mật khẩu: <code>Demo@123</code>)</h4><div class="row" style="gap:6px">${DEMO_ACCOUNTS.map(([t, e]) => html`<button class="chip" data-demo="${e}">${t}</button>`)}</div></div>` : ''}</div>`);
  on(page, '[data-demo]', 'click', (e, b) => { const f = $('#login'); f.email.value = b.dataset.demo; f.password.value = 'Demo@123'; f.requestSubmit(); });
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; if (!validate(f, { email: R.email, password: R.required('mật khẩu') })) return;
    const me = await withBtn(f.querySelector('button'), () => api('/auth/login', { method: 'POST', body: { email: f.email.value.trim(), password: f.password.value } }));
    state.me = me; toast(`Xin chào, ${me.user.full_name}!`, 'ok');
    const next = query.next && query.next.startsWith('#/') && !query.next.startsWith('#/login') ? query.next : null;
    const ok = (n) => !n || (n.startsWith('#/hd') ? me.user.role === 'hotel_staff' : n.startsWith('#/admin') ? me.user.role === 'admin' : true);
    go(next && ok(next) ? next : landingFor(me));
  });
});
route('/register', async ({ query }) => {
  const page = siteLayout();
  setHTML(page, html`<div class="container auth-wrap"><div class="card card-pad"><h1 style="font-size:26px">Tạo tài khoản VIVIA</h1><p class="muted small">Quản lý booking, dùng My Stay, lưu khách sạn yêu thích và nhận ưu đãi khách hàng mới.</p>
    <form id="reg" class="stack" novalidate><label class="field"><span>Họ và tên <b class="req">*</b></span><input name="full_name" autocomplete="name"></label>
      <label class="field"><span>Email <b class="req">*</b></span><input name="email" type="email" autocomplete="email"></label><label class="field"><span>Số điện thoại</span><input name="phone" type="tel" autocomplete="tel"></label>
      <label class="field"><span>Mật khẩu <b class="req">*</b></span><input name="password" type="password" autocomplete="new-password"><div class="hint">Tối thiểu 8 ký tự, gồm chữ và số</div></label>
      <label class="check"><input type="checkbox" name="agree"><span>Tôi đồng ý với <a href="#/page/terms" target="_blank">Điều khoản</a> và <a href="#/page/privacy" target="_blank">Chính sách bảo mật</a></span></label>
      <label class="check"><input type="checkbox" name="marketing"><span>Nhận thông tin ưu đãi qua email</span></label>
      <button class="btn btn-primary btn-block btn-lg">Đăng ký</button></form><p class="small center mt">Đã có tài khoản? <a href="#/login${qs({ next: query.next })}">Đăng nhập</a></p></div></div>`);
  $('#reg').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    if (!validate(f, { full_name: R.required('họ tên'), email: R.email, phone: (v) => (v ? R.phone(v) : ''), password: R.password })) return;
    if (!f.agree.checked) return toast('Vui lòng đồng ý với điều khoản', 'err');
    const v = formData(f);
    state.me = await withBtn(f.querySelector('button'), () => api('/auth/register', { method: 'POST', body: v }));
    toast('Tạo tài khoản thành công. Chào mừng bạn đến với VIVIA!', 'ok');
    go(query.next && query.next.startsWith('#/') ? query.next : '#/account');
  });
});

// ============ HỖ TRỢ ============
route('/support', async () => {
  const page = siteLayout('support'); setHTML(page, loading());
  const faq = state.meta?.cms?.faq || [];
  const groups = [...new Set(faq.map((f) => f.group))];
  const me = state.me?.user;
  const tickets = me?.role === 'customer' ? await api('/me/tickets').catch(() => []) : null;
  const GUIDES = [['Hướng dẫn đặt phòng', 'Tìm kiếm → chọn khách sạn → chọn loại phòng & gói giá → điền thông tin → kiểm tra & nhập mã ưu đãi → chọn thanh toán → nhận mã đặt phòng.', 'calendar'],
    ['Hướng dẫn thanh toán', 'Phương thức phụ thuộc gói giá khách sạn cấu hình. Thanh toán trực tuyến hiện chạy ở chế độ sandbox, không trừ tiền thật.', 'dollar'],
    ['Hướng dẫn hủy phòng', 'Mở chi tiết booking → xem phí hủy dự kiến → Hủy booking. Phí hủy tính theo chính sách đã lưu khi đặt.', 'x'],
    ['Hướng dẫn sử dụng My Stay', 'Mở My Stay từ menu hoặc trang xác nhận. My Stay khả dụng cho booking đã xác nhận / đang lưu trú.', 'sparkle'],
    ['Gửi yêu cầu dịch vụ', 'Chọn nhóm dịch vụ → chọn dịch vụ → chọn thời gian, số lượng, ghi chú → kiểm tra → gửi. Theo dõi tại “Yêu cầu của tôi”.', 'send'],
    ['Chính sách hoàn tiền', 'Khoản hoàn được tạo tự động khi hủy booking đã thanh toán trước, sau khi trừ phí hủy theo chính sách của khách sạn.', 'refresh']];
  const contact = { hotline: '1900 0000 (số demo)', email: 'hotro@vivia.demo', hours: '08:00 – 22:00 hằng ngày' };
  setHTML(page, html`<div class="container section"><div class="eyebrow">Trung tâm hỗ trợ</div><h1>Chúng tôi có thể giúp gì cho bạn?</h1>
    <div class="grid g3 mt">${GUIDES.map(([t, d, i]) => html`<div class="card card-pad"><div class="row nw"><span class="ni need-card" style="padding:0;border:0"><span class="ni">${icon(i)}</span></span><h3 class="mb0">${t}</h3></div><p class="small muted mt mb0">${d}</p></div>`)}</div>
    <div class="detail-grid mt-lg"><div class="card card-pad"><h2>Câu hỏi thường gặp</h2>${groups.map((g) => html`<h4 class="mt">${g}</h4>${faq.filter((f) => f.group === g).map((f) => html`<details class="review-item"><summary class="bold">${f.q}</summary><p class="small mt mb0">${f.a}</p></details>`)}`)}</div>
      <aside class="stack"><div class="card card-pad"><h3>Kênh liên hệ</h3><div class="small stack"><div>${icon('phone', 'sm')} Hotline: ${contact.hotline}</div><div>${icon('mail', 'sm')} ${contact.email}</div><div>${icon('clock', 'sm')} ${contact.hours}</div><div class="muted">${icon('message', 'sm')} Chat trực tuyến: sẽ có khi tích hợp (giai đoạn 2)</div></div></div>
        <form class="card card-pad" id="ticket" novalidate><h3>Gửi yêu cầu hỗ trợ</h3><div class="stack">
          ${!me ? html`<label class="field"><span>Họ tên</span><input name="name"></label><label class="field"><span>Email</span><input name="email" type="email"></label>` : ''}
          <label class="field"><span>Chủ đề</span><select name="category"><option value="booking">Đặt phòng</option><option value="payment">Thanh toán</option><option value="cancellation">Hủy & hoàn tiền</option><option value="mystay">My Stay</option><option value="service_complaint">Khiếu nại dịch vụ tại khách sạn</option><option value="account">Tài khoản</option><option value="other">Khác</option></select></label>
          <label class="field"><span>Mã booking (nếu có)</span><input name="booking_code" style="text-transform:uppercase"></label>
          <label class="field"><span>Tiêu đề</span><input name="subject" maxlength="150"></label><label class="field"><span>Nội dung</span><textarea name="message" maxlength="3000"></textarea></label>
          <button class="btn btn-primary btn-block">Gửi yêu cầu</button></div></form>
        ${tickets ? html`<div class="card card-pad"><h3>Yêu cầu hỗ trợ của tôi</h3>${tickets.length ? tickets.map((t) => html`<div class="review-item"><div class="row between"><b class="small">${t.subject}</b><span class="badge ${t.status === 'resolved' || t.status === 'closed' ? 'ok' : 'warn'}">${{ open: 'Đang mở', in_progress: 'Đang xử lý', resolved: 'Đã giải quyết', closed: 'Đã đóng' }[t.status]}</span></div><div class="xs muted">${t.code} · ${fmtDateTime(t.created_at)}</div><button class="btn btn-ghost btn-sm" data-ticket="${t.code}">Xem trao đổi</button></div>`) : html`<p class="small muted">Chưa có yêu cầu nào.</p>`}</div>` : ''}
      </aside></div></div>`);
  $('#ticket').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const rules = { subject: (v) => (v.length < 5 ? 'Tiêu đề tối thiểu 5 ký tự' : ''), message: (v) => (v.length < 10 ? 'Nội dung tối thiểu 10 ký tự' : '') };
    if (!me) Object.assign(rules, { name: R.required('họ tên'), email: R.email });
    if (!validate(f, rules)) return;
    const r = await withBtn(f.querySelector('button'), () => api('/support/tickets', { method: 'POST', body: formData(f) }));
    toast(`Đã gửi yêu cầu ${r.code}. VIVIA sẽ phản hồi qua email${me ? ' và thông báo' : ''}.`, 'ok', 6000); f.reset(); if (me) go('#/support');
  });
  on(page, '[data-ticket]', 'click', async (e, b) => {
    const t = await api('/support/tickets/' + b.dataset.ticket);
    const m = modal({ title: `${t.code} – ${t.subject}`, body: html`${t.messages.map((x) => html`<div class="review-item"><b class="small">${x.author_name}</b> <span class="xs muted">${fmtDateTime(x.created_at)}</span><p class="small prose mb0">${x.message}</p></div>`)}
      ${t.status !== 'closed' ? html`<form id="tk-reply" class="mt"><textarea name="message" placeholder="Phản hồi thêm…"></textarea><button class="btn btn-primary btn-sm mt">Gửi</button></form>` : ''}` });
    m.querySelector('#tk-reply')?.addEventListener('submit', async (ev) => { ev.preventDefault(); await withBtn(ev.target.querySelector('button'), () => api(`/support/tickets/${t.code}/messages`, { method: 'POST', body: { message: ev.target.message.value } }), { success: 'Đã gửi phản hồi' }); closeModal(); });
  });
});

// ============ TRANG NỘI DUNG & ĐỐI TÁC ============
route('/page/:key', async ({ params }) => {
  const page = siteLayout();
  if (params.key === 'demo') {
    return setHTML(page, html`<div class="container section" style="max-width:820px"><h1>Tài khoản demo</h1><p>Mật khẩu chung: <code>Demo@123</code>. Dữ liệu demo tự tạo khi khởi động lần đầu (chạy <code>npm run reset</code> để tạo lại).</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Vai trò</th><th>Email</th><th>Dùng để thử</th></tr></thead><tbody>${[
        ['Khách hàng', 'khach@vivia.demo', 'Đang lưu trú tại Lotus Heritage (VVDEMO001) – My Stay, yêu cầu dịch vụ'], ['Khách hàng 2', 'khach2@vivia.demo', 'Kiểm tra quyền riêng tư dữ liệu giữa hai khách'],
        ['Quản lý KS Lotus', 'quanly.lotus@vivia.demo', 'Toàn quyền Hotel Dashboard'], ['Lễ tân Lotus', 'letan.lotus@vivia.demo', 'Đặt phòng, nhận/trả phòng, mọi yêu cầu'], ['Buồng phòng Lotus', 'buongphong.lotus@vivia.demo', 'Chỉ yêu cầu dọn phòng & giặt là'],
        ['Nhà hàng Lotus', 'nhahang.lotus@vivia.demo', 'Chỉ yêu cầu ăn uống'], ['Spa Lotus', 'spa.lotus@vivia.demo', 'Chỉ yêu cầu spa'], ['Đưa đón Lotus', 'duadon.lotus@vivia.demo', 'Chỉ yêu cầu đưa đón'], ['Kế toán Lotus', 'ketoan.lotus@vivia.demo', 'Tài chính & đối soát'],
        ['Quản lý Saigon Riverside', 'quanly.saigon@vivia.demo', 'Khách sạn khác – không thấy dữ liệu Lotus'], ['Admin cấp cao', 'admin@vivia.demo', 'Toàn bộ Admin Dashboard'], ['Admin vận hành', 'vanhanh@vivia.demo', 'Đối tác, booking, dịch vụ, hỗ trợ'],
        ['Admin tài chính', 'taichinh@vivia.demo', 'Giao dịch, hoàn tiền, đối soát'], ['Admin marketing', 'marketing@vivia.demo', 'Khuyến mãi, voucher, quảng cáo, CMS']].map(([a, b, c]) => html`<tr><td>${a}</td><td><code>${b}</code></td><td class="small">${c}</td></tr>`)}</tbody></table></div>
      <p class="mt small muted">Tra cứu không tài khoản: mã <b>VVDEMO001</b> + email <b>khach@vivia.demo</b>. Mã ưu đãi: VIVIANEW (khách mới), CUOITUAN15, MUADONG26, LOTUS200K.</p></div>`);
  }
  setHTML(page, loading());
  const p = await api('/pages/' + params.key);
  setHTML(page, html`<div class="container section" style="max-width:820px"><h1>${p.title}</h1><div class="card card-pad prose">${p.body}</div>${params.key === 'partner' ? '' : ''}</div>`);
});
route('/partner', async () => {
  const page = siteLayout();
  setHTML(page, html`<div class="container section"><div class="detail-grid"><div><div class="eyebrow">Dành cho khách sạn</div><h1>Trở thành đối tác của VIVIA</h1>
    <p>Tiếp cận khách du lịch, quản lý phòng – giá – booking và xử lý yêu cầu dịch vụ của khách qua Hotel Dashboard.</p>
    <div class="grid g2 mt">${[['Tự quản lý giá & phòng', 'Cập nhật giá theo ngày, theo mùa, đóng/mở bán.'], ['Xử lý yêu cầu qua My Stay', 'Yêu cầu chuyển thẳng đến đúng bộ phận.'], ['Minh bạch tài chính', 'Hoa hồng cơ sở 18% (đàm phán 18–20%), chỉ tính trên booking hoàn tất hợp lệ.'], ['Quảng bá linh hoạt', 'Gói quảng bá thử nghiệm 3.000.000 ₫ / 30 ngày.']].map(([t, d]) => html`<div class="card card-pad"><b>${t}</b><p class="small muted mb0">${d}</p></div>`)}</div></div>
    <form class="card card-pad" id="partner" novalidate><h3>Đăng ký hợp tác</h3><div class="stack">
      <label class="field"><span>Tên cơ sở lưu trú *</span><input name="hotel_name"></label><label class="field"><span>Loại hình</span><select name="type">${Object.entries(state.meta.types).map(([k, t]) => html`<option value="${t}">${t}</option>`)}</select></label>
      <label class="field"><span>Thành phố *</span><input name="city"></label><label class="field"><span>Số phòng *</span><input name="rooms" type="number" min="1"></label>
      <label class="field"><span>Người liên hệ *</span><input name="name"></label><label class="field"><span>Email *</span><input name="email" type="email"></label><label class="field"><span>Điện thoại *</span><input name="phone" type="tel"></label>
      <label class="field"><span>Ghi chú</span><textarea name="note"></textarea></label><button class="btn btn-primary btn-block">Gửi đăng ký</button></div></form></div></div>`);
  $('#partner').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    if (!validate(f, { hotel_name: R.required('tên cơ sở'), city: R.required('thành phố'), rooms: R.required('số phòng'), name: R.required('người liên hệ'), email: R.email, phone: R.phone })) return;
    const r = await withBtn(f.querySelector('button'), () => api('/partners/apply', { method: 'POST', body: formData(f) }));
    setHTML(f, html`<div class="success-hero"><div class="tick">${icon('check', 'xl')}</div><h3>Đã nhận đăng ký</h3><p class="small muted">Mã hồ sơ ${r.code}. Bộ phận đối tác VIVIA sẽ liên hệ xác minh thông tin.</p></div>`);
  });
});
