#!/usr/bin/env bash
# Dữ liệu demo theo tháng (backend/prisma/seed-demo-months.ts): kiểm tra dữ
# liệu mẫu, sửa các lịch hẹn mẫu đã qua còn treo hoặc bị tự đánh "vắng", lấp
# lịch tháng 10/2026–01/2027 trong giờ làm của từng bác sĩ (đã qua: khám
# xong, có hóa đơn, thanh toán; sắp tới: đã xác nhận/đã đặt), kế hoạch điều
# trị, chi phí tháng; in tổng kết theo tháng. Sau đó viết lại nội dung dữ liệu
# mẫu theo ca điều trị thật (backend/prisma/seed-demo-realism.ts): lý do khám,
# chẩn đoán, điều trị, đơn thuốc, kế hoạch, hóa đơn, trả góp, thông tin bệnh
# nhân, kho, chi phí, nhắc tái khám, danh sách chờ, yêu cầu đặt lịch.
# Chỉ đụng bệnh nhân "Dữ liệu mẫu (demo)"; bệnh nhân demo của buổi bảo vệ giữ
# nguyên tên, SĐT, mã, dị ứng. Chạy lại an toàn.
#
#   cd /opt/dental-clinic/production
#   DEMO_CHECK=1 bash scripts/demo-months-vps.sh                  # chỉ kiểm tra, không đổi gì
#   DEMO_FREE=tuanstyle0310@gmail.com DEMO_FREE_DATE=2026-12-29 bash scripts/demo-months-vps.sh
#
#   DEMO_FROM / DEMO_TO   khoảng tháng (mặc định 2026-10-01 → 2027-01-31)
#   DEMO_FREE             bác sĩ demo (email hoặc một phần họ tên) để trống lịch ngày DEMO_FREE_DATE
#   DEMO_REALISM=0        chỉ thêm lịch theo tháng, không viết lại nội dung
#   DEMO_PATIENT          SĐT bệnh nhân demo được giữ nguyên (mặc định 0909869678)
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
BACKUP_DIR="${BACKUP_DIR:-/opt/dental-clinic/backups}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

if [ "${DEMO_CHECK:-}" != "1" ]; then
  mkdir -p "$BACKUP_DIR"
  DUMP="$BACKUP_DIR/db-$(date +%F-%H%M%S)-before-demo-months.dump"
  # Single quotes on purpose: the variables expand inside the postgres container.
  # shellcheck disable=SC2016
  compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DUMP"
  [ -s "$DUMP" ] || die "backup $DUMP is empty"
  echo "backup: $DUMP ($(du -h "$DUMP" | cut -f1))"
fi

# The migrate image carries prisma/ and ts-node; rebuild it so it has the
# current script.
compose build migrate
compose run --rm -e DEMO_FROM="${DEMO_FROM:-}" -e DEMO_TO="${DEMO_TO:-}" -e DEMO_CHECK="${DEMO_CHECK:-}" \
  -e DEMO_FREE="${DEMO_FREE:-}" -e DEMO_FREE_DATE="${DEMO_FREE_DATE:-}" -e DEMO_PATIENT="${DEMO_PATIENT:-}" migrate \
  node node_modules/ts-node/dist/bin.js --transpile-only prisma/seed-demo-months.ts

if [ "${DEMO_CHECK:-}" != "1" ] && [ "${DEMO_REALISM:-1}" != "0" ]; then
  # Addresses of the patients follow the city of the clinic.
  ADDRESS="$(sed -n 's/^CLINIC_ADDRESS=//p' "$ENV_FILE" | tail -1 | tr -d '"'"'"'\r')"
  compose run --rm -e DEMO_PATIENT="${DEMO_PATIENT:-}" -e CLINIC_ADDRESS="$ADDRESS" migrate \
    node node_modules/ts-node/dist/bin.js --transpile-only prisma/seed-demo-realism.ts
fi
