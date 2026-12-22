# Nhật ký tiến độ

**Mục mới ghi ở CUỐI file.** Đầu phiên chỉ đọc phần cuối: `tail -60 docs/progress/session-log.md`. Phần cũ ở `archive/session-log-2026-10.md` (đến 29/10) và `archive/session-log-2026-11a.md` (30/10–25/11), tra bằng `grep -n "^## "`. Quy tắc ghi: xem `CLAUDE.md`. Bài học làm việc: `lessons.md`.

---

## 26/11/2026 — Gộp PR #118 vào main

- PR #118 (báo cáo bản cuối, kịch bản demo, sửa lỗi giao diện và dữ liệu demo) gộp squash: main = b7d583e.
- Lần CI đầu đỏ 1/122 E2E: test còn tìm nút "Đóng encounter" sau khi Việt hóa thành "Đóng phiên khám"; sửa 2 file test, chạy lại cục bộ 7/7 đạt, CI lần hai 10/10 xanh.
- Chờ người dùng deploy trên VPS và chạy `bash scripts/demo-teeth-vps.sh`; kiểm tra `/health` commit = b7d583e.

## 27/11/2026 — Rà i18n, quyền, danh sách chờ, đặt lịch 4 bước, hồ sơ và đánh giá bác sĩ

- i18n: `check-ui-locales.mjs` quét cả khóa ghép (TypeScript checker), chạy trong `npm run lint`; E2E fixture fail khi giao diện hiện khóa thiếu. Sửa toàn bộ khóa thiếu (uiScheduling, uiWorkforce, uiPatientHistory, uiPermissions mới).
- Vai trò & quyền: tên quyền đọc được, tìm kiếm, nhóm tiếng Việt. Danh sách chờ: viết lại bằng component UI, sửa dark mode.
- Đặt lịch online 4 bước: Dịch vụ (nhóm, tìm kiếm, giá tham khảo) → Bác sĩ (kinh nghiệm, chức vụ, đào tạo, công tác, giải thưởng, sao) → Thời gian → Thông tin (placeholder, dấu * đỏ).
- Đánh giá bác sĩ: migration 067 (`DentistProfile` thêm trường hồ sơ, bảng `dentist_reviews`); bệnh nhân chấm 1–5 sao từ trang lịch sử khám (lượt đã đóng, trong 90 ngày, mỗi lượt 1 lần); quản lý ẩn kèm lý do. Seed demo: `scripts/demo-profiles-vps.sh`.
- Lỗi tự gây và đã sửa: chèn DTO giữa các decorator lớp làm `DentistsController` mất `@UseGuards` (500 khi sửa/ngừng bác sĩ) → chuyển DTO lên trên, thêm test kiểm tra guard.
- Kiểm tra: backend 1803 test đạt; frontend typecheck/lint/build đạt; E2E cục bộ 120/122 (2 lỗi do DB e2e dùng lại: kỳ lương trùng 409, lịch sử xuất kho chỉ hiện 10 dòng — CI dùng DB mới).
- Kịch bản demo mục ① cập nhật theo 4 bước (bản docx/pdf trong out-demo chưa xuất lại).
- Tiếp theo: người dùng yêu cầu thì mở PR → 10 check → gộp → deploy VPS, rồi `bash scripts/demo-profiles-vps.sh`.

## 27/11/2026 — Gộp PR #119 vào main

- PR #119 (đặt lịch 4 bước, hồ sơ và đánh giá bác sĩ, rà soát i18n) CI 10/10 xanh lần đầu, gộp squash: main = a2bf897.
- Chờ người dùng deploy trên VPS rồi chạy `bash scripts/demo-profiles-vps.sh`; kiểm tra `/health` commit = a2bf897.

## 27/11/2026 — Báo cáo: bổ sung đặt lịch 4 bước, hồ sơ và đánh giá bác sĩ, kiểm tra khóa i18n

- Ch.2: Bảng 2.4 sửa LH-04, thêm LH-09 (đánh giá bác sĩ) → 35 yêu cầu; Hình 2.6 thêm use case "Xem hồ sơ và đánh giá của bác sĩ" (extend) và "Đánh giá bác sĩ sau lượt khám".
- Ch.3: Bảng 3.1 (staff + dentist-reviews 17, booking 40, patient-history 4, tổng 343), 24 module, 71 bảng/44 enum/53 migration; 3.2.2 bảng `dentist_reviews`; 3.3.2 thêm 2 đoạn (luồng 4 bước, quy tắc đánh giá).
- Ch.4: 4.4 kiểm tra khóa i18n; 4.5.1 + Hình 4.2 chụp lại (3 màn hình điện thoại: dịch vụ, bác sĩ, hồ sơ); 4.5.5 đánh giá sau lượt khám.
- Ch.5: đơn vị 1.803 ca/92 tệp (chạy 27/11), Bảng 5.6 tổng 2.038 (LH 625, QT 189, hạ tầng 77), Hình 5.1 vẽ lại; thêm KT-LH-10. Mục 5.2.4 độ bao phủ giữ số đo 17/11. Phụ lục B thêm LH-09; Tóm tắt, Mở đầu, Kết luận cập nhật số.
- Dựng: 117 trang PDF (Mở đầu 1 … Phụ lục 96). Cần graphviz + plantuml.jar (scratchpad) + matplotlib/python-docx cho python3.13.

## 28/11/2026 — Dò lỗi tự động toàn bộ giao diện và API

- Công cụ (scratchpad, không commit): dò 57 trang × 3 vai trò × sáng/tối × máy tính/điện thoại (console, HTTP lỗi, khóa thô, chữ Anh sót, tràn ngang, nền trắng ở dark mode); dò hộp thoại (bấm nút Thêm/Sửa…, kiểm nhãn, *, placeholder, nút ngoài màn hình, gửi rỗng); dò API 144 GET + 199 route ghi với tham số/dữ liệu sai (0 lỗi 500); thử đặt lịch công khai với dữ liệu biên (đều bị chặn đúng); bản tiếng Anh tìm chữ Việt sót.
- Đã sửa: dark mode (lớp CSS dự phòng cho 352 chỗ thiếu `dark:`, `keep-light` cho QR/logo/bảng nhiệt); hóa đơn tràn ngang trên điện thoại; trang công khai gọi /auth/refresh → 401 khi chưa đăng nhập; nút Lưu/Hủy của hộp thoại dài nằm dưới mép (sticky); thông báo kiểm tra trường của trình duyệt bằng tiếng Anh → theo ngôn ngữ app; placeholder cho form nhân viên, dịch vụ, nhóm, mẫu khám, tiền sử; nhãn cho ô ghi chú, giới tính; i18n cho 9 màn hình còn chữ cứng; giờ theo múi giờ phòng khám ở trang dời lịch và trang liên kết lịch hẹn của bệnh nhân.
- Kiểm tra: frontend typecheck/lint đạt; E2E 120/122 (2 lỗi cũ do DB e2e cục bộ dùng lại).
- Chưa làm: KpiThresholdSettings/FinancialPanels song ngữ viết tay (chạy đúng, chưa qua i18n); test flow-inventory-stock-out đếm 10 dòng hiển thị (sẽ hỏng khi DB có >10 phiếu).

## 28/11/2026 — Quy chuẩn mật khẩu, i18n KPI/tài chính, test kho

- Mật khẩu: đăng nhập yêu cầu ≥6 còn đặt/đổi yêu cầu ≥8 → gom về `backend/src/auth/password-policy.ts` (8–128) + `frontend/src/lib/passwordPolicy.ts`; đăng nhập chỉ kiểm không rỗng, ≤128; trang đặt lại mật khẩu kiểm đủ quy tắc (chữ + số) trước khi gửi; bỏ `password` không dùng ở CreateUserDto. Test `password-policy.spec.ts`.
- i18n: KpiThresholdSettings, FinancialPanels (bỏ kiểu `en ? … : …`).
- E2E flow-inventory-stock-out: đếm phiếu theo `total` của API (trang chỉ hiện 20 dòng mới nhất); đạt 14 → 15.
- Kiểm tra: backend 1.806 test, frontend typecheck/lint/build đạt; E2E liên quan đạt.

## 28/11/2026 — Rà lỗi đợt 2 + cập nhật báo cáo

- Lỗi tìm và sửa: thông báo kiểm tra mặc định của class-validator bằng tiếng Anh đến tay người dùng → `common/validation-messages.ts` (exceptionFactory, nhãn tiếng Việt cho trường); ~80 thông báo lỗi tiếng Anh trong service (nhân viên, lương, ca, chi phí, đồng thuận, quyền…) → tiếng Việt; 9 nút chỉ có biểu tượng thiếu aria-label; test kỳ lương và đăng ký ca tự tránh ngày đã có khi chạy lại.
- Dò lại giao diện với lễ tân/bác sĩ trên điện thoại (sáng/tối) và hộp thoại: không còn lỗi thật (các mục còn lại là nút trong vùng cuộn, menu ngôn ngữ đang đóng, lỗi do bộ dò cố ý gửi form trống).
- Kiểm tra: backend 1.808 test (94 tệp), API 113/113 (test:isolated); frontend typecheck/lint đạt; E2E 121/122 rồi 2 test sửa đạt lại.
- Báo cáo: 3.4.1 quy tắc mật khẩu chung (+ trích [argon2]); 4.4 thông báo lỗi theo ngôn ngữ, múi giờ phòng khám, chế độ tối, nút cố định trong hộp thoại; 5.1/5.2.3 số liệu (2.043 ca, Hình 5.1 vẽ lại); KT-BM-12; 5.3.2 kiểm thử dữ liệu sai trên 343 API; 5.3.3 rà soát giao diện tự động; Phụ lục B. 120 trang PDF (đúng giới hạn).

## 28/11/2026 — Rà soát toàn bộ giao diện (đo WCAG + xem ảnh từng trang)

- Công cụ (scratchpad): audit2.cjs đo tương phản chữ/nền theo WCAG AA, chữ bị cắt, vùng chạm < 24px trên điện thoại, ảnh hỏng, chữ < 11px, tràn ngang, lỗi console; chụp ảnh 57 trang × (máy tính/điện thoại × sáng/tối) + trang công khai, xem bằng mắt.
- Trước sửa: 984 lỗi tương phản, 202 vùng chạm nhỏ, 880 chữ 10px. Sau sửa: 0 (lần đo cuối máy tính + điện thoại + công khai: 0 mục).
- Đã sửa: màu chữ phụ/số tiền/nút (Button danger/success, nền brand-500 → 600), màu chế độ tối cho chữ -500/-600; thống nhất màu nhấn (primary = brand); vùng chạm link trên điện thoại; nhật ký kiểm toán có nhãn cho mọi mã hành động/đối tượng (từ điển danh từ + động từ); breadcrumb "ID" → "Chi tiết/Sửa"; UUID ở Lịch sử khám → tên + mã BN; "Thời lượng mặc định: phút" → "—"; trang chính sách lương treo khung tải (map null); thanh công cụ danh sách lịch hẹn, tab "Hủy / vắng"; ô nhập/chọn chưa có kiểu; bảng trên điện thoại (cuộn ngang, không phình trang, ô không bẻ chữ, thông báo trống không bị cắt); nút/nhãn không bẻ dòng; tiêu đề trang chi tiết xuống hàng; kính lúp bị che; ₫ không tách dòng; thẻ vắng mặt bớt mờ; thống nhất chính tả hóa/hủy/xóa.
- Kiểm tra: frontend typecheck/lint đạt; backend 1.808 test; E2E 122/122 đạt.
- Báo cáo: viết lại 5.3.3 (đo tương phản WCAG AA, vùng chạm, kết quả 984 → 0 và 202 → 0, các lỗi đã sửa); trích [wcag], [nielsen] (25 tài liệu); vẫn 120 trang.

## 2026-11-28 — Đo giao diện lễ tân, bác sĩ, hộp thoại, đặt lịch công khai

- Đo tương phản/vùng chạm/chữ bị cắt/tràn ngang cho: lễ tân và bác sĩ (máy tính + điện thoại, sáng + tối), hộp thoại thêm/sửa trên 22 trang (quản trị, lễ tân), 4 bước đặt lịch công khai + hồ sơ bác sĩ.
- Lỗi tìm thấy và đã sửa:
  - Trên điện thoại, mọi thanh tab (inline-flex có `overflow-x-auto`) bị co về 0 do quy tắc `contain: inline-size` của bản sửa bảng lần trước (chưa deploy). Giới hạn quy tắc cho khung có bảng (`:has(> table, > div > table)`).
  - Hộp thoại "Tạo lịch hẹn" trên điện thoại: tab thứ ba bị cắt → ba tab chia đều (prop mới `listClassName` của `Tabs`); nút "Đổi" chỉ rộng 21px → thêm vùng chạm.
- 404 khi lễ tân gõ thẳng `/encounters/:id`: đúng thiết kế (chỉ có `encounter.read.basic`), không có liên kết nào dẫn tới.
- Kiểm tra: frontend typecheck/lint/build đạt; E2E lịch hẹn 13/13.

## 2026-11-28 — Đăng xuất mọi thiết bị chuyển thành thao tác quản trị

- Bỏ `POST /auth/logout-all` tự phục vụ; người dùng chỉ tự đăng xuất máy đang dùng.
- Thêm `POST /admin/users/:id/revoke-sessions` (quyền `user.deactivate`, chỉ tài khoản cấp thấp hơn, không áp cho chính mình): thu hồi mọi refresh token và ghi `users.sessions_revoked_at` (migration 068). `JwtStrategy` từ chối access token có `iat` trước thời điểm đó → hết hiệu lực ngay, không chờ 15 phút. Quản trị đặt lại mật khẩu cũng ghi thời điểm này.
- Nhật ký `LOGOUT_ALL` (người thực hiện = quản trị, đối tượng = tài khoản), hiện trong lịch sử đăng nhập của tài khoản và trang nhật ký kiểm toán.
- Giao diện: nút "Đăng xuất mọi thiết bị" + hộp xác nhận ở Quản lý người dùng (ẩn ở dòng của chính mình).
- Test: backend 1.811 đạt (thêm test revokeSessions, JwtStrategy); E2E 123/123 (thêm `session-revoke.spec.ts`). Tài liệu API `docs/05_API/auth.md`, báo cáo mục 3 (xác thực) + KT-BM-13; báo cáo vẫn 120 trang.
- Sau deploy: migration 068 chạy tự động qua `prisma migrate deploy` trong script deploy.

## 2026-11-28 — Đăng nhập không kiểm độ dài; cảnh báo không chia sẻ đường dẫn; tách tên miền quản trị

- Đăng nhập: bỏ `MaxLength` ở `LoginDto`; mật khẩu dài bất thường (>1024) coi như sai, không băm. Chỉ trả lời đúng/sai tài khoản.
- Cảnh báo "không chia sẻ đường dẫn" trong email đặt lại/thiết lập mật khẩu, email lịch hẹn có đường dẫn riêng, email trạng thái yêu cầu đặt lịch, tin đường dẫn tra cứu lịch sử (`PRIVATE_LINK_WARNING`).
- Tách tên miền: `ADMIN_DOMAIN` (để trống = một tên miền như cũ). nginx `frontend/nginx/{single,split}.conf.template`, chọn bởi `docker-entrypoint.d/18-gensmile-site.sh`; trang nhân viên mở trên tên miền chính → 302 sang `admin.`, trang bệnh nhân trên `admin.` → về tên miền chính; `admin.` có `noindex`. `staffAppUrl()` cho link gửi nhân viên (sửa email cảnh báo nhắc lịch trước đây trỏ `/booking-requests` về trang công khai). Frontend `config/sites.ts` + `SiteLink`. `CORS_ORIGIN` nhận danh sách.
- VPS: `scripts/admin-subdomain-vps.sh admin.gensmile.online` (kiểm DNS, certbot standalone vào `$TLS_CERT_DIR/admin/`, tự gia hạn, ghi `.env.production`) rồi `deploy-vps.sh`. Hướng dẫn `docs/08_Deployment/SUBDOMAIN_ADMIN.md`.
- Kiểm tra: backend 1.813 test; frontend typecheck/lint/build; nginx thật với chứng chỉ tự ký (curl + Playwright trên gensmile.test/admin.gensmile.test: landing, đăng nhập ở admin, giữ phiên khi tải lại, chuyển hướng hai chiều); chế độ một tên miền `nginx -t` đạt; E2E liên quan 10/10. Chưa build được image Docker tại chỗ (không có daemon) — CI build.

## 2026-11-29 — Tách tên miền đã chạy trên VPS

- DNS Namecheap: A `admin` → 159.195.8.95. Chứng chỉ Let's Encrypt cho `admin.gensmile.online` (hạn 27/02/2027, tự gia hạn), `ADMIN_DOMAIN` trong `.env.production`, deploy aec9e47.
- Đã kiểm tra trên VPS: `www.../login`, `/patients` → 302 sang `admin.`; `admin.../`, `/login`, `/robots.txt` 200; `admin.../booking` → 302 về `www`; chứng chỉ CN=admin.gensmile.online.
- Vướng: DNS của VPS nhớ kết quả "không có bản ghi" (tra trước khi thêm) → script dừng ở bước kiểm DNS; vượt bằng dòng tạm trong `/etc/hosts`.

## 2026-11-29 — Báo cáo: bỏ phần kể sửa lỗi, giữ bố cục cũ

- Người dùng gửi lại bản Word cũ, yêu cầu giữ bố cục bản đó (không đổi thứ tự mục). Đã hoàn lại bản viết lại theo dàn ý (lưu ở scratchpad `my-rewrite/`, không commit).
- Bỏ các đoạn kể chuyện sửa lỗi/cập nhật: 5.3.3 (đợt rà soát, 984→0, danh sách lỗi đã sửa) viết thành tiêu chí và kết quả; 3.5 sơ đồ răng "ban đầu… nhưng"; 4.4 lớp CSS dự phòng, thông báo trình duyệt. 3.4.1 cập nhật đúng quy tắc mật khẩu khi đăng nhập.
- Số liệu kiểm thử: 1.813 đơn vị (95 tệp), 113 API, 123 E2E (55 tệp), tổng 2.049; Hình 5.1 vẽ lại. Báo cáo 118 trang.

## 2026-11-29 — Kiểm tra hệ thống sau khi tách tên miền

- Lỗi: trang đăng nhập (ở `admin.`) có liên kết "Tra cứu yêu cầu" dùng điều hướng nội bộ → trang bệnh nhân hiện trên tên miền quản trị. Sửa bằng `SiteLink` + `publicHref`; thử lại với nginx thật hai tên miền: chuyển đúng sang tên miền chính.
- Log khởi động in "Swagger documentation" cả khi môi trường thật tắt Swagger → chỉ in khi bật. Phụ lục báo cáo sửa câu `/api/docs` (chỉ môi trường phát triển).
- Kiểm tra: backend 1.813 đơn vị + 113 API trên PostgreSQL (test:isolated, nguồn `dental_e2e`); frontend typecheck/lint/build; E2E 123/123; log máy chủ trong lượt E2E không có lỗi 500.

## 2026-11-29 — Kiểm tra sâu: thu hồi phiên, thư viện, API, giao diện

- Lỗi: buộc đăng xuất so `iat` theo giây → mã truy cập cấp trong cùng giây trước lệnh thu hồi vẫn dùng được tới 15 phút (gặp khi thử trên giao diện). Sửa: mã truy cập mang `issuedAtMs`; mã cũ không có thì làm tròn xuống và cũng bị từ chối. Thử 4 lần thu hồi cách đăng nhập ~50 ms: đều 401.
- Thư viện: `npm audit fix` (không lên bản lớn) vá proxy-addr (nghiêm trọng, giả mạo IP), compression, axios, follow-redirects. Còn lại cần lên bản lớn (NestJS 11+, nodemailer 10, zod 4, react-router 7, i18next) — đề xuất làm riêng.
- Không lỗi: mọi API có khai báo quyền hoặc công khai có chủ đích; 343 API với dữ liệu sai (đã và chưa đăng nhập) không lỗi 500; duyệt 168 trang × 3 vai trò + công khai không lỗi thật (2 báo nhầm: menu ngôn ngữ đóng, nút "+" trong suốt); log máy chủ sạch.
- Kiểm tra: backend 1.814 + 113 API; frontend typecheck/build; E2E 123/123. Báo cáo cập nhật số ca (2.050).

## 2026-11-29 — Bản cuối: nâng cấp thư viện, 0 lỗ hổng

- Backend: NestJS 10 → 11.2 (Express 5), @nestjs/config 4, schedule 6, swagger 11, throttler 6, event-emitter 3, jwt 11, passport 11; nodemailer 10; zod 4; bỏ gói `openai` không dùng; `overrides` cho multer, body-parser, qs, file-type, js-yaml, lodash, uuid. Sửa: kiểu `expiresIn` (jwt 11), `crypto.randomUUID` thay `uuid`, đường dẫn loại trừ `docs/{*path}` (cú pháp Express 5). `npm audit --omit=dev`: 0.
- Frontend: react-router 7, i18next 27 + react-i18next 18, zod 4, @hookform/resolvers 5. Sửa kiểu `t()` (không nhận options undefined), `useForm<input, unknown, output>` với `z.coerce`, bỏ cờ `future` của router. Thông báo lỗi biểu mẫu mặc định theo ngôn ngữ (`lib/zodMessages.ts`, khóa `uiCommon.formErrors`) — trước đây màn cấu hình lương hiện tiếng Anh. `npm audit --omit=dev`: 0.
- E2E `booking-clinic-time`: xử lý ô ngày có "+N lịch hẹn" khi chạy lại trên cùng CSDL.
- Kiểm tra: backend 1.814 + 113 API; frontend typecheck/lint/build; nodemailer 10 nạp bằng require và gửi thử được.
- E2E: kịch bản luồng dài dựa vào trang 1 của danh sách lịch hôm nay → tìm theo tên bệnh nhân trước khi chọn dòng. Toàn bộ E2E trên CSDL mới dựng như CI (`e2e_fresh`): 122 đạt, 1 bỏ qua có chủ đích (previsit-roles chỉ chạy trên `dental_e2e`, đã đạt ở các lượt trước).

## 2026-11-29 — Báo cáo: lược đồ 71 bảng, mã yêu cầu trên use case, rút gọn

- Hình 3.2 mới: lược đồ toàn bộ 71 bảng (chỉ tên bảng) theo 9 nhóm, đường nối là khóa ngoại trong nhóm; sinh bằng `sinh-luoc-do-csdl.py` từ `schema.prisma` (dot từng nhóm + ghép lưới 2 cột bằng Pillow). Các Hình 3.x sau đó tăng 1, đã sửa tham chiếu ở Chương 3 và Phụ lục B.
- Biểu đồ use case (Hình 2.x) ghi kèm mã yêu cầu (BN-01, LH-04…).
- Rút gọn theo góp ý: quy tắc mật khẩu và buộc đăng xuất (3.4.1), tên miền con (3.1, 4.6.2), ba đoạn ở 4.4, đoạn dữ liệu sai (5.3) và tiêu chí WCAG (5.3.3); bỏ KT-BM-12, KT-BM-13.
- Viết lại Tóm tắt (24 module, 343 API, 71 bảng, 1.814/113/123 ca kiểm thử); năm học 2026–2027.
- Nhật ký quá 300 dòng: mục 30/10–25/11 chuyển sang `archive/session-log-2026-11a.md`.

## 2026-11-30 — Hướng dẫn thuyết trình và demo

- `docs/10_Thesis/HUONG_DAN_THUYET_TRINH_DEMO.md` (+ docx/pdf trong `out-demo/`): Phần A nói tổng quan 5 phút (bài toán, luồng chính 6 bước, quy mô, kiến trúc, lý do chọn luồng demo), Phần B demo 9 phút theo 4 tab (bệnh nhân, lễ tân, bác sĩ, quản trị) từng bước bấm, Phần C kết; bảng nhắc nhanh một trang. Tên nút đã đối chiếu với `locales`. Chuẩn bị và câu hỏi hội đồng vẫn ở `KICH_BAN_DEMO_BAO_VE.md`.

## 2026-11-30 — Script nạp dữ liệu demo bảo vệ

- `backend/prisma/seed-demo-defense.ts` + `scripts/demo-defense-vps.sh` (`DEMO_DATE=YYYY-MM-DD`, mặc định hôm nay; `DEMO_CLEANUP=1` xóa ca mở thêm): chọn bệnh nhân demo (nam 25–60, ≥3 lần khám đã đóng, đã điều trị răng 37/36/47/46, SĐT không trùng, ưu tiên tên Sơn), thêm dị ứng Penicillin + đổi Amoxicillin cũ sang Clindamycin, bảo đảm bác sĩ demo có KHAM_TQ và TRAM_COMPOSITE, mở ca 06:00–23:30 ngày demo, hủy lịch hẹn mở/yêu cầu đặt lịch đang chờ của bệnh nhân; in SĐT, ngày sinh, răng, email tài khoản (không đụng mật khẩu).
- Thử trên `demobv`: chọn Bùi Minh Hùng, răng 37, bacsi2; chạy lại ra cùng người; API giờ trống ngày demo: bác sĩ demo 06:00–23:30 (54 khung), bác sĩ khác 08:00–19:00; "Tìm hồ sơ cũ" bằng SĐT + ngày sinh trả đúng người.
- Hướng dẫn thuyết trình thêm mục 0 "Nạp dữ liệu demo". Chưa chạy trên VPS (container không vào được VPS).

## 2026-11-30 — Mở cửa 24/24 cho buổi demo

- `scripts/clinic-hours-vps.sh 24h|normal`: sửa `CLINIC_HOURS`/`CLINIC_SUNDAY_HOURS` trong `.env.production` (giữ bản sao `.bak-…`) rồi deploy lại (giao diện đọc giờ lúc build). Ca bác sĩ demo trong `seed-demo-defense.ts` đổi thành 00:00–23:59.
- Thử cục bộ với giờ 24/24: Chủ nhật 06/12 bác sĩ demo có 95 khung 00:00–23:30; bác sĩ không có lịch vẫn NO_SCHEDULE. Chưa chạy trên VPS.

## 2026-11-30 — Cập nhật kịch bản demo theo script

- `KICH_BAN_DEMO_BAO_VE.md`: mục 3 viết lại — 3.1 ba lệnh trên VPS (deploy nhánh, `clinic-hours-vps.sh 24h`, `demo-defense-vps.sh`) thay cho các bước làm tay (chọn bệnh nhân, thêm dị ứng, mở ca, sửa env); 3.2 bốn cửa sổ Chrome profile riêng với `admin.gensmile.online`; 3.4 dọn sau buổi bảo vệ. Bỏ mục lỗi tập dượt 25/11 (đã sửa hết), số kiểm thử 1.814/113/123. `HUONG_DAN_THUYET_TRINH_DEMO.md` mục 0 dùng cùng ba lệnh. Docx/pdf xuất lại trong `out-demo/`.
- Script nạp dữ liệu: lần chạy đầu trên VPS báo "Không có tài khoản quản trị" (tra vai trò theo tên) → đã đổi sang tra theo `roles.code`; chờ người dùng chạy lại.

## 2026-11-30 — Đặt lịch 24/24: mở ca cho mọi bác sĩ

- Người dùng báo bệnh nhân chưa đặt được 24/24: giờ trống online = giờ mở cửa ∩ ca làm của bác sĩ; `clinic-hours-vps.sh 24h` chỉ mở giờ phòng khám, script cũ chỉ mở ca cho bác sĩ demo đúng một ngày.
- `seed-demo-defense.ts`: mở ca 00:00–23:59 cho mọi bác sĩ đang làm, `DEMO_DAYS` ngày (mặc định 7) từ `DEMO_DATE`; dọn lại mọi ngoại lệ cùng lý do trước khi tạo. Thử cục bộ với giờ 24/24: 4 bác sĩ, Chủ nhật 95 khung 00:00–23:30; hôm nay từ 22:30 (trước ≥ 2 giờ).
- Tài liệu demo cập nhật: phải chạy cả lệnh 2 (giờ mở cửa) và lệnh 3 (ca làm).

## 2026-11-30 — Demo: tạm bỏ quy tắc đặt online trước 2 giờ

- `clinic-hours-vps.sh 24h` đặt thêm `BOOKING_MIN_LEAD_MIN=0` (giao diện lấy số này từ API, không cần build lại phần quy tắc); `normal` trả về 120. Thử cục bộ lúc 20:24: có giờ trống từ 20:30. Tài liệu demo cập nhật lời nói và checklist.

## 2026-11-30 — Chọn bác sĩ demo

- VPS đã chạy được script: bệnh nhân Dương Văn Sơn (răng 37), 5 bác sĩ mở ca 00:00–23:59 từ 30/11 đến 06/12, giờ 24/24, đặt trước 0 phút.
- Người dùng muốn bác sĩ demo là Trần Tuấn Anh → thêm `DEMO_DENTIST` (một phần họ tên hoặc email; khớp ≠ 1 thì báo lỗi kèm danh sách bác sĩ). Bệnh nhân vẫn ưu tiên răng 37, tên Sơn, rồi người đã khám với bác sĩ đó. Thử cục bộ: chọn đúng, tên sai thì in danh sách.

## 2026-11-30 — Mọi bác sĩ nhận mọi dịch vụ (demo)

- `seed-demo-defense.ts`: gán mọi dịch vụ đang hoạt động cho mọi bác sĩ đang làm; dòng gán thêm có `effective_from = 2000-01-01` để `DEMO_CLEANUP` đóng đúng những dòng đó (`effective_to` = hôm nay). Bỏ danh sách KHAM_TQ/TRAM_COMPOSITE.
- Thử cục bộ (giờ 24/24, đặt trước 0 phút, lúc 20:48): dịch vụ 90 phút có giờ 21:00–22:15 hôm nay và 00:00–22:15 ngày mai; 30 phút tới 23:15. Dọn: gỡ 171 dòng, còn 104 dòng gốc; chạy lại không gán trùng.
- Lưu ý khi thử API giờ trống: giới hạn 30 lần/phút cho mỗi điểm cuối, vượt thì trả "Bạn thao tác quá nhanh" (dễ nhầm là không có giờ).

## 2026-11-30 — Kịch bản: đặt giờ gần, check-in thường

- Hai tài liệu demo: bước ① chọn giờ cách 10–20 phút; bước ② xác nhận ngay (quá giờ hẹn thì không xác nhận được) rồi bấm Check-in thường, check-in sớm chỉ là phương án phụ; bảng nhắc nhanh, nhật ký kiểm toán cập nhật theo.

## 2026-11-30 — Mở ca cả cho bác sĩ chưa kích hoạt

- Trang đặt lịch hiện ThS. BS Trần Tuấn Anh nhưng báo "quá gần" (ca hôm nay đã hết) → nghi tài khoản ở PENDING_SETUP nên script (lọc ACTIVE) không mở ca. Script giờ lấy mọi bác sĩ trừ DEACTIVATED và in tên từng bác sĩ được mở ca. Chờ người dùng chạy lại trên VPS.

## 2026-11-30 — Lịch hẹn đặt sẵn cho demo

- Người dùng bỏ phương án 24/24: muốn cấu hình bình thường + lịch hẹn sẵn 9h30 với BS Trần Tuấn Anh (tuanstyle0310@gmail.com). 30/11 9h30 đã qua (lúc đó ~21h) → đề xuất 01/12 9h30.
- `backend/prisma/seed-demo-appointment.ts` + `scripts/demo-appointment-vps.sh` (`DEMO_APPT_AT`, `DEMO_DENTIST`, tùy chọn `DEMO_SERVICE`, `DEMO_PATIENT`): tạo lịch CONFIRMED kèm appointment_services, gán bác sĩ KHAM_TQ + TRAM_COMPOSITE (lâu dài), hủy lịch mở khác của bệnh nhân trong ngày, báo trùng giờ; chạy lại giữ nguyên. Thử cục bộ: trùng 9h15 báo lỗi đúng; 21h30 tạo được, chạy lại không trùng. Kịch bản thêm mục 3.1b.

## 2026-11-30 — Tab cũ sau deploy tự tải lại

- Lỗi người dùng gặp: "Failed to fetch dynamically imported module …/WaitlistPage-….js" (tab mở trước deploy, tên file mới). Thêm `lib/staleChunk.ts` (bắt `vite:preloadError`, tải lại tối đa 1 lần/30 giây) và `components/RouteError.tsx` làm `errorElement` gốc (lỗi bản cũ thì tự tải lại, lỗi khác hiện thông báo vi/en có nút Tải lại). typecheck, lint (khóa i18n) và build đạt.
- "Tra cứu lịch hẹn" công khai chỉ tìm yêu cầu đặt online (`booking_requests`); lịch do lễ tân/script tạo không hiện ở đó — đúng thiết kế.

## 2026-11-30 — Lịch đặt sẵn tạo nhầm bệnh nhân

- Người dùng không tìm thấy lịch 23h theo SĐT 0909869678: script tự chọn bệnh nhân demo dị ứng Penicillin tên Sơn theo mã, mà dữ liệu mẫu có nhiều người dị ứng Penicillin → nhiều khả năng tạo cho người khác. Sửa: không có DEMO_PATIENT mà nhiều ứng viên thì dừng và in danh sách; lịch do script tạo trước đó (đánh dấu bằng lý do khám) trùng giờ thì tự hủy. Thử cục bộ đạt.

## 2026-11-30 — Lịch demo "now"; sửa chữ check-in lặp

- Lịch 9h30 01/12 không check-in được hôm nay (check-in sớm chỉ trong ngày hẹn). `DEMO_APPT_AT=now` → mốc 5 phút kế tiếp sau ít nhất 5 phút (nằm trong khung check-in 15 phút) để khám ngay.
- Nút hiện "Check-in mở lúc Check-in mở lúc 09:15 ngày 01/12.": khóa `checkInOpensDate` chỉ còn "{{time}} ngày {{date}}" (vi/en). typecheck, lint, build đạt.

## 2026-11-30 — Kịch bản demo bản chốt

- `HUONG_DAN_THUYET_TRINH_DEMO.md`: giờ làm việc bình thường; mục 0.a chuẩn bị một lần (deploy nhánh, normal, cleanup), 0.b trước demo 5–10 phút `DEMO_APPT_AT=now DEMO_DENTIST=tuanstyle0310@gmail.com DEMO_PATIENT=0909869678`; B1 khách mới đặt online cho ngày mai (✂), B2 lễ tân duyệt yêu cầu (✂) + check-in lịch hôm nay của anh Sơn; B3 bác sĩ Trần Tuấn Anh; bảng nhắc nhanh, thứ tự cắt cập nhật. Kịch bản cũ ghi phương án đang dùng là 3.1b.

## 2026-11-30 — Demo từng bước (bản ngắn)

- `docs/10_Thesis/DEMO_TUNG_BUOC.md` (+ docx/pdf): 7 bước luồng chính, chỉ thao tác và dữ liệu nhập, không lời nói; tên nút đã đối chiếu locales.

## 2026-11-30 — AI trên VPS rơi về bản mẫu

- Log: `anthropic/claude-sonnet-4.5` bị cổng xKiro ngừng (404 model_retired từ 25/11). Thử trong container: sonnet 5.5 → 403, sonnet 4 → 404; lấy `/models` rồi gọi thử: 4 mô hình `openai/gpt-6.x` trả 200. Đề xuất `AI_MODEL=openai/gpt-6.2-sol` + `up -d backend`; chờ người dùng đổi và thử "AI soạn từ ghi nhanh".

## 2026-11-30 — Kịch bản demo luồng chính + AI

- `DEMO_TUNG_BUOC.md` viết lại: Phần 1 luồng chính 7 bước có 3 chỗ AI (tóm tắt hồ sơ ở Dashboard bác sĩ, AI soạn từ ghi nhanh, AI soạn tin nhắc lịch); Phần 2 trợ lý AI dạng chat (hỏi đáp + thẻ đề xuất đặt lịch), AI nhận xét báo cáo, Dashboard. Mỗi bước AI có cách làm tay khi AI rơi về mẫu. Lưu ý: câu người dùng gõ vào trợ lý (có tên) vẫn đi tới AI; chỉ kết quả công cụ là mã P1.

## 2026-11-30 — Demo hai kịch bản

- `DEMO_TUNG_BUOC.md` tách thành Kịch bản A (luồng chính, không AI, A1–A7) và Kịch bản B (luồng chính + 5 bước AI B1–B5 chèn đúng chỗ, có bảng thứ tự và cách làm khi AI không chạy).

## 2026-11-30 — Demo: thêm lời nói từng bước

- `DEMO_TUNG_BUOC.md`: thêm dòng **Nói** cho mọi bước của kịch bản A và B (mở đầu, từng thao tác chính, lời kết riêng cho A và B). 11 trang.

## 2026-12-02 — Báo cáo: sửa theo danh sách góp ý (cấu trúc, thuật toán, hình thức)

- Cấu trúc: Chương 3 đổi chỗ — 3.2 Đặc tả chức năng (trước), 3.3 Thiết kế CSDL; thêm 3.4 Thiết kế thuật toán (tính khung giờ trống; đối chiếu đơn thuốc với dị ứng theo nhóm thuốc, Bảng 3.7); bảo mật 3.5, giao diện 3.6. Chương 4: gộp tổ chức mã nguồn vào 4.1; thêm 4.2 Cài đặt thuật toán (freeSlots, khóa tư vấn chống trùng lịch, findAllergyConflicts — trích đúng mã). Đánh lại số hình/bảng/mục Chương 3 và mọi tham chiếu (script theo thứ tự chú thích).
- Nội dung: đường dẫn gensmile.online ở Tóm tắt, Mở đầu, Kết luận; câu chữ khiêm tốn hơn (bỏ "trọn vẹn", "dùng ngay", "không bao giờ", "theo quy định hiện hành"); 1.2 thêm nhận xét riêng Open Dental, Dentrix; tài liệu nghiệp vụ mới: Luật KCB 15/2023/QH15, NICE CG19 (27 tài liệu được trích).
- Hình thức: bỏ tiêu đề "Kết luận chương" (giữ đoạn; build.py chặn kéo đoạn bằng mẫu "Chương N đã"); tiêu đề cấp 2/3 cách trên 12/9 pt; danh mục hình/bảng bỏ 3 pt giữa dòng; chữ đậm giữa câu → nghiêng (14 chỗ); bìa "Hà Nội – Năm 2026"; Hình 1.1 làm đậm nét/số răng; sửa 4 đoạn dòng cuối 1–2 chữ.
- Giữ ≤120 trang: bỏ ERD nhóm người dùng (đã có trong lược đồ 71 bảng), bỏ Hình 5.1, 5.2 (trùng Bảng 5.6, 5.7), Bảng 5.10 điểm nổi bật → đoạn văn, gộp 2 danh sách Ch.1 thành đoạn. Kết quả 120 trang; mục lục 121 mục và danh mục 71 hình/bảng đúng số trang; không còn đoạn văn có dòng cuối 1–2 chữ.

## 2026-12-04 — Báo cáo: lỗi mục lục khi mở bằng Word, rà soát toàn bộ

- Mục lục, danh mục hình/bảng dùng kiểu riêng ("Mục lục 1", "Danh mục") nên khi Word cập nhật trường (F9) sẽ dựng lại bằng kiểu mặc định, mất định dạng; số trang điền sẵn theo LibreOffice có thể lệch khi Word dàn trang khác. Sửa build.py: dùng kiểu chuẩn "toc 1/2/3" và "toc 9" (danh mục dùng \t "hình,9"/"bảng,9").
- Khối mã: phông Consolas (pandoc) không có trên Linux nên chú thích tiếng Việt vỡ dấu trong PDF → Courier New (Liberation Mono khi dựng); dòng mã ≤66 ký tự (không còn xuống dòng lộn xộn), kể cả Phụ lục A.
- Rà soát: tham chiếu hình/bảng/mục đều đúng; số liệu nhất quán giữa các chương; sửa "tự do do", "địa chỉ chỉ" (→ địa chỉ IP); "Đầu vào/Đầu ra" cùng in nghiêng; danh mục viết tắt thêm CSV, NSAID, PDF. Mục lục 121 mục + 71 hình/bảng đúng số trang; 120 trang.

## 2026-12-04 — Danh mục hình, bảng bị "co lại"

- Hai nguyên nhân: (1) danh mục dùng giãn 0 pt giữa dòng (đặt hôm 02/12 để giữ 120 trang) nên sít hơn mục lục; (2) bước co chữ (`tighten`) nhận đoạn bằng 40 ký tự đầu, chú thích hình dài (3.20, 4.2, 4.10) bị co thì dòng cùng tên trong danh mục cũng bị co (w:spacing −10). Sửa: danh mục giãn 3 pt như mục lục; `tighten` bỏ qua kiểu "toc *".
- Bù 1 trang: rút gọn đoạn cuối Phụ lục A (cập nhật, khóa bí mật, tài liệu API) và căn thẳng cột chú thích trong khối lệnh. 120 trang; mục lục, danh mục đúng số trang.

## 2026-12-11 — Slide bảo vệ

- Làm bộ slide bảo vệ (16 slide, artifact Slides, màu thương hiệu GenSmile, font Be Vietnam Pro): bìa, bài toán, mục tiêu, luồng chính, quy mô, kiến trúc, CSDL, thuật toán, 4 slide luồng có ảnh chụp giao diện thật, bảo mật + AI, kiểm thử, kết quả, demo/cảm ơn. Mỗi slide có ghi chú lời nói; tổng ~10 phút nói + demo.
- Slide nằm trong artifact (không nằm trong repo). Nội dung đối chiếu với báo cáo (số liệu kiểm thử, hạn chế ở Kết luận).
- Tiếp theo: người dùng xem lại slide, tải PPTX/PDF nếu cần, tập nói theo ghi chú.

## 2026-12-12 — Slide bảo vệ (bản PowerPoint)

- Slide làm lại theo giao diện GenSmile: bìa là màn hình đăng nhập, mỗi slide nội dung có menu trái, thanh trên, tab trong trang.
- Bản Slides (artifact) giữ để xem/xuất; trình chiếu Slides chặn liên kết trong slide nên làm thêm bản PowerPoint.
- PowerPoint `GenSmile-bao-ve.pptx` (16 slide) dựng từ HTML: chữ là hộp chữ thật (sửa được), khung là shape, ảnh chỉ cho ảnh chụp/sơ đồ/logo; menu và tab có vùng bấm nhảy slide; chuyển trang Morph (menu đứng yên, ô chọn và vạch tab trượt); hiệu ứng xuất hiện theo loại nội dung (trượt lên, phóng nhẹ ảnh, quét trái sang cho dòng bảng); ghi chú lời nói trong Notes.
- Font Be Vietnam Pro: cần cài trên máy chiếu hoặc nhúng font (File → Options → Save → Embed fonts).
- File sinh ra nằm ngoài repo (không commit).
- 2026-12-13: sắp lại 16 slide theo khung báo cáo (Mở đầu, Chương 1–5, Kết luận, Demo); menu trái là các phần của báo cáo, đường dẫn ghi "Chương N". Chương 4 đi đúng thứ tự kịch bản demo A. Chuyển trang đổi sang mờ nhanh 0,35 s; ô menu và vạch tab trượt bằng hiệu ứng riêng (đặt ở vị trí slide trước rồi trượt tới).
- 2026-12-17: slide 18 trang — tăng cỡ chữ ~15–20%; "Lý do" thành 5 gạch đầu dòng theo Mở đầu mục 1; Chương 1 tách 2 tab (điểm mạnh/tồn tại của sổ sách, Open Dental–Dentrix, SimplyDent; bảng so sánh rút từ Bảng 1.1); thêm slide CSDL (lược đồ 71 bảng + số bảng 9 nhóm lấy từ `sinh-luoc-do-csdl.py`). Cập nhật bản Slides, bản HTML và 2 file PowerPoint.

## 2026-12-18 — Rà soát tốc độ, lỗi ẩn và giao diện

- Đo trên app chạy cục bộ với dữ liệu demo (500 bệnh nhân, 3.864 lịch hẹn): bật log SQL, gọi lần lượt 90 API. Trung bình 8,2 câu SQL/request, trong đó 5 câu chỉ để xác thực JWT (users → user_roles → roles → role_permissions → permissions).
- f85c2b8: JwtStrategy gộp thành 1 câu SQL (JOIN + array_agg); giữ kiểm tra khóa tài khoản, vai trò xóa mềm (A6-22), thu hồi phiên theo ms. Tập quyền của 7 tài khoản trùng khớp cách cũ (cả khi xóa mềm 1 vai trò). Đo: /notifications/unread-count p50 9,3 → 3,8 ms (104 → 248 rps; 10 luồng 351 → 887 rps); dashboard-kpis 19,9 → 15,0 ms.
- Lỗi ẩn đã sửa (kèm test hồi quy): trợ lý AI tính ngày khám gần nhất và ngày phát hành hóa đơn theo UTC, lùi 1 ngày nếu rơi vào 00:00–06:59 (f85c2b8); mã bệnh nhân lấy năm UTC nên bệnh nhân tạo trước 7h sáng 1/1 ra mã năm cũ (7ef4e53); 3 trang công khai (quên/đặt lại mật khẩu, hủy nhận email) thiếu h1 (giao diện không đổi).
- Không thấy lỗi: promise không await (chạy lint có kiểu), mã hóa đơn/bệnh nhân dùng sequence, index đủ cho các truy vấn chính, ngày tháng ở frontend đều tính theo ngày phòng khám.
- Giao diện: quét 51 trang ở desktop và điện thoại (admin), vai trò bác sĩ, lễ tân, giao diện tối, tiếng Anh, 9 trang công khai. Kết quả: không lỗi console hay API, không tràn ngang, không chữ NaN/undefined, không chữ thiếu tương phản, bản tiếng Anh không sót nhãn; trang không có quyền chuyển /403 mà không gọi API.
- Test: backend 1.818/1.818; E2E 119 qua, 1 bỏ qua, 3 hỏng do giới hạn 5 lần đăng nhập/phút (chạy lại riêng: 3/3 qua); tsc, lint, build frontend xanh.
- Đề xuất, chưa làm:
  - Gói JS chính 412 KB (130 KB gzip), khoảng 44% là chuỗi tiếng Việt: tách theo màn hình nếu cần trang đặt lịch nhẹ hơn.
  - Dashboard gọi 22 API song song (~210 ms khi máy chủ đã chạy ấm): có thể gộp lại.
  - dashboardKpis tải lịch hẹn vào JS để tính: chuyển sang SQL khi dữ liệu lớn.
- Chưa có PR, chưa deploy: các sửa lỗi nằm trên nhánh claude/trusting-gauss-8544yk.
- 2026-12-19: PR #123 (nhánh này → main) đủ 10/10 check xanh, đã squash merge (`347b845`). Nhánh đã merge lại main (cây trùng main). Còn lại: người dùng chạy lệnh deploy trên VPS.

## 2026-12-22 — Dữ liệu demo tháng 10/2026–01/2027, kịch bản bảo vệ 18 slide

- Phát hiện trên DB demo (cùng script với VPS, nạp ~25/11): các lịch "sắp tới" của lần nạp cũ đã qua ngày và bị hệ thống tự đánh vắng: T11 vắng 16,7%, T12 vắng 100% (150 lịch), không có ca khám xong. Ngoài ra có 154 hóa đơn nháp bỏ quên (149 hóa đơn 0đ) và 20 cặp lịch cùng bệnh nhân trùng giờ.
- `backend/prisma/seed-demo-months.ts` + `scripts/demo-months-vps.sh` (sao lưu CSDL trước; `DEMO_CHECK=1` chỉ kiểm tra; `DEMO_FREE`/`DEMO_FREE_DATE` giữ trống bác sĩ demo; không đụng bệnh nhân 0909869678):
  - Lịch mẫu đã qua còn treo hoặc vắng oan: phần lớn chuyển thành khám xong, đủ hồ sơ.
  - Cặp trùng giờ: dời ca sau sang giờ trống cùng hồ sơ.
  - Lấp 3–4 lịch/ca theo giờ làm thật: tránh Chủ nhật, nghỉ phép, ngoại lệ mở 24/24 khi tập dượt.
  - Thêm kế hoạch điều trị, chi phí tháng, sơ đồ răng.
- Thử trên bản sao `demobv`:

  | Tháng | Khám xong | Vắng | Sắp tới | Doanh thu |
  |---|---|---|---|---|
  | 10/2026 | 681 | 6,8% | — | 724 tr |
  | 11/2026 | 643 | 5,7% | — | 988 tr |
  | 12/2026 | 461 (đến 22/12) | 4,2% | 228 | 521 tr |
  | 01/2027 | — | — | 723 | — |

  12 phép kiểm chất lượng đều 0; chạy lại chỉ thêm ~10 lịch. Chỉ số 6 tháng: vắng 6,8%, có hẹn tiếp 98,1%, đồng ý kế hoạch 83%, chờ 5 phút, hủy sát giờ 2,8%, thu tiền 91,2%; tháng 12 cả 6 chỉ số đạt mục tiêu.
- `HUONG_DAN_THUYET_TRINH_DEMO.md` viết lại thành kịch bản chính, kèm Word/PDF trong `out-demo/`:
  - chuẩn bị VPS và trình duyệt;
  - lời nói 18 slide (8:30);
  - demo D1–D5 bấm-nói (5:40);
  - nhắc nhanh, cắt giờ, câu hỏi.
- `KICH_BAN_DEMO_BAO_VE.md` và `DEMO_TUNG_BUOC.md`: deploy từ main; đường tới ô tìm lịch hẹn phải qua **Xem dạng bảng**.
- Kiểm tra: tsc, 1.819/1.819 unit test, eslint script mới.
- Còn lại:
  - đưa script lên main (PR, chờ 10 check);
  - deploy;
  - chạy `DEMO_FREE=tuanstyle0310@gmail.com DEMO_FREE_DATE=<ngày bảo vệ> bash scripts/demo-months-vps.sh` trên VPS.
