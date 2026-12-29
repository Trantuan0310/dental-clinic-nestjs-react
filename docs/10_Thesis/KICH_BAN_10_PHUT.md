---
title: "GenSmile — Kịch bản bảo vệ 10 phút (29/12/2026)"
---

**Chia giờ:** slide 1–18 trong **6 phút 30** · demo **3 phút** · kết **20 giây** · còn dư 10 giây.

Nói đúng các câu dưới đây là vừa giờ. Không thêm ý. **(→)** là bấm sang slide sau.

# A. Thuyết trình (0:00 – 6:30)

**Slide 1 · Bìa · đến 0:15** — bấm **Bắt đầu trình bày**

Em kính chào thầy cô. Em là Trần Tuấn Anh, mã sinh viên 22010130, lớp K16. Đề tài của em là phần mềm quản lý phòng khám nha khoa GenSmile, do TS. Mai Thúy Nga hướng dẫn.

**Slide 2 · Lý do · đến 0:45** (→)

Em chọn đề tài vì năm lý do. Một, bệnh nhân nha khoa quay lại nhiều lần, mỗi liệu trình kéo dài nhiều buổi và gắn với từng chiếc răng. Hai, phòng khám nhỏ còn dùng sổ, bảng tính và tin nhắn nên dễ trùng lịch, khách quên hẹn, khó tra lịch sử. Ba, chủ phòng khám thiếu số liệu. Bốn, dữ liệu sức khỏe phải được bảo vệ theo Nghị định 13. Năm, phần mềm nước ngoài chưa hợp quy trình Việt Nam.

**Slide 3 · Mục tiêu · đến 1:10** (→)

Đề tài có năm mục tiêu: quản lý hồ sơ, lịch hẹn, điều trị, kho và thanh toán; số hóa đặt lịch và tiếp nhận; theo dõi điều trị trên sơ đồ răng; báo cáo doanh thu, hiệu suất; nhắc lịch và cho bệnh nhân tự tra cứu. Em bổ sung đối soát chuyển khoản VietQR và trợ lý AI. Phim X-quang, nhiều chi nhánh và bảo hiểm y tế nằm ngoài phạm vi.

**Slide 4 · Hiện trạng · đến 1:35** (→)

Em khảo sát ba nhóm giải pháp. Sổ sách quen thuộc, không tốn tiền, nhưng không nhắc lịch, không chống trùng giờ. Open Dental và Dentrix đầy đủ, nhưng theo quy trình và bảo hiểm Bắc Mỹ, chi phí cao, không có QR Việt Nam. SimplyDent có tiếng Việt, chạy trên mây, nhưng đặt lịch trực tuyến là gói mua thêm.

**Slide 5 · So sánh · đến 1:55** (→)

So với ba nhóm đó, GenSmile khác rõ ở bốn điểm: VietQR tự đối soát, giới hạn dữ liệu theo từng bác sĩ, bệnh nhân tự tra cứu qua đường dẫn riêng, và trợ lý AI có kiểm soát. Đổi lại, GenSmile chưa hỗ trợ nhiều chi nhánh.

**Slide 6 · Yêu cầu · đến 2:20** (→)

Yêu cầu được phân tích từ khảo sát phòng khám. Hệ thống có bốn tác nhân là bệnh nhân, lễ tân, bác sĩ, quản lý, cùng ba hệ thống ngoài; tổng cộng 35 yêu cầu chức năng, xoay quanh một vòng sáu bước: đặt lịch, tiếp nhận, khám, thanh toán, tái khám và báo cáo.

**Slide 7 · Kiến trúc · đến 2:40** (→)

Hệ thống có ba lớp: giao diện React dùng tốt trên điện thoại, máy chủ NestJS gồm 24 module, mỗi API đều kiểm tra quyền, và cơ sở dữ liệu PostgreSQL qua Prisma. Tất cả được đóng gói bằng Docker.

**Slide 8 · Cơ sở dữ liệu · đến 3:05** (→)

Cơ sở dữ liệu có 71 bảng, chia 9 nhóm nghiệp vụ, lớn nhất là khám và điều trị. Bốn quyết định chính: khóa chính UUID phiên bản 7; tiền dùng kiểu decimal để không sai số; thời gian lưu kèm múi giờ; xóa mềm, và lịch sử khám chỉ ghi thêm chứ không ghi đè.

**Slide 9 · Thuật toán · đến 4:00** (→) — *slide quan trọng, nói chậm*

Có ba bài toán xử lý quan trọng nhất. Một, tính giờ trống: em kiểm tra chồng lấn khoảng thời gian trên lưới 15 phút, trừ nghỉ phép, ngày đóng cửa, lịch đã đặt và thời gian đệm. Hai, chống đặt trùng: em dùng khóa bi quan, là advisory lock của PostgreSQL theo bác sĩ rồi theo bệnh nhân, trong cùng giao dịch, nên hai lễ tân bấm cùng lúc cũng chỉ một lịch được tạo. Ba, cảnh báo dị ứng bằng đối chiếu dựa trên luật: dị ứng lấy từ hồ sơ bệnh nhân, so với danh mục 9 nhóm thuốc em lập sẵn, không giao cho AI.

**Slide 10 · Bảo mật, AI · đến 4:30** (→)

Phân quyền hai lớp: theo vai trò và theo từng dòng dữ liệu, nên bác sĩ chỉ thấy bệnh nhân của mình. Phiên đăng nhập dùng JWT ngắn hạn, thao tác nhạy cảm đều ghi nhật ký. AI đề xuất, con người quyết định, và không gửi tên hay số điện thoại bệnh nhân.

**Slide 11 → 14 · Sản phẩm · đến 5:05** (→ từng slide, mỗi slide một câu)

- **11:** Bệnh nhân đặt lịch bốn bước, không cần tài khoản.
- **12:** Bấm một răng là thấy các lần điều trị của răng đó.
- **13:** Đóng phiên khám thì hóa đơn tự sinh kèm mã QR.
- **14:** Bệnh nhân tra cứu qua đường dẫn bảo mật hạn 7 ngày, quản lý xem bảng điều khiển. Phần này em sẽ demo trực tiếp.

**Slide 15 · Triển khai · đến 5:30** (→)

Hệ thống đã triển khai thật: bệnh nhân dùng gensmile.online, nhân viên dùng admin.gensmile.online, gồm 24 module và 343 API. Mỗi lần gộp mã phải qua 10 bước kiểm tra tự động; triển khai chỉ một lệnh và có sao lưu trước. Em cũng tối ưu hiệu năng giao diện.

**Slide 16 · Kiểm thử · đến 6:00** (→)

Có 2.050 ca kiểm thử ở ba tầng, tất cả đều đạt: 1.814 kiểm thử đơn vị, 113 kiểm thử API trên PostgreSQL thật và 123 kịch bản trên trình duyệt. Độ phủ dòng lệnh 76,6%. Thao tác hằng ngày phản hồi trung vị 12 đến 15 mili giây.

**Slide 17 · Kết luận · đến 6:25** (→)

Đối chiếu mục tiêu, các nhóm chức năng chính đều đạt. Nhắc lịch qua SMS mới đạt một phần vì mới chạy giả lập, phim X-quang chưa làm. Hạn chế là chưa kiểm thử tải, chưa vận hành tại phòng khám thật và chưa có ứng dụng di động.

**Slide 18 · đến 6:30** (→ rồi **Win+2**)

Sau đây em xin demo trên hệ thống đang chạy.

# B. Demo (6:30 – 9:30)

*Vừa bấm vừa nói, không dừng tay.*

| Đến | Bấm | Nói |
|:--|:----------|:----------|
| 6:50 | **Win+2** Lễ tân: dòng **Dương Văn Sơn** → **Xem** → cuộn khung bên phải xuống → **Check-in** | Anh Sơn dị ứng Penicillin, đau răng 37. Lễ tân check-in. |
| 7:10 | **Win+3** Bác sĩ: thẻ anh Sơn → **Bắt đầu khám** → **Bắt đầu khám** | Dị ứng hiện đỏ đầu hồ sơ, lý do khám đã tự điền. |
| 7:30 | **Điều trị & sơ đồ răng** → **răng 37** → **Thêm điều trị cho răng này** → ô **Dịch vụ từ danh mục**: **Trám răng composite** (không chọn "xoang lớn") → **Thêm** | Bấm một răng là thấy lịch sử của đúng răng đó. |
| 7:55 | **Đơn thuốc** → **Tạo đơn thuốc** → **Thêm thuốc** → gõ `Amoxicillin` → **Tạo đơn thuốc** | **Amoxicillin không có chữ Penicillin nhưng vẫn bị chặn, vì so theo nhóm thuốc.** |
| 8:15 | **Quay lại sửa đơn** → đổi `Clindamycin` → **Tạo đơn thuốc** | Đổi sang kháng sinh an toàn. |
| 8:35 | **Tổng quan** → tóm tắt `Trám 37` → tích 3 ô → **Đóng phiên khám** | Đóng phiên thì khóa hồ sơ và tự lập hóa đơn. |
| 8:55 | **Win+2** → **Hóa đơn** → dòng trên cùng → **Phát hành hóa đơn** | Mã VietQR mang sẵn số tiền và nội dung. |
| 9:15 | **Win+5** Terminal → **Enter** → **Win+2**, chờ **Đã thanh toán** | Đây là thông báo tiền về mà ngân hàng gửi, em mô phỏng. Hệ thống tự ghi, gửi lại cũng chỉ ghi một lần. |
| 9:30 | **Win+4** Dashboard (**6 tháng**) → **Win+1** | Mọi thao tác đổ về dashboard, mỗi chỉ số có mục tiêu. |

# C. Kết (9:30 – 9:50)

Vừa rồi là trọn một vòng nghiệp vụ trên hệ thống đang chạy thật. Hướng phát triển là gắn phim X-quang với từng răng và thử nghiệm tại phòng khám. Em xin cảm ơn thầy cô, kính mời thầy cô đặt câu hỏi.

# Nếu trễ hoặc hỏng

- **Đến 6:00 vẫn ở slide 11:** lướt 12–14, nói "em demo trực tiếp".
- **Demo trễ:** bỏ dashboard. **Không bỏ** cảnh báo dị ứng và tiền về tự ghi.
- **Lệnh tiền về lỗi:** ở hóa đơn bấm **Thu tiền** → chuyển khoản, nói "khi nối ngân hàng, bước này tự động".
- **Mất mạng:** bật 4G điện thoại; không được thì mở video dự phòng.

# Chuẩn bị chiều nay (trước 13:00)

**1. Trên VPS, một lệnh** (dọn lượt tập thử, hẹn anh Sơn 13:25, kiểm tra)

```bash
cd /opt/dental-clinic/production && git fetch -q origin claude/trusting-gauss-8544yk
git show FETCH_HEAD:backend/prisma/seed-demo-ready.ts > /tmp/seed-demo-ready.ts
git show FETCH_HEAD:scripts/demo-ready-vps.sh > /tmp/demo-ready-vps.sh
bash /tmp/demo-ready-vps.sh
```

Phải thấy **TẤT CẢ ĐẠT**, các dòng sau đó cũng **ĐẠT**. Tập thử xong thì chạy lại lệnh cuối.

**2. Check-in được từ 13:10 đến 13:55.** Lên trễ hơn: `DEMO_APPT_AT=now bash /tmp/demo-ready-vps.sh`. Lên sớm hơn: dùng **Check-in sớm**, ghi lý do.

**3. Gõ sẵn ở Terminal, chưa Enter:** `bash scripts/demo-pay-vps.sh`

**4. Mở sẵn 4 cửa sổ, ghim đúng thứ tự trên thanh tác vụ**

| Phím | Cửa sổ | Để sẵn |
|:--|:----|:----------|
| Win+1 | PowerPoint | Slide 1, trình chiếu |
| Win+2 | Lễ tân (profile Chrome riêng) | admin.gensmile.online/appointments/list, F5, gõ sẵn `0909869678` |
| Win+3 | Bác sĩ (profile Chrome riêng) | admin.gensmile.online/my-queue |
| Win+4 | Quản trị (profile Chrome riêng) | Dashboard, chọn **6 tháng** ở ô góc phải (mặc định là Hôm nay) |
| Win+5 | Terminal (SSH vào VPS, chữ to) | Lệnh đã gõ |

# Câu hỏi hay gặp (trả lời 2 câu rồi dừng)

**Hai người đặt cùng giờ?** Máy chủ lấy khóa theo bác sĩ và bệnh nhân trong giao dịch rồi mới kiểm tra. Người sau nhận lỗi 409.

**Webhook giả mạo?** Phải đúng khóa bí mật, đúng mã hóa đơn, số tiền không vượt nợ. Mã giao dịch là duy nhất nên không ghi hai lần.

**AI có lộ dữ liệu?** Không gửi tên, số điện thoại, ngày sinh. Mọi thay đổi phải được người dùng xác nhận.

**Bác sĩ A xem được bệnh nhân của bác sĩ B?** Không. Máy chủ giới hạn theo dòng dữ liệu ở mọi truy vấn.

**Dữ liệu demo có thật không?** Không, là dữ liệu mẫu do script sinh, đã đánh dấu rõ.

**Thuật toán có gì đặc biệt?** Em không đề xuất thuật toán mới, mà chọn đúng kỹ thuật cho từng bài toán: chồng lấn khoảng thời gian, khóa bi quan, đối chiếu dựa trên luật. Luôn khóa bác sĩ trước, bệnh nhân sau để tránh deadlock.

**Cảnh báo dị ứng so với dữ liệu nào?** Dị ứng trong hồ sơ bệnh nhân, so với danh mục 9 nhóm thuốc viết trong mã: Penicillin, Cephalosporin, NSAID, Macrolide, Metronidazole, Tetracycline, Sulfonamide, Paracetamol, thuốc tê Amide.

**Danh mục đó có chuẩn không?** Em tự lập cho thuốc hay kê trong nha khoa, chưa phải cơ sở dữ liệu dược được thẩm định. Bác sĩ vẫn quyết định, muốn kê thì phải ghi lý do.

**Không biết câu trả lời:** "Em chưa thử trường hợp đó, theo thiết kế thì…".
