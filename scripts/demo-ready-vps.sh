#!/usr/bin/env bash
# Một lệnh trước khi demo: dọn lượt tập thử, đặt lịch hẹn cho anh Sơn (mặc định
# 13:25 hôm nay), rồi kiểm tra từng bước demo. Chạy lại bao nhiêu lần cũng được.
# Không build lại image (dùng image migrate đã có, gắn tệp mới vào) nên chỉ mất
# chừng nửa phút.
#
#   cd /opt/dental-clinic/production
#   bash scripts/demo-ready-vps.sh             # chuẩn bị (có sao lưu trước)
#   DEMO_APPT_AT=now bash scripts/demo-ready-vps.sh   # hẹn sau 5-10 phút (tập thử)
#   DEMO_CHECK=1 bash scripts/demo-ready-vps.sh   # chỉ kiểm tra, không ghi gì
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

TS="${DEMO_READY_TS:-/tmp/seed-demo-ready.ts}"
[ -f "$TS" ] || TS="$(pwd)/backend/prisma/seed-demo-ready.ts"
[ -f "$TS" ] || die "không thấy seed-demo-ready.ts"

if [ -z "${DEMO_CHECK:-}" ]; then
  BACKUP="db-$(date +%Y%m%d-%H%M%S)-before-demo-ready.dump"
  # shellcheck disable=SC2016
  compose exec -T postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' >"$BACKUP"
  echo "Đã sao lưu: $BACKUP"
fi

# Giờ hẹn của anh Sơn: "HH:MM" (hôm nay, giờ Việt Nam) hoặc "now".
AT="${DEMO_APPT_AT:-13:25}"
[[ "$AT" =~ ^[0-2][0-9]:[0-5][0-9]$ ]] && AT="$(date -u -d '+7 hours' +%F) $AT"

compose run --rm -T -v "$TS:/app/prisma/seed-demo-ready.ts:ro" \
  -e DEMO_CHECK="${DEMO_CHECK:-}" \
  -e DEMO_APPT_AT="$AT" \
  -e DEMO_PATIENT="${DEMO_PATIENT:-0909869678}" \
  -e DEMO_DENTIST="${DEMO_DENTIST:-tuanstyle0310@gmail.com}" \
  migrate sh -c '
    run() { node node_modules/ts-node/dist/bin.js --transpile-only "prisma/$1.ts"; }
    set -e
    if [ -z "$DEMO_CHECK" ]; then
      run seed-demo-ready
      run seed-demo-appointment
    fi
    DEMO_CHECK=1 run seed-demo-ready
  ' </dev/null

# Bước "tiền về": đọc cấu hình ngay trong backend đang chạy (không in giá trị).
compose exec -T backend node -e '
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const line = (ok, text) => console.log((ok ? "ĐẠT  " : "LỖI  ") + text);
(async () => {
  for (const key of ["BANK_WEBHOOK_API_KEY", "VIETQR_ACCOUNT_NO", "VIETQR_BANK_BIN"]) {
    line(!!(process.env[key] || "").trim(), key + ((process.env[key] || "").trim() ? " đã cấu hình" : " còn trống"));
  }
  const email = (process.env.BANK_WEBHOOK_ACTOR_EMAIL || "").trim();
  const user = email && (await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" }, deletedAt: null } }));
  line(!!user, user ? "Tiền về được ghi bằng tài khoản " + email : "BANK_WEBHOOK_ACTOR_EMAIL " + (email ? "không khớp tài khoản nào" : "còn trống") + ": tiền về sẽ KHÔNG tự ghi");
  await prisma.$disconnect();
})();
' </dev/null || echo "LỖI  không kiểm tra được backend"
SITE="${SITE:-https://gensmile.online}"
if curl -fsS -m10 "$SITE/health" >/dev/null; then echo "ĐẠT  $SITE đang chạy"; else echo "LỖI  $SITE không trả lời"; fi
