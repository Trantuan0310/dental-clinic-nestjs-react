# Demo GenSmile từng bước

> Bản dùng để bảo vệ (demo 3 phút, bản 90 giây, cách luyện tập): `HUONG_DAN_THUYET_TRINH_DEMO.md`. Tài liệu này giữ các kịch bản dài hơn để giới thiệu.

Tài liệu gồm hai kịch bản, chọn một:

- **Kịch bản A – Luồng chính:** đặt lịch → tiếp nhận → khám, điều trị → thu tiền → hẹn tái khám → bệnh nhân xem lịch sử → quản lý xem số liệu. Không dùng AI.
- **Kịch bản B – Luồng chính có AI:** cùng luồng trên, thêm các bước AI (tóm tắt hồ sơ, soạn ghi chú, soạn tin nhắn, trợ lý chat, nhận xét báo cáo).

Ở mỗi bước, dòng **Nói** là gợi ý lời nói khi thao tác. Nói tự nhiên, không cần đọc nguyên văn.

## Chuẩn bị chung

**5–10 phút trước giờ demo, chạy trên VPS** (mỗi lần tập cũng chạy lại):

```bash
cd /opt/dental-clinic/production
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
```

Lệnh này tạo lịch hẹn vài phút nữa cho bệnh nhân **Dương Văn Sơn**, khám với **BS Trần Tuấn Anh**. Thông tin bệnh nhân:

- SĐT **0909869678**, sinh **12/09/1988**
- dị ứng **Penicillin**
- răng demo **37**

**Mở 4 cửa sổ Chrome**, mỗi cửa sổ một profile riêng, rồi bấm F5 ở từng cửa sổ:

| Cửa sổ | Địa chỉ | Tài khoản |
|---|---|---|
| Lễ tân | `admin.gensmile.online` | tài khoản lễ tân |
| Bác sĩ | `admin.gensmile.online` | `tuanstyle0310@gmail.com` |
| Quản trị | `admin.gensmile.online` | tài khoản quản trị |
| Bệnh nhân | để trống | không đăng nhập |

**Riêng kịch bản B:** thử trước một lần **AI soạn từ ghi nhanh** ở một phiên khám nháp. Không còn dòng "Chưa dùng được AI…" là AI đã chạy.

---

# Kịch bản A. Luồng chính

**Nói mở đầu (cửa sổ Quản trị, lướt chuột qua các nhóm menu bên trái):**
> "Đây là hệ thống GenSmile: 24 module nghiệp vụ, 343 API, cơ sở dữ liệu 71 bảng, chia 7 nhóm menu cho bốn vai: bệnh nhân, lễ tân, bác sĩ, quản lý. Em sẽ demo luồng chính của bài toán: khách đặt lịch, lễ tân tiếp nhận, bác sĩ khám và điều trị, thu tiền, hẹn tái khám, bệnh nhân xem lại lịch sử, và quản lý xem số liệu. Bệnh nhân chính là anh Sơn: khách cũ, dị ứng Penicillin, đau răng số 37, đã gọi điện đặt lịch với bác sĩ Tuấn Anh."

## A1. Khách đặt lịch online (cửa sổ Bệnh nhân, có thể bỏ qua)

1. Mở `gensmile.online/booking`.
2. **Dịch vụ**: gõ `khám` → chọn **Khám tổng quát & tư vấn**.
3. **Bác sĩ**: chọn một bác sĩ → **Chọn bác sĩ này và xem giờ trống**.
4. **Thời gian**: Ngày = **ngày mai** → chọn giờ → **Tiếp tục**.
5. **Thông tin**: nhập
   - Họ tên `Nguyễn Thị Mai`
   - Số điện thoại: số của anh
   - Ngày sinh `01/01/1995`
   - Giới tính Nữ

   Tích ô đồng ý → **Gửi yêu cầu đặt lịch**.
6. Cửa sổ **Lễ tân**: menu **Yêu cầu đặt lịch** → dòng Nguyễn Thị Mai → **Xử lý yêu cầu** → **Xác nhận lịch hẹn**.

**Nói:**
> "Khách tự đặt lịch trên điện thoại, không cần tài khoản. Khách chọn dịch vụ trước, rồi chọn bác sĩ làm được dịch vụ đó; mỗi bác sĩ có hồ sơ, số năm kinh nghiệm và đánh giá của bệnh nhân đã khám. Giờ trống được tính tự động từ lịch làm việc của bác sĩ, trừ giờ đã có người hẹn và ngày nghỉ. Đặt online phải trước ít nhất 2 giờ.
>
> Yêu cầu này chưa thành lịch hẹn: lễ tân xem rồi mới xác nhận. Nếu số điện thoại và ngày sinh trùng hồ sơ có sẵn, hệ thống gợi ý hồ sơ đó chứ không tạo hồ sơ mới, để lịch sử khám không bị tách làm hai."

## A2. Tiếp nhận anh Sơn (cửa sổ Lễ tân)

1. Menu **Lịch hẹn** → **Xem dạng bảng** → ô tìm kiếm gõ `0909869678` → bấm lịch **hôm nay** của Dương Văn Sơn.
2. Bấm **Check-in**. Nếu nút hiện "Có thể check-in sớm từ …": chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.
3. Kết quả: lịch hẹn ở trạng thái **Đã check-in**.

**Nói:**
> "Anh Sơn đã đặt lịch qua điện thoại, giờ đến phòng khám. Lễ tân tìm theo số điện thoại và check-in. Check-in mở từ 15 phút trước giờ hẹn; đến sớm hơn phải ghi lý do, và mọi lần check-in đều được ghi vào nhật ký.
>
> Khi tạo lịch hẹn, máy chủ khóa theo bác sĩ và bệnh nhân rồi mới kiểm tra trùng giờ, nên hai lễ tân đặt cùng một giờ cũng không thể tạo hai lịch trùng nhau. Sau khi check-in, bệnh nhân vào hàng chờ của đúng bác sĩ."

## A3. Khám và điều trị (cửa sổ Bác sĩ)

1. Menu **Hàng chờ của tôi** → thẻ Dương Văn Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.
   - Đầu trang có thẻ **Tiền sử và dị ứng**, chữ Penicillin màu đỏ.
   - **Nói:** "Bác sĩ chỉ thấy bệnh nhân của mình. Vừa mở phiên khám, thẻ tiền sử và dị ứng nằm ngay đầu trang: anh Sơn dị ứng Penicillin, hiện màu đỏ để bác sĩ không bỏ sót."
2. **Lý do khám**: từ bản 23/12/2026, lý do bệnh nhân nói lúc đặt lịch tự vào hồ sơ khi bấm **Bắt đầu khám**; bước này chỉ cần khi lịch hẹn không có lý do. Khi đó: tab **Ghi chú** → loại **Lý do khám** → **Thêm ghi chú** → gõ `Đau răng 37 ba ngày, ăn nhai đau` → **Thêm**.
3. **Xem răng**: tab **Điều trị & sơ đồ răng** → bấm **răng 37**. Màn hình hiện các lần điều trị trước của răng này.
   - **Nói:** "Sơ đồ hai cung răng theo hệ đánh số FDI, mỗi răng tô màu theo tình trạng. Bấm răng 37 là thấy ngay răng này đã được điều trị gì, ngày nào, bác sĩ nào, mở lại được phiên khám cũ. Đây là điểm khác biệt của phần mềm nha khoa so với phần mềm phòng khám thông thường."
4. **Thêm điều trị**: **Thêm điều trị cho răng này** → Dịch vụ từ danh mục: **Trám răng composite** (giá tự điền) → **Thêm**.
   - **Nói:** "Điều trị gắn với đúng số răng. Danh sách chỉ có dịch vụ bác sĩ này được phân công, giá lấy theo bảng giá; muốn sửa giá phải có quyền và ghi lý do."
5. **Kê đơn và thử cảnh báo dị ứng**: tab **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc**, nhập:
   - Tên thuốc `Amoxicillin`
   - Liều `500mg`
   - Tần suất `3 lần/ngày`
   - Số lượng `15`
   - Đơn vị `viên`
   - Số ngày `5`

   Bấm **Tạo đơn thuốc** → hiện hộp **Cảnh báo dị ứng thuốc** (Amoxicillin thuộc nhóm Penicillin).
   - **Nói (điểm nhấn chính):** "Tên Amoxicillin không có chữ Penicillin, nhưng hệ thống vẫn cảnh báo vì so theo **nhóm thuốc**: Amoxicillin thuộc nhóm Penicillin. Phần này chạy bằng quy tắc cố định chứ không giao cho AI, vì bỏ sót một lần là nguy hiểm cho bệnh nhân. Muốn vẫn kê thì phải ghi lý do, lý do vào nhật ký kiểm toán."
6. **Sửa đơn**: **Quay lại sửa đơn** → Tên thuốc `Clindamycin`, Liều `300mg` → **Tạo đơn thuốc**.
   - **Nói:** "Bác sĩ đổi sang Clindamycin, kháng sinh thay thế thường dùng khi dị ứng Penicillin."
7. **Kết thúc khám**: tab **Tổng quan** → ô **Tóm tắt cuối cùng** gõ `Trám composite răng 37. Kê Clindamycin do dị ứng Penicillin. Tái khám sau 1 tuần.` → tích 3 ô kiểm → **Đóng phiên khám**.
8. Kết quả: phiên khám bị khóa, **hóa đơn nháp tự sinh**.

**Nói:**
> "Đóng phiên khám là một giao dịch duy nhất: khóa hồ sơ, trừ vật tư trong kho, cập nhật lịch hẹn và tự lập hóa đơn nháp. Một bước lỗi thì cả giao dịch hủy, không có dữ liệu nửa vời. Sau khi đóng, hồ sơ không sửa được nữa, chỉ được ghi bổ sung trong 30 ngày, đúng yêu cầu của hồ sơ bệnh án."

## A4. Thu tiền (cửa sổ Lễ tân)

1. Menu **Hóa đơn** → tìm `Dương Văn Sơn` → mở hóa đơn nháp → **Phát hành hóa đơn**. Thẻ **Thu bằng chuyển khoản** hiện mã QR.
2. Thu tiền bằng một trong hai cách:
   - **Chuyển khoản tự ghi**: chạy lệnh mô phỏng ngân hàng (`KICH_BAN_DEMO_BAO_VE.md`, mục 3.3) → hóa đơn tự chuyển **Đã thanh toán**.
   - **Thu tay**: **Thu tiền** → **Tiền mặt** → nhập đủ số tiền → xác nhận.
3. Kết quả: hóa đơn **Đã thanh toán**.

**Nói:**
> "Hóa đơn sinh từ đúng các điều trị bác sĩ vừa ghi, lễ tân không phải gõ lại. Mã QR theo chuẩn VietQR, khách quét bằng app ngân hàng là số tiền và nội dung tự điền.
>
> Khi tiền về tài khoản, ngân hàng gửi thông báo tới hệ thống. Hệ thống tự ghi phiếu thu nếu nội dung có mã hóa đơn và số tiền không vượt số nợ. Ngân hàng có gửi lại cùng một thông báo nhiều lần thì mỗi giao dịch cũng chỉ được ghi một lần."

## A5. Hẹn tái khám (cửa sổ Lễ tân)

1. Trên hóa đơn, thẻ **Hẹn lần khám tiếp** → **Đặt hẹn tiếp** (bệnh nhân, bác sĩ đã điền sẵn).
2. Ngày hẹn: **tuần sau** → chọn giờ → **Tạo lịch hẹn**.

**Nói:**
> "Lúc khách còn ở quầy là lúc dễ đặt hẹn tái khám nhất, nên hệ thống đưa nút đặt hẹn ngay trên hóa đơn. Tỷ lệ khách có lịch hẹn tiếp là một chỉ số trên dashboard của quản lý."

## A6. Bệnh nhân xem lịch sử khám (Lễ tân → cửa sổ Bệnh nhân)

1. **Lễ tân**: menu **Bệnh nhân** → hồ sơ Dương Văn Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**.
2. **Bệnh nhân**: dán đường dẫn vào thanh địa chỉ.
3. Kết quả: trang hiện lịch tái khám tuần sau, lần khám hôm nay, trám răng 37, đơn Clindamycin. Bệnh nhân không cần tài khoản.

**Nói:**
> "Bệnh nhân không cần tài khoản: lễ tân gửi một đường dẫn bảo mật tới số điện thoại hoặc email trong hồ sơ. Đường dẫn có hạn 7 ngày. Máy chủ chỉ lưu mã băm của đường dẫn, nên dù lộ cơ sở dữ liệu cũng không dùng lại được. Bệnh nhân xem được lịch sắp tới, các lần khám, điều trị theo từng răng và đơn thuốc."

## A7. Quản lý xem số liệu (cửa sổ Quản trị)

1. Menu **Dashboard** → khoảng **6 tháng** → thẻ **Chỉ số vận hành**.
2. ✂ Menu **Nhật ký kiểm toán** → lọc hôm nay → thấy check-in, đóng phiên khám, thanh toán vừa làm.

**Nói:**
> "Mọi thao tác vừa làm đã đổ về dashboard. Mỗi chỉ số có tử số và mẫu số nên kiểm chứng được, và có ngưỡng mục tiêu: đạt, chấp nhận được, cần cải thiện.
>
> Phân quyền gồm hai lớp: 133 mã quyền theo vai trò, và giới hạn theo dòng dữ liệu, nên bác sĩ chỉ thấy bệnh nhân của mình. Mọi thao tác nhạy cảm đều nằm trong nhật ký kiểm toán."

**Nói kết:**
> "Vừa rồi là trọn vòng nghiệp vụ trên hệ thống đang chạy thật. Hệ thống có khoảng 2.000 kiểm thử tự động, chạy trước mỗi lần cập nhật. Hạn chế lớn nhất là chưa lưu phim X-quang và chưa thử nghiệm tại phòng khám thật; đó là hướng phát triển tiếp theo. Em xin cảm ơn."

**Kết thúc kịch bản A.**

---

# Kịch bản B. Luồng chính có AI

**Nói mở đầu (thêm vào lời mở đầu của kịch bản A):**
> "Ngoài luồng chính, hệ thống có trợ lý AI cho cả ba vai nhân viên, theo nguyên tắc: AI đề xuất, con người quyết định. AI không nhận họ tên, số điện thoại bệnh nhân, không tự thay đổi dữ liệu, và khi AI lỗi thì hệ thống tự chuyển sang mẫu soạn sẵn, các chức năng khác vẫn chạy."

Làm như kịch bản A, thêm các bước **[AI]** dưới đây vào đúng chỗ. Nếu một bước AI hiện "Chưa dùng được AI…", hệ thống đã tự dùng mẫu soạn sẵn; làm tiếp theo cách ghi trong phần "Nếu AI không chạy".

| Thứ tự | Bước |
|---|---|
| 1 | A1. Khách đặt lịch online (có thể bỏ qua) |
| 2 | A2. Tiếp nhận anh Sơn |
| 3 | **B1. [AI] Tóm tắt hồ sơ trước khi khám** |
| 4 | A3. Khám và điều trị, trong đó bước 2 thay bằng **B2. [AI] Soạn ghi chú từ ghi nhanh** |
| 5 | A4. Thu tiền → A5. Hẹn tái khám |
| 6 | **B3. [AI] Soạn tin nhắc lịch** |
| 7 | A6. Bệnh nhân xem lịch sử khám |
| 8 | **B4. [AI] Trợ lý AI dạng chat** |
| 9 | **B5. [AI] Nhận xét báo cáo** |
| 10 | A7. Quản lý xem số liệu |

## B1. [AI] Tóm tắt hồ sơ trước khi khám (cửa sổ Bác sĩ, sau A2)

1. Menu **Dashboard** → thẻ **AI tóm tắt hồ sơ** → ô **Chọn bệnh nhân**: chọn **Dương Văn Sơn**.
2. Kết quả: 3 điểm cần chú ý trước khi khám (dị ứng, lần khám gần nhất, việc còn dở).
3. **Nói:** "Trước khi gọi bệnh nhân vào, bác sĩ đọc nhanh 3 điểm AI tóm tắt từ hồ sơ: dị ứng, lần khám gần nhất, việc còn dở. AI chỉ nhận hồ sơ đã bỏ họ tên, số điện thoại; bác sĩ phải xác nhận lại trước khi dùng."

## B2. [AI] Soạn ghi chú từ ghi nhanh (thay bước 2 của A3)

1. Tab **Ghi chú** → **AI soạn từ ghi nhanh**.
2. Ô **Ghi nhanh**: `dau R37 3 ngay, an nhai dau, sau nga mat nhai, tram composite, TD 1 tuan` → **Soạn ghi chú**.
3. AI điền **Lý do khám**, **Chẩn đoán**, **Kế hoạch điều trị**, **Ghi chú tiến triển**. Sửa một chữ để cho thấy bác sĩ được sửa → **Thêm vào ghi chú**.
4. **Nói:** "Lúc khám bác sĩ chỉ kịp gõ vắn tắt. AI chuyển dòng ghi nhanh thành ghi chú đầy đủ, chia đúng các mục. AI chỉ soạn nháp từ đúng dòng bác sĩ gõ, không nhận tên bệnh nhân và không tự lưu: bác sĩ đọc, sửa rồi mới bấm thêm."
5. Nếu AI không chạy: làm bước 2 của A3 (thêm **Lý do khám** bằng tay).

Làm tiếp A3 từ bước 3 (xem răng 37). Lúc kê đơn nói thêm: "cảnh báo dị ứng là quy tắc cố định, không dùng AI, vì đây là việc không được phép sai".

## B3. [AI] Soạn tin nhắc lịch (cửa sổ Lễ tân, sau A5)

1. Menu **Lịch hẹn** → **Xem dạng bảng** → tìm `0909869678` → mở lịch **tuần sau** vừa tạo.
2. Bấm **AI soạn tin** → loại **Nhắc lịch hẹn** → ô "Muốn nhắn thêm" (tùy chọn): `nhắc anh mang theo đơn thuốc cũ` → **Soạn tin**.
3. Kết quả: tin nhắn tiếng Việt có giờ hẹn và tên phòng khám → **Sao chép**.
4. **Nói:** "Lễ tân thường mất thời gian soạn tin nhắc lịch, mời tái khám, trả lời khách. AI soạn sẵn theo đúng lịch hẹn; hệ thống không tự gửi, lễ tân đọc lại rồi gửi qua Zalo hoặc SMS."

## B4. [AI] Trợ lý AI dạng chat (cửa sổ Lễ tân)

1. Bấm **Trợ lý AI** trên thanh trên cùng.
2. Hỏi lần lượt, mỗi câu bấm **Gửi**:
   - `Sáng nay có những lịch hẹn nào?`
   - `Hóa đơn nào còn nợ?`
   - `Ngày mai bác sĩ nào còn trống giờ?`
3. ✂ **Nhờ đặt lịch**: `Đặt lịch khám tổng quát cho bệnh nhân Dương Văn Sơn với bác sĩ Trần Tuấn Anh vào giờ trống sớm nhất ngày mai` → trợ lý trả về thẻ **Đề xuất đặt lịch** → bấm **Xác nhận đặt lịch** → "Đã đặt lịch".
   - Nếu không có thẻ đề xuất, bỏ phần này.
4. **Nói:** "Trợ lý hiểu câu hỏi tiếng Việt, tự tra lịch hẹn, hóa đơn, lịch bác sĩ trong phạm vi quyền của người hỏi. Trợ lý chỉ tra cứu và đề xuất; lịch chỉ thay đổi khi người dùng bấm Xác nhận. Dữ liệu hệ thống trả cho AI không có tên, số điện thoại bệnh nhân, AI chỉ thấy mã P1, P2; tên thật được ghép lại trên trình duyệt."
5. Bấm **Cuộc mới** để xóa cuộc trò chuyện.

## B5. [AI] Nhận xét báo cáo (cửa sổ Quản trị)

1. Menu **Báo cáo** → chọn khoảng thời gian (ví dụ tháng này).
2. Thẻ **AI nhận xét kỳ báo cáo** → **Nhận xét**.
3. Kết quả: vài nhận xét về doanh thu, lượt khám, công nợ, tồn kho so với kỳ trước.
4. **Nói:** "Quản lý không phải tự đọc từng bảng số: AI so kỳ này với kỳ trước và chỉ ra điểm tăng, giảm đáng chú ý. AI chỉ đọc số tổng của báo cáo, không nhận thông tin bệnh nhân."

Làm tiếp A7.

**Nói kết (thay lời kết của kịch bản A):**
> "Vừa rồi là trọn vòng nghiệp vụ, có AI hỗ trợ ở những chỗ tốn thời gian của nhân viên: tóm tắt hồ sơ, soạn ghi chú, soạn tin nhắn, tra cứu, nhận xét báo cáo. Những việc rủi ro cao như cảnh báo dị ứng, giờ trống, tiền vẫn chạy bằng quy tắc cố định. Hệ thống có khoảng 2.000 kiểm thử tự động; hạn chế lớn nhất là chưa lưu phim X-quang và chưa thử nghiệm tại phòng khám thật. Em xin cảm ơn."

**Kết thúc kịch bản B.**

---

**Làm lại từ đầu:** chạy lại lệnh chuẩn bị, rồi bấm F5 ở các cửa sổ.

**Bị nhắc giờ thì bỏ lần lượt:**

- Kịch bản A: A1 → A6 → bước Nhật ký kiểm toán ở A7.
- Kịch bản B: A1 → B5 → A6 → phần nhờ đặt lịch ở B4 → B3.

Không bỏ cảnh báo dị ứng (A3), và ở kịch bản B không bỏ B2.
