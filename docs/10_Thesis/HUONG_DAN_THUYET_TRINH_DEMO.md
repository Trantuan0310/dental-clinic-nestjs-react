# Kịch bản bảo vệ GenSmile: thuyết trình 18 slide và demo

> Cập nhật 22/12/2026, theo bộ slide 18 trang và bản đang chạy (bệnh nhân dùng `gensmile.online`, nhân viên dùng `admin.gensmile.online`). Chữ in đậm trong phần **Bấm** là chữ thật trên giao diện, đã đối chiếu với mã nguồn.
>
> Tổng thời lượng **khoảng 14 phút 40 giây**, dưới mức tối đa 15 phút:
>
> - **Phần A**: thuyết trình 18 slide, 8 phút 30.
> - **Phần B**: demo trực tiếp, 5 phút 40.
> - **Phần C**: kết, 30 giây.
>
> Ký hiệu ✚ là phần thêm, chỉ làm khi còn dư giờ. Lệnh mô phỏng ngân hàng và bảng câu hỏi đầy đủ nằm ở `KICH_BAN_DEMO_BAO_VE.md` (mục 3.3 và mục 6).

---

## 0. Bảng thời gian

| Phút | Phần | Màn hình |
|---|---|---|
| 0:00 – 8:20 | A. Slide 1 đến 17 | PowerPoint |
| 8:20 – 8:30 | Slide 18 "Demo trực tiếp", chuyển sang trình duyệt | PowerPoint → Alt+Tab |
| 8:30 – 14:10 | B. Demo D1 đến D5 | Bốn cửa sổ Chrome và Terminal |
| 14:10 – 14:40 | C. Kết, mời câu hỏi | Quay lại slide 18 |

---

## 1. Chuẩn bị

### 1.1. Một hoặc hai ngày trước (chạy trên VPS)

```bash
cd /opt/dental-clinic/production
# 1. Đưa bản mới nhất lên (có sao lưu CSDL trước khi cập nhật)
git fetch origin; git show origin/main:scripts/deploy-vps.sh > /tmp/deploy-vps.sh; bash /tmp/deploy-vps.sh
# 2. Chỉ khi trước đây từng bật 24/24 hoặc mở ca demo: trả về giờ thường, gỡ ca mở thêm
bash scripts/clinic-hours-vps.sh normal
DEMO_CLEANUP=1 bash scripts/demo-defense-vps.sh
# 3. Kiểm tra dữ liệu mẫu (chỉ in, không đổi gì)
DEMO_CHECK=1 bash scripts/demo-months-vps.sh
# 4. Nạp dữ liệu tháng 10/2026 – 01/2027, giữ trống bác sĩ demo ngày bảo vệ (thay ngày)
DEMO_FREE=tuanstyle0310@gmail.com DEMO_FREE_DATE=2026-12-29 bash scripts/demo-months-vps.sh
```

**Lệnh 4 làm gì** (tự sao lưu CSDL trước, chạy lại an toàn):

- Lịch hẹn mẫu đã qua giờ mà còn treo, hoặc bị hệ thống tự đánh "vắng" vì ngày demo cũ trôi qua, được gán kết quả hợp lý: phần lớn khám xong, có phiên khám, điều trị, đơn thuốc, hóa đơn và thanh toán; một ít vắng hoặc hủy.
- Tháng 10 và 11 có thêm nhiều ca đã hoàn thành. Tháng 12 và tháng 1 kín lịch (3–4 lịch mỗi ca), chỉ trong giờ làm thật của từng bác sĩ, không vào Chủ nhật, ngày nghỉ hay giờ đã có người.
- Có thêm kế hoạch điều trị (khoảng 4/5 được đồng ý) để trang **Điều trị chờ đặt lịch** và chỉ số "Chấp nhận kế hoạch" có số liệu.
- Hóa đơn nháp bị bỏ quên được phát hành; chi phí tháng 12 được thêm.
- Bác sĩ demo **ThS. BS Trần Tuấn Anh** để trống cả ngày bảo vệ, để lịch của anh Sơn tạo được đúng giờ.
- Bệnh nhân demo (SĐT 0909869678) được giữ nguyên.

Cuối lệnh in bảng tổng kết theo tháng (số ca khám xong, vắng, hủy, sắp tới, doanh thu) và phần "Kiểm tra sau khi sửa" phải toàn số 0.

**Thông tin demo (chép ra giấy):**

| | |
|---|---|
| Bệnh nhân | **Dương Văn Sơn** (PAT-2026-00491), SĐT **0909869678**, sinh **12/09/1988**, dị ứng **Penicillin**, răng demo **37** |
| Bác sĩ demo | **ThS. BS Trần Tuấn Anh**, đăng nhập `tuanstyle0310@gmail.com` |
| Lễ tân, quản trị | Tài khoản riêng; mật khẩu giữ riêng, không ghi vào tài liệu |

**Việc khác hôm trước:**

- [ ] Tập dượt một lượt trọn vẹn (chạy lệnh ở mục 1.3 trước khi tập).
- [ ] Quay video dự phòng từng bước D1 đến D5, lưu trên máy và USB.
- [ ] Máy chiếu: cài phông Be Vietnam Pro, hoặc nhúng phông vào PowerPoint (File → Options → Save → Embed fonts).

### 1.2. Sáng hôm bảo vệ, 30 phút trước

1. Chạy lại **lệnh 4** ở mục 1.1, với `DEMO_FREE_DATE` là hôm nay. Lệnh dọn các lịch hôm qua bị tự đánh "vắng", và lấp các giờ trống hôm nay.
2. Mở **bốn cửa sổ Chrome, mỗi cửa sổ một profile riêng** (biểu tượng người dùng góc phải trên → **Thêm**). Hai tab cùng profile dùng chung phiên đăng nhập, nên không đăng nhập được hai vai cùng lúc.

| Cửa sổ | Địa chỉ mở sẵn | Đăng nhập | Để sẵn ở trang |
|---|---|---|---|
| **1 – Bệnh nhân** | `https://gensmile.online` | Không | Trang chủ, bật chế độ điện thoại: F12 → biểu tượng điện thoại |
| **2 – Lễ tân** | `https://admin.gensmile.online/appointments/list` | Tài khoản lễ tân | **Danh sách lịch hẹn** (menu **Lịch hẹn** → **Xem dạng bảng**), ngày hôm nay |
| **3 – Bác sĩ** | `https://admin.gensmile.online/my-queue` | `tuanstyle0310@gmail.com` | **Hàng chờ của tôi** |
| **4 – Quản trị** | `https://admin.gensmile.online` | Tài khoản quản trị | **Dashboard**, khoảng thời gian **6 tháng** |

3. Mở sẵn **Terminal** đã dán lệnh mô phỏng ngân hàng (mục 3.3 của `KICH_BAN_DEMO_BAO_VE.md`), chỉ còn sửa mã hóa đơn và số tiền. Khóa chỉ dán lúc chuẩn bị, không chụp màn hình.
4. Điện thoại có app ngân hàng để quét QR. **Không chuyển tiền.**
5. Phóng to trình duyệt 125%, tắt thông báo của hệ điều hành, đóng các tab khác, cắm sạc. Có sẵn mạng 4G dự phòng.
6. PowerPoint mở ở slide 1, chế độ trình chiếu (F5). Nếu có hai màn hình, dùng Presenter View để đọc ghi chú.
7. Kiểm tra cuối:
   - [ ] `https://gensmile.online/health` hiện `"status":"ok"`.
   - [ ] Bốn cửa sổ đã đăng nhập đúng vai.
   - [ ] Terminal sẵn sàng.

### 1.3. Ngay trước khi bắt đầu thuyết trình: đặt lịch cho anh Sơn

```bash
cd /opt/dental-clinic/production
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
```

- Lệnh tạo lịch hẹn **đã xác nhận**, dịch vụ "Khám tổng quát & tư vấn", vào mốc 5 phút kế tiếp cách hiện tại ít nhất 5 phút. Kết quả in giờ hẹn; ghi lại giờ này.
- Check-in được trong khoảng từ 15 phút trước đến 30 phút sau giờ hẹn. Phần slide mất khoảng 8 phút 30, nên chạy lệnh ngay trước khi lên nói (hoặc nhờ người hỗ trợ chạy) là vừa.
- Nếu buổi bảo vệ bị lùi quá 20 phút so với lúc chạy lệnh, chạy lại lệnh; lịch cũ do script tạo sẽ được thay.
- Chạy xong, bấm F5 ở **cửa sổ 2 – Lễ tân**.

---

## 2. Phần A — Thuyết trình theo từng slide (8 phút 30)

Quy ước:

- **Trên slide**: những gì đang hiện, để biết chỉ vào đâu.
- **Nói**: lời gợi ý; nói tự nhiên, không đọc nguyên văn.
- **Chuyển**: cách sang slide sau. Mặc định bấm mũi tên phải (→) hoặc bấm chuột. Các mục menu và tab trên slide cũng bấm được để nhảy thẳng tới trang đó.

### Slide 1 — Bìa (0:20)

**Trên slide:** tên đề tài, `gensmile.online`, sinh viên, giảng viên hướng dẫn, nút **Bắt đầu trình bày**.

**Nói:**

> "Em kính chào thầy cô. Em là Trần Tuấn Anh, mã sinh viên 22010130, lớp K16. Em xin trình bày đồ án *Phát triển phần mềm quản lý phòng khám nha khoa*, dưới sự hướng dẫn của TS. Mai Thúy Nga. Sản phẩm là ứng dụng web GenSmile, đang chạy thật tại gensmile.online. Phần trình bày gồm khoảng 8 phút thuyết trình và 6 phút demo trực tiếp."

**Chuyển:** bấm **Bắt đầu trình bày**.

### Slide 2 — Lý do chọn đề tài (0:40)

**Trên slide:** năm lý do, dòng chốt "Đề tài: số hóa phòng khám, từ đặt lịch đến thanh toán và tái khám".

**Nói:**

> "Em chọn đề tài vì năm lý do trên slide.
>
> - Một, bệnh nhân nha khoa quay lại nhiều lần; mỗi liệu trình kéo dài nhiều buổi và gắn với từng chiếc răng.
> - Hai, phòng khám nhỏ vẫn dùng sổ, bảng tính và tin nhắn, nên lịch dễ chồng chéo, khách quên hẹn, khó tra lịch sử từng răng.
> - Ba, chủ phòng khám không có số liệu như tỷ lệ bỏ hẹn hay doanh thu thực thu.
> - Bốn, dữ liệu sức khỏe phải được bảo vệ theo Thông tư 46 và Nghị định 13/2023.
> - Năm, phần mềm nước ngoài chưa hợp quy trình Việt Nam và chưa có thanh toán qua mã QR.
>
> Từ đó, đề tài số hóa phòng khám từ lúc đặt lịch tới thanh toán và tái khám."

### Slide 3 — Mục tiêu, phạm vi (0:30)

**Trên slide:** năm mục tiêu đánh số 01–05, dòng "Bổ sung" và dòng "Ngoài phạm vi".

**Nói:**

> "Đề tài có năm mục tiêu theo phiếu giao:
>
> 1. quản lý hồ sơ, lịch hẹn, điều trị, kho và thanh toán;
> 2. số hóa đặt lịch và tiếp nhận;
> 3. bác sĩ theo dõi điều trị trên sơ đồ răng;
> 4. báo cáo doanh thu và hiệu suất;
> 5. nhắc lịch và cho bệnh nhân tự tra cứu.
>
> Em bổ sung hai phần làm tăng giá trị thực tế: tự đối soát chuyển khoản VietQR và trợ lý AI có kiểm soát. Phim X-quang, nhiều chi nhánh và bảo hiểm y tế nằm ngoài phạm vi."

### Slide 4 — Khảo sát: hiện trạng (0:35)

**Trên slide:** ba cột: Sổ sách, bảng tính; Open Dental, Dentrix; SimplyDent. Mỗi cột có điểm mạnh và các điểm tồn tại.

**Nói:**

> "Chương 1 khảo sát ba nhóm giải pháp đang dùng.
>
> - Sổ sách quen thuộc, không tốn tiền, nhưng không nhắc lịch, không chống trùng giờ, hồ sơ rời rạc.
> - Open Dental và Dentrix đầy đủ, có sơ đồ răng, nhưng theo quy trình và bảo hiểm Bắc Mỹ, cài trên máy bàn, chi phí cao, không có QR của Việt Nam.
> - SimplyDent trong nước có tiếng Việt, chạy trên mây, nhiều chi nhánh; nhưng đặt lịch trực tuyến là gói mua thêm, và chưa công bố đối soát chuyển khoản theo hóa đơn hay giới hạn dữ liệu theo bác sĩ."

**Chuyển:** bấm tab **So sánh** trên slide (hoặc →).

### Slide 5 — Khảo sát: so sánh (0:30)

**Trên slide:** bảng so sánh, cột GenSmile ở cuối.

**Nói:**

> "Bảng này rút từ Bảng 1.1 của báo cáo. Các dòng GenSmile khác biệt rõ nhất:
>
> - VietQR tự đối soát;
> - dữ liệu giới hạn theo từng bác sĩ;
> - bệnh nhân tự tra cứu qua đường dẫn riêng;
> - trợ lý AI có kiểm soát.
>
> Với SimplyDent, em chỉ ghi những gì nhà cung cấp công bố; chưa công bố không có nghĩa là không có. Ngược lại, GenSmile chưa hỗ trợ nhiều chi nhánh."

### Slide 6 — Yêu cầu (0:30)

**Trên slide:** sáu bước của vòng nghiệp vụ, mỗi bước ghi người thực hiện.

**Nói:**

> "Chương 2 phân tích yêu cầu từ khảo sát tại Nha khoa An Việt. Hệ thống có bốn tác nhân là bệnh nhân, lễ tân, bác sĩ, quản lý, và ba hệ thống ngoài là ngân hàng, dịch vụ nhắn tin và AI; tổng cộng 35 yêu cầu chức năng, chia 9 nhóm.
>
> Tất cả xoay quanh một vòng sáu bước: đặt lịch, tiếp nhận, khám, thanh toán, tái khám và báo cáo. Phần demo lát nữa đi đúng vòng này."

### Slide 7 — Thiết kế: kiến trúc (0:25)

**Trên slide:** bốn khối: Giao diện React, Máy chủ NestJS, PostgreSQL 16 và Prisma, Dịch vụ ngoài.

**Nói:**

> "Chương 3 là thiết kế. Hệ thống có ba lớp:
>
> - giao diện React dùng tốt trên điện thoại, hai ngôn ngữ Việt – Anh;
> - máy chủ NestJS gồm 24 module với 343 API, mỗi API đều kiểm tra quyền;
> - cơ sở dữ liệu PostgreSQL qua Prisma.
>
> Bên ngoài có ngân hàng gửi thông báo khi tiền về, email, SMS và mô hình ngôn ngữ lớn. Tất cả được đóng gói bằng Docker."

### Slide 8 — Cơ sở dữ liệu (0:30)

**Trên slide:** biểu đồ số bảng theo 9 nhóm, dòng quyết định thiết kế ở dưới.

**Nói:**

> "Cơ sở dữ liệu có 71 bảng, chia 9 nhóm nghiệp vụ như biểu đồ; lớn nhất là nhóm khám và điều trị, 14 bảng. Bốn quyết định thiết kế chính:
>
> - khóa chính UUID phiên bản 7;
> - tiền dùng kiểu decimal để không sai số;
> - thời gian lưu kèm múi giờ;
> - xóa mềm, và lịch sử khám chỉ ghi thêm chứ không ghi đè.
>
> Các ràng buộc quan trọng, như mỗi giao dịch ngân hàng chỉ lưu một lần, được đặt ngay trong cơ sở dữ liệu."

### Slide 9 — Thuật toán (0:50)

**Trên slide:** ba thẻ 01–03, mỗi thẻ có các bước và dòng kết quả ở cuối.

**Nói:**

> "Có ba thuật toán cốt lõi.
>
> Thứ nhất, tính khung giờ trống. Hệ thống dựng cửa sổ làm việc của bác sĩ từ lịch tuần, ca thêm và ngoại lệ, trừ nghỉ phép và ngày đóng cửa, rồi duyệt lưới 15 phút và bỏ những giờ chạm lịch hẹn, kể cả thời gian đệm.
>
> Thứ hai, chống đặt trùng. Mỗi lần đặt, máy chủ mở giao dịch và lấy khóa tư vấn của PostgreSQL theo bác sĩ rồi theo bệnh nhân, sau đó kiểm tra trùng ngay trong giao dịch. Yêu cầu thứ hai phải chờ khóa, thấy trùng thì nhận lỗi 409, nên hai lễ tân bấm cùng lúc cũng không tạo hai lịch trùng.
>
> Thứ ba, đối chiếu dị ứng thuốc. Hệ thống chuẩn hóa tên thuốc và xác định nhóm theo hoạt chất, nên dị ứng Penicillin vẫn cảnh báo khi kê Amoxicillin. Phần này dùng quy tắc cố định, không giao cho AI."

### Slide 10 — Bảo mật, AI (0:40)

**Trên slide:** hai cột Bảo mật và Trí tuệ nhân tạo.

**Nói:**

> "Về bảo mật:
>
> - Phân quyền hai lớp: 133 mã quyền theo vai trò, và giới hạn theo từng dòng dữ liệu, nên bác sĩ chỉ thấy bệnh nhân của mình.
> - Phiên đăng nhập dùng JWT ngắn hạn, mã làm mới xoay vòng và phát hiện mã bị đánh cắp.
> - Mọi thao tác nhạy cảm được ghi nhật ký kiểm toán, đối chiếu với OWASP Top 10.
>
> Về AI, có năm tính năng, theo nguyên tắc *AI đề xuất, con người quyết định*:
>
> - không gửi tên hay số điện thoại bệnh nhân, chỉ dùng mã P1, P2;
> - mọi thay đổi phải được người dùng xác nhận;
> - khi AI lỗi, hệ thống dùng mẫu soạn sẵn."

### Slide 11 — Xây dựng: đặt lịch (0:15)

**Trên slide:** ảnh trang đặt lịch trên điện thoại và màn hình lễ tân.

**Nói:**

> "Chương 4 là phần xây dựng. Em đi nhanh vì sẽ demo trực tiếp. Bệnh nhân đặt lịch bốn bước: dịch vụ, bác sĩ, giờ trống, thông tin, không cần tài khoản. Lễ tân duyệt rồi check-in từ 15 phút trước giờ hẹn."

### Slide 12 — Khám (0:20)

**Trên slide:** sơ đồ răng có răng 37, hộp cảnh báo dị ứng.

**Nói:**

> "Bác sĩ bấm răng 37 là thấy tình trạng và các lần điều trị trước của đúng răng đó. Khi kê đơn, hệ thống đối chiếu dị ứng theo nhóm thuốc trước khi lưu."

### Slide 13 — Thanh toán (0:15)

**Trên slide:** hóa đơn có mã QR, hóa đơn chuyển "Đã thanh toán".

**Nói:**

> "Đóng phiên khám thì hóa đơn tự sinh; mã QR mang sẵn số tiền và mã hóa đơn. Khi tiền về, ngân hàng báo qua webhook, hóa đơn tự cập nhật, và mỗi giao dịch chỉ được ghi một lần."

### Slide 14 — Tra cứu (0:15)

**Trên slide:** trang lịch sử khám trên điện thoại, bảng điều khiển.

**Nói:**

> "Bệnh nhân xem lịch sử khám qua đường dẫn bảo mật có hạn 7 ngày. Quản lý xem bảng điều khiển, có chỉ số vận hành so với mục tiêu."

### Slide 15 — Triển khai (0:35)

**Trên slide:** bốn số lớn (24 module, 343 API, 71 bảng, 110 nghìn dòng mã), 10 bước kiểm tra, biểu đồ tối ưu hiệu năng.

**Nói:**

> "Hệ thống đã triển khai thật: bệnh nhân dùng gensmile.online, nhân viên dùng admin.gensmile.online. Quy mô gồm 24 module, 343 API, 71 bảng qua 54 lần migration, khoảng 110 nghìn dòng mã.
>
> Mỗi lần gộp mã phải qua 10 bước kiểm tra tự động như trên slide; việc triển khai chỉ một lệnh, có sao lưu trước. Em cũng tối ưu hiệu năng: gói mã giao diện giảm từ 540 xuống 384 KB, và xem lịch sử một răng giảm từ 50 lần gọi API xuống còn 1."

### Slide 16 — Kiểm thử (0:40)

**Trên slide:** 2.050 ca, ba tầng kiểm thử, biểu đồ ca theo nhóm, thời gian phản hồi, độ phủ.

**Nói:**

> "Chương 5 là kiểm thử. Có 2.050 ca ở ba tầng, tất cả đều đạt:
>
> - 1.814 kiểm thử đơn vị;
> - 113 kiểm thử API chạy trên PostgreSQL thật;
> - 123 kịch bản trên trình duyệt bằng Playwright.
>
> Nhóm lịch hẹn nhiều ca nhất, 666 ca, vì có nhiều trường hợp biên. Độ phủ dòng lệnh là 76,6%. Thời gian phản hồi trung vị chỉ 12 đến 15 mili giây cho thao tác hằng ngày, và 46 mili giây cho bảng điều khiển. Các trường hợp quan trọng như đặt trùng lịch, cảnh báo dị ứng hay ghi nhận thanh toán hai lần đều có ca kiểm thử riêng."

### Slide 17 — Kết luận (0:30)

**Trên slide:** sáu dòng đối chiếu mục tiêu (Đạt / Một phần / Chưa đạt), hạn chế, hướng phát triển.

**Nói:**

> "Đối chiếu với mục tiêu: bốn nhóm chức năng chính đều đạt. Nhắc lịch qua SMS mới đạt một phần, vì mới chạy với bộ giả lập; phim X-quang chuẩn DICOM chưa làm.
>
> Hạn chế là chưa kiểm thử tải, chưa vận hành tại phòng khám thật và chưa có ứng dụng di động. Hướng phát triển là gắn ảnh X-quang với từng răng, thử nghiệm tại phòng khám, hỗ trợ nhiều chi nhánh và làm ứng dụng di động."

### Slide 18 — Demo trực tiếp (0:10)

**Trên slide:** "Phần tiếp theo · Demo trực tiếp", năm bước: Đặt lịch, Check-in, Khám và cảnh báo dị ứng, Thanh toán VietQR, Tra cứu lịch sử.

**Nói:**

> "Sau đây em xin demo trực tiếp trên hệ thống đang chạy, theo đúng vòng nghiệp vụ vừa trình bày."

**Chuyển:** Alt+Tab (macOS: Cmd+Tab) sang **cửa sổ 2 – Lễ tân**. PowerPoint vẫn để nguyên ở slide 18.

---

## 3. Phần B — Demo trực tiếp (5 phút 40)

Quy ước: **Cửa sổ** là cửa sổ cần mở; **Bấm** là thao tác theo thứ tự; **Nói** là câu nói ngay khi bấm bước đó; **Nếu lỗi** là phương án dự phòng.

### Mở đầu demo (0:10)

**Nói:**

> "Bệnh nhân là anh Dương Văn Sơn, khách cũ, dị ứng Penicillin, đau răng 37, đã gọi điện đặt lịch với bác sĩ Tuấn Anh vào giờ này. Phần đặt lịch trực tuyến em đã trình bày ở slide 11. Em dùng bốn cửa sổ trình duyệt, mỗi cửa sổ là một người dùng: bệnh nhân, lễ tân, bác sĩ và quản lý."

### D1. Lễ tân check-in (0:30) — Cửa sổ 2 – Lễ tân

**Bấm:**

1. Trang **Danh sách lịch hẹn** đang mở ở ngày hôm nay, nhiều lịch hẹn. Gõ `0909869678` vào ô **Tìm theo tên, số điện thoại hoặc mã bệnh nhân**.
2. Bấm dòng của **Dương Văn Sơn** (trạng thái đã xác nhận) để mở ngăn chi tiết.
3. Bấm **Check-in**. Nếu nút hiện **Có thể check-in sớm từ …**, chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.

**Nói:**

> "Đây là lịch hôm nay của cả phòng khám. Anh Sơn đã gọi điện đặt lịch. Khi tạo lịch, máy chủ khóa theo bác sĩ và bệnh nhân rồi mới kiểm tra trùng, nên không thể có hai lịch trùng giờ. Check-in mở từ 15 phút trước giờ hẹn; sớm hơn phải ghi lý do và được lưu vào nhật ký. Check-in xong, anh Sơn vào hàng chờ của đúng bác sĩ."

**Nếu lỗi:**

- Không thấy lịch: kiểm tra ngày đang xem là hôm nay.
- Quá 30 phút sau giờ hẹn: chạy lại lệnh ở mục 1.3 rồi F5, hoặc dùng **Lịch hẹn → Khách vãng lai**.

### D2. Bác sĩ khám (2:30) — Cửa sổ 3 – Bác sĩ

1. **Bấm:** **Hàng chờ của tôi** → thẻ anh Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.

   **Nói:** "Thẻ **Tiền sử và dị ứng** nằm ngay đầu phiên khám, chữ Penicillin màu đỏ."

2. **Bấm:** tab **Ghi chú** → chọn loại **Lý do khám** → **Thêm ghi chú** → gõ `Đau răng 37 ba ngày, ăn nhai đau` → **Thêm**.

   **Nói:** "Không có lý do khám hoặc chẩn đoán thì không đóng được phiên."

3. **Bấm:** tab **Điều trị & sơ đồ răng** → bấm **răng 37**.

   **Nói:** "Bấm một răng là thấy tình trạng và các lần điều trị trước của đúng răng đó: ngày nào, bác sĩ nào, mở lại được phiên cũ. Đây là điểm khác của phần mềm nha khoa so với phần mềm phòng khám thông thường, và dữ liệu này chỉ cần một lần gọi API."

4. **Bấm:** **Thêm điều trị cho răng này** → **Dịch vụ từ danh mục** chọn **Trám răng composite** (giá tự điền) → **Thêm**.

   **Nói:** "Danh sách chỉ có các dịch vụ bác sĩ này được phân công; muốn sửa giá phải có quyền và ghi lý do."

5. **Bấm:** tab **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc**, điền: **Tên thuốc** `Amoxicillin`, **Liều** `500mg`, **Tần suất** `3 lần/ngày`, **Số lượng** `15`, **Đơn vị** `viên`, **Số ngày** `5` → **Tạo đơn thuốc**. Hộp **Cảnh báo dị ứng thuốc** hiện ra.

   **Nói (điểm nhấn chính):** "Tên Amoxicillin không chứa chữ Penicillin, nhưng hệ thống vẫn cảnh báo vì so theo **nhóm thuốc**. Phần này chạy bằng quy tắc cố định, không giao cho AI, vì bỏ sót một lần là nguy hiểm cho bệnh nhân. Muốn vẫn kê thì phải ghi lý do, và lý do được lưu vào nhật ký."

   **Bấm:** **Quay lại sửa đơn** → đổi **Tên thuốc** thành `Clindamycin`, **Liều** `300mg` → **Tạo đơn thuốc**.

   **Nói:** "Clindamycin là kháng sinh thay thế thường dùng khi dị ứng Penicillin."

   *Gõ liều ở ô Liều, không gõ vào tên thuốc, để đơn không bị lặp "300mg 300mg".*

6. **Bấm:** tab **Tổng quan** → ô **Tóm tắt cuối cùng** gõ `Trám composite răng 37. Kê Clindamycin do dị ứng Penicillin. Tái khám sau 1 tuần.` → tích ba ô kiểm → **Đóng phiên khám**.

   **Nói:** "Đóng phiên khám là một giao dịch duy nhất: khóa hồ sơ, trừ vật tư trong kho, cập nhật lịch hẹn và tự lập hóa đơn nháp. Một bước lỗi thì cả giao dịch hủy. Sau khi đóng, hồ sơ không sửa được nữa, chỉ ghi bổ sung được trong 30 ngày."

✚ Nếu dư giờ, ở bước 2 dùng **AI soạn từ ghi nhanh**: gõ `dau R37 3 ngay, tram composite, TD 1 tuan` → **Soạn ghi chú** → **Thêm vào ghi chú**.
**Nói:** "AI chỉ soạn nháp từ đúng dòng bác sĩ gõ, không nhận tên hay số điện thoại bệnh nhân, và không tự lưu."
Nếu hiện dòng "Chưa dùng được AI…", thêm lý do khám bằng tay như bước 2.

### D3. Thu tiền bằng VietQR (1:20) — Cửa sổ 2 – Lễ tân, sau đó Terminal

**Bấm:**

1. Menu **Hóa đơn** → ô tìm kiếm gõ `Dương Văn Sơn` → mở hóa đơn **Bản nháp** mới nhất (tạo hôm nay) → **Phát hành hóa đơn**.
2. Chỉ vào thẻ **Thu bằng chuyển khoản**: mã QR, số tiền, nội dung chứa mã hóa đơn.
3. Giữ nguyên trang. Sang **Terminal**, sửa `INV` (mã hóa đơn bỏ dấu gạch) và `AMOUNT` (số tiền **Phải thu**) rồi chạy lệnh. Kết quả là `recorded`. Quay lại cửa sổ 2: sau vài giây hóa đơn tự chuyển **Đã thanh toán**.
4. Chạy lại **đúng lệnh đó**. Kết quả là `duplicate`, và phần **Lịch sử thanh toán** vẫn chỉ có một phiếu thu.

**Nói:**

> (bước 2) "Mã QR theo chuẩn VietQR, sinh ngay trên máy chủ. Khách quét bằng app ngân hàng là số tiền và nội dung tự điền."
>
> (bước 3) "Lệnh này gửi đúng thông báo mà ngân hàng gửi khi tiền về; em mô phỏng vì không chuyển tiền thật trong phòng bảo vệ. Hệ thống chỉ tự ghi khi nội dung có mã hóa đơn, hóa đơn còn nợ và số tiền không vượt số nợ."
>
> (bước 4) "Ngân hàng có thể gửi lại một thông báo nhiều lần, nhưng mỗi mã giao dịch chỉ được ghi một lần nhờ ràng buộc duy nhất trong cơ sở dữ liệu."

✚ Nếu dư giờ:

- Quét QR bằng điện thoại cho hội đồng thấy tên tài khoản và số tiền tự điền (**không chuyển**).
- Bấm **Hẹn lần khám tiếp** → **Đặt hẹn tiếp** → đổi **Ngày hẹn** sang tuần sau → chọn giờ → **Tạo lịch hẹn**.

**Nếu lỗi:** lệnh mô phỏng không chạy được thì bấm **Thu tiền** → chọn chuyển khoản → xác nhận, và nói: "Khi đã nối ngân hàng, bước này hệ thống tự làm."

### D4. Bệnh nhân xem lịch sử khám (0:40) — Cửa sổ 2 rồi cửa sổ 1

**Bấm:**

1. Cửa sổ 2: menu **Bệnh nhân** → ô tìm kiếm gõ `0909869678` → mở hồ sơ anh Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**.
2. Cửa sổ 1 (chế độ điện thoại): dán đường dẫn vào thanh địa chỉ. Chỉ lần lượt vào lần khám hôm nay, điều trị răng 37 và đơn Clindamycin.

**Nói:**

> "Bệnh nhân không cần tài khoản. Đường dẫn có hạn 7 ngày và chỉ gửi tới số điện thoại hoặc email trong hồ sơ. Máy chủ chỉ lưu mã băm SHA-256 của đường dẫn, nên dù lộ cơ sở dữ liệu cũng không dùng lại được."

### D5. Quản lý: số liệu và phân quyền (0:30) — Cửa sổ 4, sau đó cửa sổ 3

**Bấm:**

1. Cửa sổ 4: **Dashboard**, khoảng **6 tháng**. Chỉ vào thẻ **Chỉ số vận hành**: vạch đen là mục tiêu, nhãn **Đạt mục tiêu / Chấp nhận được / Cần cải thiện**, dòng tử số/mẫu số dưới mỗi chỉ số.
2. Đặt cửa sổ 4 và cửa sổ 3 cạnh nhau. Menu quản trị có **Nhân sự**, **Bảng lương**, **Vai trò & quyền**, **Nhật ký kiểm toán**; menu bác sĩ chỉ có **Hàng chờ của tôi**, **Lịch của tôi**, **Bệnh nhân của tôi**, **Lương của tôi**.

**Nói:**

> "Mọi thao tác vừa làm đều đổ về dashboard. Mỗi chỉ số có tử số và mẫu số nên kiểm chứng được; dữ liệu mẫu ở đây trải từ tháng 6 tới tháng 1 năm sau.
>
> Cùng một hệ thống nhưng mỗi vai chỉ thấy phần việc của mình. Bác sĩ có tự gõ địa chỉ API cũng không xem được bệnh nhân của bác sĩ khác."

✚ Nếu dư giờ:

- **Lịch hẹn** → **Tháng** → **Kỳ sau**: lịch tháng 1 đã kín.
- **Nhật ký kiểm toán**, lọc hôm nay: thấy check-in, đóng phiên khám và tiền chuyển khoản vừa ghi.

---

## 4. Phần C — Kết (0:30) — quay lại slide 18

**Bấm:** Alt+Tab về PowerPoint, vẫn ở slide 18 "Em xin cảm ơn thầy cô đã lắng nghe".

**Nói:**

> "Vừa rồi là trọn một vòng nghiệp vụ trên hệ thống đang chạy thật: lễ tân tiếp nhận, bác sĩ khám và được cảnh báo dị ứng, thu tiền bằng QR không ghi trùng, bệnh nhân tự xem lịch sử, và quản lý theo dõi số liệu. Hệ thống đáp ứng các mục tiêu của phiếu giao đề tài, với khoảng 2.000 kiểm thử tự động đều đạt. Hạn chế lớn nhất là chưa lưu phim X-quang và chưa thử nghiệm tại phòng khám thật; đó cũng là hướng phát triển tiếp theo.
>
> Em xin cảm ơn thầy cô đã lắng nghe, kính mời thầy cô đặt câu hỏi."

**Không mở** menu *Tin nhắn SMS / Zalo*: báo cáo đã bỏ phần Zalo. Nếu được hỏi: "phần kết nối Zalo có trong mã nhưng ngoài phạm vi báo cáo."

---

## Phụ lục 1. Bảng nhắc nhanh (in ra một trang, để cạnh máy)

| # | Màn hình | Bấm chính | Câu chốt |
|---|---|---|---|
| 0 | VPS | Trước khi lên nói: `DEMO_APPT_AT=now … demo-appointment-vps.sh` → F5 cửa sổ 2 | In giờ hẹn của anh Sơn |
| A | Slide 1–17 | → (8 phút 20) | "24 module, 343 API, 71 bảng, 2.050 kiểm thử" |
| 18 | Slide 18 | Alt+Tab sang cửa sổ 2 | "Demo trên hệ thống đang chạy" |
| D1 | 2 Lễ tân | Danh sách lịch hẹn → `0909869678` → dòng anh Sơn → **Check-in** | "Không đặt trùng được" |
| D2 | 3 Bác sĩ | Bắt đầu khám → Lý do khám → **Răng 37** → Trám → **Amoxicillin** → Clindamycin → Đóng phiên | "Cảnh báo dị ứng theo nhóm thuốc" |
| D3 | 2 Lễ tân + Terminal | Hóa đơn → Phát hành → lệnh ngân hàng → Đã thanh toán → chạy lại → `duplicate` | "Tiền về tự ghi, không ghi trùng" |
| D4 | 2 → 1 | Bệnh nhân → `0909869678` → Gửi link tra cứu → Sao chép → dán ở cửa sổ 1 | "Không cần tài khoản, chỉ lưu mã băm" |
| D5 | 4 + 3 | Dashboard 6 tháng → so sánh hai menu | "Mỗi vai chỉ thấy phần của mình" |
| C | Slide 18 | Alt+Tab về PowerPoint | "Hạn chế: X-quang, chưa thử ở phòng khám thật" |

## Phụ lục 2. Bị nhắc giờ thì cắt theo thứ tự

1. Mọi phần ✚ (AI soạn ghi chú, quét QR, hẹn tiếp, lịch tháng 1, nhật ký kiểm toán).
2. Slide 11–14: lướt trong 20 giây, chỉ nói "phần này em demo trực tiếp".
3. Lần chạy lặp lệnh ngân hàng (D3 bước 4, 20 giây): chỉ **nói** câu về không ghi trùng.
4. D4 tra cứu lịch sử (40 giây): chỉ nói một câu về đường dẫn bảo mật.

**Không cắt** cảnh báo dị ứng (D2) và tiền về tự ghi (D3). Đây là hai điểm mạnh nhất của phần demo.

## Phụ lục 3. Nếu hội đồng muốn xem thêm

| Yêu cầu | Làm gì |
|---|---|
| Xem bệnh nhân tự đặt lịch | Cửa sổ 1 → **Đặt lịch khám** → gõ `khám` → **Khám tổng quát & tư vấn** → **Xem hồ sơ** một bác sĩ → **Chọn bác sĩ này và xem giờ trống** → **Ngày** chọn ngày mai → giờ trống → **Tiếp tục** → nhập họ tên, SĐT của khách mới → tích đồng ý → **Gửi yêu cầu đặt lịch**. Sau đó cửa sổ 2 → **Yêu cầu đặt lịch** → **Xử lý yêu cầu** → **Xác nhận lịch hẹn**. |
| Xem các tính năng AI | Theo `DEMO_TUNG_BUOC.md`, kịch bản B: tóm tắt hồ sơ, soạn tin nhắc lịch, trợ lý dạng chat, nhận xét báo cáo. |
| Xem kế hoạch điều trị | Menu **Điều trị chờ đặt lịch**: bệnh nhân đã đồng ý kế hoạch nhưng chưa làm xong, có nút **Gọi** và **Đặt lịch**. |

## Phụ lục 4. Câu hỏi hội đồng có thể hỏi

Trả lời theo khuôn: **một câu kết luận → một chi tiết kỹ thuật → chỗ trong báo cáo**. Không biết thì nói thật: "em chưa thử trường hợp đó, theo thiết kế thì…".

| Câu hỏi | Gợi ý trả lời |
|---|---|
| Hai lễ tân đặt cùng một giờ thì sao? | Mỗi lần đặt lấy khóa tư vấn của PostgreSQL theo bác sĩ và bệnh nhân trong giao dịch, kiểm tra trùng rồi mới ghi; yêu cầu thứ hai chờ khóa, thấy trùng thì nhận lỗi 409. Ca KT-LH-01 (Bảng 5.2) gửi hai yêu cầu đồng thời trên PostgreSQL thật. |
| Sao không chỉ dùng ràng buộc duy nhất? | Trùng lịch là trùng **khoảng thời gian** (có thời gian đệm), không phải trùng một giá trị, nên ràng buộc duy nhất không diễn đạt được. |
| Webhook bị giả mạo thì sao? | Phải có khóa bí mật chung với dịch vụ ngân hàng (sai khóa là lỗi 401); chỉ ghi khi khớp mã hóa đơn và số tiền không vượt nợ; mã giao dịch duy nhất chống ghi trùng. |
| AI có làm lộ dữ liệu bệnh nhân? | Không gửi tên, SĐT, ngày sinh. Ghi chú chỉ gửi dòng bác sĩ gõ; trợ lý chat thay bệnh nhân bằng mã P1, P2. Mỗi lần dùng đều ghi nhật ký, theo Nghị định 13/2023. |
| Bác sĩ A xem được bệnh nhân của bác sĩ B không? | Không. Giới hạn theo dòng dữ liệu kiểm ở máy chủ cho mọi truy vấn; có kiểm thử API riêng cho việc này. |
| Sửa hồ sơ sau khi đóng phiên? | Không sửa được, chỉ ghi bổ sung trong 30 ngày và giữ nguyên bản gốc, đúng yêu cầu hồ sơ bệnh án. |
| Vì sao NestJS + Prisma + PostgreSQL? | TypeScript cả hai đầu; NestJS có module, guard, DI hợp với 24 module nghiệp vụ; PostgreSQL có giao dịch, khóa tư vấn, kiểu số thập phân cho tiền. |
| Hiệu năng thế nào? | Thao tác hằng ngày 12–15 ms trung vị, dashboard 46 ms (Bảng 5.8). Sau báo cáo, em còn gộp phần kiểm tra đăng nhập và quyền ở mỗi request từ 5 truy vấn xuống 1; API nhẹ nhanh khoảng 2,4 lần. Chưa kiểm thử tải nhiều người dùng, đã nêu ở phần hạn chế. |
| Dữ liệu demo là thật? | Không. Đây là dữ liệu mẫu do script sinh từ tháng 6/2026 đến tháng 1/2027: 500 bệnh nhân, vài nghìn lượt khám, xếp đúng ca làm của từng bác sĩ, đánh dấu "Dữ liệu mẫu (demo)". Có quy tắc cho hợp chuyên môn: dịch vụ trẻ em chỉ cho trẻ, răng khớp dịch vụ, không kê nhóm Penicillin cho người dị ứng. |
| Còn thiếu gì? | Phim X-quang/DICOM, kiểm thử tải, thử nghiệm tại phòng khám thật, nhiều chi nhánh, liên thông đơn thuốc điện tử. |

## Phụ lục 5. Sau buổi bảo vệ

```bash
cd /opt/dental-clinic/production
bash scripts/clinic-hours-vps.sh normal            # chỉ khi đã bật 24/24
DEMO_CLEANUP=1 bash scripts/demo-defense-vps.sh    # chỉ khi đã mở ca demo
```

Dữ liệu tháng có thể giữ nguyên cho các buổi giới thiệu sau. Mỗi khi cần làm mới, chạy lại `bash scripts/demo-months-vps.sh` (có `DEMO_FROM`, `DEMO_TO` nếu muốn đổi khoảng tháng).
