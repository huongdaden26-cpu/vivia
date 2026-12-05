# VIVIA – Nền tảng đặt phòng & quản lý trải nghiệm lưu trú

> **Bản trình diễn (DEMO).** Toàn bộ khách sạn, đánh giá, số liệu là dữ liệu mẫu được gắn nhãn "Demo". Thanh toán chạy ở chế độ **SANDBOX** – không kết nối cổng thanh toán thật, không trừ tiền. Nội dung pháp lý (điều khoản, bảo mật) là **nội dung mẫu** cần rà soát trước khi vận hành.

## Chạy dự án

Yêu cầu: **Node.js ≥ 22.13** (dùng `node:sqlite` tích hợp sẵn, không cần cài thư viện).

```bash
npm start
```

Mở http://localhost:3000. Lần chạy đầu tự tạo CSDL demo tại `data/vivia.db`.

```bash
npm run reset
```

Tạo lại toàn bộ dữ liệu demo (ngày tháng tính theo hôm nay, giờ Việt Nam).

```bash
npm test
```

Chạy 11 kịch bản kiểm thử nghiệp vụ trên CSDL trong bộ nhớ.

Biến môi trường: `PORT` (mặc định 3000), `VIVIA_DB` (đường dẫn CSDL). Sao lưu tự động mỗi ngày vào `data/backups/` (giữ 7 bản).

## Đưa lên mạng (Render, miễn phí)

1. Tạo kho (repository) mới trên GitHub, chọn **Public** hoặc **Private**, không thêm file nào.
2. Trên trang kho vừa tạo, bấm **uploading an existing file**, kéo toàn bộ nội dung thư mục `tai-len-github` (gồm `render.yaml`, `package.json`, `public`, `server`…) vào, bấm **Commit changes**.
3. Đăng nhập https://dashboard.render.com bằng tài khoản GitHub → **New → Blueprint** → chọn kho vừa tạo → **Apply**. Render tự đọc `render.yaml` (Node 24, giờ Việt Nam, vùng Singapore).
4. Sau vài phút có địa chỉ dạng `https://vivia-xxxx.onrender.com` để gửi cho mọi người.

Lưu ý gói miễn phí: máy chủ ngủ sau 15 phút không có người vào, lần mở đầu tiên chờ khoảng 1 phút; mỗi lần khởi động lại, dữ liệu trở về bộ demo ban đầu. Mật khẩu tài khoản demo là công khai, nên ai có đường dẫn cũng đăng nhập được cả tài khoản quản trị – chỉ dùng để trình diễn, không nhập dữ liệu thật.

## Tài khoản demo (mật khẩu chung `Demo@123`)

| Vai trò | Email | Ghi chú |
|---|---|---|
| Khách hàng | khach@vivia.demo | Có booking đang lưu trú **VVDEMO001** (My Stay đầy đủ), booking sắp tới, đã hoàn tất, đã hủy |
| Khách hàng | khach2@vivia.demo | Đang lưu trú VVDEMO007 |
| Quản lý KS | quanly.lotus@vivia.demo | Toàn quyền Hotel Dashboard của Lotus Heritage Hà Nội |
| Lễ tân / Buồng phòng / Nhà hàng / Giặt là / Spa / Đưa đón / Kế toán | letan / buongphong / nhahang / giatla / spa / duadon / ketoan `.lotus@vivia.demo` | Mỗi bộ phận chỉ thấy chức năng và nhóm yêu cầu của mình |
| Quản lý KS khác | quanly.westlake@…, quanly.saigon@… | Mỗi khách sạn một tài khoản quản lý |
| Quản trị cấp cao | admin@vivia.demo | Toàn quyền Admin |
| Vận hành / Tài chính / Marketing | vanhanh@ / taichinh@ / marketing@ `vivia.demo` | Phân quyền theo vai trò |

Danh sách đầy đủ có tại trang **#/page/demo** (liên kết "Tài khoản demo" trên thanh thông báo).

## Kiến trúc

```
server/            Node.js thuần (node:http) + SQLite (node:sqlite)
  index.js         Khởi động, phiên đăng nhập, phục vụ file tĩnh, header bảo mật, sao lưu
  db.js            Lược đồ CSDL (34 bảng), giao dịch
  lib.js           Tiện ích, phân quyền (RBAC), nhật ký, thông báo, trạng thái
  domain.js        Nghiệp vụ: báo giá, đặt phòng nguyên tử, thanh toán sandbox, hủy/hoàn tiền,
                   yêu cầu dịch vụ, hoa hồng, đối soát
  routes/public.js Website, tài khoản khách, My Stay, tra cứu, hỗ trợ
  routes/hotel.js  Hotel Dashboard (dữ liệu giới hạn trong khách sạn của nhân viên)
  routes/admin.js  Admin Dashboard (giới hạn theo vai trò)
  seed.js          Dữ liệu demo
public/            SPA thuần (ES modules), điều hướng bằng hash, PWA (manifest + service worker)
  js/core.js       Router, template tự escape HTML, API client, modal, toast, biểu đồ, form
  js/site.js       Website công khai & luồng đặt phòng
  js/mystay.js     My Stay
  js/account.js    Khu vực tài khoản khách hàng
  js/hotel.js      Hotel Dashboard
  js/admin.js      Admin Dashboard
tests/flows.test.js  Kiểm thử luồng nghiệp vụ
```

Bốn khu vực dùng **chung một CSDL**: khách đặt phòng trên Website → booking xuất hiện ngay ở Hotel Dashboard và Admin; khách gửi yêu cầu ở My Stay → bộ phận phụ trách nhận trên bảng yêu cầu (tự cập nhật 15 giây) → khách thấy trạng thái mới và nhận thông báo.

### Sơ đồ điều hướng

- **Website**: `#/` Trang chủ · `#/hotels` Danh sách + bộ lọc + bản đồ · `#/hotel/:slug` Chi tiết · `#/destinations`, `#/destination/:slug` · `#/deals` · `#/book` (Thông tin khách → Kiểm tra & ưu đãi → Thanh toán) · `#/pay/:code` (cổng sandbox) · `#/booking/:code` · `#/lookup` · `#/support` · `#/page/:key` · `#/partner` · `#/login`, `#/register`
- **Tài khoản**: `#/account` hồ sơ · `/bookings` · `/favorites` · `/vouchers` · `/reviews` · `/notifications` · `/settings`
- **My Stay**: `#/mystay` → `#/mystay/:code` tổng quan · `/services` · `/service/:nhóm` · `/requests` · `/notifications` · `/hotel` · `/help`
- **Hotel Dashboard** `#/hd`: tổng quan · đặt phòng · yêu cầu dịch vụ (bảng/danh sách) · khách hàng · phòng & gói giá · giá & tình trạng phòng · danh mục dịch vụ · đánh giá · tài chính & đối soát · báo cáo · nhân viên & phân quyền · cài đặt
- **Admin Dashboard** `#/admin`: tổng quan · đối tác · khách hàng · booking · dịch vụ My Stay · hỗ trợ · kiểm duyệt đánh giá · giao dịch/hoa hồng/đối soát/hoàn tiền · khuyến mãi/voucher/quảng bá · nội dung website (CMS) · báo cáo · nhân sự & vai trò · nhật ký · cài đặt

## Design system

Màu chủ đạo xanh teal `#0b5563` (tin cậy, nghỉ dưỡng) + điểm nhấn vàng `#e9a23b` (nút hành động chính), nền sáng, font **Be Vietnam Pro** (hỗ trợ tiếng Việt). Thành phần: nút (primary/accent/outline/ghost/danger), form có kiểm tra lỗi, thẻ khách sạn, badge trạng thái theo màu + chữ (không chỉ dựa vào màu), bảng, tab, modal, toast, skeleton/loading, trạng thái rỗng. My Stay có thanh điều hướng dưới cùng trên di động và màu riêng cho 5 nhóm dịch vụ. Biểu đồ: cột đơn sắc, có tooltip và nút "Xem dạng bảng".

## Quy tắc nghiệp vụ đã triển khai

- **Giá do khách sạn quyết định** theo ngày và theo gói (điều chỉnh %); VIVIA chỉ hiển thị. Tổng tiền tính theo từng đêm × số phòng, hiển thị đầy đủ trước khi đặt.
- **Chống bán vượt**: giữ phòng bằng giao dịch `BEGIN IMMEDIATE` + `UPDATE … WHERE booked + n <= allotment` cho từng đêm; thiếu một đêm là hoàn tác toàn bộ. Không cho giảm số phòng mở bán xuống dưới số đã bán.
- **Chính sách hủy được chụp lại khi đặt** (snapshot); đổi chính sách sau đó không ảnh hưởng booking cũ. Phí hủy tính theo snapshot; booking trả trước khi hủy tự tạo khoản hoàn chờ xử lý.
- **Trạng thái tách biệt**: booking (chờ xác nhận, đã xác nhận, đang lưu trú, hoàn tất, đã hủy, không đến) · thanh toán (chưa/đang/đã thanh toán, thất bại, đã hoàn, hoàn một phần) · hoàn tiền · yêu cầu dịch vụ (7 trạng thái + hủy) · đối soát công nợ.
- **Thanh toán trước**: giữ phòng 30 phút; quá hạn tự hủy và trả phòng.
- **Hoa hồng**: cơ sở 18%, đàm phán 18–20% (chỉ Quản trị cấp cao được đổi), **chỉ ghi nhận khi booking hoàn tất**. Voucher VIVIA tài trợ → tính trên giá trước giảm; voucher khách sạn tài trợ → tính trên giá sau giảm. Hoa hồng dịch vụ My Stay cấu hình theo khách sạn (mặc định 0%).
- **Đối soát** theo khách sạn/tháng: công nợ = tiền VIVIA thu hộ + phí hủy thu hộ − hoa hồng. Luồng: Nháp → Gửi KS → KS xác nhận/khiếu nại → Đã thanh toán.
- **Gói quảng bá** 3.000.000 ₫/30 ngày (cấu hình được), vị trí quảng bá luôn gắn nhãn "Được tài trợ".
- **My Stay** mở cho booking đã xác nhận/đang lưu trú đến hết ngày trả phòng. Dịch vụ gắn phòng (ăn uống, giặt là, dọn phòng) chỉ từ ngày nhận phòng; đưa đón/spa có thể đặt trước. Khách hủy yêu cầu được đến mốc khách sạn cho phép.
- **Chống gửi trùng yêu cầu**: khóa idempotency + chặn yêu cầu giống hệt trong 2 phút.
- **Đánh giá** chỉ sau lưu trú hoàn tất, mỗi booking một lần, chờ kiểm duyệt.

## Bảo mật

Mật khẩu băm scrypt; phiên HttpOnly + SameSite=Lax; khóa tạm sau 5 lần đăng nhập sai; mọi API ghi chỉ nhận `application/json` (giảm CSRF); CSP chặt, không dùng script inline; template tự escape (chống XSS); kiểm tra dữ liệu phía máy chủ; phân quyền RBAC cho khách sạn (theo bộ phận) và admin (theo vai trò); dữ liệu khách sạn giới hạn theo khách sạn của nhân viên; tra cứu booking cần mã xác minh; **không lưu dữ liệu thẻ**; nhật ký thao tác quan trọng; sao lưu hằng ngày.

## Kiểm thử

`npm test` chạy 11 kịch bản: tìm kiếm & lọc · đặt phòng + thanh toán sandbox + quyền xem · chống bán vượt khi đặt đồng thời · hủy theo chính sách & hoàn tiền · tra cứu bằng mã xác minh · quyền truy cập My Stay · gửi yêu cầu, chống trùng, khách sạn xử lý, khách thấy trạng thái · cô lập dữ liệu khách sạn · hoa hồng khi hoàn tất · phân quyền admin & khung hoa hồng · voucher, đánh giá, bảo mật cơ bản.

Kiểm tra thủ công gợi ý: đăng nhập `khach@vivia.demo` → My Stay VVDEMO001 → gửi yêu cầu; mở tab khác đăng nhập `buongphong.lotus@vivia.demo` (hoặc `quanly.lotus@…`) → Yêu cầu dịch vụ → Tiếp nhận → quay lại My Stay thấy trạng thái mới.

## Giới hạn của bản demo & lộ trình

| Hạng mục | Hiện tại | Cần làm để vận hành thật |
|---|---|---|
| Thanh toán | Sandbox, nút mô phỏng thành công/thất bại | Tích hợp cổng thanh toán (VNPay/MoMo/thẻ quốc tế), webhook, đối soát giao dịch |
| Email/SMS | Chưa tích hợp; mã xác minh tra cứu hiển thị trên màn hình (ghi rõ "chế độ demo") | Dịch vụ gửi email/SMS, mẫu thông báo |
| Hình ảnh | Đường dẫn ảnh (Unsplash) | Tải ảnh lên, lưu trữ & CDN |
| Bản đồ | Nhúng OpenStreetMap + danh sách vị trí | Bản đồ tương tác có ghim theo khách sạn |
| Pháp lý | Nội dung mẫu | Rà soát điều khoản, chính sách bảo mật, hóa đơn VAT |
| Hạ tầng | 1 tiến trình Node + SQLite | Cơ sở dữ liệu máy chủ (PostgreSQL), nhiều phiên bản, giám sát |

Giai đoạn đề xuất: (1) Website + đặt phòng + Hotel Dashboard cơ bản → (2) My Stay + yêu cầu dịch vụ → (3) Admin, đối soát, khuyến mãi → (4) tích hợp thanh toán/email thật, ứng dụng di động.
