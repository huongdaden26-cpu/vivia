// Dữ liệu DEMO – mọi bản ghi đánh dấu is_demo = 1. Không phải số liệu kinh doanh thực tế.
import { all, get, run, tx } from './db.js';
import { todayVN, addDays, dateRange, isWeekend, hashPassword, randCode, HOTEL_PERMS, ADMIN_PERMS, DEPT_LABEL, ADMIN_ROLE_LABEL } from './lib.js';
import { round1000, generateReconciliations } from './domain.js';

const U = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
const IMG = {
  ext: ['photo-1566073771259-6a8506099945', 'photo-1542314831-068cd1dbfeeb', 'photo-1520250497591-112f2f40a3f4', 'photo-1551882547-ff40c63fe5fa', 'photo-1571896349842-33c89424de2d', 'photo-1584132967334-10e028bd69f7', 'photo-1540541338287-41700207dee6', 'photo-1445019980597-93fa8acb246c', 'photo-1564501049412-61c2a3083791'],
  room: ['photo-1582719478250-c89cae4dc85b', 'photo-1590490360182-c33d57733427', 'photo-1611892440504-42a792e24d32', 'photo-1618773928121-c32242e63f39', 'photo-1631049307264-da0ec9d70304', 'photo-1578683010236-d716f9a3f461', 'photo-1615460549969-36fa19521a4f'],
  food: ['photo-1414235077428-338989a2e8c0', 'photo-1555396273-367ea4eb4db5', 'photo-1517248135467-4c7edcad34c4'],
  spa: ['photo-1544161515-4ab6ce6db874', 'photo-1540555700478-4be289fbecef'],
};
const PASSWORD = 'Demo@123';

// PRNG cố định để dữ liệu demo ổn định
let seedN = 20261205;
const rnd = () => { seedN |= 0; seedN = (seedN + 0x6d2b79f5) | 0; let t = Math.imul(seedN ^ (seedN >>> 15), 1 | seedN); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const J = JSON.stringify;

const DESTS = [
  { slug: 'ha-noi', name: 'Hà Nội', region: 'Miền Bắc', lat: 21.0285, lng: 105.8542, img: 'photo-1555921015-5532091f6026', short: 'Thủ đô ngàn năm văn hiến, phố cổ và ẩm thực đường phố', desc: 'Hà Nội quyến rũ với phố cổ 36 phố phường, hồ Hoàn Kiếm, những con đường rợp bóng cây và nền ẩm thực phong phú. Phù hợp cho chuyến đi văn hóa, công tác hoặc nghỉ ngơi cuối tuần.', areas: ['Hoàn Kiếm – Phố cổ', 'Tây Hồ', 'Ba Đình', 'Cầu Giấy'], acts: ['Dạo quanh hồ Hoàn Kiếm', 'Khám phá phố cổ', 'Văn Miếu – Quốc Tử Giám', 'Thưởng thức phở, bún chả', 'Xem múa rối nước'] },
  { slug: 'ho-chi-minh', name: 'TP. Hồ Chí Minh', region: 'Miền Nam', lat: 10.7769, lng: 106.7009, img: 'photo-1583417319070-4a69db38a482', short: 'Thành phố năng động, sôi động ngày đêm', desc: 'TP. Hồ Chí Minh là trung tâm kinh tế sôi động với nhịp sống nhanh, ẩm thực đa dạng, khu mua sắm và các công trình kiến trúc lịch sử.', areas: ['Quận 1', 'Quận 3', 'Thủ Đức – Thảo Điền', 'Quận 7'], acts: ['Nhà thờ Đức Bà & Bưu điện Thành phố', 'Chợ Bến Thành', 'Phố đi bộ Nguyễn Huệ', 'Du thuyền sông Sài Gòn'] },
  { slug: 'da-nang', name: 'Đà Nẵng', region: 'Miền Trung', lat: 16.0544, lng: 108.2022, img: 'photo-1559592413-7cec4d0cae2b', short: 'Biển xanh, núi rừng và những cây cầu biểu tượng', desc: 'Đà Nẵng nổi tiếng với bãi biển Mỹ Khê, bán đảo Sơn Trà, Bà Nà Hills và là điểm xuất phát lý tưởng đến Hội An, Huế.', areas: ['Mỹ Khê – Sơn Trà', 'Hải Châu – Trung tâm', 'Ngũ Hành Sơn'], acts: ['Tắm biển Mỹ Khê', 'Bán đảo Sơn Trà', 'Ngắm cầu Rồng phun lửa', 'Tham quan Ngũ Hành Sơn'] },
  { slug: 'phu-quoc', name: 'Phú Quốc', region: 'Miền Nam', lat: 10.2899, lng: 103.984, img: 'photo-1573270689103-d7a4e42b609a', short: 'Đảo ngọc với hoàng hôn và bãi cát trắng', desc: 'Phú Quốc có những bãi biển hoang sơ, rạn san hô, chợ đêm hải sản và nhiều khu nghỉ dưỡng cao cấp.', areas: ['Dương Đông', 'Ông Lang', 'Bãi Trường', 'An Thới – Nam đảo'], acts: ['Ngắm hoàng hôn Dinh Cậu', 'Lặn ngắm san hô', 'Chợ đêm Phú Quốc', 'Cáp treo Hòn Thơm'] },
  { slug: 'nha-trang', name: 'Nha Trang', region: 'Miền Trung', lat: 12.2388, lng: 109.1967, img: 'photo-1559628233-100c798642d4', short: 'Vịnh biển đẹp, đảo và tắm bùn khoáng', desc: 'Nha Trang có vịnh biển nổi tiếng, nhiều đảo đẹp và dịch vụ nghỉ dưỡng đa dạng quanh năm.', areas: ['Trần Phú – Trung tâm', 'Bãi Dài'], acts: ['Tour 4 đảo', 'Tắm bùn khoáng', 'Tháp Bà Ponagar'] },
  { slug: 'da-lat', name: 'Đà Lạt', region: 'Tây Nguyên', lat: 11.9404, lng: 108.4583, img: 'photo-1553913861-c0fddf2619ee', short: 'Thành phố ngàn hoa, khí hậu mát mẻ', desc: 'Đà Lạt mát mẻ quanh năm với rừng thông, đồi chè, hồ Xuân Hương và không khí lãng mạn.', areas: ['Trung tâm – Hồ Xuân Hương', 'Đồi thông ven đô'], acts: ['Dạo hồ Xuân Hương', 'Săn mây', 'Chợ đêm Đà Lạt', 'Vườn hoa thành phố'] },
];

const HOTELS = [
  { slug: 'lotus-heritage-ha-noi', name: 'Lotus Heritage Hotel Hà Nội', city: 'ha-noi', district: 'Hoàn Kiếm', address: '18 Phố Tràng Tiền, Hoàn Kiếm, Hà Nội', lat: 21.0245, lng: 105.856, stars: 5, type: 'hotel', dist: 0.4, tags: ['luxury', 'center', 'spa', 'pool', 'business'], hl: ['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'airport_shuttle', 'front_desk_24h', 'laundry', 'business_center'], featured: 1, price: 2600000, svc: 10, comm: 18 },
  { slug: 'old-quarter-boutique-inn', name: 'Old Quarter Boutique Inn', city: 'ha-noi', district: 'Hoàn Kiếm', address: '45 Hàng Bạc, Hoàn Kiếm, Hà Nội', lat: 21.0341, lng: 105.8523, stars: 3, type: 'hotel', dist: 0.6, tags: ['center'], hl: ['wifi', 'front_desk_24h', 'laundry', 'elevator', 'rooftop'], price: 850000, comm: 18 },
  { slug: 'west-lake-family-residence', name: 'West Lake Family Residence', city: 'ha-noi', district: 'Tây Hồ', address: '120 Đường Quảng An, Tây Hồ, Hà Nội', lat: 21.0655, lng: 105.8262, stars: 4, type: 'apartment', dist: 5.5, tags: ['family', 'pool'], hl: ['wifi', 'pool', 'kitchen', 'parking', 'kids_club', 'laundry', 'pet_friendly'], price: 1500000, instant: 0, comm: 19 },
  { slug: 'saigon-riverside-suites', name: 'Saigon Riverside Suites', city: 'ho-chi-minh', district: 'Quận 1', address: '8 Tôn Đức Thắng, Quận 1, TP. Hồ Chí Minh', lat: 10.7745, lng: 106.7065, stars: 5, type: 'hotel', dist: 0.8, tags: ['luxury', 'center', 'business', 'pool', 'spa'], hl: ['wifi', 'pool', 'spa', 'gym', 'restaurant', 'bar', 'business_center', 'airport_shuttle', 'front_desk_24h', 'rooftop'], featured: 1, price: 3200000, svc: 8, comm: 20 },
  { slug: 'ben-thanh-central-hotel', name: 'Bến Thành Central Hotel', city: 'ho-chi-minh', district: 'Quận 1', address: '62 Lê Lợi, Quận 1, TP. Hồ Chí Minh', lat: 10.7727, lng: 106.6984, stars: 4, type: 'hotel', dist: 0.3, tags: ['center', 'business'], hl: ['wifi', 'restaurant', 'gym', 'front_desk_24h', 'laundry', 'elevator', 'business_center'], price: 1450000, comm: 18 },
  { slug: 'thao-dien-garden-homestay', name: 'Thảo Điền Garden Homestay', city: 'ho-chi-minh', district: 'Thủ Đức', address: '25 Đường số 10, Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh', lat: 10.8031, lng: 106.7353, stars: 3, type: 'homestay', dist: 6.2, tags: ['family'], hl: ['wifi', 'kitchen', 'parking', 'pet_friendly', 'laundry'], price: 900000, comm: 18 },
  { slug: 'son-tra-ocean-resort', name: 'Sơn Trà Ocean Resort', city: 'da-nang', district: 'Sơn Trà', address: 'Đường Hoàng Sa, Sơn Trà, Đà Nẵng', lat: 16.1006, lng: 108.2665, stars: 5, type: 'resort', dist: 8, tags: ['luxury', 'resort', 'pool', 'spa', 'family'], hl: ['wifi', 'pool', 'spa', 'beach', 'restaurant', 'bar', 'kids_club', 'gym', 'airport_shuttle', 'parking'], featured: 1, price: 4200000, svc: 12, comm: 19 },
  { slug: 'my-khe-beach-hotel', name: 'Mỹ Khê Beach Hotel', city: 'da-nang', district: 'Sơn Trà', address: '210 Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', lat: 16.0628, lng: 108.2468, stars: 4, type: 'hotel', dist: 2.5, tags: ['pool', 'family'], hl: ['wifi', 'pool', 'restaurant', 'rooftop', 'front_desk_24h', 'parking', 'elevator'], featured: 1, price: 1650000, comm: 18 },
  { slug: 'han-river-business-hotel', name: 'Hàn River Business Hotel', city: 'da-nang', district: 'Hải Châu', address: '36 Bạch Đằng, Hải Châu, Đà Nẵng', lat: 16.0718, lng: 108.2245, stars: 3, type: 'hotel', dist: 0.5, tags: ['business', 'center'], hl: ['wifi', 'business_center', 'front_desk_24h', 'elevator', 'restaurant'], price: 950000, comm: 18 },
  { slug: 'sunset-cove-resort-phu-quoc', name: 'Sunset Cove Resort Phú Quốc', city: 'phu-quoc', district: 'Ông Lang', address: 'Bãi Ông Lang, Cửa Dương, Phú Quốc, Kiên Giang', lat: 10.2523, lng: 103.9378, stars: 5, type: 'resort', dist: 7, tags: ['luxury', 'resort', 'pool', 'spa'], hl: ['wifi', 'pool', 'spa', 'beach', 'restaurant', 'bar', 'airport_shuttle', 'gym'], featured: 1, price: 4800000, svc: 10, comm: 20 },
  { slug: 'ong-lang-bungalow', name: 'Ông Lang Garden Bungalow', city: 'phu-quoc', district: 'Ông Lang', address: 'Tổ 3, Ông Lang, Cửa Dương, Phú Quốc', lat: 10.2601, lng: 103.9412, stars: 3, type: 'villa', dist: 7.5, tags: ['resort', 'family', 'pool'], hl: ['wifi', 'pool', 'parking', 'restaurant', 'pet_friendly'], price: 1200000, comm: 18 },
  { slug: 'duong-dong-seaview-hotel', name: 'Dương Đông Seaview Hotel', city: 'phu-quoc', district: 'Dương Đông', address: '88 Trần Hưng Đạo, Dương Đông, Phú Quốc', lat: 10.2135, lng: 103.9608, stars: 4, type: 'hotel', dist: 0.7, tags: ['center', 'pool'], hl: ['wifi', 'pool', 'restaurant', 'rooftop', 'front_desk_24h', 'airport_shuttle'], price: 1350000, comm: 18 },
  { slug: 'nha-trang-bay-hotel', name: 'Nha Trang Bay Hotel', city: 'nha-trang', district: 'Lộc Thọ', address: '72 Trần Phú, Lộc Thọ, Nha Trang, Khánh Hòa', lat: 12.2412, lng: 109.1965, stars: 4, type: 'hotel', dist: 0.9, tags: ['pool', 'center', 'family'], hl: ['wifi', 'pool', 'restaurant', 'gym', 'front_desk_24h', 'rooftop'], price: 1400000, comm: 18 },
  { slug: 'da-lat-pine-hill-villa', name: 'Đà Lạt Pine Hill Villa', city: 'da-lat', district: 'Phường 3', address: '15 Đường Triệu Việt Vương, Phường 4, Đà Lạt, Lâm Đồng', lat: 11.9238, lng: 108.4482, stars: 4, type: 'villa', dist: 3, tags: ['family', 'resort'], hl: ['wifi', 'parking', 'kitchen', 'restaurant', 'pet_friendly'], price: 1800000, comm: 18 },
  { slug: 'hoi-an-lantern-homestay', name: 'Riverside Lantern Homestay', city: 'da-nang', district: 'Ngũ Hành Sơn', address: '12 Lê Văn Hiến, Ngũ Hành Sơn, Đà Nẵng', lat: 16.0, lng: 108.26, stars: 3, type: 'homestay', dist: 6, tags: ['family'], hl: ['wifi', 'parking'], price: 700000, comm: 18, status: 'pending' },
];

const ROOM_TPL = {
  luxury: [['Phòng Deluxe', 34, '1 giường King', 'Hướng thành phố', 2, 1, 14, 1], ['Phòng Premier hướng cảnh', 42, '1 giường King hoặc 2 giường đơn', 'Hướng cảnh đẹp', 3, 1, 8, 1.35], ['Suite Executive', 70, '1 giường King', 'Toàn cảnh', 2, 2, 1, 2.4]],
  mid: [['Phòng Superior', 26, '1 giường Queen', 'Hướng phố', 2, 1, 12, 1], ['Phòng Deluxe Twin', 30, '2 giường đơn', 'Hướng phố', 2, 1, 8, 1.2], ['Phòng Gia đình', 45, '1 giường King + 1 giường đơn', 'Hướng hồ bơi', 3, 2, 4, 1.7]],
  home: [['Phòng Standard', 22, '1 giường Queen', 'Hướng vườn', 2, 0, 5, 1], ['Phòng Family', 38, '2 giường Queen', 'Hướng vườn', 4, 2, 3, 1.6], ['Căn Bungalow riêng', 50, '1 giường King', 'Hướng vườn', 2, 2, 2, 2]],
};
const ROOM_AMEN = ['Điều hòa', 'TV màn hình phẳng', 'Minibar', 'Két an toàn', 'Máy sấy tóc', 'Ấm đun nước', 'Bàn làm việc', 'Áo choàng tắm', 'Bồn tắm', 'Ban công'];

const SERVICES = [
  ['fnb', 'Gọi món tại phòng – Phở bò đặc biệt', 'Phở bò tái chín nấu theo công thức truyền thống, phục vụ tại phòng.', IMG.food[1], 120000, 'tô', '06:00 – 22:00', null, 1, 'received'],
  ['fnb', 'Bữa sáng phục vụ tại phòng', 'Set ăn sáng kiểu Á hoặc Âu, gồm đồ uống nóng và nước ép.', IMG.food[0], 220000, 'suất', '06:30 – 10:30', 'Đặt trước tối thiểu 30 phút', 1, 'received'],
  ['fnb', 'Đặt bàn nhà hàng / thực đơn theo yêu cầu', 'Nhà hàng sẽ liên hệ báo giá và xác nhận thực đơn.', IMG.food[2], null, 'bàn', '11:00 – 22:00', null, 1, 'confirmed'],
  ['laundry', 'Giặt ủi tiêu chuẩn', 'Giặt, sấy và ủi, trả trong 24 giờ.', null, 35000, 'món', 'Nhận đồ 07:00 – 18:00', 'Không nhận đồ da, lông thú', 1, 'received'],
  ['laundry', 'Giặt khô', 'Phù hợp vest, áo dài, đồ len.', null, 90000, 'món', 'Nhận đồ 07:00 – 16:00', 'Trả trong 48 giờ', 1, 'new'],
  ['laundry', 'Giặt nhanh trong 4 giờ', 'Khách sạn sẽ báo giá theo số lượng và chất liệu.', null, null, 'lần', '07:00 – 14:00', null, 1, 'new'],
  ['room', 'Yêu cầu dọn phòng', 'Dọn dẹp, thay ga trải giường theo giờ bạn chọn.', null, 0, 'lần', '08:00 – 20:00', null, 1, 'received'],
  ['room', 'Thay khăn tắm', 'Bổ sung khăn tắm sạch.', null, 0, 'bộ', '24/7', null, 0, 'received'],
  ['room', 'Bổ sung vật dụng', 'Nước uống, bàn chải, gối, chăn, móc treo… Ghi rõ vật dụng cần thêm.', null, 0, 'lần', '24/7', null, 0, 'received'],
  ['room', 'Báo cáo sự cố trong phòng', 'Điều hòa, điện nước, TV, khóa cửa… Bộ phận kỹ thuật sẽ kiểm tra.', null, 0, 'lần', '24/7', null, 0, 'none'],
  ['spa', 'Massage body 60 phút', 'Liệu pháp thư giãn với tinh dầu thiên nhiên.', IMG.spa[0], 690000, 'người', '09:00 – 22:00', 'Đặt trước tối thiểu 2 giờ', 1, 'received'],
  ['spa', 'Chăm sóc da mặt', 'Làm sạch, cấp ẩm và thư giãn.', IMG.spa[1], 590000, 'người', '09:00 – 21:00', null, 1, 'received'],
  ['spa', 'Đặt cabana hồ bơi', 'Khách sạn sẽ xác nhận tình trạng và báo giá.', null, null, 'buổi', '08:00 – 18:00', null, 1, 'confirmed'],
  ['transport', 'Đón sân bay – xe 4 chỗ', 'Tài xế đón tại sảnh đến, hỗ trợ hành lý.', null, 380000, 'chuyến', '24/7', 'Đặt trước tối thiểu 6 giờ. Cung cấp số hiệu chuyến bay.', 1, 'received'],
  ['transport', 'Đưa ra sân bay – xe 7 chỗ', 'Xe 7 chỗ cho gia đình hoặc nhóm nhiều hành lý.', null, 480000, 'chuyến', '24/7', 'Đặt trước tối thiểu 6 giờ', 1, 'received'],
  ['transport', 'Thuê xe theo giờ / đưa đón theo yêu cầu', 'Khách sạn báo giá theo lộ trình.', null, null, 'chuyến', '07:00 – 21:00', null, 1, 'confirmed'],
];

const FIRST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý'];
const MID = ['Văn', 'Thị', 'Minh', 'Thu', 'Quốc', 'Hải', 'Ngọc', 'Đức', 'Thanh', 'Hoàng'];
const LAST = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hạnh', 'Khánh', 'Linh', 'Long', 'Mai', 'Nam', 'Phương', 'Quân', 'Sơn', 'Trang', 'Tuấn', 'Vy', 'Yến'];
const fullName = () => `${pick(FIRST)} ${pick(MID)} ${pick(LAST)}`;
const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '.');

const REVIEW_POOL = [
  [9.6, 'Kỳ nghỉ tuyệt vời', 'Phòng sạch sẽ, nhân viên thân thiện. Mình gửi yêu cầu dọn phòng qua My Stay và được xử lý rất nhanh.'],
  [9.2, 'Vị trí thuận tiện', 'Vị trí trung tâm, đi bộ tới các điểm tham quan dễ dàng. Bữa sáng đa dạng.'],
  [8.8, 'Đáng tiền', 'Giá hợp lý so với chất lượng. Hồ bơi đẹp, phòng yên tĩnh.'],
  [8.4, 'Khá hài lòng', 'Nhìn chung ổn, check-in hơi lâu vào giờ cao điểm nhưng nhân viên hỗ trợ nhiệt tình.'],
  [9.8, 'Sẽ quay lại', 'Dịch vụ spa rất tốt, đặt lịch qua ứng dụng tiện lợi, không phải gọi điện nhiều lần.'],
  [7.6, 'Tạm ổn', 'Phòng hơi nhỏ so với hình ảnh, cách âm chưa tốt lắm. Bù lại nhân viên dễ thương.'],
  [9.0, 'Phù hợp gia đình', 'Có khu vui chơi cho trẻ em, phòng rộng rãi. Đặt xe đón sân bay rất đúng giờ.'],
  [8.0, 'Tốt cho công tác', 'Wi-Fi ổn định, có bàn làm việc, giặt ủi nhanh.'],
  [6.8, 'Cần cải thiện', 'Điều hòa phòng mình bị ồn, báo sự cố thì được đổi phòng nhưng phải chờ khá lâu.'],
  [9.4, 'Trải nghiệm đáng nhớ', 'View đẹp, nhân viên chu đáo. Theo dõi được trạng thái yêu cầu nên rất yên tâm.'],
];

export function seed() {
  const today = todayVN();
  const pw = hashPassword(PASSWORD); // dùng chung 1 hash cho tài khoản demo để khởi tạo nhanh
  const now = `${today} 09:00:00`;
  tx(() => {
    // ---- Cài đặt & vai trò ----
    const settings = {
      demo_mode: true, payment_mode: 'sandbox', email_integration: false, default_commission: 18,
      ad_package: { name: 'Gói quảng bá 30 ngày (thử nghiệm)', fee: 3000000, days: 30 },
      support_contact: { hotline: '1900 0000 (số demo)', email: 'hotro@vivia.demo', hours: '08:00 – 22:00 hằng ngày' },
    };
    for (const [k, v] of Object.entries(settings)) run('INSERT INTO settings (key, value) VALUES (?,?)', k, J(v));
    for (const [code, perms] of Object.entries(HOTEL_PERMS)) run("INSERT INTO roles (code, scope, name, permissions) VALUES (?, 'hotel', ?, ?)", 'hotel:' + code, DEPT_LABEL[code], J(perms));
    for (const [code, perms] of Object.entries(ADMIN_PERMS)) run("INSERT INTO roles (code, scope, name, permissions) VALUES (?, 'admin', ?, ?)", 'admin:' + code, ADMIN_ROLE_LABEL[code], J(perms));

    // ---- Điểm đến ----
    DESTS.forEach((d, i) => run('INSERT INTO destinations (slug, name, region, short_description, description, image, lat, lng, areas, activities, featured, sort) VALUES (?,?,?,?,?,?,?,?,?,?,1,?)',
      d.slug, d.name, d.region, d.short, d.desc, U(d.img), d.lat, d.lng, J(d.areas), J(d.acts), i));

    // ---- Tài khoản ----
    const mkUser = (email, name, role, extra = {}) => {
      const r = run('INSERT INTO users (email, password_hash, full_name, phone, role, admin_role, created_at, is_demo) VALUES (?,?,?,?,?,?,?,1)', email, pw, name, extra.phone || null, role, extra.admin_role || null, extra.created || now);
      const id = Number(r.lastInsertRowid);
      if (role === 'customer') run('INSERT INTO customers (user_id, nationality, address) VALUES (?, ?, ?)', id, 'Việt Nam', extra.address || null);
      return id;
    };
    const an = mkUser('khach@vivia.demo', 'Nguyễn Minh An', 'customer', { phone: '0901234567', address: 'Quận 3, TP. Hồ Chí Minh', created: `${addDays(today, -200)} 10:00:00` });
    const ha = mkUser('khach2@vivia.demo', 'Trần Thu Hà', 'customer', { phone: '0912345678', created: `${addDays(today, -150)} 10:00:00` });
    const customers = [an, ha];
    for (let i = 0; i < 28; i++) { const n = fullName(); customers.push(mkUser(`${slugify(n)}.${i}@khach.demo`, n, 'customer', { phone: '09' + ri(10000000, 99999999), created: `${addDays(today, -ri(5, 220))} 10:00:00` })); }
    mkUser('admin@vivia.demo', 'Quản trị VIVIA', 'admin', { admin_role: 'super_admin' });
    mkUser('vanhanh@vivia.demo', 'Lê Hoàng Vận Hành', 'admin', { admin_role: 'ops' });
    mkUser('taichinh@vivia.demo', 'Phạm Thu Tài Chính', 'admin', { admin_role: 'finance' });
    mkUser('marketing@vivia.demo', 'Vũ Minh Marketing', 'admin', { admin_role: 'marketing' });

    // ---- Khách sạn, phòng, giá ----
    const hotelIds = {};
    const policies = (h) => ({
      children: 'Trẻ em dưới 6 tuổi ở miễn phí khi dùng giường có sẵn. Giường phụ theo báo giá của khách sạn.',
      pets: h.hl.includes('pet_friendly') ? 'Cho phép thú cưng dưới 10kg, vui lòng báo trước cho khách sạn.' : 'Không cho phép mang theo thú cưng.',
      smoking: 'Không hút thuốc trong phòng. Khu vực hút thuốc được bố trí riêng.',
      deposit: 'Khách sạn có thể yêu cầu đặt cọc khi nhận phòng theo quy định của khách sạn.',
      cancellation: 'Áp dụng theo gói giá bạn chọn – hiển thị rõ tại bước chọn phòng và xác nhận đặt phòng.',
      other: 'Vui lòng xuất trình CCCD/hộ chiếu khi nhận phòng theo quy định lưu trú.',
    });
    const amenGroups = (h) => {
      const g = { 'Chung': ['Wi-Fi miễn phí', 'Lễ tân', 'Thang máy', 'Điều hòa'], 'Ăn uống': [], 'Thư giãn & giải trí': [], 'Dịch vụ': ['Dịch vụ phòng', 'Giữ hành lý'], 'Gia đình': [] };
      if (h.hl.includes('restaurant')) g['Ăn uống'].push('Nhà hàng', 'Bữa sáng');
      if (h.hl.includes('bar')) g['Ăn uống'].push('Quầy bar');
      if (h.hl.includes('pool')) g['Thư giãn & giải trí'].push('Hồ bơi');
      if (h.hl.includes('spa')) g['Thư giãn & giải trí'].push('Spa & massage');
      if (h.hl.includes('gym')) g['Thư giãn & giải trí'].push('Phòng gym');
      if (h.hl.includes('beach')) g['Thư giãn & giải trí'].push('Bãi biển riêng');
      if (h.hl.includes('laundry')) g['Dịch vụ'].push('Giặt là');
      if (h.hl.includes('airport_shuttle')) g['Dịch vụ'].push('Đưa đón sân bay');
      if (h.hl.includes('parking')) g['Dịch vụ'].push('Bãi đỗ xe');
      if (h.hl.includes('kids_club')) g['Gia đình'].push('Khu vui chơi trẻ em');
      if (h.hl.includes('kitchen')) g['Gia đình'].push('Bếp riêng');
      for (const k of Object.keys(g)) if (!g[k].length) delete g[k];
      return g;
    };
    const rtByHotel = {};
    HOTELS.forEach((h, idx) => {
      const imgs = [h.featured ? IMG.ext[idx % IMG.ext.length] : IMG.ext[(idx + 3) % IMG.ext.length], IMG.room[idx % IMG.room.length], IMG.food[idx % IMG.food.length], IMG.ext[(idx + 5) % IMG.ext.length], IMG.room[(idx + 2) % IMG.room.length], ...(h.hl.includes('spa') ? [IMG.spa[idx % 2]] : [])];
      const caps = ['Toàn cảnh', 'Phòng nghỉ', 'Nhà hàng', 'Hồ bơi & tiện ích', 'Phòng nghỉ', 'Spa'];
      const desc = `${h.name} tọa lạc tại ${h.address}, cách trung tâm ${h.dist} km. ${h.type === 'resort' ? 'Khu nghỉ dưỡng mang phong cách nhiệt đới với không gian xanh, hồ bơi rộng và dịch vụ chăm sóc chu đáo.' : h.type === 'homestay' || h.type === 'villa' ? 'Không gian ấm cúng như ở nhà, phù hợp cho gia đình và nhóm bạn.' : 'Khách sạn mang phong cách hiện đại pha nét bản địa, phù hợp cho cả du lịch và công tác.'} Khách lưu trú có thể gửi yêu cầu dịch vụ trong thời gian ở thông qua My Stay trên VIVIA.\n\nThông tin trên là dữ liệu DEMO phục vụ thử nghiệm nền tảng.`;
      const r = run(`INSERT INTO hotels (slug, name, city, district, address, lat, lng, stars, type, short_description, description, phone, email, policies, amenities, highlights, tags, images,
        distance_center_km, commission_rate, service_commission_rate, partner_status, verification_status, rep_name, rep_phone, rep_email, contract_terms, contract_start, featured, instant_confirm, created_at, is_demo)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
        h.slug, h.name, h.city, h.district, h.address, h.lat, h.lng, h.stars, h.type,
        h.type === 'resort' ? 'Khu nghỉ dưỡng ven biển với hồ bơi vô cực và spa' : h.tags.includes('business') ? 'Vị trí trung tâm, tiện nghi cho chuyến công tác' : h.tags.includes('family') ? 'Không gian rộng rãi, thân thiện cho gia đình' : 'Lưu trú tiện nghi tại vị trí thuận lợi',
        desc, '02' + ri(10000000, 99999999), `lienhe@${h.slug.split('-').slice(0, 2).join('')}.demo`, J(policies(h)), J(amenGroups(h)), J(h.hl), J(h.tags),
        J(imgs.map((u, i) => ({ url: U(u), caption: caps[i] }))), h.dist, h.comm, h.svc || 0, h.status || 'active', h.status === 'pending' ? 'submitted' : 'verified',
        'Đại diện ' + h.name.split(' ').slice(0, 2).join(' '), '09' + ri(10000000, 99999999), `daidien@${h.slug.split('-')[0]}.demo`,
        `Hoa hồng đặt phòng ${h.comm}% trên booking hoàn tất hợp lệ. Hoa hồng dịch vụ bổ sung ${h.svc || 0}%. Đối soát hằng tháng. (Điều khoản DEMO)`, addDays(today, -365),
        h.featured ? 1 : 0, h.instant === 0 ? 0 : 1, `${addDays(today, -400)} 09:00:00`);
      const hid = Number(r.lastInsertRowid); hotelIds[h.slug] = hid;
      const tpl = h.stars >= 5 ? ROOM_TPL.luxury : h.type === 'homestay' || h.type === 'villa' ? ROOM_TPL.home : ROOM_TPL.mid;
      rtByHotel[hid] = [];
      tpl.forEach(([name, area, bed, view, ma, mc, count, mult], k) => {
        const base = round1000(h.price * mult);
        const nums = Array.from({ length: count }, (_, i) => String((k + 1) * 100 + (h.stars >= 4 ? 1000 : 0) + i + 1));
        const rr = run('INSERT INTO room_types (hotel_id, name, description, area, bed_type, view, max_adults, max_children, total_rooms, base_price, images, amenities, room_numbers) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
          hid, name, `${name} rộng ${area}m², ${bed.toLowerCase()}, ${view.toLowerCase()}.`, area, bed, view, ma, mc, count, base,
          J([U(IMG.room[(idx + k) % IMG.room.length], 900), U(IMG.room[(idx + k + 3) % IMG.room.length], 900)]), J(ROOM_AMEN.slice(0, 6 + k * 2)), J(nums));
        const rtid = Number(rr.lastInsertRowid);
        rtByHotel[hid].push({ id: rtid, total: count, base, ma, mc });
        run("INSERT INTO rate_plans (room_type_id, name, breakfast, cancellation_type, free_cancel_days, cancel_penalty_pct, payment_terms, price_modifier_pct, conditions) VALUES (?, 'Linh hoạt – kèm bữa sáng', 1, 'free', ?, 50, 'both', 12, 'Bao gồm bữa sáng cho số người lớn đã đặt')", rtid, h.stars >= 5 ? 3 : 1);
        run("INSERT INTO rate_plans (room_type_id, name, breakfast, cancellation_type, free_cancel_days, cancel_penalty_pct, payment_terms, price_modifier_pct, conditions) VALUES (?, 'Giá tiết kiệm – không hoàn tiền', 0, 'non_refundable', 0, 100, 'prepay', -10, 'Thanh toán trước toàn bộ, không hoàn hủy')", rtid);
        if (k === 0) run("INSERT INTO rate_plans (room_type_id, name, breakfast, cancellation_type, free_cancel_days, cancel_penalty_pct, payment_terms, price_modifier_pct) VALUES (?, 'Trả tại khách sạn – phí hủy 30%', 0, 'partial', 0, 30, 'pay_at_hotel', 0)", rtid);
        const beach = ['da-nang', 'phu-quoc', 'nha-trang'].includes(h.city);
        for (let d = -200; d <= 240; d++) {
          const date = addDays(today, d); const m = Number(date.slice(5, 7));
          let p = base * (isWeekend(date) ? 1.15 : 1);
          if (beach && m >= 5 && m <= 8) p *= 1.12;
          if (m === 12 && Number(date.slice(8)) >= 22) p *= 1.2; // Giáng sinh – năm mới
          run('INSERT INTO room_availability (room_type_id, date, allotment, booked, price) VALUES (?,?,?,0,?)', rtid, date, count, round1000(p));
        }
      });
      // Dịch vụ: khách sạn cao cấp có đủ; khách sạn nhỏ có ít hơn
      SERVICES.forEach(([cat, name, d, img, price, unit, hours, cond, reqTime, cancel]) => {
        if (cat === 'spa' && !h.hl.includes('spa')) return;
        if (cat === 'transport' && !h.hl.includes('airport_shuttle') && h.stars < 4) return;
        if (cat === 'fnb' && !h.hl.includes('restaurant') && name.startsWith('Đặt bàn')) return;
        if (cat === 'laundry' && name === 'Giặt khô' && h.stars < 4) return;
        run('INSERT INTO services (hotel_id, category, name, description, image, price, unit, service_hours, conditions, requires_time, cancellable_until, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)',
          hid, cat, name, d, img ? U(img, 600) : null, price, unit, hours, cond, reqTime, cancel, now);
      });
    });
    const LOTUS = hotelIds['lotus-heritage-ha-noi'], SAIGON = hotelIds['saigon-riverside-suites'];
    // Khách sạn nhỏ tạm ngừng 1 dịch vụ để minh họa bật/tắt
    run("UPDATE services SET active = 0 WHERE hotel_id = ? AND name = 'Đặt cabana hồ bơi'", LOTUS);

    // ---- Nhân viên khách sạn ----
    const staffIds = {};
    const mkStaff = (email, name, hid, dept, title) => { const uid = mkUser(email, name, 'hotel_staff'); const r = run('INSERT INTO hotel_staff (user_id, hotel_id, department, title) VALUES (?,?,?,?)', uid, hid, dept, title); staffIds[email] = Number(r.lastInsertRowid); return staffIds[email]; };
    mkStaff('quanly.lotus@vivia.demo', 'Phạm Quốc Bảo', LOTUS, 'manager', 'Tổng quản lý');
    mkStaff('letan.lotus@vivia.demo', 'Lê Thị Mai', LOTUS, 'front_desk', 'Trưởng lễ tân');
    mkStaff('buongphong.lotus@vivia.demo', 'Đỗ Văn Hùng', LOTUS, 'housekeeping', 'Giám sát buồng phòng');
    mkStaff('nhahang.lotus@vivia.demo', 'Vũ Thị Lan', LOTUS, 'restaurant', 'Quản lý nhà hàng');
    mkStaff('giatla.lotus@vivia.demo', 'Ngô Văn Tú', LOTUS, 'laundry', 'Nhân viên giặt là');
    mkStaff('spa.lotus@vivia.demo', 'Hoàng Thị Yến', LOTUS, 'spa', 'Quản lý spa');
    mkStaff('duadon.lotus@vivia.demo', 'Bùi Văn Nam', LOTUS, 'transport', 'Điều phối xe');
    mkStaff('ketoan.lotus@vivia.demo', 'Đặng Thu Trang', LOTUS, 'accountant', 'Kế toán');
    mkStaff('quanly.saigon@vivia.demo', 'Trương Gia Huy', SAIGON, 'manager', 'Tổng quản lý');
    for (const [slug, hid] of Object.entries(hotelIds)) if (hid !== LOTUS && hid !== SAIGON) mkStaff(`quanly.${slug.split('-').slice(0, 2).join('')}@vivia.demo`, 'Quản lý ' + HOTELS.find((h) => h.slug === slug).name, hid, 'manager', 'Quản lý');

    // ---- Booking ----
    const planOf = (rtid, kind) => get('SELECT * FROM rate_plans WHERE room_type_id = ? AND ' + (kind === 'nr' ? "cancellation_type = 'non_refundable'" : kind === 'hotel' ? "payment_terms = 'pay_at_hotel'" : "cancellation_type = 'free'"), rtid) || get("SELECT * FROM rate_plans WHERE room_type_id = ? AND cancellation_type = 'free'", rtid);
    const canBook = (rtid, ci, co, q) => dateRange(ci, co).every((d) => { const a = get('SELECT allotment, booked FROM room_availability WHERE room_type_id = ? AND date = ?', rtid, d); return a && a.booked + q <= a.allotment; });
    const mkBooking = (o) => {
      const rt = get('SELECT * FROM room_types WHERE id = ?', o.rt); const plan = planOf(o.rt, o.plan);
      const q = o.rooms || 1; if (!canBook(rt.id, o.ci, o.co, q)) return null;
      const nights = dateRange(o.ci, o.co);
      const nightly = nights.map((d) => ({ date: d, price: round1000(get('SELECT price FROM room_availability WHERE room_type_id = ? AND date = ?', rt.id, d).price * (1 + plan.price_modifier_pct / 100)) }));
      const subtotal = nightly.reduce((a, b) => a + b.price, 0) * q; const discount = o.discount || 0; const total = subtotal - discount;
      const hotel = get('SELECT * FROM hotels WHERE id = ?', rt.hotel_id);
      const method = plan.payment_terms === 'prepay' ? pick(['card_sandbox', 'ewallet_sandbox', 'bank_transfer_sandbox']) : plan.payment_terms === 'pay_at_hotel' ? 'pay_at_hotel' : (o.method || pick(['pay_at_hotel', 'card_sandbox']));
      const policy = { plan_name: plan.name, breakfast: !!plan.breakfast, cancellation_type: plan.cancellation_type, free_cancel_days: plan.free_cancel_days, cancel_penalty_pct: plan.cancel_penalty_pct,
        cancellation_text: plan.cancellation_type === 'non_refundable' ? 'Không hoàn tiền.' : plan.cancellation_type === 'free' ? `Hủy miễn phí trước ${plan.free_cancel_days} ngày so với ngày nhận phòng. Sau đó phí hủy ${plan.cancel_penalty_pct}%.` : `Phí hủy ${plan.cancel_penalty_pct}% giá trị đặt phòng.`,
        payment_terms: plan.payment_terms, voucher_funded_by: o.voucher_funded || null, commission_rate: hotel.commission_rate, nightly };
      const created = o.created || `${addDays(o.ci, -ri(3, 40))} ${String(ri(8, 22)).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}:00`;
      const user = o.user ?? null; const name = o.name || (user ? get('SELECT full_name FROM users WHERE id = ?', user).full_name : fullName());
      const email = o.email || (user ? get('SELECT email FROM users WHERE id = ?', user).email : `${slugify(name)}.${randCode(3).toLowerCase()}@khach.demo`);
      const code = o.code || 'VV' + randCode(8);
      const r = run(`INSERT INTO bookings (code, user_id, hotel_id, room_type_id, rate_plan_id, checkin, checkout, nights, rooms_qty, adults, children, contact_name, contact_email, contact_phone, special_requests, room_numbers,
        subtotal, discount, voucher_code, total, status, policy_snapshot, payment_method, cancel_reason, cancelled_at, cancellation_fee, created_at, updated_at, is_demo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
        code, user, rt.hotel_id, rt.id, plan.id, o.ci, o.co, nights.length, q, o.adults || Math.min(2, rt.max_adults) * q, o.children || 0, name, email, o.phone || '09' + ri(10000000, 99999999), o.special || null,
        o.room_no || (['checked_in', 'completed'].includes(o.status) ? J(rt.room_numbers) && JSON.parse(rt.room_numbers)[ri(0, JSON.parse(rt.room_numbers).length - 1)] : null),
        subtotal, discount, o.voucher || null, total, o.status, J(policy), method, o.status === 'cancelled' ? (o.reason || 'Thay đổi kế hoạch') : null,
        o.status === 'cancelled' ? (o.cancelled_at || `${addDays(o.ci, -ri(1, 10))} 10:00:00`) : null, o.fee || 0, created, created);
      const bid = Number(r.lastInsertRowid);
      run('INSERT INTO booking_guests (booking_id, full_name, is_primary) VALUES (?,?,1)', bid, name);
      if (o.guest2) run('INSERT INTO booking_guests (booking_id, full_name, is_primary) VALUES (?,?,0)', bid, o.guest2);
      if (o.status !== 'cancelled' || o.fee) for (const d of nights) if (o.status !== 'cancelled') run('UPDATE room_availability SET booked = booked + ? WHERE room_type_id = ? AND date = ?', q, rt.id, d);
      const prepaid = method !== 'pay_at_hotel';
      const pStatus = o.pay || (prepaid ? (o.status === 'cancelled' ? (o.fee >= total ? 'paid' : 'refunded') : 'paid') : (o.status === 'completed' ? 'paid' : 'unpaid'));
      const pr = run('INSERT INTO payments (booking_id, method, amount, status, provider, provider_ref, is_sandbox, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?)',
        bid, method, total, pStatus, prepaid ? 'sandbox' : 'hotel', prepaid ? 'SBX-' + randCode(10) : null, prepaid ? 1 : 0, created, pStatus === 'paid' || pStatus === 'refunded' ? (prepaid ? created : `${o.co} 11:00:00`) : null);
      if (o.status === 'cancelled' && prepaid && total - (o.fee || 0) > 0) run('INSERT INTO refunds (payment_id, booking_id, amount, reason, status, created_at, processed_at) VALUES (?,?,?,?,?,?,?)', Number(pr.lastInsertRowid), bid, total - (o.fee || 0), 'Hủy đặt phòng', o.refund || 'completed', `${addDays(o.ci, -5)} 10:00:00`, o.refund === 'pending' ? null : `${addDays(o.ci, -3)} 10:00:00`);
      const hist = [['', 'confirmed', 'Tạo đặt phòng trên VIVIA', created]];
      if (['checked_in', 'completed'].includes(o.status)) hist.push(['confirmed', 'checked_in', 'Khách nhận phòng', `${o.ci} 14:20:00`]);
      if (o.status === 'completed') hist.push(['checked_in', 'completed', 'Khách trả phòng', `${o.co} 11:05:00`]);
      if (o.status === 'cancelled') hist.push(['confirmed', 'cancelled', 'Hủy bởi khách hàng', `${addDays(o.ci, -5)} 10:00:00`]);
      if (o.status === 'no_show') hist.push(['confirmed', 'no_show', 'Khách không đến', `${o.ci} 23:00:00`]);
      if (o.status === 'pending') hist[0][1] = 'pending';
      for (const [f, t, n, at] of hist) run('INSERT INTO booking_history (booking_id, from_status, to_status, note, actor_name, created_at) VALUES (?,?,?,?,?,?)', bid, f || null, t, n, t === 'confirmed' || t === 'pending' ? name : 'Lễ tân', at);
      if (o.status === 'completed') {
        const base = policy.voucher_funded_by === 'vivia' ? subtotal : total;
        run('INSERT INTO commissions (hotel_id, booking_id, type, base_amount, rate, amount, period, created_at) VALUES (?,?,?,?,?,?,?,?)', rt.hotel_id, bid, 'booking', base, hotel.commission_rate, Math.round(base * hotel.commission_rate / 100), o.co.slice(0, 7), `${o.co} 11:05:00`);
      }
      return { id: bid, code, hotel_id: rt.hotel_id, user, status: o.status, ci: o.ci, co: o.co, name, total };
    };
    const rt = (hid, k) => rtByHotel[hid][k].id;
    const SONTRA = hotelIds['son-tra-ocean-resort'], MYKHE = hotelIds['my-khe-beach-hotel'], BENTHANH = hotelIds['ben-thanh-central-hotel'];

    // Booking chính của khách demo An
    const bAn1 = mkBooking({ code: 'VVDEMO001', user: an, rt: rt(LOTUS, 1), plan: 'free', ci: addDays(today, -1), co: addDays(today, 2), status: 'checked_in', room_no: '1205', method: 'pay_at_hotel', adults: 2, guest2: 'Lê Thảo Vy', special: 'Phòng tầng cao, yên tĩnh', created: `${addDays(today, -20)} 21:14:00` });
    const bAn2 = mkBooking({ code: 'VVDEMO002', user: an, rt: rt(SONTRA, 1), plan: 'free', ci: addDays(today, 20), co: addDays(today, 23), status: 'confirmed', method: 'card_sandbox', adults: 2, children: 1, created: `${addDays(today, -4)} 20:02:00` });
    const bAn3 = mkBooking({ code: 'VVDEMO003', user: an, rt: rt(SAIGON, 0), plan: 'free', ci: addDays(today, -60), co: addDays(today, -57), status: 'completed', method: 'card_sandbox' });
    mkBooking({ code: 'VVDEMO004', user: an, rt: rt(MYKHE, 0), plan: 'hotel', ci: addDays(today, -30), co: addDays(today, -28), status: 'completed' });
    mkBooking({ code: 'VVDEMO005', user: an, rt: rt(BENTHANH, 0), plan: 'free', ci: addDays(today, -12), co: addDays(today, -10), status: 'cancelled', method: 'card_sandbox', fee: 0, reason: 'Thay đổi lịch công tác' });
    // Khách Hà: đặt hết Suite Lotus (minh họa phòng đã hết) + đang lưu trú
    mkBooking({ code: 'VVDEMO006', user: ha, rt: rt(LOTUS, 2), plan: 'free', ci: today, co: addDays(today, 14), status: 'confirmed', method: 'card_sandbox' });
    const bHa2 = mkBooking({ code: 'VVDEMO007', user: ha, rt: rt(LOTUS, 0), plan: 'free', ci: addDays(today, -2), co: addDays(today, 1), status: 'checked_in', room_no: '1102', method: 'pay_at_hotel' });
    // Booking chờ xác nhận (khách sạn duyệt thủ công)
    mkBooking({ user: customers[5], rt: rt(hotelIds['west-lake-family-residence'], 2), plan: 'free', ci: addDays(today, 6), co: addDays(today, 9), status: 'pending', method: 'pay_at_hotel', created: `${addDays(today, -1)} 15:30:00` });

    // Booking ngẫu nhiên tạo lịch sử vận hành (DEMO)
    const all_ = [];
    const activeHotels = Object.values(hotelIds).filter((id) => get("SELECT partner_status FROM hotels WHERE id = ?", id).partner_status === 'active');
    for (let i = 0; i < 260; i++) {
      const hid = pick(activeHotels); const k = rnd() < 0.55 ? 0 : rnd() < 0.75 ? 1 : 2;
      const offset = ri(-190, 75); const n = ri(1, 4);
      const ci = addDays(today, offset), co = addDays(ci, n);
      let status;
      if (co < today) status = rnd() < 0.86 ? 'completed' : rnd() < 0.8 ? 'cancelled' : 'no_show';
      else if (ci <= today) status = rnd() < 0.93 ? 'checked_in' : 'cancelled';
      else status = rnd() < 0.85 ? 'confirmed' : 'cancelled';
      const plan = rnd() < 0.25 ? 'nr' : rnd() < 0.3 ? 'hotel' : 'free';
      const user = rnd() < 0.55 ? pick(customers.slice(2)) : null;
      const b = mkBooking({ user, rt: rt(hid, k), plan, ci, co, status, fee: status === 'cancelled' && plan === 'nr' ? undefined : 0 });
      if (b && status === 'cancelled' && plan === 'nr') run('UPDATE bookings SET cancellation_fee = total WHERE id = ?', b.id);
      if (b) all_.push(b);
    }

    // ---- Đánh giá ----
    let rv = 0;
    for (const b of all_.filter((x) => x.status === 'completed')) {
      if (rnd() > 0.6) continue;
      const [score, title, content] = REVIEW_POOL[rv++ % REVIEW_POOL.length];
      const s = Math.max(5, Math.min(10, Math.round((score + (rnd() - 0.5)) * 10) / 10));
      const reply = rnd() < 0.4 ? 'Cảm ơn quý khách đã lựa chọn và chia sẻ trải nghiệm. Rất mong được đón tiếp quý khách lần sau!' : null;
      run("INSERT INTO reviews (hotel_id, booking_id, user_id, author_name, rating, title, content, hotel_reply, reply_at, status, created_at, is_demo) VALUES (?,?,?,?,?,?,?,?,?, ?, ?, 1)",
        b.hotel_id, b.id, b.user, b.name.split(' ').slice(-2).join(' '), s, title, content, reply, reply ? `${addDays(b.co, 2)} 09:00:00` : null, rnd() < 0.08 ? 'pending' : 'published', `${addDays(b.co, 1)} 20:00:00`);
    }
    run("INSERT INTO reviews (hotel_id, booking_id, user_id, author_name, rating, title, content, hotel_reply, reply_at, status, created_at, is_demo) VALUES (?,?,?,?,?,?,?,?,?, 'published', ?, 1)",
      SAIGON, bAn3.id, an, 'Minh An', 9.4, 'Dịch vụ chu đáo', 'Phòng view sông rất đẹp. Mình đặt xe đón sân bay qua My Stay, tài xế đến đúng giờ.', 'Cảm ơn anh An, hẹn gặp lại anh tại Saigon Riverside!', `${addDays(today, -54)} 09:00:00`, `${addDays(today, -56)} 20:00:00`);

    // ---- Yêu cầu dịch vụ ----
    const svc = (hid, name) => get('SELECT * FROM services WHERE hotel_id = ? AND name = ?', hid, name);
    const mkReq = (b, s, status, o = {}) => {
      const created = o.created || `${today} 08:00:00`;
      const code = o.code || 'RQ' + randCode(7);
      const est = s.price != null ? s.price * (o.qty || 1) : null;
      const r = run(`INSERT INTO service_requests (code, booking_id, hotel_id, user_id, service_id, category, room_number, quantity, details, preferred_time, estimated_cost, confirmed_cost, status, assigned_staff_id, created_at, updated_at, completed_at, rating, is_demo)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`, code, b.id, b.hotel_id, b.user, s.id, s.category, o.room || null, o.qty || 1, o.details || null, o.pref || null, est, o.cost ?? null, status, o.staff || null, created, o.updated || created, status === 'completed' ? (o.done || created) : null, o.rating || null);
      const rid = Number(r.lastInsertRowid);
      const steps = { new: ['new'], received: ['new', 'received'], confirming: ['new', 'received', 'confirming'], confirmed: ['new', 'received', 'confirmed'], in_progress: ['new', 'received', 'confirmed', 'in_progress'], completed: ['new', 'received', 'in_progress', 'completed'], rejected: ['new', 'rejected'], cancelled: ['new', 'cancelled'] }[status];
      steps.forEach((st, i) => run('INSERT INTO service_request_history (request_id, from_status, to_status, note, note_to_guest, actor_name, created_at) VALUES (?,?,?,?,?,?,?)',
        rid, i ? steps[i - 1] : null, st, i ? null : 'Khách gửi yêu cầu qua My Stay', st === 'rejected' ? (o.reason || 'Rất tiếc, khung giờ này đã kín lịch.') : st === 'confirmed' && o.cost ? `Chi phí xác nhận: ${new Intl.NumberFormat('vi-VN').format(o.cost)} ₫` : st === 'completed' ? 'Yêu cầu đã hoàn tất. Chúc quý khách kỳ nghỉ vui vẻ!' : null,
        i ? (o.actor || 'Nhân viên khách sạn') : b.name, i ? (o.done && st === 'completed' ? o.done : addMinutes(created, i * 12)) : created));
      if (status === 'completed') {
        const h = get('SELECT service_commission_rate FROM hotels WHERE id = ?', b.hotel_id); const base = o.cost ?? est;
        if (base && h.service_commission_rate) run('INSERT INTO commissions (hotel_id, service_request_id, type, base_amount, rate, amount, period, created_at) VALUES (?,?,?,?,?,?,?,?)', b.hotel_id, rid, 'service', base, h.service_commission_rate, Math.round(base * h.service_commission_rate / 100), (o.done || created).slice(0, 7), o.done || created);
      }
      return rid;
    };
    const addMinutes = (ts, m) => { const d = new Date(ts.replace(' ', 'T') + 'Z'); d.setUTCMinutes(d.getUTCMinutes() + m); return d.toISOString().slice(0, 19).replace('T', ' '); };
    const yday = addDays(today, -1);
    mkReq(bAn1, svc(LOTUS, 'Đón sân bay – xe 4 chỗ'), 'completed', { code: 'RQDEMO01', room: '1205', details: 'Chuyến bay VN-DEMO hạ cánh 10:30 tại Nội Bài, 2 khách, 2 vali', pref: `${yday}T10:30`, created: `${addDays(today, -3)} 19:00:00`, done: `${yday} 11:45:00`, staff: staffIds['duadon.lotus@vivia.demo'], actor: 'Bùi Văn Nam', rating: 5 });
    mkReq(bAn1, svc(LOTUS, 'Massage body 60 phút'), 'confirmed', { code: 'RQDEMO02', room: '1205', qty: 2, details: 'Massage cho 2 người, ưu tiên phòng đôi', pref: `${today}T19:00`, created: `${today} 08:10:00`, staff: staffIds['spa.lotus@vivia.demo'], actor: 'Hoàng Thị Yến', cost: 1380000 });
    mkReq(bAn1, svc(LOTUS, 'Giặt ủi tiêu chuẩn'), 'in_progress', { code: 'RQDEMO03', room: '1205', qty: 6, details: '3 áo sơ mi, 2 quần âu, 1 váy', pref: `${today}T09:00`, created: `${today} 07:40:00`, staff: staffIds['giatla.lotus@vivia.demo'], actor: 'Ngô Văn Tú' });
    mkReq(bAn1, svc(LOTUS, 'Bổ sung vật dụng'), 'new', { code: 'RQDEMO04', room: '1205', details: 'Thêm 2 chai nước và 1 gối mềm', created: `${today} 08:55:00` });
    mkReq(bAn1, svc(LOTUS, 'Đặt bàn nhà hàng / thực đơn theo yêu cầu'), 'rejected', { code: 'RQDEMO05', room: '1205', details: 'Bàn 4 người cạnh cửa sổ', pref: `${yday}T19:30`, created: `${yday} 15:00:00`, reason: 'Rất tiếc, nhà hàng đã kín bàn khung 19:30. Quý khách có thể chọn 20:30.', actor: 'Vũ Thị Lan' });
    mkReq(bHa2, svc(LOTUS, 'Yêu cầu dọn phòng'), 'received', { room: '1102', pref: `${today}T10:00`, created: `${today} 08:20:00`, actor: 'Lê Thị Mai' });
    mkReq(bHa2, svc(LOTUS, 'Báo cáo sự cố trong phòng'), 'new', { room: '1102', details: 'Vòi sen phòng tắm bị rỉ nước', created: `${today} 08:45:00` });
    mkReq(bHa2, svc(LOTUS, 'Gọi món tại phòng – Phở bò đặc biệt'), 'completed', { room: '1102', qty: 2, pref: `${yday}T07:30`, created: `${yday} 07:05:00`, done: `${yday} 07:38:00`, actor: 'Vũ Thị Lan', rating: 4 });
    // Yêu cầu lịch sử cho thống kê
    for (const b of all_.filter((x) => ['completed', 'checked_in'].includes(x.status)).slice(0, 120)) {
      if (rnd() < 0.45) continue;
      const list = all('SELECT * FROM services WHERE hotel_id = ? AND active = 1', b.hotel_id); if (!list.length) continue;
      const s = pick(list); const day = b.ci < today ? b.ci : today;
      const created = `${day} ${String(ri(7, 20)).padStart(2, '0')}:${String(ri(0, 59)).padStart(2, '0')}:00`;
      const st = b.status === 'completed' ? (rnd() < 0.9 ? 'completed' : pick(['rejected', 'cancelled'])) : pick(['new', 'received', 'in_progress', 'completed']);
      mkReq(b, s, st, { created, done: addMinutes(created, ri(15, 180)), qty: s.unit === 'món' ? ri(2, 8) : 1, rating: st === 'completed' && rnd() < 0.6 ? ri(3, 5) : null, details: s.category === 'transport' ? 'Đón tại sảnh khách sạn' : null });
    }

    // ---- Voucher & khuyến mãi & quảng cáo ----
    const V = (code, title, type, val, max, min, hid, from, to, o = {}) => run('INSERT INTO vouchers (code, title, description, discount_type, discount_value, max_discount, min_order, hotel_id, valid_from, valid_to, usage_limit, used_count, new_customer_only, weekend_only, funded_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      code, title, o.desc || null, type, val, max, min, hid, from, to, o.limit ?? null, o.used ?? 0, o.newc ? 1 : 0, o.weekend ? 1 : 0, o.funded || 'vivia');
    V('VIVIANEW', 'Ưu đãi khách hàng mới', 'percent', 10, 300000, 500000, null, addDays(today, -60), addDays(today, 120), { newc: 1, desc: 'Giảm 10% tối đa 300.000 ₫ cho booking đầu tiên trên VIVIA', used: 37 });
    V('CUOITUAN15', 'Ưu đãi cuối tuần', 'percent', 15, 500000, 1500000, null, addDays(today, -30), addDays(today, 90), { weekend: 1, desc: 'Giảm 15% cho kỳ lưu trú có đêm thứ Sáu hoặc thứ Bảy', limit: 500, used: 112 });
    V('MUADONG26', 'Ưu đãi mùa đông', 'fixed', 250000, null, 2000000, null, addDays(today, -10), addDays(today, 75), { limit: 300, used: 41 });
    V('LOTUS200K', 'Lotus Heritage – giảm 200K', 'fixed', 200000, null, 1500000, LOTUS, addDays(today, -20), addDays(today, 60), { funded: 'hotel', desc: 'Khuyến mãi riêng do khách sạn tài trợ', used: 9 });
    V('THU2026', 'Ưu đãi mùa thu (đã hết hạn)', 'percent', 12, 400000, 0, null, addDays(today, -120), addDays(today, -30), { used: 210 });
    const P = (title, type, desc, cond, disc, hid, code, from, to, img, sp = 0) => run('INSERT INTO promotions (title, type, description, conditions, discount_text, hotel_id, voucher_code, valid_from, valid_to, image, sponsored, views, clicks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      title, type, desc, cond, disc, hid, code, from, to, img ? U(img, 900) : null, sp, ri(400, 3000), ri(30, 400));
    P('Chào bạn mới – giảm 10% booking đầu tiên', 'new_customer', 'Tạo tài khoản VIVIA và nhận ưu đãi cho lần đặt phòng đầu tiên.', 'Áp dụng cho tài khoản chưa có booking. Đơn tối thiểu 500.000 ₫. Giảm tối đa 300.000 ₫. Mỗi tài khoản dùng 1 lần.', '-10%', null, 'VIVIANEW', addDays(today, -60), addDays(today, 120), IMG.ext[1]);
    P('Cuối tuần thảnh thơi', 'weekend', 'Giảm 15% cho kỳ nghỉ cuối tuần tại tất cả khách sạn đối tác.', 'Kỳ lưu trú có ít nhất 1 đêm thứ Sáu hoặc thứ Bảy. Đơn tối thiểu 1.500.000 ₫, giảm tối đa 500.000 ₫. Giới hạn 500 lượt.', '-15%', null, 'CUOITUAN15', addDays(today, -30), addDays(today, 90), IMG.ext[6]);
    P('Mùa đông ấm áp', 'seasonal', 'Giảm ngay 250.000 ₫ cho booking từ 2.000.000 ₫.', 'Áp dụng toàn sàn đến hết thời hạn hoặc khi hết 300 lượt.', '-250.000 ₫', null, 'MUADONG26', addDays(today, -10), addDays(today, 75), IMG.ext[4]);
    P('Mã giảm giá Lotus Heritage', 'code', 'Ưu đãi riêng từ Lotus Heritage Hotel Hà Nội.', 'Áp dụng cho booking tại Lotus Heritage từ 1.500.000 ₫. Do khách sạn tài trợ.', '-200.000 ₫', LOTUS, 'LOTUS200K', addDays(today, -20), addDays(today, 60), IMG.room[0]);
    P('Ở 3 đêm – tặng 1 bữa tối hải sản', 'hotel', 'Khuyến mãi của Sơn Trà Ocean Resort.', 'Áp dụng cho kỳ lưu trú từ 3 đêm. Bữa tối cho 2 người lớn. Khách sạn xác nhận khi nhận phòng.', 'Tặng bữa tối', SONTRA, null, addDays(today, -5), addDays(today, 100), IMG.food[0]);
    P('Gói nghỉ dưỡng Spa & Sunset', 'package', 'Gói kết hợp lưu trú và 1 liệu trình spa tại Sunset Cove Resort.', 'Gói do khách sạn cung cấp. Liên hệ khách sạn qua My Stay sau khi đặt phòng để đặt lịch spa.', 'Gói kết hợp', hotelIds['sunset-cove-resort-phu-quoc'], null, addDays(today, -15), addDays(today, 45), IMG.spa[0], 1);
    P('Tết 2027 – đặt sớm giá tốt', 'seasonal', 'Chương trình sắp diễn ra – theo dõi để không bỏ lỡ.', 'Thông tin chi tiết sẽ được cập nhật khi chương trình bắt đầu.', 'Sắp ra mắt', null, null, addDays(today, 20), addDays(today, 70), IMG.ext[2]);
    run("INSERT INTO ad_campaigns (hotel_id, package_name, fee, days, start_date, end_date, placement, status, payment_status, impressions, clicks, created_at) VALUES (?, 'Gói quảng bá 30 ngày (thử nghiệm)', 3000000, 30, ?, ?, 'home_featured', 'running', 'paid', 1840, 96, ?)", hotelIds['sunset-cove-resort-phu-quoc'], addDays(today, -10), addDays(today, 19), now);
    run("INSERT INTO ad_campaigns (hotel_id, package_name, fee, days, start_date, end_date, placement, status, payment_status, impressions, clicks, created_at) VALUES (?, 'Gói quảng bá 30 ngày (thử nghiệm)', 3000000, 30, ?, ?, 'search_top', 'running', 'paid', 2210, 143, ?)", SAIGON, addDays(today, -5), addDays(today, 24), now);
    run("INSERT INTO ad_campaigns (hotel_id, package_name, fee, days, start_date, end_date, placement, status, payment_status, impressions, clicks, created_at) VALUES (?, 'Gói quảng bá 30 ngày (thử nghiệm)', 3000000, 30, ?, ?, 'home_featured', 'ended', 'paid', 4020, 188, ?)", MYKHE, addDays(today, -70), addDays(today, -41), now);
    run("INSERT INTO ad_campaigns (hotel_id, package_name, fee, days, start_date, end_date, placement, status, payment_status, created_at) VALUES (?, 'Gói quảng bá 30 ngày (thử nghiệm)', 3000000, 30, ?, ?, 'search_top', 'scheduled', 'unpaid', ?)", hotelIds['nha-trang-bay-hotel'], addDays(today, 7), addDays(today, 36), now);

    // ---- Thông báo, hỗ trợ ----
    const N = (uid, bid, title, body, link, read = 0, at = now) => run("INSERT INTO notifications (user_id, booking_id, audience, title, body, link, read, created_at) VALUES (?,?, 'customer', ?,?,?,?,?)", uid, bid, title, body, link, read, at);
    N(an, bAn1.id, 'Bạn đã nhận phòng tại Lotus Heritage Hotel Hà Nội', 'My Stay đã sẵn sàng – gửi yêu cầu dịch vụ ngay trên điện thoại.', '#/mystay/VVDEMO001', 1, `${yday} 14:20:00`);
    N(an, bAn1.id, 'Yêu cầu RQDEMO01: Hoàn tất', 'Xe đón sân bay đã hoàn tất chuyến đi.', '#/mystay/VVDEMO001/requests', 1, `${yday} 11:45:00`);
    N(an, bAn1.id, 'Yêu cầu RQDEMO02: Đã xác nhận', 'Chi phí xác nhận: 1.380.000 ₫', '#/mystay/VVDEMO001/requests', 0, `${today} 08:30:00`);
    N(an, bAn2.id, 'Đặt phòng đã được xác nhận', 'Sơn Trà Ocean Resort · Mã VVDEMO002', '#/booking/VVDEMO002', 1, `${addDays(today, -4)} 20:03:00`);
    const T = (uid, name, email, cat, subject, msg, status, bcode, hid, reply) => {
      const code = 'HT' + randCode(6);
      const r = run('INSERT INTO support_tickets (code, user_id, name, email, category, subject, booking_code, hotel_id, status, priority, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', code, uid, name, email, cat, subject, bcode, hid, status, cat === 'service_complaint' ? 'high' : 'normal', `${addDays(today, -2)} 10:00:00`, `${addDays(today, -1)} 10:00:00`);
      run('INSERT INTO ticket_messages (ticket_id, author_user_id, author_name, is_staff, message, created_at) VALUES (?,?,?,0,?,?)', Number(r.lastInsertRowid), uid, name, msg, `${addDays(today, -2)} 10:00:00`);
      if (reply) run('INSERT INTO ticket_messages (ticket_id, author_name, is_staff, message, created_at) VALUES (?, ?, 1, ?, ?)', Number(r.lastInsertRowid), 'VIVIA Hỗ trợ', reply, `${addDays(today, -1)} 10:00:00`);
    };
    T(an, 'Nguyễn Minh An', 'khach@vivia.demo', 'payment', 'Hỏi về hóa đơn VAT cho booking', 'Mình cần xuất hóa đơn công ty cho booking VVDEMO003, cần làm thế nào?', 'resolved', 'VVDEMO003', SAIGON, 'Chào anh An, hóa đơn do khách sạn xuất. VIVIA đã chuyển yêu cầu tới Saigon Riverside Suites, khách sạn sẽ gửi email cho anh.');
    T(ha, 'Trần Thu Hà', 'khach2@vivia.demo', 'service_complaint', 'Yêu cầu sửa vòi sen chưa được xử lý', 'Mình đã báo sự cố qua My Stay nhưng chưa thấy ai đến kiểm tra.', 'open', 'VVDEMO007', LOTUS, null);
    T(null, 'Khách vãng lai', 'khachle@khach.demo', 'booking', 'Có thể đổi ngày nhận phòng không?', 'Tôi muốn dời ngày nhận phòng sang tuần sau, có mất phí không?', 'open', null, null, null);
    T(null, 'Chủ homestay', 'doitac@khach.demo', 'partner', 'Đăng ký đối tác: Riverside Lantern Homestay', 'Cơ sở: Riverside Lantern Homestay\nThành phố: Đà Nẵng\nSố phòng: 10', 'in_progress', null, null, 'VIVIA đã nhận hồ sơ, bộ phận đối tác sẽ liên hệ xác minh.');

    // ---- CMS ----
    const CMS = {
      hero: { title: 'Đặt phòng dễ dàng. Lưu trú trọn vẹn.', subtitle: 'VIVIA đồng hành cùng bạn từ lúc tìm khách sạn đến khi gửi yêu cầu dịch vụ trong suốt kỳ nghỉ – tất cả trong một nơi.', image: U('photo-1540541338287-41700207dee6', 1800), cta: 'Khám phá khách sạn' },
      banners: [{ title: 'Giảm 10% cho booking đầu tiên', text: 'Nhập mã VIVIANEW khi đặt phòng', link: '#/deals' }],
      why: [
        { icon: 'search', title: 'Tìm kiếm & đặt phòng thuận tiện', text: 'Bộ lọc rõ ràng, so sánh giá theo số đêm, xác nhận nhanh.' },
        { icon: 'shield', title: 'Thông tin minh bạch', text: 'Giá, chính sách hủy và điều kiện thanh toán hiển thị rõ trước khi đặt.' },
        { icon: 'home', title: 'Quản lý kỳ lưu trú tập trung', text: 'Mọi thông tin booking và liên hệ khách sạn trong My Stay.' },
        { icon: 'bell', title: 'Gửi yêu cầu dịch vụ dễ dàng', text: 'Ăn uống, giặt là, dọn phòng, spa, đưa đón – chỉ vài thao tác.' },
        { icon: 'clock', title: 'Theo dõi trạng thái yêu cầu', text: 'Biết yêu cầu đang ở bước nào và nhận thông báo khi có cập nhật.' },
        { icon: 'users', title: 'Kết nối đúng bộ phận', text: 'Yêu cầu được chuyển thẳng đến bộ phận phụ trách tại khách sạn.' },
      ],
      mystay_intro: { title: 'My Stay – trợ lý cho kỳ lưu trú của bạn', text: 'Sau khi đặt phòng, bạn có thể dùng My Stay để gửi yêu cầu dịch vụ mà không cần gọi nhiều bộ phận khác nhau của khách sạn. Theo dõi trạng thái, xem chi phí dự kiến và nhận thông báo theo thời gian thực.' },
      faq: [
        { group: 'Đặt phòng', q: 'Làm sao để đặt phòng trên VIVIA?', a: 'Tìm kiếm theo điểm đến và ngày lưu trú, chọn khách sạn, chọn loại phòng và gói giá, điền thông tin khách và chọn phương thức thanh toán. Mã đặt phòng hiển thị ngay sau khi hoàn tất.' },
        { group: 'Đặt phòng', q: 'Tôi có cần tạo tài khoản để đặt phòng?', a: 'Không bắt buộc. Bạn có thể tra cứu booking bằng mã đặt phòng và email kèm mã xác minh. Tạo tài khoản giúp quản lý booking, voucher và My Stay thuận tiện hơn.' },
        { group: 'Thanh toán', q: 'VIVIA hỗ trợ những phương thức thanh toán nào?', a: 'Tùy gói giá do khách sạn cấu hình: thanh toán tại khách sạn hoặc thanh toán trước. Ở phiên bản hiện tại, thanh toán trực tuyến đang chạy ở chế độ SANDBOX (thử nghiệm), không trừ tiền thật.' },
        { group: 'Hủy phòng', q: 'Chính sách hủy phòng được áp dụng thế nào?', a: 'Chính sách hủy do từng khách sạn quy định theo gói giá và được lưu lại tại thời điểm đặt. Bạn xem phí hủy dự kiến trước khi xác nhận hủy trong trang chi tiết booking.' },
        { group: 'Hoàn tiền', q: 'Khi nào tôi nhận được tiền hoàn?', a: 'Với booking đã thanh toán trước, khoản hoàn (nếu có) được tạo tự động khi hủy và xử lý bởi bộ phận tài chính. Thời gian nhận tiền phụ thuộc phương thức thanh toán và sẽ được thông báo khi tích hợp cổng thanh toán thật.' },
        { group: 'My Stay', q: 'Khi nào tôi dùng được My Stay?', a: 'My Stay mở cho booking đã xác nhận hoặc đang lưu trú. Một số dịch vụ như đưa đón, spa có thể đặt trước ngày nhận phòng; ăn uống, giặt là, dọn phòng khả dụng từ ngày nhận phòng.' },
        { group: 'My Stay', q: 'Chi phí dịch vụ được thanh toán thế nào?', a: 'Giá và cách thanh toán dịch vụ do khách sạn quyết định. Dịch vụ có giá niêm yết hiển thị chi phí dự kiến; dịch vụ cần báo giá sẽ được khách sạn xác nhận chi phí trước khi thực hiện.' },
        { group: 'My Stay', q: 'Tôi có thể hủy yêu cầu dịch vụ không?', a: 'Có, khi yêu cầu chưa được khách sạn xử lý đến mốc mà khách sạn cho phép. Nút hủy chỉ hiển thị khi còn đủ điều kiện.' },
      ],
      footer: { about: 'VIVIA là nền tảng trung gian kết nối khách du lịch với khách sạn, resort và homestay. VIVIA không sở hữu cơ sở lưu trú.', socials: [{ name: 'Facebook', url: '#' }, { name: 'Instagram', url: '#' }, { name: 'TikTok', url: '#' }, { name: 'YouTube', url: '#' }] },
      pages: {
        about: { title: 'Giới thiệu VIVIA', body: 'VIVIA là nền tảng đặt phòng và quản lý trải nghiệm lưu trú. Chúng tôi kết nối khách du lịch với khách sạn, resort và homestay, đồng thời cung cấp My Stay để khách gửi yêu cầu dịch vụ trong suốt kỳ nghỉ.\n\nVIVIA hoạt động theo mô hình nền tảng trung gian: giá phòng, giá dịch vụ và chính sách do khách sạn đối tác quyết định; VIVIA hiển thị minh bạch các thông tin này.' },
        terms: { title: 'Điều khoản sử dụng', body: 'NỘI DUNG MẪU – cần được VIVIA rà soát pháp lý trước khi vận hành chính thức.\n\n1. VIVIA là nền tảng trung gian, không sở hữu cơ sở lưu trú.\n2. Giá, chính sách hủy và điều kiện thanh toán do khách sạn cung cấp và hiển thị tại thời điểm đặt.\n3. Người dùng chịu trách nhiệm về tính chính xác của thông tin cung cấp.\n4. Thanh toán trực tuyến trong phiên bản này đang ở chế độ sandbox.' },
        privacy: { title: 'Chính sách bảo mật', body: 'NỘI DUNG MẪU – cần rà soát pháp lý.\n\nVIVIA thu thập thông tin cần thiết để xử lý đặt phòng và yêu cầu dịch vụ (họ tên, email, số điện thoại). Khách sạn chỉ truy cập thông tin của khách đặt phòng tại khách sạn đó. VIVIA không lưu trữ thông tin thẻ thanh toán.' },
        'booking-policy': { title: 'Chính sách đặt phòng và hủy phòng', body: 'Mỗi gói giá có chính sách hủy riêng do khách sạn cấu hình, gồm: hủy miễn phí trước một số ngày, phí hủy theo tỷ lệ, hoặc không hoàn tiền. Chính sách được lưu lại tại thời điểm đặt và không thay đổi về sau.\n\nVIVIA không tự áp đặt chính sách hủy chung khi chưa có thỏa thuận với khách sạn.' },
        partner: { title: 'Trở thành đối tác khách sạn', body: 'Đưa cơ sở lưu trú của bạn lên VIVIA để tiếp cận khách hàng và quản lý yêu cầu dịch vụ qua Hotel Dashboard. Hoa hồng đặt phòng cơ sở dự kiến 18% (đàm phán trong khoảng 18–20%), chỉ tính trên booking hoàn tất hợp lệ.' },
        contact: { title: 'Liên hệ', body: 'Email: hotro@vivia.demo (demo)\nHotline: 1900 0000 (số demo)\nGiờ hỗ trợ: 08:00 – 22:00 hằng ngày' },
      },
      seo: { title: 'VIVIA – Đặt phòng khách sạn & quản lý kỳ lưu trú', description: 'Tìm và đặt khách sạn, resort, homestay tại Việt Nam. Gửi yêu cầu dịch vụ trong thời gian lưu trú với My Stay.' },
      featured_hotels: { ids: [] },
      articles: [
        { title: '5 kinh nghiệm đặt phòng mùa cao điểm', excerpt: 'Đặt sớm, chọn gói giá hủy linh hoạt và theo dõi ưu đãi cuối tuần.', city: null },
        { title: 'Gợi ý 48 giờ ở Hà Nội', excerpt: 'Phố cổ, hồ Gươm, Văn Miếu và những món ăn không thể bỏ lỡ.', city: 'ha-noi' },
        { title: 'Phú Quốc mùa khô: nên ở khu nào?', excerpt: 'Dương Đông tiện di chuyển, Ông Lang yên tĩnh, Bãi Trường nhiều resort.', city: 'phu-quoc' },
      ],
    };
    for (const [k, v] of Object.entries(CMS)) run('INSERT INTO cms_content (key, value, updated_at, updated_by) VALUES (?,?,?,?)', k, J(v), now, 'Hệ thống (seed demo)');
  });
  // Đối soát các kỳ trước
  const today2 = todayVN();
  const p1 = addDays(today2.slice(0, 7) + '-01', -1).slice(0, 7), p2 = addDays(p1 + '-01', -1).slice(0, 7);
  generateReconciliations(p2); generateReconciliations(p1);
  run("UPDATE reconciliations SET status = 'settled', note = 'Đã thanh toán (demo)' WHERE period = ?", p2);
  run("UPDATE reconciliations SET status = 'sent' WHERE period = ?", p1);
  run("INSERT INTO audit_logs (actor_name, action, entity, detail, created_at) VALUES ('Hệ thống', 'seed.demo', 'system', 'Khởi tạo dữ liệu DEMO', ?)", `${today2} 09:00:00`);
  console.log('Đã khởi tạo dữ liệu DEMO. Mật khẩu mọi tài khoản demo:', PASSWORD);
}
