# Bài học làm việc (rút từ các phiên)

Mục đích: làm nhanh hơn, đỡ tốn token, không lặp lại lỗi cũ. **Đọc file này một lần ở đầu phiên có làm code** (khoảng 100 dòng). Gặp bài học mới thì thêm vào đúng nhóm, mỗi ý một dòng, ghi cả *vì sao*.

Cập nhật lần cuối: 08/11/2026 (sau các PR #87 đến #95).

## 1. Tiết kiệm token

| Việc | Cách làm | Vì sao |
|---|---|---|
| Đầu phiên | `tail -60 docs/progress/session-log.md`, không đọc cả file. Phần cũ ở `archive/`, tra bằng `grep -n "^## "` | Nhật ký từng dài 105 KB (~30 nghìn token) mà đọc hết mỗi phiên |
| Đọc code | `grep -n` rồi `sed -n 'a,bp'` đúng đoạn; không đọc cả file lớn | `reports.service.ts`, `appointments.service.ts` dài hàng nghìn dòng |
| Chờ CI | Sau khi mở PR: `subscribe_pr_activity` + một `send_later` 12-14 phút, rồi **kết thúc lượt**. Sự kiện `check_suite.completed` sẽ gọi dậy | Mỗi lần gọi `get_check_runs` trả khoảng 3-4 nghìn token; mỗi thông báo PR kèm khối hướng dẫn dài |
| Người dùng nhắn "chờ CI" khi CI chưa xong | Một lần `get_check_runs`, trả lời 2 câu, không gọi lại | Gọi lặp chỉ tốn token, CI không chạy nhanh hơn |
| Thông báo chỉ là xác nhận (đã đăng ký, đã merge) | Trả lời một câu, không làm gì thêm | Không có việc phải làm |
| Log CI lỗi | `get_job_logs` với `run_id` + `failed_only: true` + `tail_lines: 60-80`; tìm dòng `##[error]` và tên test. Không kéo 300+ dòng | Log Playwright lặp lại mỗi lần retry, 330 dòng tốn khoảng 15 nghìn token |
| Kiểm tra trước khi push | Chạy **một lần ở cuối**: `prettier --write` (thư mục đã sửa), `tsc`, `lint`, `jest` đầy đủ (15 giây) | `lint --fix` sửa file sau khi test chạy, phải chạy lại nếu làm sai thứ tự |
| Ảnh chụp màn hình | Chỉ đọc khi cần đánh giá bố cục; kết quả chữ in ra bằng `console.log` thay cho ảnh | Mỗi ảnh khoảng 1,5 nghìn token |
| Nhắc `TaskCreate` lặp lại | Bỏ qua nếu việc nhỏ; chỉ tạo task cho việc nhiều bước | Mỗi lần nhắc kèm cả danh sách task cũ |
| Việc song song | Gộp các lệnh độc lập vào một lượt (khảo sát nhiều file, chạy test + typecheck) | Ít vòng gọi hơn |

## 2. Quy trình PR và CI

1. `git fetch -q origin main && git checkout -q -B claude/trusting-gauss-8544yk origin/main` (đổi tên nhánh nếu phiên giao nhánh khác).
2. Làm, kiểm (mục 4), commit, `git push -q -u origin <nhánh> --force-with-lease`, mở PR bằng `mcp__github__create_pull_request`, subscribe, `send_later`.
3. Đủ **10 check xanh** (Backend Build, Frontend Build, Backend Lint, Backend TypeScript, Frontend Lint, Frontend TypeScript, Backend Tests, Production container builds, Release migrations and PostgreSQL API tests, Playwright E2E) thì merge squash kèm `sha` của head. Playwright E2E luôn xong cuối, mất 7-10 phút (lâu hơn quanh nửa đêm giờ phòng khám, khoảng 17:00-17:30 UTC).
4. **Không bao giờ hủy run đang chạy** (từng hủy nhầm PR #90 vì tưởng treo; các bước chỉ đang xếp hàng).
5. Có việc mới khi PR trước còn chờ CI: làm trên nhánh cục bộ `local/<tên>` (không push). Khi PR trước merge thì reset nhánh chính thức về `origin/main` và `git cherry-pick`. Tận dụng 10 phút chờ CI cho việc tiếp theo.
6. Chỉ sửa tài liệu: vẫn chờ đủ 10 check (CI chạy cho mọi PR), merge xong **không cần deploy**.
7. Lệnh deploy VPS (chạy trên VPS, mình không truy cập được VPS và gensmile.online):
   ```bash
   cd /opt/dental-clinic/production; git fetch origin; git show origin/main:scripts/deploy-vps.sh > /tmp/deploy-vps.sh; bash /tmp/deploy-vps.sh
   ```
   Nhiều PR liên tiếp thì gộp thành một lệnh; nói rõ PR nào cần cấu hình thêm (biến môi trường, migration).
8. CI đỏ: đọc đúng dòng lỗi, tái hiện, sửa, push một lần. Lỗi do chính PR gây ra (ví dụ nút nổi che nút Lưu) thì sửa ngay, đừng chạy lại hy vọng "flaky".

## 3. Chạy thử trên trình duyệt (xác minh tính năng thật)

- Dựng môi trường: `cd backend && npm run build`, rồi `scripts/dev-local.sh start` (Postgres + backend + vite 5173, DB demo `guidedemo`), xong `scripts/dev-local.sh stop`. Postgres tự dừng sau khi môi trường khởi động lại: script đã tự `pg_ctlcluster 16 main start`.
- Playwright của repo không chạy được cục bộ (khác phiên bản bản cài sẵn): viết script `.cjs` trong thư mục scratchpad, `require('playwright')`, `chromium.launch()`. E2E thật do CI chạy.
- Đăng nhập: trang `/login`, `getByLabel(/Email/i)`, `getByLabel(/Mật khẩu/i)`, nút `Đăng nhập`, rồi `waitForURL` ra khỏi `/login`. Tài khoản demo nằm ở đầu `scripts/dev-local.sh`.
- Route: Dashboard là `/` (không phải `/dashboard`, đó là trang 404 vẫn có header). Hóa đơn `/billing/invoices/:id`. Trang con khác tra `frontend/src/routes/AppRoutes.tsx`.
- Bộ chọn khoảng thời gian trên Dashboard là `<select>` gốc: dùng `locator('select:has(option[value="6m"])').selectOption('6m')`, không `click` vào chữ.
- AI giả lập: một server Node nhỏ trả JSON kiểu OpenAI (`choices[0].message.content`), trỏ `AI_BASE_URL/AI_API_KEY/AI_MODEL` vào. Với bot chat, giả lập theo **kết quả công cụ có trong lời nhắn** (ví dụ chứa "Kết quả công cụ find_patient" thì gọi `free_slots`). Kiểm lời nhắn gửi đi không chứa tên/SĐT bằng `grep` file log.
- Dữ liệu demo mỏng (heatmap gần 0%, kế hoạch chấp nhận bằng "—"): cần tạo thêm trước buổi bảo vệ.
- Kiểm ở bước chạy thử, không chờ CI: bố cục (nút cố định có che nút khác không), `console error`, mã HTTP lỗi.

## 4. Lỗi hay gặp khi code

- **Không thêm phần tử `fixed` ở góc phải dưới** (từng che nút Lưu của trang kế hoạch điều trị, E2E đỏ một vòng CI). Đặt nút vào header; khung nổi chỉ hiện khi người dùng mở.
- **Sửa file lớn bằng script Python:** xem cấu trúc bằng `grep -n "^export\|as const\|^};"` trước, chèn theo số dòng; tìm chuỗi bằng `index()` đã từng chèn nhầm vào giữa dòng định nghĩa kiểu. `replace` không giới hạn số lần từng sinh biến không dùng làm `lint` đỏ: dùng `replace(..., 1)` hoặc `Edit` có ngữ cảnh.
- **Test phụ thuộc giờ hiện tại sẽ đỏ vào một ngày nào đó** (08/11/2026, Chủ nhật: 8 test đặt lịch công khai hỏng, PR chỉ có tài liệu cũng đỏ). Test dùng "ngày mai 10:00" trùng đúng phút đầu tiên được đặt online khi chạy vào Chủ nhật. Dùng ngày làm việc cách ít nhất 3 ngày hoặc đồng hồ giả; khi CI đỏ ở PR chỉ-tài-liệu, chạy cùng test cục bộ trước (ngày cục bộ = ngày CI).
- **Đổi chữ trên giao diện:** thêm khóa vào cả `vi` và `en` của đúng file `frontend/src/locales/*.ts`, rồi `node frontend/scripts/check-ui-locales.mjs`; sửa test E2E theo chữ mới.
- **Hàm khởi tạo thêm tham số** thì test cũ gọi `new X(a, b)` hỏng: `tsc --noEmit` chỉ ra ngay, sửa `{} as any`.
- **`Card` không chuyển `data-testid`:** bọc trong `div`.
- **Hook sau `return` sớm** làm lint đỏ: đặt mọi hook ở đầu component.
- **Prisma:** `prisma format` căn lại cột (chấp nhận); migration viết tay ở `backend/prisma/migrations/NNN_ten/migration.sql` (mới nhất 058).
- **Cổng AI (xkiro):** các mô hình `anthropic/claude-*` mới (haiku 5.5, sonnet 5.5, opus…) trả 403 "chỉ nhận yêu cầu từ công cụ chính thức của Anthropic" khi ứng dụng gọi; dùng được: `anthropic/claude-sonnet-4.5`, `anthropic/claude-sonnet-4`, họ `google/gemini-*-flash`, `openai/gpt-*`. **Không vượt chốt chặn** (không giả danh công cụ chính thức). Chọn mô hình bằng cách chạy thử từ **trong container backend** bằng Node (đúng cách ứng dụng gọi), không chỉ `curl` ngoài. Dòng log "AI summary uses ... model" chỉ là cấu hình, **không** chứng tỏ AI chạy: phải thấy một lần gọi thành công (không có dòng `AI ... failed`, giao diện không hiện "Chưa dùng được AI").
- **AI:** mô hình không được thấy tên/SĐT bệnh nhân (dùng mã ref `P1…` hoặc `{ten}` điền ở máy chủ); AI chỉ soạn nháp, không tự ghi; luôn có đường dự phòng khi chưa cấu hình hoặc lỗi.
- **Dừng tiến trình:** `pkill -f "node dist/main"` từng giết cả shell (mã 144). Dùng `scripts/dev-local.sh stop`.
- **Mock test kiểu regex thô** làm mất ba vòng chạy thử (câu hỏi thường khớp nhầm nhánh đặt lịch): làm mock theo trạng thái rõ ràng, thử một câu trước khi chạy cả kịch bản.

## 5. Bảo mật và ranh giới

- Người dùng từng dán khóa API và khóa SSH vào chat: **không bao giờ** ghi vào code, commit hay tài liệu; nhắc đổi khóa một lần; khóa chỉ ở `.env.production` trên VPS.
- Không truy cập được VPS, `gensmile.online` và một số host (api.xkiro.com, luatvietnam.vn, ey.com): nói rõ, đưa lệnh cho người dùng chạy.
- Hành động ra ngoài hoặc khó đảo ngược (merge, deploy, xóa): chỉ làm theo yêu cầu của người dùng trong phiên; PR và nhánh do mình tạo thì được sửa tự do.

## 6. Giao tiếp

- Trả lời tiếng Việt, ngắn: kết quả trước, rồi việc người dùng cần làm. Không kể lại từng bước.
- Việc dài: một dòng trạng thái khi bắt đầu và khi đổi hướng.
- Báo thật các hạn chế (chưa thử với dịch vụ thật, dữ liệu demo mỏng, việc chưa làm) và việc còn lại cho người dùng.

- Trước deploy, so fingerprint ED25519 với console VPS. Windows ssh-keyscan có thể lỗi KEX dù cổng 22 hoạt động; bản đi kèm Git lấy được khóa để đối chiếu.
- Smoke phải đọc SHA từ JSON /health qua nginx. Trang SPA có thể trả HTTP 200 cho đường dẫn sai. Trên Windows kiểm tra Vite/esbuild đang giữ file trước khi chạy npm ci trong checkout.
- Dữ liệu demo `guidedemo` không có điều trị gắn số răng: muốn thử lịch sử theo răng phải tự gán `tooth_numbers` (jsonb) cho vài dòng `treatments` trước.
- Thêm chữ giao diện: tiếng Việt ở `frontend/src/locales/<module>.ts`, tiếng Anh ở `frontend/src/locales/en/<module>.ts` (tải khi chọn English).
- Backend `npm run lint` có `--fix`, tự định dạng lại hàng chục file không liên quan: chỉ chạy `npx eslint <file đã sửa>`, hoặc chạy xong thì `git checkout` các file ngoài phạm vi trước khi commit.
- Tải ngôn ngữ bất đồng bộ: phải lưu lựa chọn ngôn ngữ ngay khi bấm (cacheUserLanguage), không đợi tải xong; E2E `locale persists across reload` bấm English rồi tải lại trang ngay.
- DB demo thử nghiệm: tạo DB mới phải chạy `01-extensions.sql`, `02-uuid-v7.sql`, `03-sequences.sql` trước `prisma migrate deploy`, rồi `seed.ts` (tạo admin) trước `seed-demo-clinic.ts`; `createdb` hỏi mật khẩu, dùng `psql .../postgres -c "create database ..."`.
- Không chạy `npx prisma format` (định dạng lại cả schema) và giữ CRLF khi sửa file bằng Python (đọc/ghi dạng bytes): `docs/05_API/*.md` dùng CRLF. Xem `git diff --stat` trước khi commit.
- E2E: trình duyệt khách phải mở bằng `browser.newContext({ storageState: { cookies: [], origins: [] } })`; `newContext()` trơn kế thừa phiên admin lưu sẵn, trang mở ra refresh bằng cookie cũ và làm backend thu hồi phiên chung (mọi test sau đỏ hàng loạt). Kiểm giả thuyết trước khi đẩy bản sửa: test hỏng bắt đầu đúng sau test nào thì đọc test đó trước.
- Khi chép XML từ file Word mẫu vào bản dựng: loại các phần đó khỏi mọi bước định dạng chung (bảng, ảnh, kiểu Normal), vì kiểu mặc định của báo cáo làm bìa tràn trang và khung bị co như ảnh.
- Đo độ bao phủ: collectCoverageFrom của backend chỉ gồm *.service.ts/*.controller.ts và loại domain/**, nên khi trích số phải nói rõ phạm vi đo.
- Kiểm tra cỡ chữ in của hình = cỡ font × (độ rộng hiển thị pt × dpi/72) / px ảnh; sơ đồ tuần tự rộng cần maxMessageSize để không bị thu quá nhỏ.
- Khoảng trắng do hình cao bị đẩy trang: thu nhỏ có giới hạn tự động tốt hơn sửa tay từng hình; ảnh chụp màn hình không được thu quá 10% vì chữ UI đã nhỏ.
- Ảnh chụp màn hình có dữ liệu theo ngày: kiểm tra ảnh không trống (chụp vào ngày có dữ liệu, không phải Chủ nhật).
- Thống nhất thuật ngữ trong báo cáo phải theo nhãn thật trên giao diện (grep locales) trước khi đổi, không theo số lần xuất hiện.
- Đường dẫn API trong tài liệu: kiểm bằng script so với @Controller prefix + decorator, vì dễ quên tiền tố controller.
- Chụp màn hình cho báo cáo: dev-local.sh không đặt VIETQR_*; truyền VIETQR_BANK_BIN/ACCOUNT_NO/ACCOUNT_NAME khi start, nếu không mã QR không hiện.
- pdftotext -bbox-layout của bản LibreOffice tách mỗi dòng thành một block: muốn nhận đoạn văn phải tự ghép dòng (dòng ngắn hơn lề phải = hết đoạn).
- Cắt bớt hình: đánh số lại bằng script theo thứ tự chú thích và ánh xạ mọi "Hình x.y" trong các tệp (kể cả phụ lục), xử lý tay các dải "4.21–4.23" trước.
- Word không có hình trôi: muốn hết khoảng trắng cuối trang trước hình cao thì đổi thứ tự (đưa đoạn văn sau hình lên trước) — tiêu đề con ngay sau hình chặn việc này, nên mục toàn hình (use case) đừng chia tiểu mục.
- Rút kinh nghiệm từ nhận xét hội đồng với đồ án khác: (1) lược mô tả quá chi tiết về hạ tầng/nghiệp vụ không gắn trực tiếp đề tài; (2) không lặp sơ đồ, ảnh demo cùng một nghiệp vụ, chỉ giữ minh chứng trực tiếp; (3) đặt số trích dẫn ngay tại chỗ dùng, nhất là Chương 1 và nội dung kỹ thuật; (4) nêu rõ phạm vi triển khai/kiểm thử (thiết bị, trình duyệt nào đã kiểm, cái nào chưa); (5) phụ lục không lặp nội dung đã có trong thân báo cáo.
- python-docx/lxml: `itertext()` trên đoạn của pandoc lặp nội dung (đếm gấp 3) — lấy chữ bằng `w:t`; giữa các khối có `w:bookmarkStart/End`, duyệt anh em phải bỏ qua và mang theo khi di chuyển tiêu đề.
- So tên kiểu tiếng Việt ('bảng', 'nguồn') phải chuẩn hóa NFC hai phía.
- Không kéo tiêu đề mục qua hình để lấp trang: hình sẽ rơi sang mục khác — sai bố cục khoa học; kiểm bằng script so thứ tự tiêu đề/chú thích giữa md và PDF.
- Cỡ chữ in của sơ đồ = cỡ font × bề rộng in(pt) × dpi/(72 × bề rộng px); giữ ≥ 8 pt, đừng ước lượng bằng mắt.
- PlantUML: `skinparam wrapWidth` cũng ngắt chữ tin nhắn của sơ đồ tuần tự (không chỉ maxMessageSize).
- Bỏ dòng nguồn dưới hình thì phải tắt keep-with-next của chú thích hình, nếu không các hình liền nhau bị dính thành một khối và để trống nửa trang.
- Biểu đồ trong báo cáo in: dùng một hàng "Toàn hệ thống" thay đường tham chiếu đứt nét vì đường dọc đè lên nhãn số; bảng nhiều cột số thì gộp cột ("đạt / tổng") để cột tên đủ rộng.
- Commit WIP ngay sau mỗi cụm sửa (kể cả chưa chạy kiểm tra): container cloud có thể bị thay giữa phiên, mất mọi thay đổi chưa commit và cả scratchpad.
- Tập dượt demo bằng trình duyệt thật bắt được lỗi mà test không bắt (mã khóa i18n động `t(\`ns.${map[x]}\`)`, dữ liệu mẫu sai chuyên môn): khi tập, quét chữ trang tìm mẫu `ui[A-Z]\w+\.\w+`.
- `npm run lint` ở backend có `--fix`, sửa định dạng cả file ngoài phạm vi: chỉ `git add` đúng file của mình, rồi `git checkout -- backend/src backend/test`.
- Đổi chữ trên giao diện thì grep cả frontend/e2e theo chữ cũ (kể cả regex không dấu như /đóng encounter/i): test toHaveCount(0) với chữ cũ vẫn xanh nhưng vô nghĩa.
- Đặt class/DTO mới ở trên khối decorator của lớp kế tiếp, không chèn giữa: decorator lớp gắn vào class đứng ngay sau nó, controller mất guard mà tsc/lint không báo (27/11/2026).
- Không chạy `prisma generate` trong worktree cũ có node_modules liên kết tới bản chính: client bị ghi đè theo schema cũ, test bản chính hỏng âm thầm (27/11/2026).
- Lớp CSS dự phòng dark mode đổi cả chữ con: phần tử có nền sáng đặt bằng style (bảng nhiệt, QR) phải gắn keep-light, nếu không chữ thành sáng trên nền sáng (28/11/2026).
- Rà ngôn ngữ phải gồm cả thông báo từ backend: frontend hiện nguyên văn message của API, nên lỗi mặc định của class-validator (tiếng Anh) lọt tới người dùng (28/11/2026).
- Ép bảng min-width trong vùng overflow-x-auto làm phình cột lưới cha và cả trang tràn ngang: cần contain: inline-size cho vùng cuộn, và dùng width: max-content thay cho độ rộng cố định (28/11/2026).
- Quy tắc CSS toàn cục cho một lớp tiện ích (`.overflow-x-auto`) phải giới hạn đúng đối tượng (`:has(table)`) — `contain: inline-size` làm thanh tab co về 0 và bộ đo không phát hiện vì phần tử rộng 0 không có chữ bị cắt.
- Muốn thu hồi JWT ngay mà không thêm bảng danh sách đen: lưu một mốc thời gian trên user và so với `iat` trong strategy vốn đã đọc user mỗi yêu cầu — không tốn thêm truy vấn.
- `npm run lint` của backend có `--fix` và định dạng lại cả file không liên quan: trước khi commit xem `git status`, kiểm lint riêng file đã sửa bằng `npx eslint <thư mục> --max-warnings 0`.
- Thử nginx nhiều tên miền không cần DNS/Docker: cài nginx, chứng chỉ tự ký có SAN, `curl --noproxy '*' --resolve` và Chromium `--host-resolver-rules` với biến proxy đã gỡ (proxy của môi trường chặn tên miền giả).
- Tra tên miền con trước khi thêm bản ghi làm DNS của VPS nhớ kết quả âm tới ~1 giờ: kiểm tra bản ghi bằng `dig @1.1.1.1`/máy chủ DNS gốc, và trên VPS dùng `curl --resolve` hoặc dòng tạm trong /etc/hosts.
- Báo cáo: KHÔNG thêm dòng "Nguồn: …" dưới hình/bảng — người dùng đã yêu cầu bỏ (dù dàn ý ghi có); không đổi bố cục báo cáo khi không được yêu cầu.
- Thời điểm thu hồi phiên phải so theo mili-giây: `iat` của JWT chỉ có giây, mã cấp cùng giây trước lệnh thu hồi sẽ lọt — thêm claim ms.
- Nâng cấp NestJS 11 (Express 5): đường dẫn có `(.*)` phải đổi sang `{*name}` — chỉ hiện thành cảnh báo LegacyRouteConverter lúc khởi động, test không bắt được; luôn đọc log khởi động sau khi nâng cấp.
- Sơ đồ nhiều bảng cho khổ A4: vẽ từng nhóm bằng dot rồi ghép lưới bằng Pillow — để dot tự xếp cả 71 bảng ra dải ngang 17.000 px, chữ quá nhỏ khi in.
- `npm run lint` của backend có `--fix`: chạy xong phải `git status` và hoàn tác file ngoài phạm vi (lần này nó định dạng lại 33 file src).
- Script chạy trên dữ liệu thật: tra vai trò theo `roles.code` (clinic_admin, receptionist, dentist), không theo tên hiển thị — tên có thể bị đổi trên VPS.
- Deploy đổi tên file giao diện: tab mở từ trước bị lỗi "Failed to fetch dynamically imported module" — đã có tự tải lại; trước buổi demo vẫn nên F5 mọi tab sau mỗi lần deploy.
- Script demo không được tự đoán đối tượng khi có nhiều ứng viên (bệnh nhân, bác sĩ): dừng và in danh sách, bắt ghi rõ — đoán sai làm người dùng mất thời gian tìm.
- Cổng xKiro ngừng `anthropic/claude-sonnet-4.5` và `claude-sonnet-4` từ 25/11/2026 (404 model_retired); sonnet 5.5 vẫn 403 (chỉ công cụ chính thức). Mô hình gọi được 30/11: `openai/gpt-6.1-sol`, `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-terra`. Khi AI rơi về bản mẫu: đọc log `AI … failed`, rồi liệt kê `/models` và gọi thử từng mô hình trong container.
- Báo cáo ≤120 trang: trước khi cắt nội dung, tìm trang gần trống do vài dòng tràn (cuối mục lục, danh mục, phụ lục) — bớt vài dòng ở đó lấy lại cả trang; và bỏ hình trùng dữ liệu với bảng.
- Bản docx: mục lục/danh mục phải dùng kiểu chuẩn của Word (toc 1…, toc 9) để người dùng bấm F9 không mất định dạng; khối mã đặt phông Courier New (Consolas không có trên Linux làm vỡ dấu tiếng Việt trong PDF) và giữ dòng ≤66 ký tự.
- Bước co chữ/sửa theo đoạn mà nhận đoạn bằng chuỗi đầu dòng phải loại trừ mục lục, danh mục: dòng danh mục trùng chữ đầu với chú thích hình.
- Tìm chi phí chung của mọi request: bật `log_min_duration_statement=0`, gọi từng API bằng curl và đếm dòng `execute|statement` trong log Postgres — thấy ngay xác thực chiếm 5/8 câu SQL, điều mà đọc từng service không lộ ra.
- E2E cục bộ: global-setup đăng nhập nhiều vai trò, nên test đăng nhập mới ngay sau đó dính giới hạn 5 lần/phút ("Bạn thao tác quá nhanh") — không phải lỗi; CI qua nhờ retries. Chạy lại riêng file sau 1 phút.
- Playwright của frontend (1.61.1) đòi chromium-1228, máy có 1243: tạo thư mục cho `PLAYWRIGHT_BROWSERS_PATH` chứa symlink tên 1228 trỏ sang bản 1243, và truyền `DATABASE_URL` vì global-setup chạy seed-demo-window — không cài lại trình duyệt.
- Đổi thẻ sang h1: `index.css` đặt h1 = text-2xl font-semibold, phải ghi rõ cỡ chữ cũ (vd. text-base) để giao diện không đổi; so ảnh chụp trước/sau theo từng điểm ảnh để chắc.
- Container có thể khởi động lại giữa chừng (Postgres tắt, tiến trình nền mất): push ngay sau mỗi commit sửa lỗi, đừng dồn đến cuối phiên.
- Dữ liệu demo nạp sẵn "lịch sắp tới" sẽ hỏng khi ngày trôi qua: hệ thống tự đánh vắng, chỉ số tụt. Trước buổi demo phải chạy lại script làm mới. Vắng do seed cũ luôn cách giờ hẹn đúng 60 phút, nhờ đó phân biệt được với vắng do hệ thống đánh.
- Script lấp dữ liệu muốn chạy lại an toàn: số lịch mục tiêu mỗi ca lấy từ băm cố định (bác sĩ, ngày, ca), và đếm mọi lịch đã đặt kể cả hủy/vắng. Nếu bốc ngẫu nhiên lại, hoặc chỉ đếm lịch còn giữ chỗ, mỗi lần chạy sẽ thêm dần.
- Dịch vụ đắt (niềng, implant ~32 tr) chiếm khoảng nửa doanh thu mẫu: bốc ngẫu nhiên làm doanh thu tháng dao động gấp đôi. Nên cho xuất hiện theo nhịp cố định (1/60 ca có phí).
- Pandoc cần dòng trống trước khối trích dẫn và danh sách, kể cả danh sách nằm trong trích dẫn (dòng `>` trống); GitHub không cần. Thiếu dòng trống thì Word/PDF in nguyên ký tự `>` và `-`.
- Dữ liệu seed cho test có ngày hết hạn cố định (lịch tuần `validTo` 31/12/2026) là quả bom hẹn giờ: test đặt lịch "10 ngày tới" hỏng khi đồng hồ vượt mốc. Để lịch mẫu không có ngày kết thúc. Khi E2E hỏng, xem ngày của lần main xanh gần nhất: nếu nó chạy trước mốc ngày thì chưa chứng minh được lỗi do PR.
- Chạy thử chuỗi bấm demo bằng Playwright trên bản sao CSDL trước khi rút gọn kịch bản. Đọc code thấy chú thích "lý do khám đã có sẵn" nên tưởng bỏ được bước gõ, nhưng chạy thật thì đóng phiên báo 422: có hai đường bắt đầu khám (appointments và medical-records), chỉ một đường chép lý do. Phần nghiệp vụ chung của hai service phải gom vào helper ở `domain/`.
- Lệnh dùng trên sân khấu: lấy tham số từ CSDL, khóa đọc trong container (`compose exec -T backend node -`), mã giao dịch cố định theo hóa đơn để chạy lại ra `duplicate`. Không bắt người trình bày sửa mã, số tiền hay dán khóa lên máy chiếu.
- Thử đúng điều kiện buổi demo: chạy PostgreSQL (`/etc/postgresql/16/main/environment`) và backend dưới libfaketime, nới `RTLD_DEEPBIND` cho engine Prisma, dùng bản build production, độ trễ mạng thật, giới hạn request mặc định. Các lần thử trước chạy trên localhost không trễ, giới hạn nới rộng nên không lộ lỗi bị đăng xuất khi F5 hai lần.
- Xoay refresh token phải có khoảng chờ (30 giây) cho cùng trình duyệt gửi trùng; nếu không, F5 hai lần hay hai tab là đủ để thu hồi mọi phiên. Ghi token kế nhiệm trong cùng câu UPDATE để bên thua cuộc đua luôn thấy.
- Thông báo dạng "việc cần làm" phải có bước tự khép khi việc xong, không thì chuông mất ý nghĩa.
- Dữ liệu demo sinh ngẫu nhiên từng trường nhìn "ảo" dù từng bản ghi hợp lệ: phải sinh theo câu chuyện điều trị (một ca nhiều lần hẹn) rồi suy ra ghi chú, đơn thuốc, hóa đơn; và có bộ câu SQL đếm điều vô lý (răng trám sau khi nhổ, nghề trái tuổi, mã sai thứ tự) để kiểm sau mỗi lần sinh.
- So sánh với kỳ trước chỉ có nghĩa khi kỳ trước đủ dữ liệu: phòng khám mới dùng 6 tháng mà so "6 tháng trước" ra +557%. Trả `null` và ẩn mũi tên thay vì in con số.
- Đổi quy tắc tính tiền khi kỳ cũ đã chụp cấu hình: đưa quy tắc mới thành trường trong cấu hình (không sửa cứng trong code), nếu không điều chỉnh kỳ đã trả sẽ tự "hoàn thuế".
- Sửa `docs/**/*.md` bằng Python chế độ văn bản làm mất CRLF, diff cả file; kiểm `git diff --stat` trước khi commit.
- Không chèn lệnh git làm đổi cây làm việc (`stash`, `checkout`) vào lệnh kiểm tra: chạy song song với test sẽ cho kết quả sai.
- Chuỗi dịch mất chỗ điền `{{...}}` không bị tsc, lint hay E2E bắt: khi rà soát, đối chiếu tham số của mọi lời gọi `t()` với bản dịch (lần này lộ 9 câu).
- Trang đặt lịch công khai là nơi lộ dữ liệu thử (giờ 00:00, tên "Bs1"): soát bằng API slots cho cả một tuần trước buổi demo, không chỉ một ngày.
- Trước khi hứa AI chạy được trên VPS, hỏi tài khoản cổng AI đã nạp tiền chưa: khóa đúng vẫn bị 403 ở mô hình trả phí.
- Trước buổi demo phải bấm thử đúng từng chữ trong kịch bản trên trình duyệt: kịch bản ghi nút Check-in ở dòng danh sách nhưng thực tế nằm trong khung chi tiết.
