# Kịch bản bảo vệ GenSmile: thuyết trình 18 slide và demo

> Cập nhật 23/12/2026, theo bộ slide 18 trang và bản đang chạy (bệnh nhân dùng `gensmile.online`, nhân viên dùng `admin.gensmile.online`). Chữ in đậm trong phần **Bấm** là chữ thật trên giao diện. Chuỗi bấm của phần demo đã chạy thử từ đầu đến cuối trên bản cục bộ ngày 23/12.
>
> Tổng thời lượng **khoảng 12 phút**, chừa 3 phút dự phòng dưới mức tối đa 15 phút:
>
> - **Phần A**: thuyết trình 18 slide, 8 phút 30.
> - **Phần B**: demo trực tiếp **3 phút**. Có sẵn **bản 90 giây** khi bị giục giờ (mục 3.6).
> - **Phần C**: kết, 30 giây.
>
> Demo 3 phút chỉ phải gõ ba chỗ: `Amoxicillin`, `Clindamycin` và một dòng tóm tắt. Lý do khám tự vào hồ sơ từ lúc đặt lịch. Tiền về chạy bằng một lệnh đã gõ sẵn, không phải sửa mã hóa đơn. Cách tập cho nhanh ở **mục 5**. Ký hiệu ✚ là phần thêm, chỉ làm khi còn dư giờ.

---

## 0. Bảng thời gian

| Phút | Phần | Màn hình |
|---|---|---|
| 0:00 – 8:20 | A. Slide 1 đến 17 | PowerPoint |
| 8:20 – 8:30 | Slide 18 "Demo trực tiếp", chuyển sang trình duyệt | PowerPoint → Win+2 |
| 8:30 – 11:30 | B. Demo 3 phút: D1 check-in → D2 khám → D3 thu tiền → D4 dashboard | Ba cửa sổ Chrome và Terminal |
| 11:30 – 12:00 | C. Kết, mời câu hỏi | Quay lại slide 18 |
| 12:00 – 15:00 | Dự phòng: sự cố, hoặc hội đồng hỏi chen | — |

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
# 5. Dọn trang đặt lịch: giờ làm ngoài 08–19h, bác sĩ tên tạm, dịch vụ lạc nhóm, ảnh bác sĩ
bash scripts/demo-polish-vps.sh
```

**Lệnh 4 làm gì** (tự sao lưu CSDL trước, chạy lại an toàn):

- Lịch hẹn mẫu đã qua giờ mà còn treo, hoặc bị hệ thống tự đánh "vắng" vì ngày demo cũ trôi qua, được gán kết quả hợp lý: phần lớn khám xong, có phiên khám, điều trị, đơn thuốc, hóa đơn và thanh toán; một ít vắng hoặc hủy.
- Tháng 10 và 11 có thêm nhiều ca đã hoàn thành. Tháng 12 và tháng 1 kín lịch (3–4 lịch mỗi ca), chỉ trong giờ làm thật của từng bác sĩ, không vào Chủ nhật, ngày nghỉ hay giờ đã có người.
- Có thêm kế hoạch điều trị (khoảng 4/5 được đồng ý) để trang **Điều trị chờ đặt lịch** và chỉ số "Chấp nhận kế hoạch" có số liệu.
- Hóa đơn nháp bị bỏ quên được phát hành; chi phí tháng 12 được thêm.
- Bác sĩ demo **ThS. BS Trần Tuấn Anh** để trống cả ngày bảo vệ, để lịch của anh Sơn tạo được đúng giờ.
- Bệnh nhân demo (SĐT 0909869678) giữ nguyên tên, SĐT, mã, ngày sinh, dị ứng. Lịch sử khám gồm 3 lần dẫn tới răng 37: cạo vôi và phát hiện sâu răng 37 → trám tạm GIC → kiểm tra thấy miếng trám mòn.
- Bước cuối (khoảng 1 phút) viết lại nội dung dữ liệu mẫu theo ca điều trị thật: lý do khám, chẩn đoán, điều trị, đơn thuốc, kế hoạch, hóa đơn và trả góp của cùng một ca khớp nhau qua các lần hẹn. Nghề nghiệp, địa chỉ, bệnh mạn tính hợp với tuổi. Kho có nhập/xuất hằng tuần, chi phí đủ tiền lương, mặt bằng, labo. Trang **Nhắc tái khám**, **Danh sách chờ**, **Yêu cầu đặt lịch** có dữ liệu.
- **Mã bệnh nhân mẫu được đánh lại theo ngày đến khám**, nên mã chép từ trước không còn đúng (trừ anh Sơn). Kỳ lương đã tính theo dữ liệu cũ thì bấm **Tính lương** lại.

Cuối lệnh in bảng tổng kết theo tháng (số ca khám xong, vắng, hủy, sắp tới, doanh thu) và phần "Kiểm tra sau khi sửa" phải toàn số 0.

**Bản deploy phải có các thay đổi ngày 24/12** (kiểm tra: `ls backend/prisma/seed-demo-realism.ts` thấy file):

- lý do khám lúc đặt lịch tự vào hồ sơ khi bác sĩ bấm **Bắt đầu khám** ở hàng chờ; bản cũ bắt phải gõ lại mới đóng được phiên;
- lệnh `scripts/demo-pay-vps.sh` báo tiền về cho hóa đơn mới nhất hôm nay của anh Sơn. Lệnh tự lấy mã hóa đơn, số tiền và khóa, không phải sửa gì;
- bấm F5 hai lần liền, mở nhiều tab cùng lúc hay rớt wifi không còn bị đăng xuất hoặc ra trang trắng;
- chuông thông báo tự khép các việc đã xong (bản cũ dồn tới 99+).

**Thông tin demo (chép ra giấy):**

| | |
|---|---|
| Bệnh nhân | **Dương Văn Sơn** (PAT-2026-00491), SĐT **0909869678**, sinh **12/09/1988**, dị ứng **Penicillin**, răng demo **37** |
| Bác sĩ demo | **ThS. BS Trần Tuấn Anh**, đăng nhập `tuanstyle0310@gmail.com` |
| Lễ tân, quản trị | Tài khoản riêng; mật khẩu giữ riêng, không ghi vào tài liệu |

**Việc khác hôm trước:**

- [ ] Tập theo **mục 5**, với bệnh nhân tập, không dùng anh Sơn.
- [ ] Quay video dự phòng một lượt demo 3 phút, lưu trên máy và USB.
- [ ] Máy chiếu: cài phông Be Vietnam Pro, hoặc nhúng phông vào PowerPoint (File → Options → Save → Embed fonts).

### 1.2. Sáng hôm bảo vệ, 30 phút trước

1. Chạy lại **lệnh 4** ở mục 1.1, với `DEMO_FREE_DATE` là hôm nay. Lệnh dọn các lịch hôm qua bị tự đánh "vắng", và lấp các giờ trống hôm nay.
2. Mở **ba cửa sổ Chrome, mỗi cửa sổ một profile riêng** (biểu tượng người dùng góc phải trên → **Thêm**). Hai tab cùng profile dùng chung phiên đăng nhập, nên không đăng nhập được hai vai cùng lúc. Cửa sổ 1 chỉ cần khi làm phần thêm.

| Cửa sổ | Địa chỉ mở sẵn | Đăng nhập | Để sẵn ở trang |
|---|---|---|---|
| **2 – Lễ tân** | `https://admin.gensmile.online/appointments/list` | Tài khoản lễ tân | **Danh sách lịch hẹn** (menu **Lịch hẹn** → **Xem dạng bảng**), ngày hôm nay |
| **3 – Bác sĩ** | `https://admin.gensmile.online/my-queue` | `tuanstyle0310@gmail.com` | **Hàng chờ của tôi** |
| **4 – Quản trị** | `https://admin.gensmile.online` | Tài khoản quản trị | **Dashboard**, khoảng thời gian **6 tháng** |
| 1 – Bệnh nhân (chỉ cho phần thêm) | `https://gensmile.online` | Không | Trang chủ, chế độ điện thoại: F12 → biểu tượng điện thoại |

   **Chuyển cửa sổ bằng một phím (Windows).** Trong cài đặt của từng profile Chrome, ở phần tùy chỉnh hồ sơ, bật tạo lối tắt trên màn hình. Mỗi profile sẽ có biểu tượng riêng trên thanh tác vụ. Ghim rồi kéo theo đúng thứ tự: **1** PowerPoint, **2** Lễ tân, **3** Bác sĩ, **4** Quản trị, **5** Terminal (6 Bệnh nhân nếu dùng). Khi demo, bấm **Win+số** để chuyển. Thử ngay trên máy mình hôm trước; không được thì bấm thẳng biểu tượng trên thanh tác vụ. Trên macOS, dùng Cmd+` để đổi giữa các cửa sổ Chrome.

3. Mở **Terminal**, đăng nhập SSH vào VPS, rồi gõ sẵn lệnh báo tiền về nhưng **chưa bấm Enter**:

   ```bash
   cd /opt/dental-clinic/production
   bash scripts/demo-pay-vps.sh
   ```

   Trên laptop không cần dán khóa nào. Phóng chữ Terminal to (Ctrl + `+`) để hội đồng đọc được.
4. Điện thoại có app ngân hàng để quét QR. **Không chuyển tiền.**
5. Phóng to trình duyệt 125%, tắt thông báo của hệ điều hành, đóng các tab khác, cắm sạc. Có sẵn mạng 4G dự phòng. Dùng chuột rời, không dùng bàn di chuột.
6. PowerPoint mở ở slide 1, chế độ trình chiếu (F5). Nếu có hai màn hình, dùng Presenter View để đọc ghi chú.
7. Đăng nhập lần lượt từng cửa sổ. Hệ thống chỉ cho 5 lần đăng nhập mỗi phút, và khóa tài khoản 15 phút nếu sai mật khẩu 5 lần.
8. Kiểm tra cuối:
   - [ ] `https://gensmile.online/health` hiện `"status":"ok"`.
   - [ ] Ba cửa sổ 2, 3, 4 đã đăng nhập đúng vai.
   - [ ] Terminal đã SSH, lệnh đã gõ sẵn.

### 1.3. Ngay trước khi bắt đầu thuyết trình: đặt lịch cho anh Sơn

```bash
cd /opt/dental-clinic/production
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
```

- Lệnh tạo lịch hẹn **đã xác nhận**, dịch vụ "Khám tổng quát & tư vấn", vào mốc 5 phút kế tiếp cách hiện tại ít nhất 5 phút. Kết quả in giờ hẹn; ghi lại giờ này.
- Check-in được trong khoảng từ 15 phút trước đến 30 phút sau giờ hẹn. Phần slide mất khoảng 8 phút 30, nên chạy lệnh ngay trước khi lên nói (hoặc nhờ người hỗ trợ chạy) là vừa.
- Nếu buổi bảo vệ bị lùi quá 20 phút so với lúc chạy lệnh, chạy lại lệnh; lịch cũ do script tạo sẽ được thay.
- Chạy xong, bấm F5 ở **cửa sổ 2 – Lễ tân**, chọn thẻ **Chưa đến**, rồi **gõ sẵn** `0909869678` vào ô **Tìm theo tên, số điện thoại hoặc mã bệnh nhân**. Trên bảng chỉ còn đúng một dòng của anh Sơn (thẻ **Tất cả** còn hiện cả các lịch cũ đã hủy, dễ bấm nhầm).
- Ở Terminal, gõ lại `bash scripts/demo-pay-vps.sh` (chưa Enter) nếu đã dùng Terminal để chạy lệnh trên.
- Muốn dùng **bản 90 giây** (mục 3.6): check-in anh Sơn luôn lúc này.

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

Slide ghi năm bước, demo 3 phút làm ba bước giữa. Đặt lịch và tra cứu lịch sử đã nói ở slide 11 và 14; hội đồng muốn xem thì làm theo Phụ lục 3.

**Nói:**

> "Sau đây em xin demo trực tiếp trên hệ thống đang chạy, trong 3 phút: lễ tân check-in, bác sĩ khám và được cảnh báo dị ứng, rồi thu tiền bằng QR."

**Chuyển:** Win+2 sang **cửa sổ 2 – Lễ tân** (hoặc bấm biểu tượng trên thanh tác vụ). PowerPoint vẫn để nguyên ở slide 18.

---

## 3. Phần B — Demo trực tiếp (3 phút)

Quy ước: **Bấm** là thao tác theo thứ tự; **Nói** là câu nói **trong lúc bấm**, không dừng tay để nói. Mỗi bước chỉ một câu chốt. **Win+2** nghĩa là chuyển sang cửa sổ 2 (cách ghim ở mục 1.2, bước 2).

### 3.0. Mốc thời gian

Nhìn đồng hồ góc màn hình, hoặc nhờ người ngồi dưới giơ tay ở các mốc.

| Mốc | Lúc này phải đang ở | Nếu trễ hơn 20 giây |
|---|---|---|
| 0:20 | Đã check-in, chuyển sang cửa sổ 3 | Bỏ câu nói ở D1 |
| 1:15 | Hộp **Cảnh báo dị ứng thuốc** đang hiện | Bỏ câu về lịch sử răng ở D2 |
| 1:50 | Đã bấm **Đóng phiên khám** | Tóm tắt chỉ gõ `Trám 37` |
| 2:40 | Hóa đơn **Đã thanh toán**, Terminal hiện `duplicate` | Bỏ lần chạy lại, chỉ nói |
| 3:00 | Dashboard, về slide 18 | Bỏ D4, về thẳng slide |

### 3.1. Mở đầu (0:05)

**Nói:** "Bệnh nhân là anh Dương Văn Sơn, dị ứng Penicillin, đau răng 37, đã gọi điện đặt lịch với bác sĩ Tuấn Anh vào giờ này."

### 3.2. D1. Lễ tân check-in (0:15) — Win+2

**Bấm:** dòng **Dương Văn Sơn** (ô tìm đã gõ sẵn số điện thoại) → **Check-in**. Nếu nút hiện **Có thể check-in sớm từ …**: chọn **Bệnh nhân đến sớm** → **Check-in sớm**.

**Nói:** "Lễ tân check-in. Lúc đặt lịch, máy chủ khóa theo bác sĩ và bệnh nhân rồi mới ghi, nên không thể có hai lịch trùng giờ."

### 3.3. D2. Bác sĩ khám (1:30) — Win+3

Hàng chờ tự cập nhật khi chuyển sang cửa sổ. Không thấy anh Sơn thì bấm F5. Riêng cửa sổ 4 đừng F5: Dashboard sẽ quay về **Hôm nay**, phải chọn lại **6 tháng**.

1. **Bấm:** thẻ anh Sơn → **Bắt đầu khám** → **Bắt đầu khám**.

   **Nói:** "Dị ứng Penicillin hiện đỏ ngay đầu hồ sơ. Lý do khám anh Sơn nói lúc đặt lịch đã tự vào hồ sơ, bác sĩ không phải gõ lại."

2. **Bấm:** **Điều trị & sơ đồ răng** → **răng 37** → **Thêm điều trị cho răng này** → **Dịch vụ từ danh mục** chọn **Trám răng composite** → **Thêm**.

   **Nói:** "Bấm một răng là thấy các lần điều trị trước của đúng răng đó."

3. **Bấm:** **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc** → **Tên thuốc** gõ `Amoxicillin` → **Tạo đơn thuốc**. Hộp **Cảnh báo dị ứng thuốc** hiện ra.

   **Nói (điểm nhấn chính):** "Amoxicillin không có chữ Penicillin, nhưng vẫn bị chặn vì hệ thống so theo nhóm thuốc. Phần này dùng quy tắc cố định, không giao cho AI, vì bỏ sót một lần là nguy hiểm."

4. **Bấm:** **Quay lại sửa đơn** → sửa **Tên thuốc** thành `Clindamycin` → **Tạo đơn thuốc**.

   **Nói:** "Đổi sang Clindamycin, kháng sinh thay thế khi dị ứng Penicillin."

5. **Bấm:** **Tổng quan** → **Tóm tắt cuối cùng** gõ `Trám 37, đổi Clindamycin` → tích ba ô → **Đóng phiên khám**.

   **Nói:** "Đóng phiên là một giao dịch: khóa hồ sơ, trừ vật tư, tự lập hóa đơn nháp. Lỗi một bước thì hủy cả."

Chỉ **Tên thuốc** là bắt buộc nên liều, số ngày để trống cho nhanh. Nếu hội đồng hỏi: "bác sĩ điền như bình thường, em bỏ qua cho kịp giờ". Gõ sai phần đuôi tên thuốc vẫn ra cảnh báo, vì hệ thống nhận cả tiền tố "amoxi".

### 3.4. D3. Thu tiền bằng VietQR (0:45) — Win+2 và Win+5

1. **Bấm:** Win+2 → menu **Hóa đơn** → dòng trên cùng (**Bản nháp**, Dương Văn Sơn, vừa tạo) → **Phát hành hóa đơn**. Thẻ **Thu bằng chuyển khoản** hiện mã QR.

   **Nói:** "Mã VietQR sinh ngay trên máy chủ; khách quét bằng app ngân hàng là số tiền và nội dung tự điền."

2. **Bấm:** Win+5 (Terminal, lệnh đã gõ sẵn) → **Enter**. Dòng cuối có `"outcome":"recorded"`. Win+2: trong tối đa 8 giây hóa đơn tự chuyển **Đã thanh toán**, kèm dòng "Đã nhận … chuyển khoản".

   **Nói (đúng lúc chờ):** "Lệnh này gửi đúng thông báo ngân hàng gửi khi có tiền về; em mô phỏng vì không chuyển tiền thật ở đây. Hệ thống chỉ tự ghi khi nội dung có mã hóa đơn và số tiền không vượt số nợ."

3. **Bấm:** Win+5 → **↑** → **Enter**. Dòng cuối có `"outcome":"duplicate"`.

   **Nói:** "Ngân hàng gửi lại thông báo thì cũng chỉ ghi một lần, nhờ ràng buộc duy nhất trên mã giao dịch."

**Nếu lỗi:**

- Rớt wifi: màn hình báo **Mất kết nối mạng** và tự mở lại khi có mạng; đừng đóng cửa sổ, bật 4G của điện thoại.
- Terminal in `LỖI: …`: đọc lý do, thường là chưa bấm **Phát hành hóa đơn**. Bấm xong rồi Enter lại.
- Lệnh không chạy được: ở hóa đơn bấm **Thu tiền** → chuyển khoản → xác nhận, và nói "khi đã nối ngân hàng, bước này hệ thống tự làm".

### 3.5. D4. Dashboard (0:15) — Win+4

**Bấm:** Win+4 (Dashboard, **6 tháng** đã mở sẵn). Chỉ vào thẻ **Chỉ số vận hành**.

**Nói:** "Mọi thao tác vừa làm đổ về dashboard. Mỗi chỉ số có tử số, mẫu số và vạch mục tiêu, nên kiểm chứng được."

**Chuyển:** Win+1 về PowerPoint (slide 18), sang Phần C.

### 3.6. Bản 90 giây (khi bị giục giờ)

Chuẩn bị thêm: check-in anh Sơn ngay sau lệnh ở mục 1.3, để anh Sơn nằm sẵn trong hàng chờ bác sĩ. Lời mở đầu gộp vào bước đầu tiên.

| Mốc | Bấm | Nói |
|---|---|---|
| 0:00 | Win+3 → thẻ anh Sơn → **Bắt đầu khám** → **Bắt đầu khám** | "Anh Sơn dị ứng Penicillin, hiện đỏ đầu hồ sơ." |
| 0:10 | **Điều trị & sơ đồ răng** → **răng 37** → **Trám răng composite** → **Thêm** | (không nói) |
| 0:25 | **Đơn thuốc** → `Amoxicillin` → **Tạo đơn thuốc** | Câu điểm nhấn chính ở D2 bước 3 |
| 0:45 | **Quay lại sửa đơn** → `Clindamycin` → **Tạo đơn thuốc** → **Tổng quan** → `Trám 37` → ba ô → **Đóng phiên khám** | "Đóng phiên tự lập hóa đơn." |
| 1:05 | Win+2 → **Hóa đơn** → dòng trên cùng → **Phát hành hóa đơn** → Win+5 → **Enter** | "Ngân hàng báo tiền về là hệ thống tự ghi; gửi lại cũng chỉ ghi một lần." |
| 1:25 | Win+2: **Đã thanh toán** → Win+1 về slide | |

Bước điều trị răng 37 không bỏ được: thiếu nó hóa đơn bằng 0 đồng, tự đóng, không còn gì để thu.

---

## 4. Phần C — Kết (0:30) — quay lại slide 18

**Bấm:** Win+1 về PowerPoint, vẫn ở slide 18 "Em xin cảm ơn thầy cô đã lắng nghe". Nếu hiện màn hình soạn thảo thay vì trình chiếu, bấm Shift+F5 để chiếu tiếp từ slide đang đứng.

**Nói:**

> "Vừa rồi là trọn một vòng nghiệp vụ trên hệ thống đang chạy thật: lễ tân tiếp nhận, bác sĩ khám và được cảnh báo dị ứng, thu tiền bằng QR không ghi trùng, và quản lý theo dõi số liệu. Hệ thống đáp ứng các mục tiêu của phiếu giao đề tài, với khoảng 2.000 kiểm thử tự động đều đạt. Hạn chế lớn nhất là chưa lưu phim X-quang và chưa thử nghiệm tại phòng khám thật; đó cũng là hướng phát triển tiếp theo.
>
> Em xin cảm ơn thầy cô đã lắng nghe, kính mời thầy cô đặt câu hỏi."

**Không mở** menu *Tin nhắn SMS / Zalo*: báo cáo đã bỏ phần Zalo. Nếu được hỏi: "phần kết nối Zalo có trong mã nhưng ngoài phạm vi báo cáo."

---

## 5. Luyện tập để nhanh hơn

Máy chạy cả chuỗi bấm D1 → D3 chỉ mất khoảng 10 giây (đo trên bản cục bộ). Ba phút là để nói và tìm nút. Muốn nhanh thì tập cho tay biết nút nằm đâu, và chỉ học thuộc câu chốt.

### 5.1. Không tập trên hồ sơ anh Sơn

Mỗi lượt tập thêm một lần trám răng 37 vào lịch sử khám thật. Nếu tập trên hồ sơ anh Sơn, ngày bảo vệ bấm răng 37 sẽ thấy cả chục lần trám tập. Hãy chọn một bệnh nhân mẫu khác cũng dị ứng Penicillin. Tra lại **sau** mỗi lần chạy lệnh đầu buổi (mục 5.2), vì mã bệnh nhân mẫu có thể đổi:

```bash
cd /opt/dental-clinic/production
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA' <<'SQL'
SELECT code, full_name, primary_phone FROM patients
WHERE deleted_at IS NULL AND primary_phone IS NOT NULL AND primary_phone <> '0909869678'
  AND allergies::text ILIKE '%penicillin%'
ORDER BY code LIMIT 3;
SQL
```

Lấy mã của một dòng (dạng `PAT-2026-00112`). Dưới đây gọi là `<BN tập>`. Khi tập, ô tìm ở cửa sổ 2 gõ số điện thoại của bệnh nhân này.

### 5.2. Lệnh cho mỗi buổi tập (chạy trên VPS)

```bash
cd /opt/dental-clinic/production
# Đầu buổi, một lần: giữ trống lịch bác sĩ demo hôm nay
DEMO_FREE=tuanstyle0310@gmail.com DEMO_FREE_DATE=$(TZ=Asia/Ho_Chi_Minh date +%F) bash scripts/demo-months-vps.sh
# Mỗi lượt: lịch hẹn mới cho bệnh nhân tập, 5–10 phút nữa
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=<BN tập> bash scripts/demo-appointment-vps.sh
# Đến D3 của lượt đó (Terminal gõ sẵn lệnh này thay cho lệnh không có DEMO_PATIENT)
DEMO_PATIENT=<BN tập> bash scripts/demo-pay-vps.sh
```

- Không chạy lệnh đầu buổi thì lịch bác sĩ demo hôm đó đã kín dữ liệu mẫu, và lệnh đặt lịch báo "Bác sĩ đã có lịch hẹn … chọn giờ khác".
- Lượt tập dở (đã check-in hoặc đang khám) không cần đóng: lệnh đặt lịch của lượt sau tự bỏ lượt đó. Một lượt cả đặt lại mất khoảng 5 phút.

### 5.3. Năm lượt, bấm giờ bằng điện thoại

| Lượt | Cách tập | Đạt khi |
|---|---|---|
| 1–2 | Chỉ bấm, không nói; đọc nhỏ tên nút trước khi bấm | D1 → D4 dưới 1 phút 30 |
| 3–4 | Bấm và nói đúng câu chốt; có người bấm giờ theo bảng mốc 3.0 | Dưới 3 phút, không mốc nào trễ quá 10 giây |
| 5 | Cả bài: slide rồi demo, có người ngồi nghe và hỏi chen | Dưới 12 phút |
| Thêm | Một lượt bản 90 giây | Dưới 1 phút 40 |

Sau mỗi lượt, ghi lại bước chậm nhất rồi tập riêng bước đó ba lần liền. Thường chậm nhất là kê đơn (D2 bước 3–4).

### 5.4. Mẹo cho nhanh

- Nói trong lúc tay bấm. Không dừng lại để nói, không đọc lại chữ trên màn hình.
- Chỉ một chỗ phải chờ máy: 8 giây sau khi báo tiền về. Câu nói ở D3 bước 2 vừa đúng độ dài đó.
- Chỉ gõ ba chỗ. Tóm tắt gõ sai thì để nguyên, không xóa sửa.
- Chuyển cửa sổ bằng Win+số, không bấm Alt+Tab nhiều lần.
- Chuột rời, trình duyệt 125%: nút to, ít bấm trượt.
- Lỡ bấm nhầm thì nói "em quay lại một bước", bấm lại, đừng giải thích dài.

---

## Phụ lục 1. Bảng nhắc nhanh (in ra một trang, để cạnh máy)

| # | Màn hình | Bấm chính | Câu chốt |
|---|---|---|---|
| 0 | VPS | Trước khi lên nói: `DEMO_APPT_AT=now … demo-appointment-vps.sh` → F5 cửa sổ 2 → gõ sẵn `0909869678` | In giờ hẹn của anh Sơn |
| A | Slide 1–17 | → (8 phút 20) | "24 module, 343 API, 71 bảng, 2.050 kiểm thử" |
| 18 | Slide 18 | Win+2 | "Demo 3 phút trên hệ thống đang chạy" |
| D1 | Win+2 Lễ tân | Dòng anh Sơn → **Check-in** | "Không đặt trùng được" |
| D2 | Win+3 Bác sĩ | **Bắt đầu khám** ×2 → **răng 37** → Trám → `Amoxicillin` → **Quay lại sửa đơn** → `Clindamycin` → **Tổng quan** → tóm tắt, 3 ô → **Đóng phiên khám** | "Cảnh báo dị ứng theo nhóm thuốc" |
| D3 | Win+2, Win+5 | **Hóa đơn** → dòng đầu → **Phát hành hóa đơn** → Terminal Enter → **Đã thanh toán** → ↑ Enter → `duplicate` | "Tiền về tự ghi, không ghi trùng" |
| D4 | Win+4 Quản trị | Dashboard 6 tháng | "Chỉ số có tử số, mẫu số, mục tiêu" |
| C | Win+1 | Slide 18 | "Hạn chế: X-quang, chưa thử ở phòng khám thật" |

Mốc demo: **0:20** check-in xong · **1:15** đang hiện cảnh báo · **1:50** đóng phiên · **2:40** đã thanh toán · **3:00** về slide.

## Phụ lục 2. Bị nhắc giờ thì cắt theo thứ tự

1. Mọi phần ✚.
2. Slide 11–14: lướt trong 20 giây, chỉ nói "phần này em demo trực tiếp".
3. D4 dashboard (15 giây): nói một câu về số liệu khi quay về slide.
4. Lần chạy lại lệnh ngân hàng (D3 bước 3): chỉ **nói** câu về không ghi trùng.
5. Vẫn thiếu giờ: chuyển sang **bản 90 giây** (mục 3.6).

**Không cắt** cảnh báo dị ứng (D2) và tiền về tự ghi (D3). Đây là hai điểm mạnh nhất của phần demo.

## Phụ lục 3. Nếu hội đồng muốn xem thêm

| Yêu cầu | Làm gì |
|---|---|
| Xem bệnh nhân tra cứu lịch sử | Cửa sổ 2: menu **Bệnh nhân** → gõ `0909869678` → mở hồ sơ anh Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**. Cửa sổ 1 (chế độ điện thoại): dán đường dẫn, chỉ vào lần khám hôm nay, răng 37, đơn Clindamycin. Nói: "Không cần tài khoản; đường dẫn hạn 7 ngày, máy chủ chỉ lưu mã băm SHA-256 của đường dẫn." |
| Xem phân quyền | Đặt cửa sổ 4 và cửa sổ 3 cạnh nhau: menu quản trị có **Nhân sự**, **Bảng lương**, **Vai trò & quyền**, **Nhật ký kiểm toán**; menu bác sĩ chỉ có **Hàng chờ của tôi**, **Lịch của tôi**, **Bệnh nhân của tôi**, **Lương của tôi**. |
| Xem lịch tháng 1 | **Lịch hẹn** → **Tháng** → **Kỳ sau**: lịch tháng 1 đã kín. |
| Xem nhật ký vừa ghi | **Nhật ký kiểm toán**, lọc hôm nay: check-in, đóng phiên khám, tiền chuyển khoản vừa ghi. |
| Xem AI soạn ghi chú | Trong phiên khám, tab **Ghi chú** → **AI soạn từ ghi nhanh**: gõ `dau R37 3 ngay, tram composite, TD 1 tuan` → **Soạn ghi chú** → **Thêm vào ghi chú**. Nói: "AI chỉ soạn nháp từ đúng dòng bác sĩ gõ, không nhận tên hay số điện thoại bệnh nhân, và không tự lưu." |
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
| Phiên đăng nhập bị đánh cắp thì sao? | Token truy cập chỉ sống 15 phút; token làm mới nằm trong cookie HttpOnly, đổi mới sau mỗi lần dùng. Token cũ bị dùng lại sau hơn 30 giây thì thu hồi mọi phiên của tài khoản và ghi nhật ký. 30 giây đầu được chấp nhận vì hai tab của cùng một trình duyệt có thể gửi trùng. |
| Bác sĩ A xem được bệnh nhân của bác sĩ B không? | Không. Giới hạn theo dòng dữ liệu kiểm ở máy chủ cho mọi truy vấn; có kiểm thử API riêng cho việc này. |
| Sửa hồ sơ sau khi đóng phiên? | Không sửa được, chỉ ghi bổ sung trong 30 ngày và giữ nguyên bản gốc, đúng yêu cầu hồ sơ bệnh án. |
| Vì sao NestJS + Prisma + PostgreSQL? | TypeScript cả hai đầu; NestJS có module, guard, DI hợp với 24 module nghiệp vụ; PostgreSQL có giao dịch, khóa tư vấn, kiểu số thập phân cho tiền. |
| Hiệu năng thế nào? | Thao tác hằng ngày 12–15 ms trung vị, dashboard 46 ms (Bảng 5.8). Sau báo cáo, em còn gộp phần kiểm tra đăng nhập và quyền ở mỗi request từ 5 truy vấn xuống 1; API nhẹ nhanh khoảng 2,4 lần. Chưa kiểm thử tải nhiều người dùng, đã nêu ở phần hạn chế. |
| Dữ liệu demo là thật? | Không. Đây là dữ liệu mẫu do script sinh từ tháng 6/2026 đến tháng 1/2027: gần 2.000 bệnh nhân, vài nghìn lượt khám, xếp đúng ca làm của từng bác sĩ, đánh dấu "Dữ liệu mẫu (demo)". Mỗi ca đi theo phác đồ thật (ví dụ điều trị tủy 3 lần hẹn rồi bọc sứ), có quy tắc cho hợp chuyên môn: dịch vụ trẻ em chỉ cho trẻ, răng khớp dịch vụ, không kê nhóm Penicillin cho người dị ứng. |
| Còn thiếu gì? | Phim X-quang/DICOM, kiểm thử tải, thử nghiệm tại phòng khám thật, nhiều chi nhánh, liên thông đơn thuốc điện tử. |

## Phụ lục 5. Sau buổi bảo vệ

```bash
cd /opt/dental-clinic/production
bash scripts/clinic-hours-vps.sh normal            # chỉ khi đã bật 24/24
DEMO_CLEANUP=1 bash scripts/demo-defense-vps.sh    # chỉ khi đã mở ca demo
```

Dữ liệu tháng có thể giữ nguyên cho các buổi giới thiệu sau. Mỗi khi cần làm mới, chạy lại `bash scripts/demo-months-vps.sh` (có `DEMO_FROM`, `DEMO_TO` nếu muốn đổi khoảng tháng).
