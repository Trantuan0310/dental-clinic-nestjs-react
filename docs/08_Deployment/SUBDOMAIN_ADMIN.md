# Tách trang quản trị sang tên miền con

Sau khi tách:

| Địa chỉ | Dùng cho |
|---|---|
| `https://gensmile.online` (`DOMAIN`) | Trang giới thiệu, đặt lịch trực tuyến, tra cứu lịch hẹn/lịch sử khám, đường dẫn gửi bệnh nhân |
| `https://admin.gensmile.online` (`ADMIN_DOMAIN`) | Đăng nhập và mọi màn hình của nhân viên |

Cả hai dùng chung một bản build và một backend. Nginx tự chuyển hướng:
mở `/login` hay `/patients/...` trên tên miền chính thì sang `admin.`; mở
`/booking`, `/lich-hen/...`, `/lich-su/...` trên `admin.` thì về tên miền chính.
Email gửi nhân viên (đặt mật khẩu, yêu cầu đặt lịch mới) dẫn tới `admin.`;
email gửi bệnh nhân dẫn tới tên miền chính. Trang quản trị gắn `noindex`,
`robots.txt` chặn toàn bộ, nên không lên kết quả tìm kiếm.

Để trống `ADMIN_DOMAIN` thì mọi thứ chạy trên một tên miền như trước.

## 1. Trỏ tên miền con về VPS

Ở nơi quản lý DNS của `gensmile.online`, thêm bản ghi:

| Loại | Tên | Giá trị | TTL |
|---|---|---|---|
| A | `admin` | IP của VPS (giống bản ghi A của tên miền chính) | Auto / 300 |

Dùng Cloudflare thì để **DNS only** (mây xám) để Let's Encrypt cấp được chứng chỉ.
Kiểm tra (vài phút sau): `getent hosts admin.gensmile.online` trên VPS ra đúng IP.

## 2. Chứng chỉ, biến môi trường và deploy

Trên VPS:

```sh
cd /opt/dental-clinic/production
git fetch origin && git checkout --detach origin/main
CERTBOT_EMAIL=email-cua-ban@example.com bash scripts/admin-subdomain-vps.sh admin.gensmile.online
bash scripts/deploy-vps.sh
```

`admin-subdomain-vps.sh`:
1. kiểm tra bản ghi DNS trỏ đúng VPS;
2. xin chứng chỉ Let's Encrypt cho `admin.` (certbot standalone, tạm dừng container `web` vài giây);
3. chép chứng chỉ vào `$TLS_CERT_DIR/admin/` — nginx dùng thư mục này cho `admin.`, chứng chỉ của tên miền chính giữ nguyên;
4. cài tự gia hạn: certbot tự dừng `web`, gia hạn, chép file mới, bật lại `web`;
5. ghi `ADMIN_DOMAIN=admin.gensmile.online` vào `.env.production`.

`deploy-vps.sh` build lại `web` (frontend biết địa chỉ trang quản trị) và `backend` (đường dẫn trong email).

Không dùng script: chứng chỉ chung cho cả hai tên (SAN) đặt trong `TLS_CERT_DIR` cũng được — khi không có thư mục `admin/`, nginx dùng chứng chỉ chung.

## 3. Kiểm tra

```sh
curl -sI https://admin.gensmile.online/login | head -1          # 200
curl -sI https://gensmile.online/login | grep -i location        # -> https://admin.gensmile.online/login
curl -sI https://admin.gensmile.online/booking | grep -i location  # -> https://gensmile.online/booking
certbot renew --dry-run
```

Nhân viên đăng nhập lại một lần ở `https://admin.gensmile.online` (phiên cũ gắn với tên miền cũ).

## Quay lại một tên miền

Xóa dòng `ADMIN_DOMAIN=` trong `.env.production` rồi chạy lại `bash scripts/deploy-vps.sh`.

## Cấu hình liên quan

- `frontend/nginx/split.conf.template`, `frontend/nginx/single.conf.template`; `frontend/docker-entrypoint.d/18-gensmile-site.sh` chọn mẫu khi container khởi động.
- `docker-compose.prod.yml`: `ADMIN_DOMAIN` → `VITE_ADMIN_URL` (build frontend), `FRONTEND_URL` (đường dẫn cho nhân viên), `CORS_ORIGIN`; `PUBLIC_APP_URL` vẫn là `DOMAIN`.
- `frontend/src/config/sites.ts`: liên kết chéo giữa hai trang (nút "Đăng nhập nhân viên", "Đặt lịch").
