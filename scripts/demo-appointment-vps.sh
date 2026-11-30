#!/usr/bin/env bash
# Đặt sẵn một lịch hẹn đã xác nhận cho buổi demo (backend/prisma/seed-demo-appointment.ts).
#
#   cd /opt/dental-clinic/production
#   DEMO_APPT_AT="2026-12-01 09:30" DEMO_DENTIST="tuanstyle0310@gmail.com" DEMO_PATIENT=0909869678 bash scripts/demo-appointment-vps.sh
#   (tùy chọn) DEMO_SERVICE=KHAM_TQ  DEMO_PATIENT=<mã hoặc SĐT bệnh nhân>
set -euo pipefail

cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

compose build migrate
compose run --rm -e DEMO_APPT_AT="${DEMO_APPT_AT:-}" -e DEMO_DENTIST="${DEMO_DENTIST:-}" \
  -e DEMO_SERVICE="${DEMO_SERVICE:-}" -e DEMO_PATIENT="${DEMO_PATIENT:-}" migrate \
  node node_modules/ts-node/dist/bin.js --transpile-only prisma/seed-demo-appointment.ts
