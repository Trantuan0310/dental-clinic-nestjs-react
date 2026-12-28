#!/usr/bin/env bash
# Dọn chỗ lộ trên trang đặt lịch (backend/prisma/seed-demo-polish.ts): giờ làm
# ngoài 08:00–19:00, bác sĩ tên tạm "Bs1", dịch vụ cạo vôi lạc nhóm, và gắn
# chân dung minh họa cho bác sĩ chưa có ảnh. Sao lưu CSDL trước, chạy lại an toàn.
#
#   cd /opt/dental-clinic/production
#   DEMO_CHECK=1 bash scripts/demo-polish-vps.sh     # chỉ in, không đổi gì
#   bash scripts/demo-polish-vps.sh
#
#   DEMO_DENTIST_NAME="BS. Họ Tên"   tên mới cho "Bs1" (mặc định BS. Trần Thu Hà)
#   DEMO_SCALING_PRICE=450000        giá cạo vôi
#   DEMO_HOURS_FROM=2026-12-01       sửa giờ từ ngày này (mặc định hôm nay)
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
  DUMP="$BACKUP_DIR/db-$(date +%F-%H%M%S)-before-demo-polish.dump"
  # Single quotes on purpose: the variables expand inside the postgres container.
  # shellcheck disable=SC2016
  compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DUMP"
  [ -s "$DUMP" ] || die "backup $DUMP is empty"
  echo "backup: $DUMP ($(du -h "$DUMP" | cut -f1))"
fi

# The migrate image carries prisma/ (with the portraits) and ts-node.
compose build migrate
compose run --rm -e DEMO_CHECK="${DEMO_CHECK:-}" -e DEMO_DENTIST_NAME="${DEMO_DENTIST_NAME:-}" \
  -e DEMO_SCALING_PRICE="${DEMO_SCALING_PRICE:-}" -e DEMO_HOURS_FROM="${DEMO_HOURS_FROM:-}" \
  -e DEMO_PATIENT="${DEMO_PATIENT:-}" migrate \
  node node_modules/ts-node/dist/bin.js --transpile-only prisma/seed-demo-polish.ts
