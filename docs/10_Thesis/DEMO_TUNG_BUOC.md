# Demo GenSmile từng bước

Tài liệu gồm hai kịch bản, chọn một:

- **Kịch bản A – Luồng chính:** đặt lịch → tiếp nhận → khám, điều trị → thu tiền → hẹn tái khám → bệnh nhân xem lịch sử → quản lý xem số liệu. Không dùng AI.
- **Kịch bản B – Luồng chính có AI:** cùng luồng trên, thêm các bước AI (tóm tắt hồ sơ, soạn ghi chú, soạn tin nhắn, trợ lý chat, nhận xét báo cáo).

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

## A2. Tiếp nhận anh Sơn (cửa sổ Lễ tân)

1. Menu **Lịch hẹn** → ô tìm kiếm gõ `0909869678` → bấm lịch **hôm nay** của Dương Văn Sơn.
2. Bấm **Check-in**. Nếu nút hiện "Có thể check-in sớm từ …": chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.
3. Kết quả: lịch hẹn ở trạng thái **Đã check-in**.

## A3. Khám và điều trị (cửa sổ Bác sĩ)

1. Menu **Hàng chờ của tôi** → thẻ Dương Văn Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.
   - Đầu trang có thẻ **Tiền sử và dị ứng**, chữ Penicillin màu đỏ.
2. **Lý do khám**: tab **Ghi chú** → loại **Lý do khám** → **Thêm ghi chú** → gõ `Đau răng 37 ba ngày, ăn nhai đau` → **Thêm**.
3. **Xem răng**: tab **Điều trị & sơ đồ răng** → bấm **răng 37**. Màn hình hiện các lần điều trị trước của răng này.
4. **Thêm điều trị**: **Thêm điều trị cho răng này** → Dịch vụ từ danh mục: **Trám răng composite** (giá tự điền) → **Thêm**.
5. **Kê đơn và thử cảnh báo dị ứng**: tab **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc**, nhập:
   - Tên thuốc `Amoxicillin`
   - Liều `500mg`
   - Tần suất `3 lần/ngày`
   - Số lượng `15`
   - Đơn vị `viên`
   - Số ngày `5`

   Bấm **Tạo đơn thuốc** → hiện hộp **Cảnh báo dị ứng thuốc** (Amoxicillin thuộc nhóm Penicillin).
6. **Sửa đơn**: **Quay lại sửa đơn** → Tên thuốc `Clindamycin`, Liều `300mg` → **Tạo đơn thuốc**.
7. **Kết thúc khám**: tab **Tổng quan** → ô **Tóm tắt cuối cùng** gõ `Trám composite răng 37. Kê Clindamycin do dị ứng Penicillin. Tái khám sau 1 tuần.` → tích 3 ô kiểm → **Đóng phiên khám**.
8. Kết quả: phiên khám bị khóa, **hóa đơn nháp tự sinh**.

## A4. Thu tiền (cửa sổ Lễ tân)

1. Menu **Hóa đơn** → tìm `Dương Văn Sơn` → mở hóa đơn nháp → **Phát hành hóa đơn**. Thẻ **Thu bằng chuyển khoản** hiện mã QR.
2. Thu tiền bằng một trong hai cách:
   - **Chuyển khoản tự ghi**: chạy lệnh mô phỏng ngân hàng (`KICH_BAN_DEMO_BAO_VE.md`, mục 3.3) → hóa đơn tự chuyển **Đã thanh toán**.
   - **Thu tay**: **Thu tiền** → **Tiền mặt** → nhập đủ số tiền → xác nhận.
3. Kết quả: hóa đơn **Đã thanh toán**.

## A5. Hẹn tái khám (cửa sổ Lễ tân)

1. Trên hóa đơn, thẻ **Hẹn lần khám tiếp** → **Đặt hẹn tiếp** (bệnh nhân, bác sĩ đã điền sẵn).
2. Ngày hẹn: **tuần sau** → chọn giờ → **Tạo lịch hẹn**.

## A6. Bệnh nhân xem lịch sử khám (Lễ tân → cửa sổ Bệnh nhân)

1. **Lễ tân**: menu **Bệnh nhân** → hồ sơ Dương Văn Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**.
2. **Bệnh nhân**: dán đường dẫn vào thanh địa chỉ.
3. Kết quả: trang hiện lịch tái khám tuần sau, lần khám hôm nay, trám răng 37, đơn Clindamycin. Bệnh nhân không cần tài khoản.

## A7. Quản lý xem số liệu (cửa sổ Quản trị)

1. Menu **Dashboard** → khoảng **6 tháng** → thẻ **Chỉ số vận hành**.
2. ✂ Menu **Nhật ký kiểm toán** → lọc hôm nay → thấy check-in, đóng phiên khám, thanh toán vừa làm.

**Kết thúc kịch bản A.**

---

# Kịch bản B. Luồng chính có AI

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
3. Nói: "AI chỉ nhận hồ sơ đã bỏ họ tên, số điện thoại; bác sĩ phải xác nhận lại trước khi dùng."

## B2. [AI] Soạn ghi chú từ ghi nhanh (thay bước 2 của A3)

1. Tab **Ghi chú** → **AI soạn từ ghi nhanh**.
2. Ô **Ghi nhanh**: `dau R37 3 ngay, an nhai dau, sau nga mat nhai, tram composite, TD 1 tuan` → **Soạn ghi chú**.
3. AI điền **Lý do khám**, **Chẩn đoán**, **Kế hoạch điều trị**, **Ghi chú tiến triển**. Sửa một chữ để cho thấy bác sĩ được sửa → **Thêm vào ghi chú**.
4. Nói: "AI chỉ soạn nháp từ đúng dòng bác sĩ gõ, không tự lưu."
5. Nếu AI không chạy: làm bước 2 của A3 (thêm **Lý do khám** bằng tay).

Làm tiếp A3 từ bước 3 (xem răng 37). Lúc kê đơn nói thêm: "cảnh báo dị ứng là quy tắc cố định, không dùng AI".

## B3. [AI] Soạn tin nhắc lịch (cửa sổ Lễ tân, sau A5)

1. Menu **Lịch hẹn** → tìm `0909869678` → mở lịch **tuần sau** vừa tạo.
2. Bấm **AI soạn tin** → loại **Nhắc lịch hẹn** → ô "Muốn nhắn thêm" (tùy chọn): `nhắc anh mang theo đơn thuốc cũ` → **Soạn tin**.
3. Kết quả: tin nhắn tiếng Việt có giờ hẹn và tên phòng khám → **Sao chép**.
4. Nói: "hệ thống không tự gửi; lễ tân đọc lại rồi gửi qua Zalo hoặc SMS."

## B4. [AI] Trợ lý AI dạng chat (cửa sổ Lễ tân)

1. Bấm **Trợ lý AI** trên thanh trên cùng.
2. Hỏi lần lượt, mỗi câu bấm **Gửi**:
   - `Sáng nay có những lịch hẹn nào?`
   - `Hóa đơn nào còn nợ?`
   - `Ngày mai bác sĩ nào còn trống giờ?`
3. ✂ **Nhờ đặt lịch**: `Đặt lịch khám tổng quát cho bệnh nhân Dương Văn Sơn với bác sĩ Trần Tuấn Anh vào giờ trống sớm nhất ngày mai` → trợ lý trả về thẻ **Đề xuất đặt lịch** → bấm **Xác nhận đặt lịch** → "Đã đặt lịch".
   - Nếu không có thẻ đề xuất, bỏ phần này.
4. Nói: "trợ lý chỉ tra cứu và đề xuất; lịch chỉ thay đổi khi người dùng bấm Xác nhận. Dữ liệu hệ thống trả cho AI không có tên, số điện thoại bệnh nhân, AI chỉ thấy mã P1, P2; tên thật được ghép lại trên trình duyệt."
5. Bấm **Cuộc mới** để xóa cuộc trò chuyện.

## B5. [AI] Nhận xét báo cáo (cửa sổ Quản trị)

1. Menu **Báo cáo** → chọn khoảng thời gian (ví dụ tháng này).
2. Thẻ **AI nhận xét kỳ báo cáo** → **Nhận xét**.
3. Kết quả: vài nhận xét về doanh thu, lượt khám, công nợ, tồn kho so với kỳ trước.
4. Nói: "AI chỉ đọc số tổng của báo cáo, không nhận thông tin bệnh nhân."

Làm tiếp A7. **Kết thúc kịch bản B.**

---

**Làm lại từ đầu:** chạy lại lệnh chuẩn bị, rồi bấm F5 ở các cửa sổ.

**Bị nhắc giờ thì bỏ lần lượt:**

- Kịch bản A: A1 → A6 → bước Nhật ký kiểm toán ở A7.
- Kịch bản B: A1 → B5 → A6 → phần nhờ đặt lịch ở B4 → B3.

Không bỏ cảnh báo dị ứng (A3), và ở kịch bản B không bỏ B2.
