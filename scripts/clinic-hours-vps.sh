#!/usr/bin/env bash
# Đổi giờ mở cửa phòng khám (CLINIC_HOURS, CLINIC_SUNDAY_HOURS trong .env.production)
# rồi deploy lại đúng bản đang chạy: máy chủ dùng giờ này cho đặt lịch online, trang chủ hiện giờ này
# (giao diện đọc lúc build nên phải build lại).
#
#   cd /opt/dental-clinic/production
#   bash scripts/clinic-hours-vps.sh 24h       # mở 24/24, cả Chủ nhật; đặt online không cần trước 2 giờ (demo)
#   bash scripts/clinic-hours-vps.sh normal    # trả về T2–T7 08:00–12:00 · 13:30–19:00, CN nghỉ; đặt trước 2 giờ
#
# Giờ mở cửa không tự mở ca cho bác sĩ: lịch làm việc của từng bác sĩ vẫn quyết định
# giờ trống (scripts/demo-defense-vps.sh mở ca 00:00–23:59 cho mọi bác sĩ trong 7 ngày).
set -euo pipefail

cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

case "${1:-}" in
  24h) WEEK='00:00 – 23:59'; SUNDAY='00:00 – 23:59'; LEAD=0 ;;
  normal) WEEK='08:00 – 12:00 · 13:30 – 19:00'; SUNDAY='Nghỉ'; LEAD=120 ;;
  *) die "dùng: bash scripts/clinic-hours-vps.sh 24h|normal" ;;
esac

cp "$ENV_FILE" "$ENV_FILE.bak-$(date +%Y%m%d-%H%M%S)"
set_var() {
  if grep -q "^$1=" "$ENV_FILE"; then
    sed -i "s|^$1=.*|$1=\"$2\"|" "$ENV_FILE"
  else
    printf '%s="%s"\n' "$1" "$2" >> "$ENV_FILE"
  fi
}
set_var CLINIC_HOURS "$WEEK"
set_var CLINIC_SUNDAY_HOURS "$SUNDAY"
set_var BOOKING_MIN_LEAD_MIN "$LEAD"
grep -E '^(CLINIC_(SUNDAY_)?HOURS|BOOKING_MIN_LEAD_MIN)=' "$ENV_FILE"

# Redeploy the commit that is running now (main or the branch deployed for the demo).
REF="$(git rev-parse HEAD)"
git show "$REF:scripts/deploy-vps.sh" > /tmp/deploy-vps.sh
bash /tmp/deploy-vps.sh "$REF"
