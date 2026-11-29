# Nhật ký tiến độ

**Mục mới ghi ở CUỐI file.** Đầu phiên chỉ đọc phần cuối: `tail -60 docs/progress/session-log.md`. Phần cũ (đến 29/10/2026) ở `archive/session-log-2026-10.md`, tra bằng `grep -n "^## "`. Quy tắc ghi: xem `CLAUDE.md`. Bài học làm việc: `lessons.md`.

---

## 30/10 — Ba chức năng AI cho ba vai trò (soạn nháp)

- Người dùng chọn 3 chức năng: bác sĩ **ghi nhanh thành ghi chú khám**, lễ tân **soạn tin nhắn nhắc lịch / mời tái khám / trả lời khách**, quản lý **nhận xét báo cáo**.
- Nguyên tắc: AI chỉ soạn nháp; lưu ghi chú hay gửi tin vẫn qua chức năng thường. Không thêm quyền, không migration.
- **Backend** (`backend/src/ai/`):
  - `AiModel` dùng chung cấu hình với tóm tắt hồ sơ (`AI_BASE_URL` hoặc Gemini);
  - `AiAssistService` có 3 hàm, mỗi hàm có câu trả lời dự phòng khi chưa cấu hình hoặc AI lỗi;
  - endpoint `POST /ai/drafts/clinical-note` (`clinical_note.write`, phiên của mình, đang mở), `POST /ai/drafts/message` (`appointment.read.any` / `recall.*`), `GET /ai/report-commentary` (`report.revenue.read`, lưu đệm 1 giờ);
  - tin nhắn: mô hình viết `{ten}`, máy chủ điền "chị Lan" / "anh Minh", nên mô hình không thấy tên và SĐT; nhận xét báo cáo chỉ gửi số tổng;
  - nhật ký `AI_NOTE_DRAFTED`, `AI_MESSAGE_DRAFTED`;
  - `ReportsModule` export `ReportsService`.
- **Frontend** (`features/ai/`, locale mới `uiAi`):
  - tab Ghi chú: nút "AI soạn từ ghi nhanh", sửa 4 phần rồi "Thêm vào ghi chú" (nối từng phần qua `appendNote`);
  - ngăn chi tiết lịch hẹn và trang Nhắc tái khám: "AI soạn tin", 2 tab (nhắc / trả lời khách), nút Sao chép, Mở Zalo, Gọi;
  - trang Báo cáo: thẻ "AI nhận xét kỳ báo cáo", chỉ gọi khi bấm.
- Tài liệu: `docs/05_API/ai.md` §8 (BR-AI-006..008), hướng dẫn bác sĩ, lễ tân, quản trị.
- **Kiểm:**
  - backend tsc, eslint, 1568 test (16 test mới `ai-assist.service.spec.ts`);
  - frontend typecheck, eslint, locales, build;
  - chạy thật với một gateway giả lập kiểu OpenAI: ghi chú lưu được và hiện trên tab, tin nhắc lịch điền đúng "chị Dung", nhận xét báo cáo hiện; kiểm prompt gửi đi không chứa tên, SĐT.
- Lỗi tìm ra khi chạy thử và đã sửa: tab "Trả lời khách" mở từ lịch hẹn chào "quý khách" vì bỏ qua lịch hẹn. Nay trả lời cũng lấy khách của lịch hẹn hoặc lượt tái khám (thêm test).
- E2E mới `ai-assist.spec.ts` (thẻ nhận xét trên trang Báo cáo, đường dự phòng vì CI không có AI). Chưa chạy được trên máy (phiên bản Playwright của repo khác bản cài sẵn), để CI chạy.
- Production: cần `AI_BASE_URL`/`AI_API_KEY`/`AI_MODEL` (hoặc `GEMINI_API_KEY`) trong env để dùng AI thật; thiếu thì cả 3 nút vẫn chạy bằng bản mẫu.

## 05/11/2026 — Viết lại kịch bản demo (DEMO_SCRIPT.md v2.0)
- `docs/10_Thesis/DEMO_SCRIPT.md` viết lại theo cốt truyện một bệnh nhân đi hết vòng, qua 3 vai (lễ tân, bác sĩ, quản lý).
- Thêm các tính năng mới: AI soạn ghi chú/tin nhắn/nhận xét báo cáo, chỉ số vận hành, heatmap công suất, QR VietQR, webhook ngân hàng (kèm lệnh PowerShell mô phỏng), Điều trị chờ đặt lịch, hẹn tiếp khi thu tiền.
- Thêm: dữ liệu cần dựng sẵn, cấu hình cần bật, phương án dự phòng, bản rút gọn 15 phút (mục ⏱), bảng câu hỏi hội đồng, số liệu mới (1.639 test backend, 108 test PostgreSQL, 38 E2E, 124 quyền).
- Chỉ sửa tài liệu, không cần chạy test hay deploy.

## 05/11/2026 — Trợ lý AI dạng chat (nhân viên)
- Người dùng chọn làm bot chat bản nhỏ: tra cứu + đặt lịch có xác nhận, 5 công cụ.
- **Backend** (`backend/src/ai/assistant/`): `AiChatService` chạy vòng lặp tối đa 4 lần gọi công cụ bằng JSON (`{"tool","args"}` / `{"reply"}`), dùng chung `AiModel` nên chạy với cả cổng OpenAI/Anthropic lẫn Gemini. Công cụ: `find_patient`, `free_slots`, `pending_treatments`, `unpaid_invoices`, `propose_appointment`; mỗi công cụ bọc service sẵn có với quyền của người dùng, công cụ thiếu quyền bị ẩn.
- Riêng tư: kết quả công cụ dùng mã ref `P1..`, mô hình không thấy tên/SĐT; trình duyệt điền tên. Bot chỉ tạo **thẻ xác nhận**; endpoint `POST /ai/assistant/actions/create-appointment` mới tạo lịch (qua `AppointmentsService.create`) khi người dùng bấm. Nhật ký `AI_ASSISTANT_CHAT`, `AI_ACTION_EXECUTED`. Giới hạn 20 lượt/phút.
- **Frontend**: `features/ai/AssistantChat.tsx` (nút nổi trong `AppShell`, ví dụ câu hỏi, thẻ xác nhận), locale `uiAi.assistant`.
- Tài liệu `docs/05_API/ai.md` §9 (BR-AI-009..012); `DEMO_SCRIPT.md` thêm mục 5.4 và câu hỏi hội đồng.
- **Kiểm:** backend tsc, eslint, 1653 test (14 test mới `ai-chat.service.spec.ts`); frontend typecheck, eslint, locales, build. Chạy thật với cổng giả lập: hỏi "ai chưa đặt lịch" ra danh sách, "đặt lịch cho chị A ngày mai" ra thẻ, bấm Xác nhận tạo được lịch; kiểm log gửi mô hình không chứa tên/SĐT. E2E mới `ai-assistant.spec.ts` (đường dự phòng, CI không có AI).
- Chưa thử với mô hình thật trên VPS: mô hình thật có thể đôi khi trả JSON lệch; khi đó bot trả "chưa trả lời được", không làm hỏng chức năng khác. Nên thử vài câu trên VPS trước buổi bảo vệ.
- CI E2E đỏ ở `flow-treatment-plan.spec.ts`: nút nổi "Trợ lý AI" (góc phải dưới) che nút "Lưu" của trang. Sửa: nút mở trợ lý chuyển lên thanh header (`AssistantButton`, trạng thái ở `stores/assistantStore.ts`), không còn nút nổi che nội dung; khung chat chỉ hiện khi bấm mở.

## 05/11/2026 — B1: thêm 2 chỉ số vận hành (hủy sát giờ, tỷ lệ thu)
- Thẻ "Chỉ số vận hành" từ 4 lên 6 chỉ số. **Hủy sát giờ:** lịch khách hủy trước giờ hẹn dưới 24 giờ ÷ tổng lịch (bỏ lịch phòng khám tự hủy), mục tiêu ≤ 5%. **Tỷ lệ thu:** đã thu ÷ doanh thu điều trị của kỳ (cùng cơ sở với báo cáo, tối đa 100%), mục tiêu ≥ 95% (đề xuất). Công suất ghế tổng đã có ở heatmap nên không thêm vào thẻ.
- `ReportsService.revenueAndCollected` (public), `isLateCancel`, 2 hàm trong `PracticeMetricsService`; test mới; locale vi/en; cập nhật DEMO_SCRIPT mục 5.1 và kế hoạch cải tiến.

## 05/11/2026 — B3: phễu bệnh nhân
- Thẻ **Hành trình bệnh nhân** trên Dashboard: đặt lịch → đã đến → đã khám → đã thanh toán đủ → có lịch hẹn tiếp; mỗi bước là tập con của bước trước (thanh không bao giờ dài hơn bước trước); lọc theo nguồn đặt lịch khi có từ 2 nguồn trở lên. Lịch do phòng khám tự hủy không tính; "có lịch hẹn tiếp" chỉ xét bệnh nhân đã thanh toán đủ.
- Backend: `patientFunnel` (hàm thuần) trong `practice-metrics.ts`, `PracticeMetricsService.patientFunnel`, `GET /billing/reports/patient-funnel` (`report.revenue.read`), 6 test mới. Frontend: `features/dashboard/funnelCard.tsx`, locale `uiEntry.dashboard.funnel`, E2E `patient-funnel.spec.ts`.
- Chạy thật trên dữ liệu demo 6 tháng: 96 → 96 → 96 → 64 → 9; không lỗi console/API. Thêm: E2E trợ lý AI trước đó mở `/dashboard` (404 nhưng vẫn có header); sửa thành `/`.
- Chưa làm trong B3: thác nước tài chính, small multiples theo bác sĩ, thanh chồng tuổi nợ.

## 08/11/2026 — Rút kinh nghiệm và tối ưu cách làm việc
- Xem lại các phiên #87 đến #95: tốn token nhiều nhất ở (1) quy tắc "đọc cả nhật ký" (105 KB), (2) gọi kiểm tra CI lặp lại, (3) kéo log Playwright 330 dòng, (4) vòng chạy thử trình duyệt phải dựng tay mỗi lần, (5) một vòng CI hỏng vì nút nổi che nút Lưu.
- Làm: chuyển nhật ký cũ (đến 29/10) sang `docs/progress/archive/session-log-2026-10.md` (nhật ký còn khoảng 8 KB, mục mới ghi ở cuối, đầu phiên chỉ `tail -60`); viết `docs/progress/lessons.md` (tiết kiệm token, quy trình PR/CI, chạy thử trình duyệt, lỗi hay gặp, bảo mật, giao tiếp); thêm `scripts/dev-local.sh start|stop` (Postgres + backend + vite, dừng theo nhóm tiến trình); cập nhật `CLAUDE.md` (đọc `tail`, mục "Rút kinh nghiệm" với lệnh deploy và quy trình PR).
- Chỉ tài liệu và script phát triển, không đổi mã ứng dụng.
- Backend Tests đỏ ở PR #96 (chỉ tài liệu) vào Chủ nhật 08/11: `futureSlot()` trong `booking.service.spec.ts` chọn "ngày mai 10:00", trùng đúng phút đầu tiên được đặt online khi chạy vào Chủ nhật (mở cửa Thứ hai 08:00 + 2 giờ chờ tối thiểu) nên 8 test đặt lịch công khai hỏng. Sửa: chọn ngày làm việc cách ít nhất 3 ngày. Không đổi mã ứng dụng.

## 08/11/2026 — Bot chat: mở rộng công cụ tra cứu; sửa cấu hình AI trên VPS
- VPS: bot báo "Trợ lý AI đang không phản hồi". Log: cổng xkiro trả 403 cho `anthropic/claude-haiku-5.5` (chỉ nhận công cụ chính thức của Anthropic). Chạy thử mọi mô hình từ trong container: `anthropic/claude-sonnet-4.5`, `anthropic/claude-sonnet-4`, họ gemini-flash, gpt đều 200. Đề xuất `AI_MODEL=anthropic/claude-sonnet-4.5`. Cải chính: trước đó ghi "AI trên VPS chạy thật" chỉ dựa vào dòng log cấu hình, không phải một lần gọi thành công; tóm tắt hồ sơ và ba chức năng soạn nháp có thể đã rơi về bản mẫu.
- Người dùng nhận xét bot "hỏi được ít vấn đề quá". Thêm 4 công cụ chỉ đọc: `appointments_on` (lịch hẹn theo ngày, buổi, bác sĩ, trạng thái, bệnh nhân), `dentist_hours` (ca làm), `waiting_now` (hàng chờ), `report_summary` (số tổng, cần `report.revenue.read`). Vẫn dùng mã ref cho bệnh nhân. Constructor `AiChatService` thêm `ReportsService`.
- Kiểm: tsc, eslint, 58 test AI (5 test mới); chạy thật trên service với cổng giả lập (4 công cụ trả đúng dữ liệu, không lỗi). Ví dụ gợi ý trong khung chat có thêm 2 câu.

## 15/11/2026 — Gộp Điều trị với Sơ đồ răng, hàm dạng cung
- Kéo `main` mới (`001ef6c`, PR #98–#114 do phiên khác làm: Đợt 1–4 của kế hoạch 15 ngày đã có trên `main`). Nhật ký này chưa có mục cho các PR đó.
- Yêu cầu người dùng: nghiệp vụ điều trị gộp chung với sơ đồ răng; bấm răng nào thì thấy lịch sử điều trị răng đó; hàm răng vẽ như ở landing page.
- Làm (chỉ frontend): hình học cung răng tách ra `frontend/src/lib/toothArch.ts` (landing và hồ sơ khám dùng chung; thêm cung răng sữa bên trong cho trẻ em). `DentalChart.tsx` vẽ SVG dạng cung, tô màu theo tình trạng, chấm đánh dấu răng có điều trị trong phiên. `ToothPanel.tsx` mới cạnh sơ đồ: tình trạng + ghi chú (sửa tại chỗ, vẫn tự lưu/hoàn tác), điều trị trong phiên, các lần điều trị trước (dùng `useToothHistory`), nút "Thêm điều trị cho răng này", liên kết mở hồ sơ răng đầy đủ (drawer cũ). Tab "Sơ đồ răng" bỏ; tab `treatments` đổi tên "Điều trị & sơ đồ răng", chứa sơ đồ + danh sách điều trị. Phiên đã đóng vẫn bấm răng xem lịch sử (chỉ đọc). Bỏ ô tìm răng, hai modal răng cũ; dãy lọc tình trạng kiêm chú giải và số đếm.
- Kiểm: typecheck, eslint, locales, build; chạy thật trên dữ liệu demo (chọn răng 36 thấy lần điều trị trước, đổi tình trạng tự lưu, form thêm điều trị điền sẵn số răng, phiên đã đóng chỉ đọc, trẻ em 52 răng, 390px không tràn ngang, landing vẫn 32 răng). `scripts/check-clinical-ui.mjs` không chạy được ở máy này (thiếu trình duyệt của Playwright bản repo), để CI kiểm.
- E2E `ui-demo-regressions.spec.ts`: đổi tên tab theo chữ mới.

## 15/11/2026 — Tối ưu: lịch sử theo răng một lần gọi, tải tiếng Anh khi cần
- **Lịch sử một răng:** trước đây `useToothHistory` tải danh sách phiên khám rồi gọi chi tiết từng phiên (tối đa 50 request mỗi bệnh nhân). Thêm `GET /patients/:id/teeth/:fdi/history` (`PatientsProxyController.toothHistory`, quyền `encounter.read.any|own`, cùng phạm vi bác sĩ như lịch sử phiên khám, ghi audit `proxy.medical_records.read` kind `tooth-history`): một truy vấn, chỉ lấy điều trị có số răng đó (`array_contains`) và mục sơ đồ của răng đó, bỏ phiên đã hủy, tối đa 100 phiên. Hook frontend gọi một lần; thêm/sửa/xóa điều trị làm mới khóa `['patients', id, 'tooth-history']`. 3 test mới.
- **Gói chữ giao diện:** chữ tiếng Anh tách sang `frontend/src/locales/en/*.ts` (+ `en/index.ts`), chỉ tải khi chọn English (`loadLocale` trong `locales/index.ts`, `localeStore.setLocale` chờ tải xong mới đổi). File JS chính 540 KB → 384 KB (gzip 156 → 109 KB). `scripts/check-ui-locales.mjs` ghép file `en/` vào khi kiểm. Lưu ý: `import('./en')` bị Vite hiểu là `en.json`, phải viết `./en/index`.
- **Kiểm:** backend tsc, eslint, 1781 test; frontend typecheck, eslint, locales, build. Chạy thật: bấm răng chỉ còn 1 request lịch sử; drawer hồ sơ răng vẫn đúng; đổi VI↔EN bằng menu và mở lại trang với EN đã lưu đều đúng. E2E chạy ở máy này không được (global setup cần DB E2E riêng), để CI kiểm.

## 15/11/2026 — PR #115 đã merge; sơ đồ răng mẫu cho demo, bớt hỏi server khi tab ẩn, cập nhật kịch bản demo
- PR #115 (gộp điều trị + sơ đồ răng, API lịch sử một răng, tải tiếng Anh khi cần) merge `a3eb516`; người dùng đã deploy. Lỗi E2E giữa chừng: chọn English rồi tải lại ngay thì mất lựa chọn, sửa bằng lưu ngôn ngữ ngay khi bấm.
- **Sơ đồ răng mẫu:** dữ liệu demo trước đây không có sơ đồ răng (mọi răng "bình thường"). `backend/prisma/seed-demo-charts.ts`: với mỗi bệnh nhân demo (`notes = 'Dữ liệu mẫu (demo)'`), đi qua các lần khám đã đóng theo thứ tự, đánh dấu răng đã làm theo loại dịch vụ (trám/tủy → đã hàn, bọc sứ → bọc mão, implant, nhổ → đã nhổ) và ghi sơ đồ cho từng lần khám. Chỉ ghi lần khám chưa có sơ đồ, giữ sơ đồ do bác sĩ ghi; chạy lại an toàn. `seed-demo-clinic.ts` gọi ở cuối; VPS đã có dữ liệu thì chạy `bash scripts/demo-charts-vps.sh`. 2 test mới. Thử trên DB demo mới: 2256 sơ đồ / 351 bệnh nhân, chạy lại ghi 0; giao diện hiện màu và lịch sử theo răng.
- `usePendingBookingCount`: bỏ `refetchIntervalInBackground` (tab ẩn không hỏi server mỗi phút; khi mở lại tab tự làm mới).
- `DEMO_SCRIPT.md`: mục 3.3 theo màn hình mới; số liệu: khoảng 340 endpoint, 133 mã quyền, khoảng 1.780 test backend, khoảng 100 test PostgreSQL, 121 E2E; thêm dòng chuẩn bị sơ đồ răng mẫu.

## 15/11/2026 — Bệnh nhân tra cứu lịch sử khám (mục tiêu 5 của phiếu giao đề tài)
- Người dùng gửi phiếu giao đề tài: mục tiêu có "tra cứu lịch sử khám dễ dàng" và "X-quang". Quyết định: bỏ X-quang (ghi vào hướng phát triển), làm tra cứu lịch sử cho bệnh nhân.
- Thiết kế bảo mật: không có tài khoản bệnh nhân; xem bằng **đường dẫn có token** (hiệu lực 7 ngày, CSDL chỉ lưu SHA-256). Nhân viên cấp ở hồ sơ bệnh nhân (nút "Gửi link tra cứu lịch sử", gửi email + SMS/Zalo nếu bật, hiện link để sao chép). Bệnh nhân tự xin qua `/tra-cuu-lich-su` bằng SĐT: link gửi tới email/SĐT trong hồ sơ, màn hình luôn trả một câu giống nhau (không dò được ai là bệnh nhân); SĐT phải là của chính bệnh nhân (giám hộ chỉ với trẻ không có SĐT).
- Backend: module `patient-history` (service, 2 controller), migration `066_patient_history_links`, template tin nhắn `HISTORY_LINK` (`ZALO_ZNS_TEMPLATE_HISTORY_LINK`), audit `PATIENT_HISTORY_LINK_ISSUED`, `PATIENT_HISTORY_VIEWED`; 5 test. Frontend: `features/patient-history/` (trang xin link, trang xem lịch sử: lịch hẹn sắp tới, các lần khám + điều trị/răng + đơn thuốc, kế hoạch điều trị có tiến độ, hóa đơn), nút ở `PatientDetailPage`, link ở landing; locale `uiPatientHistory`; E2E `patient-history.spec.ts`. Tài liệu API `docs/05_API/patients.md` §7 (kèm API lịch sử một răng còn thiếu).
- Kiểm: backend 1788 test, tsc; frontend typecheck, eslint, locales; chạy thật trên DB demo: cấp link (gửi email mock), mở trên điện thoại 390px (19 lần khám, không tràn ngang), token sai báo hết hạn, xin bằng SĐT lạ trả câu chung.

## 15/11/2026 — Báo cáo đồ án: viết xong Chương 4, 5, Kết luận, Phụ lục; sửa E2E đỏ của PR #117
- **Báo cáo** (`docs/10_Thesis/bao-cao/`): Chương 4 (môi trường, cấu trúc mã, đoạn mã phân quyền/khóa tư vấn/lịch sử răng, 29 hình giao diện chụp từ hệ thống chạy thật, CI 10 bước, triển khai), Chương 5 (3 tầng kiểm thử, 4 bảng ca kiểm thử lấy từ test thật, đo API trên máy chạy thử: trung vị 12–46 ms, bảng đối chiếu mục tiêu phiếu giao đề tài, hạn chế), Kết luận, Phụ lục A–C. `build.py`: khối mã căn trái, bỏ phông theme ở tiêu đề, độ rộng cột bảng theo nội dung. Bản dựng: 111 trang, thân (Mở đầu → Kết luận) khoảng 93 trang. Dựng: `python3.13 docs/10_Thesis/bao-cao/build.py`.
- **PR #117 E2E đỏ (26 test sau `patient-history`):** nguyên nhân thật: test `patient-history` mở trình duyệt khách bằng `browser.newContext()` không tham số, kế thừa phiên admin lưu sẵn; trang công khai gọi `/auth/refresh` bằng cookie cũ → backend phát hiện dùng lại token, thu hồi mọi phiên admin, các test sau mất phiên. Sửa: `newContext({ storageState: { cookies: [], origins: [] } })` như các test công khai khác. (Lần sửa đầu bằng `JWT_ACCESS_TTL` là đoán sai, đã bỏ.)
- Còn: chờ CI PR #117 rồi merge + deploy; lỗi giao diện nhỏ: phiên khám vừa đóng hiện tab trống (tab "summary" biến mất) — nên rơi về tab "notes".
- **Tinh chỉnh báo cáo:** thêm "Những điểm nổi bật của đề tài" (Mở đầu §6), mục 5.4 "Những điểm nổi bật của hệ thống" kèm Bảng 5.8 minh chứng, câu nổi bật ở Tóm tắt và Kết luận. Số trang toàn bộ bằng số Ả Rập liên tục (bìa, phụ bìa không hiện số). `build.py` tự điền Mục lục, Danh mục hình, Danh mục bảng có số trang: dựng → LibreOffice ra PDF → tìm trang từng tiêu đề/chú thích → dựng lại đến khi số trang không đổi (vẫn là trường TOC, Word cập nhật được). Dòng bảng không tách trang, chú thích hình dính với dòng nguồn. 124 trang.
- **Bìa theo mẫu trường (QT.ĐT.19.M07):** bìa là bảng có khung, dải gáy dọc (họ tên, ngành), logo, khối thông tin in đậm hai cột; phụ bìa trong khung viền đậm. Bố cục lấy từ file mẫu người dùng gửi, chỉ giữ cấu trúc và thay bằng thông tin của Tuấn Anh, lưu ở `bao-cao/bia.xml` (không commit file mẫu của sinh viên khác); `build.py` chèn vào chỗ `[[BIA]]`, không áp định dạng bảng chung lên bìa. Trang nhận xét (GVHD, GVPB, điểm) và lời cam đoan (thông tin SV, chữ ký GVHD và SV) làm theo mẫu. GVHD, Hệ để trống. 123 trang.

## 15/11/2026 — PR #117 merge `fa601c0`, người dùng đã deploy; rà soát báo cáo
- Rà soát tự động: mọi tham chiếu Hình/Bảng đều trỏ đúng; thêm câu dẫn cho 14 hình/bảng chưa được nhắc trong lời văn (Bảng 2.3–2.7, Hình 2.5, Bảng 3.2–3.4, 3.7, Hình 3.12, Bảng 4.1, 5.9, A.1, C.1); thêm dòng "Nguồn" còn thiếu cho Bảng 2.3–2.7. Số liệu đối chiếu lại với mã: 339 API, 70 bảng, 43 enum, 52 migration, 133 mã quyền, 122 E2E — khớp.
- Mã ca kiểm thử Chương 5 đổi thành KT-LH-01… để không trùng mã yêu cầu LH-01… ở Chương 2. Sửa "kế toán" → "lễ tân" (Chương 1). 125 trang.
- Số trang theo lựa chọn của người dùng: Mở đầu = trang 1 (Ả Rập), phần đầu không in số, Tài liệu tham khảo/Phụ lục đánh tiếp; mục lục lấy số in trên đầu trang. Thân 101 trang.
- So sánh thêm SimlyDent (tên đúng trên simlydent.vn) vào Bảng 1.1 và §1.2, chỉ theo thông tin nhà cung cấp công bố (ô "không thấy công bố" ghi rõ nghĩa). Trích dẫn [simlydent], [simlydent_gia].
- Ảnh trợ lý AI thật: mạng môi trường chặn gensmile.online; đã tạo môi trường riêng `dental-clinic-nestjs-react` (cho phép gensmile.online, simplydent.vn) và giao phiên phụ chụp ảnh, đẩy lên nhánh `claude/anh-tro-ly-ai`.
- Danh mục từ viết tắt lập lại theo các từ thật sự dùng trong báo cáo (thêm ACID, CSS, DICOM, HTML, HTTPS, ISO/IEC, JSON, JSONB, KT, OA, OWASP, QR, SHA, SMTP, SVG, UTC; bỏ CRUD, CSDL, ERD, VPS, CI/CD không dùng). Danh mục thuật ngữ thêm check-in, khóa tư vấn, sự kiện miền, xóa mềm, gọi công cụ, chế độ dự phòng, mã làm mới, container; sửa định nghĩa nhật ký kiểm toán cho đúng (ứng dụng chỉ ghi thêm). 128 trang.
- Phiên phụ chụp ảnh AI (session_01Lhvjxz4BQ2UiahXRXiDdgV) dừng ở bước cần duyệt, chưa đẩy ảnh; người dùng cần mở phiên đó để duyệt.
- Thông tin người dùng gửi: GVHD TS. Mai Thúy Nga; Khoa Hệ thống thông tin, Trường Đại học Công nghệ Thông tin, Đại học Phenikaa; khảo sát tại Nha khoa An Việt, người hỗ trợ bác sĩ Nguyễn Văn Việt. Đã điền vào bìa, phụ bìa (bia.xml), trang nhận xét, lời cam đoan, lời cảm ơn, §2.1.1 và nguồn Bảng 2.1, phương pháp khảo sát ở Mở đầu. Ô "Hệ" vẫn để trống.
- Bìa: điền "Hệ: Đại học chính quy". Use case lễ tân, bác sĩ, quản trị (Hình 2.3–2.5) vẽ lại kiểu tác nhân ở giữa, use case hai bên (bỏ khung hệ thống): tỷ lệ cao/rộng từ ~3 xuống ~1, hết trang gần trống ở Chương 2. 126 trang.
- Thêm 7 biểu đồ chi tiết chức năng ở Chương 3 (đối chiếu từng quy tắc với mã): tuần tự lễ tân đặt lịch khi hai yêu cầu cùng lúc (khóa tư vấn, 409 CALENDAR_BUSY), hoạt động tiếp nhận và hàng chờ (khung check-in −15/+30 phút, thứ tự hàng chờ theo queue.ts), tuần tự xem lịch sử và thêm điều trị cho một răng, hoạt động đóng phiên khám (trừ kho có điều kiện, sự kiện encounter.closed), hoạt động xử lý webhook ngân hàng (các lý do NEEDS_REVIEW), hoạt động nhắc lịch (giờ yên lặng 21–7h, Zalo rồi SMS, thử lại 3 lần), trạng thái kỳ lương (payroll-state.ts). Đánh số lại Hình 3.x theo thứ tự xuất hiện (22 hình), tham chiếu khớp. 133 trang.
- Mỗi module có biểu đồ riêng: thêm 12 hình cho 11 module còn thiếu (users-roles: tuần tự chống leo thang quyền; patients: tạo và gộp hồ sơ; consents; inventory; catalog; staff: trạng thái đăng ký ca; expense: trạng thái phiếu chi phí; reports: tuần tự tải bảng điều khiển; recalls: trạng thái nhắc tái khám; notifications; audit: tuần tự ghi trong cùng giao dịch; media: tải ảnh có kiểm tra chữ ký tệp). Quy tắc lấy từ mã (shift-registration.service, expense.service, recalls.service/recall-schedule, inbox.service + cron, inventory.reorder, catalog.serviceImpact, permission-escalation, media.service). Mục mới 3.3.12 và 3.4.4; Bảng 3.7 "Biểu đồ mô tả hành vi của từng module". Chương 3: 34 hình (29 biểu đồ hành vi), 8 bảng; Bảng OWASP thành 3.8 (sửa tham chiếu ở Chương 5). 145 trang.
- Chương 4 thêm 10 ảnh giao diện cho các module chưa có ảnh (yêu cầu đặt lịch, nhắc tái khám, nhân sự, duyệt ca, chi tiết kỳ lương, dịch vụ, chi phí, người dùng, sổ đồng thuận, thông báo); dữ liệu mẫu tạo trên DB chartdemo của máy chạy thử (kỳ lương 10/2026 compute+lock, 6 đăng ký ca, 4 yêu cầu đặt lịch qua API công khai, 8 bản ghi đồng ý + 1 rút lại, 9 nhắc tái khám chèn SQL). Đánh số lại Hình 4.x (39 hình) và tham chiếu ở Chương 5 (xử lý cả dạng liệt kê "Hình 4.2, 4.21–4.22"). 153 trang.
- Chương 5 thêm mục 5.2.3 và Bảng 5.6: chạy `npx jest --coverage` — 1.788 ca/89 tệp đạt (42 s), bao phủ service+controller 76,6% dòng, 70,0% nhánh (domain/ không tính); số ca và bao phủ theo module; nêu thẳng module bao phủ thấp (expense 36,7%, common 29,3%). Lưu ý: chạy có --coverage thì jest báo lỗi ngưỡng riêng của `src/common/` (95%), không ảnh hưởng `npm test` của CI. Đánh lại số Bảng 5.x. Tóm tắt cập nhật số ca. 154 trang.
- Chương 4 thêm 4.3.6 (hàm thuần xếp hàng chờ dueAt/compareQueue) và 4.3.7 (ẩn danh bệnh nhân P1, P2… với AI: refFor/idOf trong assistant-tools.ts). Phụ lục D: ma trận truy vết 34 yêu cầu chức năng → thiết kế (Chương 3) → giao diện (Chương 4) → kiểm thử (KT-…, E2E, đơn vị); Chương 5 nhắc tới Phụ lục D. 159 trang.
- Lấp ô trống cột Giao diện của ma trận truy vết: chụp thêm trang lịch hẹn của bệnh nhân từ đường dẫn riêng (điện thoại), danh sách chờ, hộp thoại gộp hồ sơ, hộp thoại hoàn tiền (dữ liệu mẫu: 4 mục danh sách chờ qua API, 1 appointment_link chèn SQL với token tự sinh). Chương 4 còn 43 hình; Phụ lục D chỉ còn 2 ô "–" (BN-04, LH-02 ở cột Thiết kế). Thấy lỗi nhỏ giao diện: breadcrumb trang danh sách chờ hiện "Waitlist" (chưa dịch). 162 trang.
- Soát lời văn Chương 4–5: bỏ đoạn trùng ở 4.5.7, mô tả hàng chờ ở 4.5.3 theo đúng quy tắc 4.3.6, cách nói về bản tóm tắt AI khi đóng phiên; Chương 5 nhắc Hình 4.3, thêm hạn chế "độ bao phủ chưa đều". Mở đầu §8 Bố cục viết lại cho khớp (29 biểu đồ, đoạn mã, độ bao phủ, Phụ lục A–D).
- Chương 1 thêm 1.3.3 "Mô hình hóa hệ thống bằng UML" (khi nào dùng từng loại biểu đồ; PlantUML, ERD sinh tự động) và 1.4.3 "Giao dịch và xử lý đồng thời" với Bảng 1.2 (khóa tư vấn, cập nhật có điều kiện, kiểm soát lạc quan, khóa chống ghi lặp, ràng buộc duy nhất → nơi áp dụng). Trích dẫn thêm Kleppmann, Pressman (trước đó khai báo mà chưa dùng). Kết luận chương 1 cập nhật.

## 2026-11-15 — Báo cáo: đối chiếu quy định trình bày mẫu Phenikaa
- Chú thích hình/bảng chuyển sang in nghiêng cỡ 13 (theo QT.ĐT.19.M07).
- Kiểm tra: không có nhóm tiểu mục nào chỉ có một tiểu mục; không có số thập phân dạng dấu chấm sai quy ước.
- Build lại: 164 trang, Mở đầu = trang 1, Kết luận = 132.
- Tài liệu tham khảo căn trái (hết giãn chữ ở dòng có URL); rút gọn kết luận Chương 1 để không còn trang chỉ có 2 dòng. Báo cáo 163 trang, Kết luận = 131.
- Thống nhất thuật ngữ "Sổ đồng ý"; giải thích tiền tố mã yêu cầu (BN, LH, KB, TT, NS, KH, BC, AI, QT) ở Mục 2.3 và danh mục viết tắt; kiểm tra mọi hình/bảng đều được nhắc trong văn bản.
- Kết luận: nêu số kiểm thử cụ thể, ma trận truy vết; hạn chế đồng bộ với Mục 5.6.
- Tóm tắt thêm Từ khóa; tách 3 câu dài trên 70 từ ở Mở đầu và Chương 1.
- Sơ đồ: thêm maxMessageSize/wrapWidth trong _kieu.iuml và xếp dọc 2 ERD rộng (sinh-erd.py) để chữ in ≥ ~6,5 pt (trước có hình chỉ 4–5 pt); vẽ lại toàn bộ sơ đồ, báo cáo 175 trang (Chương 3: 35–89).
- Khoảng trắng lớn trước hình: dời đoạn mô tả lên trước Hình 3.3, 3.5, 3.21; build.py thêm bước fit_gaps (đọc pdftotext -bbox, thu nhỏ hình bị đẩy sang trang sau để vừa chỗ trống: sơ đồ tối đa 25%, ảnh chụp 10%). Báo cáo 166 trang, Kết luận = 134. Build giờ mất ~4–5 phút.
- Tách ERD nhóm người dùng/phân quyền/nhật ký (Hình 3.5) khỏi nhóm nhân sự, lương, kho (Hình 3.6); đánh số lại Hình 3.6–3.34 → 3.7–3.35 ở mọi tệp. Chữ in của ERD nhân sự từ ~6 pt lên ~7,7 pt. 166 trang.
- Hình 3.12 (VietQR): rút gọn tên đối tượng, bỏ hộp chân, chữ in ~7,3 pt.
- Mọi sơ đồ tuần tự: hide footbox (bớt chiều cao).
- Tách ERD Hình 3.3 thành phiên khám (3.3) và điều trị/kế hoạch (3.4); đánh số lại Hình 3.4–3.35 → 3.5–3.36. Không còn sơ đồ chữ dưới ~6,5 pt. 167 trang, Kết luận = 135.
- Hình 4.6 chụp lại (ảnh cũ chụp ngày Chủ nhật, lịch trống) ở ngày 17/11 có 13 lịch hẹn; sửa mô tả: lịch phân biệt bác sĩ bằng chấm màu và bộ lọc, có ngày/tuần/tháng.
- Ảnh chụp Chương 4: cắt thanh menu trái (448 px) ở 38 ảnh nội bộ (giữ Hình 4.4 đầy đủ) và cắt phần trống phía dưới 9 ảnh; thêm câu giải thích ở đầu 4.5. Chữ giao diện khi in to hơn ~18%. Báo cáo 174 trang, Kết luận = 142. Ảnh gốc chưa cắt có trong lịch sử git.
- Đối chiếu Phụ lục A và Bảng 4.1 với mã: Node ≥20 (engines), CI Node 22, Docker Node 24; mô tả đúng các bước deploy-vps.sh; bổ sung phiên bản thư viện.
- Thêm Hình 3.11 biểu đồ hoạt động danh sách chờ lấp giờ trống (theo waitlist.ts, inbox.service.ts, appointments.service.ts); đánh số lại Hình 3.11–3.36 → 3.12–3.37; Bảng 3.7, D.1 (LH-07), số biểu đồ hành vi 29 → 30. 175 trang, Kết luận = 143.
- Sửa lỗi giao diện: breadcrumb thiếu nhãn cho /waitlist, /appointment-links/reschedule-requests, /payroll/periods, /admin/consents (useBreadcrumbs.ts + locales vi/en); typecheck, eslint sạch. Chụp lại Hình 4.9 (breadcrumb "Danh sách chờ").
- Báo cáo: đổi "Sổ đồng ý" về "Sổ đồng thuận" cho khớp tên trên giao diện (sửa lại lần thống nhất thuật ngữ trước).
- Đối chiếu chữ giao diện trích trong báo cáo với locales: tất cả khớp; sửa thông báo khóa lịch thành nguyên văn 'Đang có thao tác khác trên lịch này, vui lòng thử lại' (409 CALENDAR_BUSY).
- Đối chiếu 5 khối mã Chương 4 với nguồn: đều khớp (bỏ qua chú thích); thêm câu ở đầu 4.3 nói rõ mã được trích rút gọn, đánh dấu chỗ lược trong truy vấn lịch sử răng.
- Đối chiếu số liệu nghiệp vụ Chương 3 (check-in, nhắc lịch, link 7 ngày/256 bit, tự lưu 1,5 s, 5 lần đăng nhập/phút, gợi ý nhập 30 ngày, mục tiêu KPI): đều khớp. Bảng 3.5 thêm cột ngưỡng chấp nhận (okAt) và câu giải thích tô 3 mức.
- 3.4.1: bổ sung phát hiện dùng lại mã làm mới (thu hồi mọi phiên, REFRESH_REUSE_DETECTED) và khóa tài khoản 15 phút sau >5 lần sai (đã đối chiếu auth.service.ts).
- Đối chiếu chuyển trạng thái: Hình 3.8 lịch hẹn thêm NO_SHOW→CHECKED_IN (đến muộn, có lý do) và LEFT→CHECKED_IN (hoàn tác), ghi rõ luật hủy; Hình 3.18 hóa đơn thêm hủy phiếu thu (PAID→PARTIAL→ISSUED), điều kiện hủy hóa đơn, lập lại hóa đơn; cập nhật đoạn mô tả. Kỳ lương, đăng ký ca khớp sẵn.
- Đối chiếu chuyển trạng thái còn lại: phiên khám (điều kiện hủy/mở lại, encounter.reopen, hủy hóa đơn nháp), kế hoạch (DRAFT→ACCEPTED, PROPOSED→DRAFT khi sửa báo giá), chi phí (không tự duyệt); nhắc tái khám khớp sẵn. Vẽ lại 3 hình, bổ sung đoạn mô tả.
- Đối chiếu biểu đồ hoạt động: đối soát (thêm NO_ACTOR, RECORD_FAILED; Bảng A.1 thêm BANK_WEBHOOK_ACTOR_EMAIL); đóng phiên khám (thêm bắt buộc lý do khám/chẩn đoán, sàng lọc dị ứng lúc đóng + PRESCRIPTION_ALLERGY_OVERRIDE, tạo nhắc tái khám trong giao dịch).
- Hình 3.21 nhắc lịch vẽ lại: hai tác vụ độc lập email (đầu giờ, reminderSentAt) và Zalo/SMS (phút 20, dedupeKey, thử lại 3 lần); nhắc tái khám 9:15 hằng ngày; cập nhật đoạn 3.3.6.
- Đối chiếu biểu đồ: kho (sửa phiếu nhập: số lượng, lý do, chứng từ; không có đơn giá/nhà cung cấp), gộp hồ sơ (khớp), đồng thuận (thêm kiểm tra phiên bản thông báo cho cả 3 kênh, đổi tên Sổ đồng thuận).
- Đối chiếu biểu đồ: danh mục (thêm ràng buộc 5 phút, giá/miễn phí, ngày phân công không ở quá khứ), thông báo (thêm loại giờ trống danh sách chờ), ảnh trang chủ khớp. Đã soát hết biểu đồ hoạt động/trạng thái Chương 3.
- Soát biểu đồ tuần tự: đặt lịch trực tuyến (thêm nhánh khách đồng ý → lễ tân xác nhận → CONFIRMED, khách từ chối → PENDING_REVIEW, hết hạn); tra cứu lịch sử, trợ lý AI (4 bước, 9 công cụ) khớp.
- Đối chiếu mọi đường dẫn API trong báo cáo/biểu đồ với route thật (script quét @Controller+@Get/Post…): sửa tiền tố /medical-records/encounters, /billing/invoices, /admin/roles, /admin/audit-logs ở 4 hình và Bảng B.1. Biểu đồ đặt lịch tại quầy, phân quyền khớp.
- Chương 5: các ca KT trong Bảng 5.2–5.5 đều có test tương ứng trong backend/test/isolated; số kiểm thử API chính xác là 111 (99 it + 12 it.each), sửa 'khoảng 100' ở Tóm tắt, Bảng 5.1, Kết luận.
- Đối chiếu use case với quyền thật (role_permissions): gộp hồ sơ (patient.merge) chỉ quản trị viên → chuyển use case từ Hình 2.3 sang 2.5, sửa làn Hình 3.29, văn bản Ch.2 và Ch.4. Các use case khác khớp quyền.
- Giao diện: (1) breadcrumb bỏ mục trùng nhãn liền kề ("Hóa đơn › Hóa đơn", "Quản trị › Quản trị") trong useBreadcrumbs.ts; (2) locales vi uiClinical: thay "Encounter/encounter/addendum/plan/clinical note/snapshot" bằng "phiên khám/ghi bổ sung/kế hoạch/ghi chú lâm sàng/bản chụp" (chỉ trong giá trị chuỗi); E2E flow-patient-to-payment đổi /đóng encounter/i → /đóng phiên khám/i. typecheck + eslint sạch; E2E chưa chạy cục bộ (CI sẽ chạy).
- Chụp lại Hình 4.18 (đóng phiên), 4.21, 4.22 (hóa đơn), 4.30 (duyệt ca), 4.31 (kỳ lương), 4.41 (sổ đồng thuận). Để chụp 4.21/4.18 đã tạm đổi dữ liệu demo cục bộ (xóa/khôi phục payment, mở/đóng lại phiên) và khôi phục nguyên trạng; dev-local cần VIETQR_* để hiện mã QR.
- Locales vi: sửa thêm 'clinical note', 'status', 'AI summary' (giữ từ vay quen: check-in, online, link, Dashboard).
- Đối chiếu mô tả ↔ ảnh Chương 4: sửa mô tả Hình 4.27 (kho: nút Sắp hết, mục Nên nhập), 4.34 (thẻ thật: bệnh nhân, lịch hẹn, doanh số, đã thu; không có công nợ), 4.35 (3 mức đánh giá), 4.32 (mẫu khám nhanh).
- Sửa mô tả Hình 4.4 (3 thẻ thật), 4.5 (các thao tác điều phối). Lỗi giao diện: trang Yêu cầu đặt lịch của lễ tân hiện 'Bạn đã đồng ý giờ mới' (chuỗi của khách) → thêm nhãn bookingStateStaff_PATIENT_ACCEPTED 'Khách đã đồng ý giờ mới' (vi/en); chụp lại Hình 4.7.
- Nhật ký kiểm toán: thêm nhãn vi/en cho 24 mã hành động và 6 loại đối tượng (AuditLogsPage.tsx, uiWorkforce); chụp lại Hình 4.39 (lọc đối tượng Hóa đơn ngày 15/11), sửa mô tả.
- Seed demo chi phí: gắn danh mục theo tên (trước chọn ngẫu nhiên) và không để ngày chi ở tương lai; cập nhật dữ liệu demo cục bộ, chụp lại Hình 4.33. tsc/eslint sạch (backend + frontend).

## 2026-11-16 — Rút gọn báo cáo theo góp ý GVHD (≤120 trang)

- Góp ý GVHD: tối đa 120 trang; tên đề tài đúng quyết định; hình/bảng đánh số 2 cấp (bảng: tiêu đề trên, hình: dưới); use case chuẩn, không có "Hệ thống"; ≥5 tài liệu có trích dẫn; chia đoạn; kéo dòng cuối 1–2 từ (co chữ ~0,6 pt); chọn lọc giao diện.
- Tag `bao-cao-175-trang` giữ bản cũ. Use case 2.2, 2.6: bỏ khung "Hệ thống…", tác nhân ngoài đặt tên cụ thể (SePay, Cổng LLM, Zalo ZNS/SMS/Email).
- Chương 3: 37 → 20 hình (bỏ các biểu đồ phụ: danh sách chờ, trạng thái phiên khám/kế hoạch/kỳ lương/đăng ký ca/nhắc tái khám/chi phí, đối soát, kho, dashboard, gộp hồ sơ, đồng thuận, danh mục, thông báo, ảnh, nhật ký) và Bảng 3.7; giữ nội dung bằng lời. Kết luận chương viết thành đoạn.
- Chương 4: 43 → 16 ảnh, 7 → 2 đoạn mã; viết lại 4.3–4.7 gọn. Đánh số lại hình Chương 3, 4 và mọi tham chiếu (script); Bảng 3.8 → 3.7.
- Phụ lục: bỏ A.3, B (API), C (E2E); ma trận truy vết thành Phụ lục B, ô thiết kế trỏ Mục 3.3.x khi hình đã bỏ.
- Mở đầu mục 6–7 viết thành đoạn; Chương 5 bỏ cột "Vấn đề" Bảng 5.9 và danh sách "Ba điểm"; Kết luận viết lại thành nhiều đoạn (hạn chế, hướng phát triển không còn gạch đầu dòng).
- build.py: bước `short_tails` (pdftotext -bbox-layout, nhận đoạn ≥2 dòng có dòng cuối ≤2 từ) + `tighten` (w:spacing −12, lần hai −14 twips).
- Đợt 2: bỏ ERD nhóm điều trị–kế hoạch và nhân sự–kho (mô tả bằng lời), bỏ 4 ảnh Ch.4 (điều phối, đóng phiên, kỳ lương, chỉ số), use case 10 cm; gọn 1.2, 3.3.12, 3.5; Bảng 2.9 bỏ cột mã quyền. Kết quả: 120 trang (Mở đầu tr.1, Ch1 6, Ch2 18, Ch3 32, Ch4 65, Ch5 81, KL 93, TLTK 95, PL 99); Ch3 18 hình, Ch4 12 ảnh. Bước co chữ kéo được 10 đoạn; còn vài dòng cuối ngắn trong bảng/tài liệu tham khảo (không áp dụng).
- Người dùng xác nhận tên đề tài "Phát triển phần mềm quản lý phòng khám nha khoa" đúng theo quyết định.
- Bỏ toàn bộ nội dung Zalo/ZNS khỏi báo cáo theo yêu cầu (Tóm tắt, viết tắt OA/ZNS, Mở đầu, 1.2, 1.7, Bảng 1.1, 2.1, 2.2, 3.1, Bảng 3.1, 3.3.6, Ch5, KL, Phụ lục) và 5 sơ đồ (2.1, 2.6, 3.1, tra cứu lịch sử, nhắc lịch); tài liệu [zns] tự rơi khỏi danh mục. Mã nguồn vẫn còn kênh Zalo.
- Bản cuối: build.py thêm `pull_text` (hình bị đẩy sang trang sau mà không co vừa → đưa các đoạn văn thường phía sau hình lên trước để lấp khoảng trắng; dừng ở tiêu đề/bảng/hình); use case 8,5 cm, không tự co thêm; gộp 2.5.1–2.5.5 thành một mục 2.5 để chữ chảy quanh hình. Còn 118 trang.
- Soát lời văn Ch.1–3: sửa 1.3.3 (loại biểu đồ còn dùng), mở đầu Ch.3/Ch.4, tách đoạn kết luận Ch.2, Ch.5 và 3.3.3; SMS nhắc lịch không kèm liên kết (đối chiếu messaging.service) — sửa 3.3.6 và sơ đồ nhắc lịch.
- Chọn lọc tài liệu tham khảo theo yêu cầu: 42 → 20 (7 nghiệp vụ/pháp lý: TT46, NĐ13, ISO 3950, Open Dental, Dentrix, SimlyDent, VietQR; 13 công nghệ). Bỏ trích dẫn tài liệu công cụ phụ; cohn/pressman/fowler_layer gộp về Sommerville.
- Co chữ dòng cuối ngắn giảm còn 0,5 rồi 0,6 pt (0,7 pt trông chật, đúng gợi ý GVHD 0,5–0,6); trả lại trích dẫn Cohn cho mô hình kim tự tháp kiểm thử (21 tài liệu).
- Áp bài học từ nhận xét đồ án khác: thêm trích dẫn tại chỗ dùng (REST→Fielding, 1.1.1, 3.2.1, 3.3.5, 3.3.7, 3.4.1, 3.4.2, 4.6.1; 22 tài liệu), nêu phạm vi kiểm thử giao diện ở 5.3.3 (Chromium máy tính + cỡ điện thoại; máy tính bảng, Firefox/Safari chưa kiểm), gọn mục 1.5 thành 2 đoạn.
- Giảm khoảng trắng: build.py `pull_text` viết lại (kéo đoạn văn, gạch đầu dòng, tiểu mục/mục kế tiếp và bảng lên trước hình; bỏ qua bookmark của pandoc; ước lượng độ dài bằng w:t; hình cao >12 cm không cho chữ tràn quá chỗ trống; tối đa 4 vòng/hình). ERD phiên khám và hóa đơn vẽ ngang (15×8 cm). Ảnh màn hình Ch.4 13,4 cm; Hình 4.10 ghép hai ảnh trái–phải; bổ sung mô tả các màn hình quản lý ở 4.5; gọn cuối Ch.2. Kết quả 111 trang; tổng khoảng trắng cuối trang (>3 cm) 272 → 132 cm, trong đó ~70 cm là cuối chương.
- Lấp nốt khoảng trắng bằng nội dung: mục 2.5 mô tả chi tiết use case từng tác nhân (quy ước UML, 12 nhóm chức năng, 12 use case lễ tân, include của bác sĩ/bệnh nhân); 4.5.4 mô tả màn hình chi tiết hóa đơn. Sửa câu 3 đoạn còn dòng cuối 1–2 từ. Kết quả 112 trang; khoảng trắng giữa chương còn 13 chỗ (~56 cm, trung bình 4,3 cm/chỗ), phần còn lại là cuối chương. Dòng cuối ngắn còn 7 chỗ, đều ở bìa/bảng/khối mã/tài liệu tham khảo (không áp dụng co chữ).
- Soát số liệu với mã nguồn (17/11): 339 API, 70 bảng, 43 enum, 52 migration, 133 quyền, 1.788 ca/89 tệp, 122 E2E/54 tệp, LOC 51k+55k, coverage 76,6/70,0 và các dòng Bảng 5.6 đều khớp. Sửa: kiểm thử API 111 → **113** (chạy thật npm run test:isolated), câu lệnh 75,0 → 74,8%, "khoảng 100 nghìn dòng" → 106 nghìn, Playwright 1.61, ngày chạy coverage 17/11/2026, bỏ "42 giây".
- Soát câu Chương 4 + Phụ lục: bỏ "chỉ...chỉ" ở 4.3.1, nói rõ menu theo vai trò đang đăng nhập (4.5), bỏ tham chiếu "Bảng C.1" (phụ lục C đã bỏ). Kết luận Ch.2 viết lại 2 đoạn; danh mục thuật ngữ đổi "Phạm vi theo dòng" → "Giới hạn theo dòng dữ liệu" cho khớp thân bài.
- Hình đúng mục + chữ sơ đồ ≥ 8 pt: build.py không kéo tiêu đề mục qua hình (hình luôn ở đúng mục; kiểm bằng script so thứ tự tiêu đề/chú thích md ↔ PDF: 0 sai), không co sơ đồ xuống dưới 8 pt (figure_fonts), tự hoàn tác phần chữ kéo lên nếu làm hình trôi trang. ERD 3.3/3.4 bỏ bảng lặp (≈9 pt). Người dùng chọn vẽ lại 4 sơ đồ cao: Hình 3.8 (bỏ note, gộp bước; 15×12,9 cm), 3.9 và 3.15 (wrapWidth 240 – nguyên nhân chữ tin nhắn bị ngắt là wrapWidth 170 trong _kieu.iuml; 15×13,7 và 15×9,5 cm), 3.14 (gộp nhánh email/SMS; 11×12,2 cm). Bìa: ngắt tên đề tài thành 2 dòng cân. Kết quả 113 trang, khoảng trắng giữa chương lớn nhất 8,8 cm.
- Bìa phụ: logo bị kéo giãn (khung vuông cho ảnh tỉ lệ 3:2) → đặt đúng tỉ lệ như bìa chính; giảm chiều cao hàng logo (5505→3890 twip) và bù vào hàng đệm (1427→3950) để "Hà Nội – Năm 2026" vẫn sát đáy khung. Làm to chữ Hình 3.1 (vẽ dọc), 3.2 (ERD 3 cột/bảng), 3.10, 3.13 (wrapWidth 110/130): mọi sơ đồ ≥ 8 pt. 113 trang, 0 hình sai mục.
- Góp ý GVHD (22/11): bỏ chữ "TÊN ĐỀ TÀI" ở hai bìa; bỏ toàn bộ 69 dòng "Nguồn" dưới hình/bảng (hình tự vẽ không cần nguồn; chỉ hình lấy nguyên từ tài liệu khác mới trích số tài liệu cuối tên hình — hiện không có hình nào như vậy); mục 3.5 viết lại: ý tưởng tổng thể + 3 bản phác thảo wireframe (Hình 3.19 bố cục chung, 3.20 màn hình phiên khám, 3.21 trang đặt lịch trên điện thoại), nguồn HTML ở bao-cao/mockup/ (chụp bằng mockup/chup.cjs). build.py: bỏ phụ thuộc dòng nguồn (fit_gaps, pull_text), chú thích hình không keep-with-next, thêm khoảng cách sau bảng. 112 trang, 0 hình sai mục, 0 lỗi OOXML.

## 23/11/2026 — Báo cáo: thống kê kiểm thử theo nhóm chức năng (Chương 5)

- Thu số liệu thật: đơn vị `npx jest --json` 1.788/1.788 đạt (23/11); API 113/113 (`test-results/backend-1794901260822_472`, 17/11); E2E 122/122 đạt ở CI nhánh chính (run 43708513297).
- Mục 5.2.3 mới: Bảng 5.6 (số yêu cầu, ca đơn vị/API/E2E, đạt/tổng, tỉ lệ đạt cho 9 nhóm + hạ tầng, tổng 2.023 ca) và Hình 5.1 (3 biểu đồ cột nhỏ theo tầng). Mục 5.2.4 Độ bao phủ mã: Hình 5.2 (bao phủ dòng/nhánh theo module). Bảng 5.6–5.10 cũ đánh lại thành 5.7–5.11 (kể cả Phụ lục B).
- `ve-bieu-do.py` (matplotlib) sinh `hinh/5-1-*.png`, `hinh/5-2-*.png`; build.py: cỡ chữ in của biểu đồ cho MIN_FONT, cột chỉ có số trong bảng lấy độ rộng theo số chứ không theo tiêu đề.
- Kết quả: 115 trang, 0 hình sai mục, 0 lỗi thứ tự OOXML.
- Tiếp theo: chờ người dùng xem; các việc treo cũ (mở Word, Phụ lục B, mục tiêu so với phiếu giao, PR gộp 5 commit giao diện).

## 25/11/2026 — Kịch bản demo bảo vệ 10–15 phút, tập dượt thật, sửa lỗi phát hiện

- Dựng bản chạy cục bộ với dữ liệu mẫu 6 tháng, chạy trọn cốt truyện bằng Playwright (đặt lịch online khách cũ → lễ tân duyệt → check-in sớm → bác sĩ khám, sơ đồ răng, cảnh báo dị ứng nhóm Penicillin, đóng phiên → phát hành hóa đơn, QR, webhook tự ghi + gửi lặp "duplicate" → hẹn tiếp → link tra cứu lịch sử trên điện thoại → dashboard).
- Lỗi tìm ra và đã sửa (commit 46d51b9): thông báo duyệt đặt lịch hiện mã khóa thô (thiếu 6 câu vi/en, có cả trên main); dữ liệu mẫu sai chuyên môn (người lớn "điều trị tủy răng sữa", trẻ em implant, lý do/chẩn đoán/điều trị không khớp, Amoxicillin cho người dị ứng Penicillin) → `prisma/demo-teeth.ts`, `seed-demo-fix-teeth.ts`, `scripts/demo-teeth-vps.sh`; trang tra cứu hiện "5" thành "5 ngày".
- Không sửa, ghi vào kịch bản: AI dự phòng không điền lý do khám nên chặn đóng phiên (BR-MR-013); form hẹn tiếp mặc định hôm nay 09:00.
- Kiểm tra: backend tsc, lint, 1.794 test đạt; frontend typecheck, lint, build đạt.
- Tài liệu: `docs/10_Thesis/KICH_BAN_DEMO_BAO_VE.md` (+ docx/pdf trong `docs/10_Thesis/out-demo/`).
- Tiếp theo: gộp nhánh vào main (PR, 10 check) và deploy; chạy `scripts/demo-teeth-vps.sh` trên VPS; người dùng tập 3 lượt.
- Sự cố: container bị thay giữa chừng làm mất thay đổi chưa commit; đã làm lại.

## 25/11/2026 — Demo ngoài giờ: mở ca bác sĩ theo ngày, giờ mở cửa 24/24

- Hai lớp giờ: `CLINIC_HOURS`/`CLINIC_SUNDAY_HOURS` (trang chủ, AI, thời gian báo trước và giữ chỗ của đặt online) và lịch từng bác sĩ (lịch tuần + "Thay đổi giờ làm trong ngày"); đặt lịch, vãng lai, check-in, khám theo lớp sau.
- Thử cục bộ: đổi giờ bác sĩ 06:00–23:30 (cả Chủ nhật) → trang đặt lịch hiện giờ đến 23:15; đặt 22:00 được, bác sĩ khác bị chặn "ngoài giờ làm việc".
- Kịch bản demo: thêm bước mở ca trong mục 3.3 và mục 3.5 (tạm mở cửa 24/24 bằng env, chưa thử trên production).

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
