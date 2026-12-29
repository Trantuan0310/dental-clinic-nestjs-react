# Nhật ký tiến độ

**Mục mới ghi ở CUỐI file.** Đầu phiên chỉ đọc phần cuối: `tail -60 docs/progress/session-log.md`. Phần cũ ở `archive/session-log-2026-10.md` (đến 29/10), `archive/session-log-2026-11a.md` (30/10–25/11) và `archive/session-log-2026-11b.md` (26/11–30/11), tra bằng `grep -n "^## "`. Quy tắc ghi: xem `CLAUDE.md`. Bài học làm việc: `lessons.md`.

---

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

## 2026-12-22 — PR #124 đã merge

- PR #124 squash vào main (0910800), 10/10 check xanh; nhánh đã merge lại main, cây trùng main.
- E2E `booking-clinic-time` hỏng từ 22/12 (hỏng cả trên main): lịch tuần mẫu trong `seed-clinical.ts` hết hạn 31/12/2026, test chọn ngày ≥ 10 ngày tới (sang 2027) nên không còn bác sĩ làm việc. Sửa `validTo: null`; bộ E2E đủ trên máy 122 qua, 1 bỏ qua có chủ đích.
- Việc tiếp theo (người dùng chạy trên VPS):
  - deploy từ main;
  - `DEMO_CHECK=1 bash scripts/demo-months-vps.sh` để xem dữ liệu hiện tại;
  - chạy lệnh `DEMO_FREE=... DEMO_FREE_DATE=<ngày bảo vệ>` ở mục 1.1 của `docs/10_Thesis/HUONG_DAN_THUYET_TRINH_DEMO.md`;
  - sáng ngày bảo vệ chạy lại lệnh đó với ngày hôm ấy.

## 2026-12-23 — Demo 3 phút; sửa lý do khám ở nút "Bắt đầu khám" của bác sĩ; lệnh báo tiền về một chạm

- Người dùng thấy demo 5 phút 40 quá dài. `HUONG_DAN_THUYET_TRINH_DEMO.md` (kèm Word/PDF 27 trang) đổi sang demo 3 phút: D1 check-in → D2 khám → D3 thu tiền → D4 dashboard. Có thêm:
  - bảng mốc giờ, bản 90 giây;
  - mục 5 luyện tập: bệnh nhân tập thay anh Sơn, lệnh mỗi buổi, 5 lượt bấm giờ, mẹo;
  - chuyển cửa sổ bằng Win+số;
  - tra cứu lịch sử và phân quyền chuyển sang Phụ lục 3.
- Chạy thử cả chuỗi bấm bằng Playwright trên bản sao CSDL demo (`paytest`, cục bộ). Phát hiện lỗi thật: nút **Bắt đầu khám** ở Hàng chờ của tôi (`POST /appointments/:id/start-encounter`) không chép lý do khám của lịch hẹn vào ghi chú, nên đóng phiên báo 422 (BR-MR-013) nếu bác sĩ không gõ lại; đường lễ tân thì có chép.
  - Sửa: hàm chung `startNoteFromBooking` (`medical-records/domain/booking-note.ts`), gọi ở cả hai đường.
  - Test mới hỏng khi chưa sửa, qua khi đã sửa.
- `scripts/demo-pay-vps.sh`:
  - tự tìm hóa đơn mới nhất hôm nay của bệnh nhân demo; khóa đọc trong container backend;
  - mã giao dịch `DEMO-<mã HĐ>`, nên chạy lại trả `duplicate`;
  - thử với backend cục bộ: `recorded` → hóa đơn tự **Đã thanh toán** sau ≤ 8 giây, đúng một phiếu thu; chạy lại → `duplicate`.
- Kiểm tra: tsc; 1.823/1.823 unit test; eslint không thêm lỗi; `bash -n`.
- Còn lại:
  - PR vào main (chờ người dùng đồng ý), chờ 10 check;
  - deploy;
  - người dùng tập theo mục 5.

## 2026-12-23 — PR #125 đã merge

- PR #125 squash vào main (251d723), 10/10 check xanh trên b1877ad; nhánh đã merge lại main.
- Việc tiếp theo (người dùng chạy trên VPS):
  - deploy từ main; `ls scripts/demo-pay-vps.sh` phải có file;
  - chạy lệnh dữ liệu demo (`DEMO_CHECK=1`, rồi `DEMO_FREE=... DEMO_FREE_DATE=<ngày bảo vệ>`) nếu chưa chạy;
  - tập theo mục 5 của `HUONG_DAN_THUYET_TRINH_DEMO.md`, dùng bệnh nhân tập.

## 2026-12-23 — Rà lỗi trước buổi bảo vệ (giả lập ngày 29/12 và tháng 1/2027)

- Cách thử: PostgreSQL và backend chạy với đồng hồ giả (libfaketime), giao diện là bản build production, giới hạn request như VPS, mạng trễ 120 ms. Chạy cả chuỗi demo ở 6 thời điểm (sáng, trưa, chiều, tối Chủ nhật 3/1/2027), 171 lượt trang × 3 lần, bộ test API ở 29/12 và 4/1/2027.
- Lỗi tìm được và đã sửa (nhánh `claude/trusting-gauss-8544yk`, chưa merge):
  - **F5 hai lần liền hoặc hai tab tải cùng lúc bị đăng xuất mọi nơi** (tái hiện 4/4 và 6/6): token làm mới vừa đổi bị coi là bị trộm. Nay chấp nhận trong 30 giây qua `replaced_by_token` (cột có sẵn, không cần migration).
  - Mất mạng lúc làm mới phiên bị đẩy ra trang đăng nhập; nay chỉ kết thúc phiên khi máy chủ từ chối.
  - Mất wifi lúc bấm menu ra trang trắng; nay báo "đang chờ mạng" rồi tự mở, và tải sẵn 10 trang hay dùng.
  - Bấm đúp làm hộp thoại vừa mở đã đóng.
  - Chuông thông báo dồn 99+ "hóa đơn nháp chờ phát hành" dù đã thu tiền; tác vụ 2 phút nay tự khép.
  - Thông báo "Tạo kỳ lương mới" sau khi tạo xong; nay "Đã tạo kỳ lương" (và 4 chỗ tương tự).
  - Lệnh đặt lịch demo: tự bỏ lượt tập làm dở. Lệnh dữ liệu tháng: nghỉ Tết Dương lịch 1/1/2027; bác sĩ demo chưa có lịch mẫu không làm dừng lệnh.
- `HUONG_DAN_THUYET_TRINH_DEMO.md` (Word/PDF): chọn thẻ **Chưa đến** trước khi gõ SĐT, không F5 cửa sổ Dashboard, giới hạn đăng nhập, xử lý rớt wifi, câu hỏi về phiên bị đánh cắp.
- Kiểm tra: 1.829/1.829 unit test; test API qua ở 29/12/2026 và 4/1/2027; typecheck, lint, build frontend.
- Còn lại: PR vào main (chờ người dùng), deploy trước buổi tập.

## 2026-12-24 — Dữ liệu mẫu giống phòng khám thật

- Người dùng báo nhiều trường hiển thị dữ liệu quá ảo. Kiểm tra bằng 23 câu SQL và ảnh chụp 18 trang trên bản sao CSDL demo. Trước khi sửa: nghề trái tuổi/giới (119), răng điều trị sau khi đã nhổ (28), cùng việc trên cùng răng hai lần (38), người lớn có răng sữa (26), một bệnh nhân tới 25 lượt không liên quan, chỉ 3 mẫu ghi chú, email `khachN@example.com`, mã sai thứ tự (hàng trăm), kho không có phiếu, chi phí không có lương.
- `backend/prisma/demo-cases.ts` (phác đồ các ca) và `seed-demo-realism.ts` (viết lại nội dung, một transaction, chạy lại an toàn, ~30 giây); `scripts/demo-months-vps.sh` tự chạy bước này sau cùng (`DEMO_REALISM=0` để bỏ).
  - Có thêm: nhắc tái khám 6 tháng sau cạo vôi (đặt chu kỳ cho dịch vụ CAO_VOI nếu chưa dịch vụ nào có), danh sách chờ, yêu cầu đặt lịch (dấu nhận biết: `access_token_hash` bắt đầu bằng `demo-`), cuộc gọi về kế hoạch, hồ sơ nhân sự demo, gỡ ca 24/24 đã qua.
  - Giữ ghi chú "Dữ liệu mẫu (demo)" ở bệnh nhân và email `@example.com`: để nhận biết trung thực và không gửi thư cho người lạ.
- Sau khi sửa: các mục kiểm tra về 0 (trừ 3 bệnh nhân đăng ký ngoài 6h–23h và 1 mã lệch thứ tự). Dashboard 6 tháng: vắng 6,9%, hẹn tiếp 71,5%, chấp nhận kế hoạch 74,4%, thu tiền 90,4%.
- Sửa ứng dụng: Dashboard và nhận xét AI không còn in % so với kỳ trước khi kỳ trước bắt đầu trước ngày phòng khám có lịch đầu tiên (trước đây +282%, +557%).
- Sửa lệnh dữ liệu tháng: ca mẫu đang diễn ra lúc chạy lệnh vẫn chiếm lịch bác sĩ demo, nên `demo-appointment` báo "Bác sĩ đã có lịch hẹn"; nay gỡ cả ca đó.
- Kiểm tra: 1.830/1.830 unit test; tsc; typecheck và lint frontend; giả lập 9:05 ngày 29/12: nạp dữ liệu → viết lại → đặt lịch → cả chuỗi bấm D1–D3 chạy hết 11,6 giây, không lỗi.
- Còn lại: PR vào main (chờ người dùng) gồm cả 9 lỗi ngày 23/12; deploy; chạy lệnh 3 và 4 ở mục 1.1; tính lại lương nếu đã có kỳ lương.

## 2026-12-25 — Thuế TNCN theo quy định 2026

- Trước: giảm trừ 11 triệu, 7 bậc, không trừ bảo hiểm trước thuế. Nay: giảm trừ 15,5 triệu, 5 bậc (10/30/60/100 triệu), trừ BHXH/BHYT/BHTN trước thuế.
- Cờ `deductInsurance` nằm trong cấu hình thuế, nên kỳ lương đã chụp quy định cũ không bị tính khác đi.
- Migration `069_pit_2026` đổi cấu hình mặc định cũ và kỳ DRAFT/REVIEWING từ 2026; kỳ đã duyệt/trả/khóa giữ nguyên. Đã thử trên CSDL trống.
- Kiểm tra: 1.833/1.833 unit test, tsc, eslint phần sửa.
- Chưa làm: giảm trừ người phụ thuộc; trần bảo hiểm đang là 93,6 triệu (20 × 4,68) trong khi SPEC ghi 20 × lương cơ sở.
- Còn lại: PR vào main (chờ người dùng); sau deploy bấm "Tính lương" lại cho kỳ đang nháp.

## 2026-12-25 — PR #126 đã merge

- PR #126 squash vào main (ad1e03d), 10/10 check xanh trên 1c14e72; nhánh đã merge lại main.
- Việc tiếp theo (người dùng chạy trên VPS):
  - deploy từ main (migration 069 chạy trong bước này);
  - `DEMO_CHECK=1 bash scripts/demo-months-vps.sh`, rồi `DEMO_FREE=... DEMO_FREE_DATE=<ngày bảo vệ> bash scripts/demo-months-vps.sh`;
  - bấm **Tính lương** lại cho kỳ đang nháp; tra lại mã bệnh nhân tập (mục 5.1).

## 2026-12-28 — Kiểm tra lại toàn bộ chức năng

- Kết quả: unit 1.833/1.833; test API PostgreSQL đạt; E2E 123/123; typecheck, build, lint frontend đạt (lint backend chỉ còn lỗi prettier có sẵn, CI chạy `--fix`).
- Rà 167 màn hình (3 vai trò, VI, EN, 390px) trên dữ liệu demo dựng như VPS: không lỗi API/console, không trang tràn ngang. Thử tính lương, xuất CSV/PDF, AI (trả lời theo mẫu khi không có khóa), Ctrl+K, chuỗi lệnh đặt lịch demo.
- Đã sửa (684c127, chưa merge vào main): thời lượng bác sĩ chỉ hiện "phút"; hộp thoại xóa ngày nghỉ/lịch làm việc, cảnh báo bệnh nhân chờ, "Từ giờ", cột CSV check-in thiếu giá trị; tiêu đề hồ sơ khám trên điện thoại; lịch mẫu còn trong ngày 1/1/2027.
- Còn lại (chờ người dùng quyết): PR + deploy; tab "Ước tính tháng này" còn ghi đang phát triển; dữ liệu demo làm bác sĩ có ~79 giờ làm thêm/tháng (lịch 57 giờ/tuần).

## 2026-12-28 — PR #127 đã merge (người dùng bảo không chờ CI)

- Squash vào main: d81b90b. Lúc merge các check CI còn đang chạy (chưa check nào đỏ); đã kiểm tra tại máy: unit, API, E2E 123/123, typecheck, build. Chưa thử build image Docker.
- Việc tiếp theo (người dùng chạy trên VPS): deploy, rồi `DEMO_CHECK=1 bash scripts/demo-months-vps.sh` và lệnh có `DEMO_FREE`/`DEMO_FREE_DATE`; chạy lại đổi mã bệnh nhân mẫu nên tra lại mã bệnh nhân tập.

## 2026-12-28 — Kiểm tra gensmile.online sau deploy

- Chuyển mạng phiên sang môi trường `dental-clinic-nestjs-react` (cho phép gensmile.online). Chỉ đọc, không gửi gì.
- `/health` = d81b90bd, ready ok; gói giao diện có đủ chữ đã sửa; trang chủ, đặt lịch, tra cứu tải được (máy tính, điện thoại), không lỗi; CI main 11/11 xanh.
- Ngày 1/1/2027 đóng "Tết Dương lịch"; 29/12 bác sĩ demo còn trống (lệnh DEMO_FREE đã chạy).
- Dữ liệu trên VPS cần người dùng sửa: lịch T3 của BS. Lê Quang Huy bắt đầu 00:00 (29/12 mời đặt 00:00); T2 chiều của BS. Huy và BS. Tuấn Anh tới 23:00; bác sĩ tên "Bs1"; nhóm dịch vụ thừa "Điều Trị" (Cạo vôi răng 100.000 đ).
- Chưa kiểm: các trang cần đăng nhập (admin.gensmile.online không nằm trong danh sách mạng, không có mật khẩu).

## 2026-12-28 — Lệnh dọn trang đặt lịch và chân dung bác sĩ

- `scripts/demo-polish-vps.sh` (`backend/prisma/seed-demo-polish.ts`): cắt giờ làm về 08:00–19:00 từ hôm nay, đổi "Bs1" thành BS. Trần Thu Hà, đưa cạo vôi về "Dự phòng & nha chu" 450.000 đ, gắn 4 chân dung vẽ (`backend/prisma/demo-portraits/`).
- Thử trên bản sao DB demo có tạo lại đúng các lỗi: DEMO_CHECK, chạy, chạy lại (không đổi gì); trang chủ và đặt lịch hiện đúng, không lỗi. eslint, tsc ok.
- Chưa chạy trên VPS: script cần lên `main` rồi deploy (chờ người dùng đồng ý tạo PR/merge).

## 2026-12-28 — PR #128 đã merge

- CI 10/10 xanh, squash vào `main` = 1f38d4a. Người dùng cần chạy trên VPS: deploy, rồi `DEMO_CHECK=1 bash scripts/demo-polish-vps.sh`, rồi `bash scripts/demo-polish-vps.sh`; sau đó nhờ kiểm tra lại gensmile.online.

## 2026-12-28 — Kịch bản bảo vệ 10 phút

- `docs/10_Thesis/KICH_BAN_10_PHUT.{md,docx,pdf}` (3 trang): slide 6:30, demo 3:00, kết 0:20; chuẩn bị sáng mai, phương án khi trễ/hỏng, 5 câu hỏi hay gặp.
- Kiểm tra lại lúc 16:39 giờ VN: gensmile.online vẫn chạy d81b90bd, người dùng chưa deploy 1f38d4a; lệnh deploy và demo-polish đã đưa vào mục chuẩn bị.
- 29/12: thêm vào kịch bản 10 phút tên kỹ thuật ở slide 9 và 3 câu hỏi về thuật toán, dữ liệu dị ứng (slide 9 tăng lên 55s, bớt ở slide 10–14).

## 2026-12-29 — Ca và lương cho bác sĩ demo

- `scripts/demo-doctor-vps.sh` (`backend/prisma/seed-demo-doctor.ts`): chuyển ca mẫu đã hoàn thành sang tuanstyle0310 (đủ 8 ca/ngày làm, từ 01/10 đến hôm qua), tính lương T10–12, T10 và T11 đánh dấu đã trả.
- Thử trên bản sao DB demo: chuyển 111 ca, chạy lại chuyển 0, không trùng giờ. Chưa chạy trên VPS; chưa lên `main` (lệnh VPS lấy file từ nhánh rồi xóa).
- Không chạy lại `demo-months-vps.sh` sau lệnh này (bước realism xóa chi tiết kỳ lương đã tính).
- AI lỗi trên VPS: cổng AI trả 401, khóa sai hoặc bị tắt.

## 2026-12-29 — Lệnh thay khóa cổng AI

- `scripts/ai-key-vps.sh`: hỏi khóa trên VPS, thử bằng đúng mã ứng dụng, chỉ lưu khi cổng nhận, tạo lại backend và restart web. Thử bằng cổng giả và docker giả (khóa sai không đổi gì, khóa đúng được lưu); chưa chạy trên VPS.
- Phiếu lương bác sĩ: "Đã thanh toán" chỉ hiện kỳ đã duyệt/đã trả; người dùng duyệt tay trên trang quản trị thì hiện.

## 2026-12-29 — AI trên VPS: khóa cổng mới đúng nhưng không có mô hình miễn phí

- Người dùng chạy `ai-key-vps.sh`: khóa cổng mới được nhận, mọi mô hình thử đều không dùng được (tài khoản chưa nạp tiền). Không đổi gì trên VPS.
- Lệnh đã nhận thêm khóa Google AI Studio (khóa không bắt đầu bằng `sk-`): gọi thẳng Gemini, tắt `AI_BASE_URL`. Thử bằng Google giả; chưa chạy trên VPS.
- Muốn quay lại cổng AI: bỏ dấu `#` trước `AI_BASE_URL` trong `.env.production` rồi chạy lại lệnh.

## 2026-12-29 — AI: ưu tiên mô hình Qwen

- `ai-key-vps.sh` in danh sách Qwen cổng liệt kê và thử Qwen trước (`WANT=<tên>` để ép một mô hình). Lần chạy trước không thử phần lớn Qwen vì chỉ lọc flash/mini/free. Thử bằng cổng giả; chờ người dùng chạy trên VPS.

## 2026-12-29 — Lệnh chuẩn bị demo (bảo vệ buổi chiều)

- `scripts/demo-ready-vps.sh` (`seed-demo-ready.ts`): dọn lượt tập của Dương Văn Sơn, rác dữ liệu mẫu, chuyển implant khỏi răng 37, hẹn 13:25, in ĐẠT/LỖI từng bước demo; không build lại image.
- Đã chạy cả kịch bản demo trên trình duyệt với bản sao dữ liệu (check-in → tiền về), dọn rồi chạy lại được. Chưa chạy trên VPS.
- Sửa kịch bản 10 phút: check-in nằm trong khung **Xem**; chọn "Trám răng composite" ở ô danh mục.
- Cần kiểm trên VPS: `BANK_WEBHOOK_ACTOR_EMAIL` trống thì tiền về không tự ghi.
