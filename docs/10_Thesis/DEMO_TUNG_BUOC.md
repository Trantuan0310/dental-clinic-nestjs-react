# Demo luồng chính GenSmile, từng bước

**Chuẩn bị (5–10 phút trước, trên VPS):**

```bash
cd /opt/dental-clinic/production
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
```

Lệnh trên tạo lịch hẹn cho bệnh nhân **Dương Văn Sơn** (SĐT **0909869678**, sinh **12/09/1988**, dị ứng **Penicillin**) với **BS Trần Tuấn Anh**, vài phút sau giờ hiện tại.

Mở 3 cửa sổ Chrome, mỗi cửa sổ một profile riêng, bấm F5 cho chắc:

- **Lễ tân**: `admin.gensmile.online`, tài khoản lễ tân
- **Bác sĩ**: `admin.gensmile.online`, tài khoản `tuanstyle0310@gmail.com`
- **Bệnh nhân**: để trống, dùng ở bước 6

---

## Bước 1. Khách đặt lịch online (cửa sổ Bệnh nhân, có thể bỏ qua)

1. Mở `gensmile.online/booking`.
2. **Dịch vụ**: gõ `khám` → chọn **Khám tổng quát & tư vấn**.
3. **Bác sĩ**: chọn một bác sĩ → **Chọn bác sĩ này và xem giờ trống**.
4. **Thời gian**: Ngày = **ngày mai** → chọn một giờ → **Tiếp tục**.
5. **Thông tin**:
   - Họ tên: `Nguyễn Thị Mai`
   - Số điện thoại: số của anh
   - Ngày sinh: `01/01/1995`
   - Giới tính: Nữ
   - Tích ô đồng ý → **Gửi yêu cầu đặt lịch**
6. Kết quả: màn hình hiện "Đã gửi yêu cầu đặt lịch".

Sang cửa sổ **Lễ tân** → menu **Yêu cầu đặt lịch** → dòng của Nguyễn Thị Mai → **Xử lý yêu cầu** → **Xác nhận lịch hẹn**.

## Bước 2. Tiếp nhận bệnh nhân (cửa sổ Lễ tân)

1. Menu **Lịch hẹn**.
2. Ô tìm kiếm: gõ `0909869678`.
3. Bấm lịch **hôm nay** của Dương Văn Sơn.
4. Bấm **Check-in**.
   - Nếu nút hiện "Có thể check-in sớm từ …": chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.
5. Kết quả: trạng thái lịch hẹn thành **Đã check-in**.

## Bước 3. Bác sĩ khám và điều trị (cửa sổ Bác sĩ)

1. Menu **Hàng chờ của tôi** → thẻ Dương Văn Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.
   - Đầu trang có thẻ **Tiền sử và dị ứng**, chữ Penicillin màu đỏ.
2. **Lý do khám**: tab **Ghi chú** → loại **Lý do khám** → **Thêm ghi chú** → gõ `Đau răng 37 ba ngày, ăn nhai đau` → **Thêm**.
3. **Xem răng**: tab **Điều trị & sơ đồ răng** → bấm **răng 37**.
   - Hiện các lần điều trị trước của răng này.
4. **Thêm điều trị**: **Thêm điều trị cho răng này** → Dịch vụ từ danh mục: **Trám răng composite** (giá tự điền) → **Thêm**.
5. **Kê đơn (thử cảnh báo dị ứng)**: tab **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc**:
   - Tên thuốc: `Amoxicillin`
   - Liều: `500mg`
   - Tần suất: `3 lần/ngày`
   - Số lượng: `15`
   - Đơn vị: `viên`
   - Số ngày: `5`

   Bấm **Tạo đơn thuốc**. Hộp **Cảnh báo dị ứng thuốc** hiện ra (Amoxicillin thuộc nhóm Penicillin).
6. **Sửa đơn**: **Quay lại sửa đơn** → Tên thuốc: `Clindamycin`, Liều: `300mg` → **Tạo đơn thuốc**.
7. **Kết thúc khám**: tab **Tổng quan** → ô **Tóm tắt cuối cùng**: `Trám composite răng 37. Kê Clindamycin do dị ứng Penicillin. Tái khám sau 1 tuần.` → tích 3 ô kiểm → **Đóng phiên khám**.
8. Kết quả: phiên khám bị khóa, **hóa đơn nháp tự sinh**.

## Bước 4. Thu tiền (cửa sổ Lễ tân)

1. Menu **Hóa đơn** → tìm `Dương Văn Sơn` → mở hóa đơn nháp vừa sinh.
2. Bấm **Phát hành hóa đơn**. Hiện thẻ **Thu bằng chuyển khoản** có mã QR.
3. Thu tiền, chọn một trong hai cách:
   - **Chuyển khoản tự ghi**: chạy lệnh mô phỏng ngân hàng (`KICH_BAN_DEMO_BAO_VE.md`, mục 3.3) với mã hóa đơn và số tiền → vài giây sau hóa đơn tự thành **Đã thanh toán**.
   - **Thu tay**: **Thu tiền** → chọn **Tiền mặt** hoặc **Chuyển khoản** → nhập đủ số tiền → xác nhận.
4. Kết quả: hóa đơn **Đã thanh toán**.

## Bước 5. Hẹn tái khám (cửa sổ Lễ tân)

1. Trên hóa đơn, thẻ **Hẹn lần khám tiếp** → **Đặt hẹn tiếp**. Bệnh nhân và bác sĩ đã điền sẵn.
2. **Ngày hẹn**: chọn **tuần sau** → chọn giờ → **Tạo lịch hẹn**.
3. Kết quả: có lịch tái khám tuần sau.

## Bước 6. Bệnh nhân xem lịch sử khám (Lễ tân → cửa sổ Bệnh nhân)

1. **Lễ tân**: menu **Bệnh nhân** → mở hồ sơ Dương Văn Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**.
2. **Bệnh nhân**: dán đường dẫn vào thanh địa chỉ.
3. Kết quả: trang hiện lịch tái khám tuần sau, lần khám hôm nay, trám răng 37, đơn Clindamycin. Bệnh nhân không cần tài khoản.

## Bước 7. Quản lý xem kết quả (tài khoản quản trị)

1. **Dashboard** → khoảng **6 tháng** → thẻ **Chỉ số vận hành**: doanh thu, lượt khám đã tính cả ca vừa làm.
2. ✂ Menu **Nhật ký kiểm toán** → lọc hôm nay → thấy check-in, đóng phiên khám, thanh toán vừa làm.

**Kết thúc luồng.**

---

**Làm lại từ đầu:** chạy lại lệnh chuẩn bị (lịch cũ do script tạo sẽ được thay), rồi F5 các cửa sổ.
