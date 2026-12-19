# Hướng dẫn thuyết trình và demo GenSmile

> Cập nhật 30/11/2026, theo bản đang chạy (trang bệnh nhân `gensmile.online`, trang quản trị `admin.gensmile.online`). Tên nút, tên menu là chữ thật trên giao diện.
>
> Tổng thời lượng khoảng **15 phút**: **Phần A** nói tổng quan 5 phút, **Phần B** demo 9 phút, **Phần C** kết 1 phút. Bước có dấu ✂ bỏ được khi bị nhắc giờ.
>
> Cách demo: phòng khám chạy **giờ làm việc bình thường**. Bệnh nhân chính (anh Sơn) đã **đặt lịch qua điện thoại** bằng script, hẹn 5–10 phút sau giờ bắt đầu demo, nên check-in và khám được ngay. Phần đặt lịch online được trình diễn bằng một **khách mới đặt cho ngày mai**.
>
> Lệnh mô phỏng ngân hàng và bộ câu hỏi của hội đồng: `KICH_BAN_DEMO_BAO_VE.md` (mục 3.3 và mục 6).

---

## 0. Chuẩn bị dữ liệu (chạy trên VPS)

### 0.a. Một lần, hôm trước

```bash
cd /opt/dental-clinic/production
git fetch origin; git show origin/claude/trusting-gauss-8544yk:scripts/deploy-vps.sh > /tmp/deploy-vps.sh; bash /tmp/deploy-vps.sh origin/claude/trusting-gauss-8544yk
bash scripts/clinic-hours-vps.sh normal            # giờ mở cửa bình thường (bỏ qua nếu chưa từng bật 24h)
DEMO_CLEANUP=1 bash scripts/demo-defense-vps.sh    # gỡ ca, dịch vụ mở thêm trước đây (bỏ qua nếu chưa chạy)
```

Bệnh nhân demo đã có sẵn từ lần chạy trước. Chép thông tin sau ra giấy:

| | |
|---|---|
| Bệnh nhân | **Dương Văn Sơn** (PAT-2026-00491), SĐT **0909869678**, sinh **12/09/1988**, dị ứng **Penicillin**, răng demo **37** |
| Bác sĩ demo | **ThS. BS Trần Tuấn Anh**, đăng nhập `tuanstyle0310@gmail.com` |
| Khách mới (bước B1) | Họ tên bất kỳ, ví dụ "Nguyễn Thị Mai"; dùng **số điện thoại thật của anh** để chắc chắn chưa có trong hệ thống; không nhập email |

Tập dượt một lượt trọn vẹn sau khi deploy.

### 0.b. Trước giờ demo 5–10 phút: đặt lịch cho anh Sơn

```bash
cd /opt/dental-clinic/production
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
```

Lệnh này tạo lịch hẹn **đã xác nhận**, dịch vụ "Khám tổng quát & tư vấn", vào mốc 5 phút kế tiếp cách hiện tại ít nhất 5 phút. Kết quả in giờ hẹn, ví dụ `2026-12-05 14:05–14:20 (đã xác nhận)`.

- Check-in mở từ 15 phút trước giờ hẹn, nên ngay sau khi chạy là check-in được.
- Lịch hẹn quá giờ 30 phút mà chưa check-in sẽ bị hệ thống tự đánh "vắng mặt". Nếu demo bị lùi giờ, chạy lại lệnh này; lịch cũ do script tạo sẽ tự được thay.
- **Mỗi lần tập dượt cũng chạy lệnh này trước**, để có lịch mới.

## 0.1. Chuẩn bị bốn tab

Mỗi tab là **một cửa sổ Chrome dùng profile riêng**. Hai tab trong cùng một profile sẽ dùng chung phiên đăng nhập, nên không đăng nhập được hai vai cùng lúc. Có thể tạo profile ở biểu tượng người dùng góc phải trên → **Thêm**.

| Tab | Mở sẵn địa chỉ | Đăng nhập | Trang đang mở trước khi bắt đầu |
|---|---|---|---|
| **Tab 1 – Bệnh nhân** | `https://gensmile.online/booking` | Không | Bước **Dịch vụ** của trang đặt lịch. Bật chế độ điện thoại: F12 → biểu tượng điện thoại |
| **Tab 2 – Lễ tân** | `https://admin.gensmile.online` | Tài khoản lễ tân | Menu **Lịch hẹn** |
| **Tab 3 – Bác sĩ** | `https://admin.gensmile.online` | `tuanstyle0310@gmail.com` (BS Trần Tuấn Anh) | Menu **Hàng chờ của tôi** |
| **Tab 4 – Quản trị** | `https://admin.gensmile.online` | Tài khoản quản trị | **Dashboard**, khoảng thời gian **6 tháng** |

Ngoài bốn tab trên còn cần:

- **Slide** cho Phần A, gồm 5 slide (mục A.1 đến A.5), mở ở một cửa sổ riêng.
- **Terminal** đã dán sẵn lệnh mô phỏng ngân hàng (mục 3.3 của `KICH_BAN_DEMO_BAO_VE.md`). Khóa chỉ dán lúc chuẩn bị, không chụp màn hình.
- **Video dự phòng** quay sẵn từng bước B1 đến B6.
- **Sau mỗi lần deploy**, bấm F5 ở cả bốn tab.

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

> "Hệ thống có nhiều chức năng, nên phần demo em chọn **đúng luồng chính** vừa nêu. Đầu tiên em cho thấy khách đặt lịch trực tuyến. Sau đó em đi trọn một lượt khám theo bệnh nhân anh Sơn: anh là khách cũ, **dị ứng Penicillin**, đau răng số 37, đã gọi điện đặt lịch với bác sĩ Tuấn Anh vào giờ này. Em chọn luồng này vì ba lý do:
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

### B1. Khách mới đặt lịch trực tuyến (1,5 phút) — Tab 1 – Bệnh nhân ✂

**Bấm:**

1. Bước **Dịch vụ**: gõ `khám` vào ô tìm kiếm → chọn **Khám tổng quát & tư vấn**. Chỉ vào giá tham khảo và thời lượng trên thẻ.
2. Bước **Bác sĩ**: chỉ vào số năm kinh nghiệm và số sao → bấm **Xem hồ sơ** một bác sĩ → **Chọn bác sĩ này và xem giờ trống**.
3. Bước **Thời gian**: **Ngày** chọn **ngày mai** → chọn một giờ trống → **Tiếp tục**. Nếu ngày mai bác sĩ không làm, trang hiện "Ngày gần nhất còn giờ trống: …" — bấm vào đó.
4. Bước **Thông tin**: nhập họ tên và số điện thoại của khách mới (mục 0.a), ngày sinh, giới tính → tích ô đồng ý → **Gửi yêu cầu đặt lịch**. Màn hình hiện "Đã gửi yêu cầu đặt lịch" kèm mã tra cứu.

**Nói:**

> "Khách chọn dịch vụ trước, rồi chọn bác sĩ làm được dịch vụ đó. Giờ trống được tính từ lịch làm việc của bác sĩ, trừ giờ đã có người hẹn, ngày nghỉ và thời gian đệm. Đặt online phải trước ít nhất 2 giờ.
>
> Khách cũ chỉ cần nhập số điện thoại và ngày sinh, bấm *Tìm hồ sơ cũ* là họ tên tự điền. Yêu cầu chưa thành lịch hẹn cho đến khi lễ tân duyệt."

### B2. Lễ tân duyệt yêu cầu và check-in anh Sơn (1 phút) — Tab 2 – Lễ tân

**Bấm:**

1. ✂ Menu **Yêu cầu đặt lịch** (có số đỏ) → dòng của khách mới → **Xử lý yêu cầu** → **Xác nhận lịch hẹn** → hiện "Đã xác nhận lịch hẹn". Hệ thống tạo hồ sơ mới cho khách.
2. Menu **Lịch hẹn** → gõ `0909869678` vào ô tìm kiếm → bấm lịch **hôm nay** của anh Sơn (đã xác nhận, đặt qua điện thoại) → **Check-in**.
   Nếu nút hiện **Có thể check-in sớm từ …**, chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.

**Nói:**

> "Khi duyệt, nếu số điện thoại và ngày sinh trùng một hồ sơ có sẵn, hệ thống gợi ý hồ sơ đó chứ không tạo hồ sơ mới, để lịch sử khám và dị ứng không bị tách làm hai.
>
> Anh Sơn đã gọi điện đặt lịch. Khi tạo lịch hẹn, máy chủ khóa theo bác sĩ và bệnh nhân rồi mới kiểm tra trùng giờ, nên hai lễ tân đặt cùng một giờ cũng không thể tạo hai lịch trùng nhau.
>
> Check-in mở từ 15 phút trước giờ hẹn; sớm hơn phải có lý do và được ghi nhật ký."

### B3. Bác sĩ khám (3 phút) — Tab 3 – Bác sĩ

**Bấm và nói theo thứ tự:**

1. **Hàng chờ của tôi** (BS Trần Tuấn Anh) → thẻ anh Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.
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
| 0 | VPS | 5–10 phút trước: `DEMO_APPT_AT=now … demo-appointment-vps.sh` | In ra giờ hẹn của anh Sơn |
| B1 ✂ | 1 Bệnh nhân | Khách mới: Dịch vụ → Bác sĩ → **Ngày mai** → Thông tin → Gửi | "Giờ trống tính tự động; chưa thành lịch cho tới khi lễ tân duyệt" |
| B2 | 2 Lễ tân | ✂ Yêu cầu đặt lịch → Xác nhận; **Lịch hẹn → 0909869678 → Check-in** | "Không đặt trùng được" |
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
5. Khách mới đặt online và lễ tân duyệt (B1 và bước 1 của B2, 1,5 phút): chỉ nói câu về đặt lịch trực tuyến, vào thẳng check-in anh Sơn

**Không cắt** cảnh báo dị ứng (B3) và tiền về tự ghi (B4). Đây là hai điểm mạnh nhất của phần demo.
