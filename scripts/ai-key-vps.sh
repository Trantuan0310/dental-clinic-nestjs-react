#!/usr/bin/env bash
# Thay khóa cổng AI (AI_API_KEY trong .env.production): hỏi khóa (không hiện,
# không vào lịch sử lệnh), thử bằng đúng đoạn mã ứng dụng dùng, chỉ lưu khi
# cổng trả lời được, rồi tạo lại backend.
#
#   cd /opt/dental-clinic/production
#   bash scripts/ai-key-vps.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

echo "Cổng AI đang cấu hình: $(sed -n 's/^AI_BASE_URL=//p' "$ENV_FILE" | tail -1)"
read -rsp "Dán khóa AI mới rồi Enter (chữ không hiện): " KEY </dev/tty
echo
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
[ -n "$KEY" ] || die "chưa nhập khóa, không đổi gì"

compose exec -T -e "NEW_KEY=$KEY" backend node -e '
const { createCompatibleLlm } = require("./dist/ai/compatible-llm");
const llm = createCompatibleLlm(k => (k === "AI_API_KEY" ? process.env.NEW_KEY : process.env[k]));
if (!llm) { console.log("Chưa cấu hình AI_BASE_URL hoặc AI_MODEL"); process.exit(1); }
const ok = () => console.log("Khóa dùng được, mô hình:", llm.model);
llm.complete("Trả lời một từ.", "chào", 1000).then(ok, e => {
  // An empty answer still means the gateway accepted the key (HTTP 200).
  if (e.message === "Empty AI gateway response") return ok();
  console.log(e.message.slice(0, 250));
  process.exit(1);
});
' || die "khóa chưa dùng được (xem dòng trên), không đổi gì"

cp -p "$ENV_FILE" "$ENV_FILE.bak-ai"
sed -i '/^AI_API_KEY=/d' "$ENV_FILE"
printf "\nAI_API_KEY='%s'\n" "$KEY" >> "$ENV_FILE"
unset KEY

GIT_SHA="$(git rev-parse --short HEAD)"
export GIT_SHA
compose up -d --no-deps backend
sleep 20
# nginx keeps the old container address until it restarts.
compose restart web
SITE="${SITE:-https://gensmile.online}"
for _ in $(seq 1 30); do
  if curl -fsS -m5 "$SITE/health" >/dev/null 2>&1; then
    echo "XONG: trang chạy bình thường, AI đã có khóa mới."
    exit 0
  fi
  sleep 2
done
die "$SITE/health chưa trả lời: chạy lại 'docker compose ... restart web' rồi thử lại"
