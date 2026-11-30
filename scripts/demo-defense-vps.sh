#!/usr/bin/env bash
# Chuẩn bị dữ liệu cho buổi demo bảo vệ (backend/prisma/seed-demo-defense.ts):
# chọn bệnh nhân demo và thêm dị ứng Penicillin, gán
# mọi dịch vụ cho mọi bác sĩ (DEMO_DENTIST chọn bác sĩ demo), mở ca 00:00–23:59 cho mọi bác sĩ trong 7 ngày từ ngày demo (DEMO_DAYS), dọn lịch hẹn còn mở
# của bệnh nhân trong ngày; in ra SĐT, ngày sinh, răng, email các tài khoản.
# Chạy lại an toàn.
#
#   cd /opt/dental-clinic/production
#   DEMO_DATE=2026-12-05 bash scripts/demo-defense-vps.sh    # mặc định: hôm nay
#   DEMO_CLEANUP=1 bash scripts/demo-defense-vps.sh          # sau buổi bảo vệ: xóa ca mở thêm
set -euo pipefail

cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

# The migrate image carries prisma/ and ts-node; rebuild it so it has the
# current script.
compose build migrate
compose run --rm -e DEMO_DATE="${DEMO_DATE:-}" -e DEMO_DENTIST="${DEMO_DENTIST:-}" -e DEMO_DAYS="${DEMO_DAYS:-}" -e DEMO_CLEANUP="${DEMO_CLEANUP:-}" migrate \
  node node_modules/ts-node/dist/bin.js --transpile-only prisma/seed-demo-defense.ts
