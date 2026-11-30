# Hướng dẫn thuyết trình và demo GenSmile

> Cập nhật 30/11/2026, theo bản đang chạy (trang bệnh nhân `gensmile.online`, trang quản trị `admin.gensmile.online`). Tên nút, tên menu trong tài liệu là chữ thật trên giao diện.
>
> Tổng thời lượng khoảng **15 phút**: **Phần A** nói tổng quan 5 phút, **Phần B** demo luồng chính 9 phút, **Phần C** kết 1 phút. Bước có dấu ✂ bỏ được khi bị nhắc giờ.
>
> Chuẩn bị dữ liệu, mở ca bác sĩ, lệnh mô phỏng ngân hàng và bộ câu hỏi của hội đồng: xem `KICH_BAN_DEMO_BAO_VE.md` (mục 3 và mục 6).

---

## 0. Nạp dữ liệu demo (chạy trên VPS)

Chạy hôm trước hoặc sáng hôm bảo vệ, mỗi lệnh chờ xong mới chạy lệnh sau; thay ngày bằng ngày bảo vệ. Ba lệnh này giống mục 3.1 của `KICH_BAN_DEMO_BAO_VE.md`:

```bash
cd /opt/dental-clinic/production
git fetch origin; git show origin/claude/trusting-gauss-8544yk:scripts/deploy-vps.sh > /tmp/deploy-vps.sh; bash /tmp/deploy-vps.sh origin/claude/trusting-gauss-8544yk
bash scripts/clinic-hours-vps.sh 24h
DEMO_DATE=2026-12-05 DEMO_DENTIST="Trần Tuấn Anh" bash scripts/demo-defense-vps.sh
```

Lệnh 1 deploy nhánh có các script demo; code hệ thống giống hệt `main`. Lệnh 2 mở cửa 24/24 và tạm bỏ quy tắc đặt trước 2 giờ (xem mục 0.0). Lệnh 3 nạp dữ liệu demo.

Lệnh 3 tự làm các việc sau:

1. Chọn bệnh nhân demo: nam, 25–60 tuổi, có ít nhất 3 lần khám đã đóng, đã điều trị răng 37 (không có thì răng hàm 36, 47 hoặc 46), ưu tiên người tên Sơn.
2. Thêm dị ứng **Penicillin** cho bệnh nhân đó, và đổi các đơn Amoxicillin cũ của người này sang Clindamycin.
3. Chọn bác sĩ demo theo `DEMO_DENTIST` (không ghi thì lấy bác sĩ đã điều trị răng đó), và gán **mọi dịch vụ** đang hoạt động cho **mọi bác sĩ**.
4. Mở ca **00:00–23:59** cho **mọi bác sĩ** trong 7 ngày tính từ ngày bảo vệ (đổi số ngày bằng `DEMO_DAYS=…`).
5. Hủy lịch hẹn còn mở trong ngày đó và các yêu cầu đặt lịch đang chờ của bệnh nhân này, để làm lại kịch bản từ đầu.

Kết quả in ra có dạng như sau (số liệu lấy từ lần chạy thử trên máy cục bộ):

```
Bệnh nhân   : Bùi Minh Hùng (PAT-2026-00070)
  SĐT       : 0945939336
  Ngày sinh : 22/03/1973
  Dị ứng    : Penicillin
  Răng demo : 37 (12 lần khám đã đóng)
Bác sĩ demo : BS. Trần Thu Hà — đăng nhập bacsi2@demo.gensmile.online
Lễ tân      : letan1@demo.gensmile.online
```

**Chép kết quả này ra giấy.** Trong tài liệu, "anh Sơn" và "răng 37" chỉ là tên minh họa: khi demo, dùng đúng họ tên, SĐT, ngày sinh, số răng và tài khoản bác sĩ mà script in ra. Script không đọc và không đổi mật khẩu. Chạy lại lệnh thì vẫn ra cùng bệnh nhân đó.

- **Mỗi lần tập dượt xong:** chạy lại lệnh để dọn lịch hẹn của ngày demo.
- **Sau buổi bảo vệ:** chạy `DEMO_CLEANUP=1 bash scripts/demo-defense-vps.sh` để xóa ca mở thêm và gỡ dịch vụ gán thêm.

Script **không** làm được các việc sau, cần tự làm (xem `KICH_BAN_DEMO_BAO_VE.md`, mục 3):

- Đặt giờ mở cửa của phòng khám: xem mục 0.0 ngay dưới đây.
- Kiểm tra AI và VietQR.
- Dán khóa vào lệnh mô phỏng ngân hàng.

## 0.0. Mở cửa phòng khám 24/24 (cho buổi demo)

Mặc định phòng khám chỉ nhận đặt online trong giờ mở cửa (T2–T7, 08:00–12:00 và 13:30–19:00; Chủ nhật nghỉ). Nếu không mở 24/24 thì bảo vệ buổi tối hoặc Chủ nhật, khách sẽ không đặt online được. Chạy trên VPS:

```bash
cd /opt/dental-clinic/production; bash scripts/clinic-hours-vps.sh 24h
```

Script sửa `CLINIC_HOURS` và `CLINIC_SUNDAY_HOURS` trong `.env.production` thành `00:00 – 23:59`, lưu bản sao của file cũ, rồi deploy lại. Phải deploy lại vì trang chủ đọc giờ mở cửa lúc build.

- Sau khi chạy, trang chủ và trợ lý AI sẽ hiện giờ mở cửa "00:00 – 23:59".
- Giờ mở cửa không tự mở ca cho bác sĩ: giờ trống phải vừa trong giờ mở cửa vừa trong ca làm của bác sĩ. Lệnh nạp dữ liệu (lệnh 3) mở ca 00:00–23:59 cho mọi bác sĩ trong 7 ngày, nên phải chạy **cả hai lệnh** thì mới đặt được mọi giờ.
- Chế độ `24h` cũng tạm bỏ quy tắc "đặt online trước ít nhất 2 giờ" (`BOOKING_MIN_LEAD_MIN=0`), để đặt được giờ gần nhất rồi đi tiếp luồng khám, điều trị ngay.
- **Sau buổi bảo vệ**, trả về giờ cũ bằng `bash scripts/clinic-hours-vps.sh normal`.

## 0.1. Chuẩn bị bốn tab

Mỗi tab là **một cửa sổ Chrome dùng profile riêng**. Hai tab trong cùng một profile sẽ dùng chung phiên đăng nhập, nên không đăng nhập được hai vai cùng lúc. Có thể tạo profile ở biểu tượng người dùng góc phải trên → **Thêm**.

| Tab | Mở sẵn địa chỉ | Đăng nhập | Trang đang mở trước khi bắt đầu |
|---|---|---|---|
| **Tab 1 – Bệnh nhân** | `https://gensmile.online/booking` | Không | Bước **Dịch vụ** của trang đặt lịch. Bật chế độ điện thoại: F12 → biểu tượng điện thoại |
| **Tab 2 – Lễ tân** | `https://admin.gensmile.online` | Tài khoản lễ tân | Menu **Yêu cầu đặt lịch** |
| **Tab 3 – Bác sĩ** | `https://admin.gensmile.online` | Tài khoản bác sĩ demo | Menu **Hàng chờ của tôi** |
| **Tab 4 – Quản trị** | `https://admin.gensmile.online` | Tài khoản quản trị | **Dashboard**, khoảng thời gian **6 tháng** |

Ngoài bốn tab trên còn cần:

- **Slide** cho Phần A, gồm 5 slide (mục A.1 đến A.5), mở ở một cửa sổ riêng.
- **Terminal** đã dán sẵn lệnh mô phỏng ngân hàng (mục 3.3 của `KICH_BAN_DEMO_BAO_VE.md`). Khóa chỉ dán lúc chuẩn bị, không chụp màn hình.
- **Video dự phòng** quay sẵn từng bước B1 đến B6.

Chuyển giữa các cửa sổ bằng **Alt+Tab** (macOS: **Cmd+`**). Phóng to trình duyệt 125% để máy chiếu đọc rõ.

---

## Phần A. Nói tổng quan (5 phút, dùng slide)

### A.1. Bài toán (1 phút) — slide "Bài toán"

**Nói:**

> "Em xin trình bày đồ án *Phát triển phần mềm quản lý phòng khám nha khoa*, sản phẩm là ứng dụng web GenSmile.
>
> Một phòng khám nha khoa tư nhân thường quản lý bằng sổ giấy, bảng tính và tin nhắn, nên hay gặp bốn vấn đề. Thứ nhất, lịch hẹn bị chồng chéo hoặc để trống ghế. Thứ hai, bác sĩ muốn biết một chiếc răng đã điều trị gì thì phải lật lại hồ sơ. Thứ ba, công nợ của khách điều trị nhiều đợt khó theo dõi. Thứ tư, chủ phòng khám không có số liệu tin cậy để ra quyết định.
>
> Mục tiêu của đồ án là số hóa trọn vòng hoạt động của phòng khám, từ lúc khách đặt lịch tới lúc thanh toán và được nhắc tái khám."

### A.2. Luồng nghiệp vụ chính (1 phút) — slide "Luồng chính" (vẽ 6 ô nối bằng mũi tên)

```
Đặt lịch  →  Tiếp nhận  →  Khám, điều trị  →  Thanh toán  →  Tái khám, tra cứu  →  Báo cáo
(bệnh nhân)  (lễ tân)      (bác sĩ)            (lễ tân)       (bệnh nhân)           (quản lý)
```

**Nói:**

> "Bài toán xoay quanh một vòng nghiệp vụ gồm sáu bước, đi qua bốn nhóm người dùng.
>
> 1. Bệnh nhân tự đặt lịch trên mạng, không cần tài khoản.
> 2. Lễ tân duyệt yêu cầu và check-in khi khách đến.
> 3. Bác sĩ khám, ghi điều trị lên sơ đồ răng và kê đơn.
> 4. Đóng phiên khám thì hóa đơn tự sinh; lễ tân thu tiền mặt hoặc chuyển khoản qua mã QR.
> 5. Hệ thống nhắc tái khám, và bệnh nhân tự xem lại lịch sử khám qua đường dẫn bảo mật.
> 6. Mọi dữ liệu trên đổ về báo cáo, để quản lý theo dõi doanh thu và hiệu suất.
>
> Các phân hệ còn lại, gồm nhân sự, ca làm, lương, kho vật tư và chi phí, phục vụ cho vòng này."

### A.3. Quy mô hệ thống (1,5 phút) — slide "Quy mô"

Slide là một bảng số:

| Hạng mục | Số lượng |
|---|---|
| Nhóm người dùng | 4: bệnh nhân, lễ tân, bác sĩ, quản lý |
| Yêu cầu chức năng | 35, chia 9 nhóm |
| Module nghiệp vụ ở máy chủ | 24 |
| API | 343 |
| Bảng dữ liệu | 71 |
| Mã quyền | 133 |
| Kiểm thử tự động | khoảng 2.050 ca (1.814 đơn vị, 113 API, 123 giao diện), đạt 100% |
| Triển khai | Docker trên máy chủ ảo; `gensmile.online` cho bệnh nhân, `admin.gensmile.online` cho nhân viên |

**Nói:**

> "Về quy mô: hệ thống gồm giao diện React, máy chủ NestJS và cơ sở dữ liệu PostgreSQL. Máy chủ có 24 module nghiệp vụ với 343 API. Cơ sở dữ liệu có 71 bảng, chia chín nhóm như Hình 3.2 trong báo cáo.
>
> Phân quyền gồm hai lớp. Lớp thứ nhất là 133 mã quyền gán theo vai trò. Lớp thứ hai giới hạn theo từng dòng dữ liệu, ví dụ bác sĩ chỉ xem được bệnh nhân của mình.
>
> Mỗi lần cập nhật, khoảng 2.000 kiểm thử tự động phải đạt hết thì mới được đưa lên. Hệ thống đang chạy thật trên máy chủ, trang cho bệnh nhân và trang cho nhân viên tách hai tên miền."

### A.4. Kiến trúc (0,5 phút) — slide "Kiến trúc" (dùng Hình 3.1)

**Nói:**

> "Trình duyệt gọi Nginx. Nginx trả giao diện và chuyển các yêu cầu `/api` cho máy chủ NestJS, máy chủ này đọc ghi PostgreSQL. Hệ thống còn kết nối ba dịch vụ ngoài: ngân hàng báo tiền về qua webhook, dịch vụ email và SMS, và mô hình ngôn ngữ lớn cho trợ lý AI."

### A.5. Chọn luồng để demo (1 phút) — slide "Kịch bản demo"

**Nói:**

> "Hệ thống có nhiều chức năng, nên phần demo em chọn **đúng luồng chính** vừa nêu, theo một bệnh nhân là anh Sơn. Anh Sơn là khách cũ, **dị ứng Penicillin**, đau răng số 37. Em chọn luồng này vì ba lý do:
>
> - nó đi qua cả bốn vai và sáu bước của bài toán;
> - nó chạm vào những phần khó nhất của đồ án: chống đặt trùng lịch, lịch sử điều trị theo từng răng, cảnh báo dị ứng theo nhóm thuốc, và tiền chuyển khoản tự ghi vào hóa đơn mà không ghi trùng;
> - cuối luồng có thể cho thấy phân quyền và báo cáo.
>
> Em sẽ dùng bốn cửa sổ, mỗi cửa sổ là một người dùng."

Chuyển sang **Tab 4 – Quản trị** để bắt đầu Phần B.

---

## Phần B. Demo luồng chính (9 phút)

Quy ước: **Tab** là cửa sổ cần mở; **Bấm** là thao tác; **Nói** là lời gợi ý, nói tự nhiên, không đọc nguyên văn.

### B0. Lướt toàn hệ thống (30 giây) — Tab 4 – Quản trị

**Bấm:** chỉ chuột lần lượt vào các nhóm menu bên trái, không mở trang nào:

| Nhóm menu | Các mục |
|---|---|
| **Lễ tân** | Lịch hẹn, Hôm nay, Yêu cầu đặt lịch, Danh sách chờ, Nhắc tái khám |
| **Lâm sàng** | Bệnh nhân, Bệnh án |
| **Tài chính** | Hóa đơn, Chuyển khoản cần xử lý, Chi phí, Kho vật tư |
| **Nhân sự & Lương** | Nhân sự, Bác sĩ, Lịch làm việc, Bảng lương |
| **Báo cáo** | Báo cáo |
| **Quản trị** | Người dùng, Vai trò & quyền, Nhật ký kiểm toán, Dịch vụ, Cài đặt |

**Nói:**

> "Đây là toàn bộ menu của quản trị, chia bảy nhóm theo nghiệp vụ. Bây giờ em đi theo luồng chính."

### B1. Bệnh nhân đặt lịch trực tuyến (1,5 phút) — Tab 1 – Bệnh nhân

**Bấm:**

1. Bước **Dịch vụ**: gõ `khám` vào ô tìm kiếm → chọn **Khám tổng quát & tư vấn**. Chỉ vào giá tham khảo và thời lượng trên thẻ.
2. Bước **Bác sĩ**: chỉ vào số năm kinh nghiệm và số sao → bấm **Xem hồ sơ** của bác sĩ demo → **Chọn bác sĩ này và xem giờ trống**.
3. Bước **Thời gian**: **Ngày** chọn hôm nay → **Giờ còn trống** chọn giờ **cách hiện tại khoảng 10–20 phút** (thường là giờ sớm nhất hoặc giờ kế tiếp) → **Tiếp tục**. Không chọn giờ xa hơn, để bác sĩ khám ngay sau khi check-in.
4. Bước **Thông tin**: nhập **Số điện thoại** và **Ngày sinh** của anh Sơn → bấm **Tìm hồ sơ cũ** (họ tên tự điền) → tích ô đồng ý → **Gửi yêu cầu đặt lịch**. Màn hình hiện "Đã gửi yêu cầu đặt lịch".

**Nói:**

> "Khách chọn dịch vụ trước, rồi chọn bác sĩ làm được dịch vụ đó. Giờ trống được tính từ lịch làm việc của bác sĩ, trừ giờ đã có người hẹn, ngày nghỉ và thời gian đệm.
>
> Khách cũ chỉ cần nhập số điện thoại và ngày sinh là hệ thống nhận ra hồ sơ. Yêu cầu này chưa thành lịch hẹn cho đến khi lễ tân duyệt."

**Nếu không còn giờ trống:** chọn **ngày mai**. Ở bước B2, sau khi duyệt, dùng **Lịch hẹn → Khách vãng lai** để tiếp nhận anh Sơn ngay hôm nay.

### B2. Lễ tân duyệt và check-in (1 phút) — Tab 2 – Lễ tân

**Bấm:**

1. Menu **Yêu cầu đặt lịch** (có số đỏ) → dòng của anh Sơn → **Xử lý yêu cầu**.
2. Chỉ vào ô **Hồ sơ bệnh nhân của yêu cầu này**: hệ thống gợi ý đúng hồ sơ cũ.
3. **Xác nhận lịch hẹn** → hiện thông báo "Đã xác nhận lịch hẹn".
4. Menu **Lịch hẹn** → gõ số điện thoại vào ô tìm kiếm → bấm dòng của anh Sơn → **Check-in** (giờ hẹn còn dưới 15 phút nên check-in được ngay). Nếu nút hiện **Có thể check-in sớm từ …** thì chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.

**Quan trọng:** lễ tân phải **xác nhận trước giờ hẹn**. Nếu giờ hẹn trôi qua mà chưa xác nhận, hệ thống báo "Giờ hẹn đã qua, hãy đề xuất giờ khác hoặc từ chối yêu cầu". Khi đó bấm **đề xuất giờ khác**, hoặc dùng **Lịch hẹn → Khách vãng lai**.

**Nói:**

> "Hệ thống gợi ý hồ sơ trùng chứ không tạo hồ sơ mới, để lịch sử khám và dị ứng không bị tách làm hai.
>
> Khi tạo lịch hẹn, máy chủ khóa theo bác sĩ và bệnh nhân rồi mới kiểm tra trùng giờ, nên hai lễ tân đặt cùng một giờ cũng không thể tạo hai lịch trùng nhau.
>
> Check-in sớm hơn 15 phút trước giờ hẹn phải có lý do, và được ghi vào nhật ký."

### B3. Bác sĩ khám (3 phút) — Tab 3 – Bác sĩ

**Bấm và nói theo thứ tự:**

1. **Hàng chờ của tôi** → thẻ anh Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.
   **Nói:** "Thẻ **Tiền sử và dị ứng** nằm ngay đầu phiên khám, chữ Penicillin màu đỏ."
2. Tab **Ghi chú** → chọn loại **Lý do khám** → **Thêm ghi chú** → gõ `Đau răng 37 ba ngày, ăn nhai đau` → **Thêm**.
   ✂ Có thể thay bằng **AI soạn từ ghi nhanh**: gõ `dau R37 3 ngay, tram composite, TD 1 tuan` → **Soạn ghi chú** → **Thêm vào ghi chú**. **Nói:** "AI chỉ soạn nháp từ dòng bác sĩ gõ, không nhận tên hay số điện thoại bệnh nhân, và không tự lưu." Nếu hiện dòng "Chưa dùng được AI…" thì thêm lý do khám bằng tay như trên.
3. Tab **Điều trị & sơ đồ răng** → bấm **răng 37**.
   **Nói:** "Bấm một răng là thấy tình trạng và các lần điều trị trước của đúng răng đó: ngày nào, bác sĩ nào. Đây là điểm khác biệt của phần mềm nha khoa so với phần mềm phòng khám thông thường."
4. **Thêm điều trị cho răng này** → **Dịch vụ từ danh mục** chọn **Trám răng composite** (giá tự điền) → **Thêm**.
5. Tab **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc**, điền: Tên thuốc `Amoxicillin`, Liều `500mg`, Tần suất `3 lần/ngày`, Số lượng `15`, Đơn vị `viên`, Số ngày `5` → **Tạo đơn thuốc**.
   Hộp **Cảnh báo dị ứng thuốc** hiện ra.
   **Nói (điểm nhấn chính):** "Tên Amoxicillin không chứa chữ Penicillin, nhưng hệ thống vẫn cảnh báo vì so theo **nhóm thuốc**. Phần này chạy bằng quy tắc cố định, không giao cho AI, vì bỏ sót một lần là nguy hiểm cho bệnh nhân."
   Bấm **Quay lại sửa đơn** → đổi Tên thuốc thành `Clindamycin`, Liều `300mg` → **Tạo đơn thuốc**.
6. Tab **Tổng quan** → ô **Tóm tắt cuối cùng** gõ `Trám composite răng 37. Kê Clindamycin do dị ứng Penicillin. Tái khám sau 1 tuần.` → tích ba ô kiểm → **Đóng phiên khám**.
   **Nói:** "Đóng phiên khám là một giao dịch duy nhất: khóa hồ sơ, trừ vật tư trong kho, cập nhật lịch hẹn và tự lập hóa đơn nháp. Một bước lỗi thì cả giao dịch hủy. Sau khi đóng, hồ sơ không sửa được nữa, chỉ ghi bổ sung được trong 30 ngày."

### B4. Thu tiền bằng QR (2 phút) — Tab 2 – Lễ tân, sau đó Terminal

**Bấm:**

1. Menu **Hóa đơn** → tìm tên anh Sơn → mở hóa đơn nháp vừa sinh → **Phát hành hóa đơn**.
2. Chỉ vào thẻ **Thu bằng chuyển khoản**: mã QR, số tiền, nội dung chứa mã hóa đơn.
   **Nói:** "Mã QR theo chuẩn VietQR, khách quét bằng app ngân hàng là số tiền và nội dung tự điền."
3. Giữ nguyên trang, chuyển sang **Terminal**, sửa mã hóa đơn và số tiền rồi chạy lệnh mô phỏng ngân hàng. Kết quả là `recorded`. Quay lại **Tab 2**: sau vài giây hóa đơn tự chuyển sang **Đã thanh toán**.
   **Nói:** "Lệnh này gửi đúng thông báo mà ngân hàng gửi khi tiền về; em mô phỏng vì không chuyển tiền thật ở đây. Hệ thống chỉ tự ghi khi nội dung có mã hóa đơn và số tiền không vượt số nợ."
4. ✂ Chạy lại đúng lệnh đó → kết quả `duplicate`. Phần **Lịch sử thanh toán** vẫn chỉ có một phiếu thu.
   **Nói:** "Ngân hàng có thể gửi lại một thông báo nhiều lần, nhưng mỗi mã giao dịch chỉ được ghi một lần."
5. Thẻ **Hẹn lần khám tiếp** → **Đặt hẹn tiếp** → đổi **Ngày hẹn** sang tuần sau, chọn giờ → **Tạo lịch hẹn**.

**Nếu lệnh lỗi:** bấm **Thu tiền** → chọn **Chuyển khoản** → xác nhận, và nói "khi đã nối ngân hàng, bước này hệ thống tự làm".

### B5. Bệnh nhân xem lịch sử khám (1 phút) — Tab 2, sau đó Tab 1

**Bấm:**

1. **Tab 2 – Lễ tân**: menu **Bệnh nhân** → hồ sơ anh Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**.
2. **Tab 1 – Bệnh nhân** (chế độ điện thoại): dán đường dẫn vào thanh địa chỉ. Chỉ lần lượt vào lịch hẹn tuần sau vừa đặt, lần khám hôm nay, điều trị răng 37 và đơn Clindamycin.

**Nói:**

> "Bệnh nhân không cần tài khoản. Đường dẫn có hạn 7 ngày và chỉ gửi tới số điện thoại hoặc email trong hồ sơ. Máy chủ chỉ lưu mã băm của đường dẫn, nên dù lộ cơ sở dữ liệu cũng không dùng lại được."

### B6. Quản lý xem số liệu và phân quyền (1 phút) — Tab 4, sau đó Tab 3

**Bấm:**

1. **Tab 4 – Quản trị**: **Dashboard**, khoảng **6 tháng** → chỉ vào thẻ **Chỉ số vận hành**: vạch đen là mục tiêu, nhãn **Đạt mục tiêu / Chấp nhận được / Cần cải thiện**.
2. ✂ Menu **Báo cáo** → chỉ vào doanh thu theo dịch vụ và công nợ.
3. Đặt **Tab 4** và **Tab 3** cạnh nhau. Menu bác sĩ chỉ có **Hàng chờ của tôi, Lịch của tôi, Bệnh nhân của tôi, Lương của tôi…**, không có Nhân sự hay Bảng lương.
4. ✂ **Tab 4**: menu **Nhật ký kiểm toán**, lọc hôm nay → thấy duyệt đặt lịch, check-in, đóng phiên khám và tiền chuyển khoản vừa ghi.

**Nói:**

> "Mọi thao tác vừa làm đã đổ về dashboard. Mỗi chỉ số có tử số và mẫu số nên kiểm chứng được.
>
> Cùng một hệ thống, nhưng mỗi vai chỉ thấy phần việc của mình. Bác sĩ có tự gõ địa chỉ API cũng không xem được bệnh nhân của bác sĩ khác."

---

## Phần C. Kết (1 phút) — quay lại slide "Kết luận"

**Nói:**

> "Vừa rồi là trọn vòng nghiệp vụ trên hệ thống đang chạy thật: bệnh nhân đặt lịch, lễ tân tiếp nhận, bác sĩ khám, thu tiền bằng QR, bệnh nhân tự xem lịch sử, và quản lý theo dõi số liệu.
>
> Hệ thống đáp ứng các mục tiêu của phiếu giao đề tài, với khoảng 2.000 kiểm thử tự động đều đạt. Hạn chế lớn nhất là chưa lưu phim X-quang và chưa thử nghiệm tại phòng khám thật; đó cũng là hướng phát triển tiếp theo.
>
> Em xin cảm ơn thầy cô đã lắng nghe, kính mời thầy cô đặt câu hỏi."

---

## Phụ lục 1. Bảng nhắc nhanh (in ra một trang, để cạnh máy)

| # | Tab | Bấm chính | Câu chốt |
|---|---|---|---|
| A | Slide | Bài toán → Luồng chính → Quy mô → Kiến trúc → Chọn luồng demo | "24 module, 343 API, 71 bảng, khoảng 2.000 kiểm thử" |
| B0 | 4 Quản trị | Lướt 7 nhóm menu | "Toàn bộ hệ thống; giờ đi luồng chính" |
| B1 | 1 Bệnh nhân | Dịch vụ → Bác sĩ → Giờ cách 10–20 phút → **Tìm hồ sơ cũ** → Gửi | "Nhận ra khách cũ; giờ trống tính tự động" |
| B2 | 2 Lễ tân | Yêu cầu đặt lịch → **Xác nhận ngay** → Lịch hẹn → **Check-in** | "Không đặt trùng được" |
| B3 | 3 Bác sĩ | Bắt đầu khám → Lý do khám → **Răng 37** → Trám → **Amoxicillin** → Clindamycin → Đóng phiên | "Cảnh báo dị ứng theo nhóm thuốc" |
| B4 | 2 Lễ tân + Terminal | Hóa đơn → Phát hành → **lệnh ngân hàng** → Đã thanh toán → Hẹn tiếp | "Tiền về tự ghi, không ghi trùng" |
| B5 | 2 → 1 | Gửi link tra cứu → Sao chép → dán ở Tab 1 | "Không cần tài khoản, chỉ lưu mã băm" |
| B6 | 4 + 3 | Dashboard → so sánh hai menu | "Mỗi vai chỉ thấy phần của mình" |
| C | Slide | Kết luận | "Hạn chế: X-quang, chưa thử ở phòng khám thật" |

## Phụ lục 2. Bị nhắc giờ thì cắt theo thứ tự

1. AI soạn ghi chú (B3, tiết kiệm 45 giây)
2. Gửi lặp thông báo ngân hàng (B4, 20 giây)
3. Trang Báo cáo và Nhật ký kiểm toán (B6, 40 giây)
4. Lướt menu (B0, 30 giây): khi đó chỉ nói slide Quy mô

**Không cắt** cảnh báo dị ứng (B3) và tiền về tự ghi (B4). Đây là hai điểm mạnh nhất của phần demo.
