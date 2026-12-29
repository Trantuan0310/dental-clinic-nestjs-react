#!/usr/bin/env bash
# Thêm ca hoàn thành và lương tháng 10–12/2026 cho bác sĩ demo
# (backend/prisma/seed-demo-doctor.ts). Sao lưu CSDL trước, chạy lại an toàn.
#
#   cd /opt/dental-clinic/production
#   DEMO_CHECK=1 bash scripts/demo-doctor-vps.sh     # chỉ in, không đổi gì
#   bash scripts/demo-doctor-vps.sh
#
#   DEMO_DENTIST=email   bác sĩ demo (mặc định tuanstyle0310@gmail.com)
#   DEMO_PER_DAY=8       số ca hoàn thành mỗi ngày làm việc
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
  DUMP="$BACKUP_DIR/db-$(date +%F-%H%M%S)-before-demo-doctor.dump"
  # Single quotes on purpose: the variables expand inside the postgres container.
  # shellcheck disable=SC2016
  compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DUMP"
  [ -s "$DUMP" ] || die "backup $DUMP is empty"
  echo "backup: $DUMP ($(du -h "$DUMP" | cut -f1))"
fi

# The migrate image carries prisma/, dist/ and ts-node.
compose build migrate
compose run --rm -e DEMO_CHECK="${DEMO_CHECK:-}" -e DEMO_DENTIST="${DEMO_DENTIST:-}" \
  -e DEMO_PER_DAY="${DEMO_PER_DAY:-}" -e DEMO_PATIENT="${DEMO_PATIENT:-}" migrate \
  node node_modules/ts-node/dist/bin.js --transpile-only prisma/seed-demo-doctor.ts
