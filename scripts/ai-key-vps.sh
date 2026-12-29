#!/usr/bin/env bash
# Thay khóa AI: khóa cổng (sk-…) hoặc khóa Google AI Studio (gọi thẳng Gemini): hỏi khóa (không hiện,
# không vào lịch sử lệnh), thử bằng đúng đoạn mã ứng dụng dùng, chỉ lưu khi
# cổng trả lời được, rồi tạo lại backend.
#
#   cd /opt/dental-clinic/production
#   bash scripts/ai-key-vps.sh
#   WANT=<tên mô hình> bash scripts/ai-key-vps.sh   # thử mô hình này trước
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

if [[ "$KEY" == sk-* ]]; then
  PROVIDER=gateway
else
  PROVIDER=gemini
fi

echo "Đang thử các mô hình, chờ một chút..."
if [ "$PROVIDER" = gateway ]; then
OUT="$(compose exec -T -e "NEW_KEY=$KEY" -e "WANT=${WANT:-}" backend node -e '
const { createCompatibleLlm } = require("./dist/ai/compatible-llm");
const key = process.env.NEW_KEY;
const base = (process.env.AI_BASE_URL || "").replace(/\/+$/, "").replace(/\/(chat\/completions|messages)$/, "");
const llm = model => createCompatibleLlm(k => (k === "AI_API_KEY" ? key : k === "AI_MODEL" ? model : process.env[k]));
(async () => {
  if (!llm(process.env.AI_MODEL)) { console.log("Chưa cấu hình AI_BASE_URL hoặc AI_MODEL"); process.exit(1); }
  // Qwen models first (or WANT=<name>), then the configured one, then other
  // small models, for accounts without a paid balance.
  let ids = [];
  try {
    const r = await fetch(base + "/models", { headers: { authorization: "Bearer " + key } });
    ids = ((await r.json()).data || []).map(m => m.id);
  } catch {}
  const chat = ids.filter(id => !/^anthropic\/|image|audio|embed|rerank|tts|asr|ocr|video|omni|[-_]vl\b/i.test(id));
  const qwen = chat.filter(id => /qwen/i.test(id));
  console.log("Mô hình Qwen cổng liệt kê: " + (qwen.join(", ") || "(không có)"));
  const small = chat.filter(id => /free|flash|mini|lite|nano/i.test(id));
  for (const model of [...new Set([process.env.WANT, ...qwen, process.env.AI_MODEL, ...small])].filter(Boolean).slice(0, 40)) {
    try {
      await llm(model).complete("Trả lời một từ.", "chào", 1000);
      console.log("MODEL=" + model);
      return;
    } catch (e) {
      console.log(model + ": " + e.message.slice(0, 160));
      if (/ 401:/.test(e.message)) break;
    }
  }
  process.exit(1);
})();
')" || { printf '%s\n' "$OUT"; die "không mô hình nào dùng được với khóa này (xem các dòng trên), không đổi gì"; }
printf '%s\n' "$OUT"
MODEL="$(printf '%s\n' "$OUT" | tr -d '\r' | sed -n 's/^MODEL=//p' | tail -1)"
[[ "$MODEL" =~ ^[A-Za-z0-9._/:-]+$ ]] || die "không đọc được tên mô hình, không đổi gì"
else
OUT="$(compose exec -T -e "NEW_KEY=$KEY" backend node -e '
const { GoogleGenerativeAI } = require("@google/generative-ai");
const key = process.env.NEW_KEY;
(async () => {
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
  const j = await r.json();
  if (!r.ok) { console.log("Google " + r.status + ": " + ((j.error || {}).message || "").slice(0, 200)); process.exit(1); }
  const flash = (j.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
    .map(m => m.name.replace("models/", ""))
    .filter(id => /^gemini-([0-9.]+-)?flash(-lite)?(-latest)?$/.test(id))
    .sort().reverse();
  for (const model of [...new Set([process.env.GEMINI_MODEL, ...flash])].filter(Boolean).slice(0, 10)) {
    try {
      const m = new GoogleGenerativeAI(key).getGenerativeModel({ model, generationConfig: { maxOutputTokens: 1000, responseMimeType: "application/json" } });
      if (!(await m.generateContent("Trả về JSON {\"ok\": true}")).response.text()) throw new Error("trả lời rỗng");
      console.log("MODEL=" + model);
      return;
    } catch (e) {
      console.log(model + ": " + e.message.slice(0, 160));
    }
  }
  process.exit(1);
})();
')" || { printf '%s\n' "$OUT"; die "khóa Google chưa dùng được (xem các dòng trên), không đổi gì"; }
printf '%s\n' "$OUT"
MODEL="$(printf '%s\n' "$OUT" | tr -d '\r' | sed -n 's/^MODEL=//p' | tail -1)"
[[ "$MODEL" =~ ^[A-Za-z0-9._/:-]+$ ]] || die "không đọc được tên mô hình, không đổi gì"
fi

cp -p "$ENV_FILE" "$ENV_FILE.bak-ai"
if [ "$PROVIDER" = gateway ]; then
  sed -i -e '/^AI_API_KEY=/d' -e '/^AI_MODEL=/d' "$ENV_FILE"
  printf "\nAI_API_KEY='%s'\nAI_MODEL=%s\n" "$KEY" "$MODEL" >> "$ENV_FILE"
else
  # A set AI_BASE_URL would keep the gateway in front of Gemini.
  sed -i -e 's/^AI_BASE_URL=/#AI_BASE_URL=/' -e '/^GEMINI_API_KEY=/d' -e '/^GEMINI_MODEL=/d' "$ENV_FILE"
  printf "\nGEMINI_API_KEY='%s'\nGEMINI_MODEL=%s\n" "$KEY" "$MODEL" >> "$ENV_FILE"
fi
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
    echo "XONG: trang chạy bình thường, AI dùng mô hình $MODEL."
    exit 0
  fi
  sleep 2
done
die "$SITE/health chưa trả lời: chạy lại 'docker compose ... restart web' rồi thử lại"
