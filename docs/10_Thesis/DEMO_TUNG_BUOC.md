# Demo GenSmile từng bước: luồng chính và các chức năng AI

## Chuẩn bị

**Một lần, sau khi đổi mô hình AI:** vào một phiên khám nháp, bấm **AI soạn từ ghi nhanh**. Không còn dòng "Chưa dùng được AI…" là AI đã chạy.

**5–10 phút trước giờ demo, chạy trên VPS:**

```bash
cd /opt/dental-clinic/production
DEMO_APPT_AT=now DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
```

Lệnh tạo lịch hẹn vài phút nữa cho bệnh nhân **Dương Văn Sơn**:

- SĐT **0909869678**, sinh **12/09/1988**
- dị ứng **Penicillin**, răng demo **37**
- bác sĩ **Trần Tuấn Anh**

**Mở 4 cửa sổ Chrome**, mỗi cửa sổ một profile riêng, rồi bấm F5:

| Cửa sổ | Địa chỉ | Tài khoản |
|---|---|---|
| Lễ tân | `admin.gensmile.online` | tài khoản lễ tân |
| Bác sĩ | `admin.gensmile.online` | `tuanstyle0310@gmail.com` |
| Quản trị | `admin.gensmile.online` | tài khoản quản trị |
| Bệnh nhân | để trống | không đăng nhập |

Ký hiệu: **[AI]** là bước dùng AI. Nếu bước đó hiện "Chưa dùng được AI…", hệ thống đã tự dùng mẫu soạn sẵn; làm tiếp bằng tay như ghi trong ngoặc.

---

# Phần 1. Luồng chính

## Bước 1. Khách đặt lịch online (cửa sổ Bệnh nhân, có thể bỏ qua)

1. Mở `gensmile.online/booking`.
2. **Dịch vụ**: gõ `khám` → chọn **Khám tổng quát & tư vấn**.
3. **Bác sĩ**: chọn một bác sĩ → **Chọn bác sĩ này và xem giờ trống**.
4. **Thời gian**: Ngày = **ngày mai** → chọn giờ → **Tiếp tục**.
5. **Thông tin**: Họ tên `Nguyễn Thị Mai`, số điện thoại của anh, ngày sinh `01/01/1995`, giới tính Nữ → tích ô đồng ý → **Gửi yêu cầu đặt lịch**.
6. Cửa sổ **Lễ tân**: menu **Yêu cầu đặt lịch** → dòng Nguyễn Thị Mai → **Xử lý yêu cầu** → **Xác nhận lịch hẹn**.

## Bước 2. Tiếp nhận anh Sơn (cửa sổ Lễ tân)

1. Menu **Lịch hẹn** → ô tìm kiếm gõ `0909869678` → bấm lịch **hôm nay** của Dương Văn Sơn.
2. Bấm **Check-in**.
   - Nếu nút hiện "Có thể check-in sớm từ …", chọn lý do **Bệnh nhân đến sớm** → **Check-in sớm**.
3. Kết quả: trạng thái lịch thành **Đã check-in**.

## Bước 3. [AI] Bác sĩ xem tóm tắt hồ sơ trước khi khám (cửa sổ Bác sĩ)

1. Menu **Dashboard** → thẻ **AI tóm tắt hồ sơ** → ô **Chọn bệnh nhân**: chọn **Dương Văn Sơn**.
2. Kết quả: 3 điểm quan trọng trước khi khám (dị ứng, lần khám gần nhất, việc còn dở).
3. Nói: "AI chỉ nhận dữ liệu đã bỏ họ tên, số điện thoại; bác sĩ phải xác nhận lại trước khi dùng."

## Bước 4. Khám và điều trị (cửa sổ Bác sĩ)

1. Menu **Hàng chờ của tôi** → thẻ Dương Văn Sơn → **Bắt đầu khám** → xác nhận **Bắt đầu khám**.
   - Đầu trang có thẻ **Tiền sử và dị ứng**, chữ Penicillin màu đỏ.
2. **[AI] Ghi chú bằng AI**: tab **Ghi chú** → **AI soạn từ ghi nhanh**.
   - Ô **Ghi nhanh**: `dau R37 3 ngay, an nhai dau, sau nga mat nhai, tram composite, TD 1 tuan` → **Soạn ghi chú**.
   - AI điền **Lý do khám**, **Chẩn đoán**, **Kế hoạch điều trị**, **Ghi chú tiến triển**. Sửa một chữ cho thấy bác sĩ được sửa → **Thêm vào ghi chú**.
   - (Nếu AI không chạy: loại **Lý do khám** → **Thêm ghi chú** → `Đau răng 37 ba ngày, ăn nhai đau` → **Thêm**.)
3. **Xem răng**: tab **Điều trị & sơ đồ răng** → bấm **răng 37**. Hiện các lần điều trị trước của răng này.
4. **Thêm điều trị**: **Thêm điều trị cho răng này** → Dịch vụ từ danh mục: **Trám răng composite** → **Thêm**.
5. **Kê đơn, thử cảnh báo dị ứng**: tab **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc**.
   - Nhập: Tên thuốc `Amoxicillin`, Liều `500mg`, Tần suất `3 lần/ngày`, Số lượng `15`, Đơn vị `viên`, Số ngày `5`.
   - Bấm **Tạo đơn thuốc** → hộp **Cảnh báo dị ứng thuốc** hiện ra.
   - Nói: "phần này là quy tắc cố định, không dùng AI".
6. **Sửa đơn**: **Quay lại sửa đơn** → Tên thuốc `Clindamycin`, Liều `300mg` → **Tạo đơn thuốc**.
7. **Kết thúc khám**: tab **Tổng quan** → **Tóm tắt cuối cùng**: `Trám composite răng 37. Kê Clindamycin do dị ứng Penicillin. Tái khám sau 1 tuần.` → tích 3 ô kiểm → **Đóng phiên khám**.
8. Kết quả: phiên khám khóa lại, **hóa đơn nháp tự sinh**.

## Bước 5. Thu tiền và hẹn tái khám (cửa sổ Lễ tân)

1. Menu **Hóa đơn** → tìm `Dương Văn Sơn` → mở hóa đơn nháp → **Phát hành hóa đơn**. Hiện mã QR chuyển khoản.
2. Thu tiền bằng một trong hai cách:
   - **Chuyển khoản tự ghi**: chạy lệnh mô phỏng ngân hàng (`KICH_BAN_DEMO_BAO_VE.md`, mục 3.3) → hóa đơn tự thành **Đã thanh toán**.
   - **Thu tay**: **Thu tiền** → **Tiền mặt** → nhập đủ số tiền → xác nhận.
3. Thẻ **Hẹn lần khám tiếp** → **Đặt hẹn tiếp** → Ngày hẹn: **tuần sau**, chọn giờ → **Tạo lịch hẹn**.

## Bước 6. [AI] Soạn tin nhắc lịch cho khách (cửa sổ Lễ tân)

1. Menu **Lịch hẹn** → tìm `0909869678` → mở lịch **tuần sau** vừa tạo.
2. Bấm **AI soạn tin** → loại **Nhắc lịch hẹn** → (tùy chọn) ô "Muốn nhắn thêm": `nhắc anh mang theo đơn thuốc cũ` → **Soạn tin**.
3. Kết quả: tin nhắn tiếng Việt có giờ hẹn, tên phòng khám. Bấm **Sao chép**.
4. Nói: "hệ thống không tự gửi; lễ tân đọc lại rồi gửi qua Zalo hoặc SMS."

## Bước 7. Bệnh nhân xem lịch sử khám (Lễ tân → cửa sổ Bệnh nhân)

1. **Lễ tân**: menu **Bệnh nhân** → hồ sơ Dương Văn Sơn → **Gửi link tra cứu lịch sử** → **Sao chép**.
2. **Bệnh nhân**: dán đường dẫn vào thanh địa chỉ.
3. Kết quả: lịch tái khám tuần sau, lần khám hôm nay, trám răng 37, đơn Clindamycin. Không cần tài khoản.

---

# Phần 2. Các chức năng AI cho quản lý và lễ tân

## Bước 8. [AI] Trợ lý AI dạng chat (cửa sổ Lễ tân)

1. Bấm **Trợ lý AI** trên thanh trên cùng.
2. Hỏi lần lượt, mỗi câu gõ xong bấm **Gửi**:
   - `Sáng nay có những lịch hẹn nào?`
   - `Hóa đơn nào còn nợ?`
   - `Ngày mai bác sĩ nào còn trống giờ?`
3. **Nhờ đặt lịch**: gõ `Đặt lịch khám tổng quát cho bệnh nhân Dương Văn Sơn với bác sĩ Trần Tuấn Anh vào giờ trống sớm nhất ngày mai`.
   - Trợ lý trả về thẻ **Đề xuất đặt lịch** (bệnh nhân, bác sĩ, thời gian, lý do).
   - Bấm **Xác nhận đặt lịch** → "Đã đặt lịch".
4. Nói: "trợ lý chỉ tra cứu và đề xuất; lịch chỉ thay đổi khi người dùng bấm Xác nhận. Dữ liệu hệ thống trả cho AI không có tên, số điện thoại bệnh nhân, AI chỉ thấy mã P1, P2; tên thật được ghép lại trên trình duyệt."
5. Bấm **Cuộc mới** để xóa cuộc trò chuyện.

## Bước 9. [AI] Nhận xét báo cáo (cửa sổ Quản trị)

1. Menu **Báo cáo** → chọn khoảng thời gian (ví dụ tháng này).
2. Thẻ **AI nhận xét kỳ báo cáo** → bấm **Nhận xét**.
3. Kết quả: vài nhận xét về doanh thu, lượt khám, công nợ, tồn kho, so với kỳ trước.
4. Nói: "AI chỉ đọc số tổng của báo cáo, không nhận thông tin bệnh nhân."

## Bước 10. Quản lý xem số liệu (cửa sổ Quản trị)

1. Menu **Dashboard** → khoảng **6 tháng** → thẻ **Chỉ số vận hành**.
2. ✂ Menu **Nhật ký kiểm toán** → lọc hôm nay → thấy check-in, đóng phiên khám, thanh toán, các lần dùng AI vừa làm.

**Kết thúc.**

---

**Làm lại từ đầu:** chạy lại lệnh chuẩn bị, rồi F5 các cửa sổ.

**Bị nhắc giờ thì bỏ lần lượt:** Bước 1 → Bước 9 → Bước 7 → câu hỏi thứ 2, 3 ở Bước 8. Không bỏ Bước 4 (cảnh báo dị ứng) và Bước 4.2 (AI ghi chú).
