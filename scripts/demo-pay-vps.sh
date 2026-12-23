#!/usr/bin/env bash
# Buổi bảo vệ: mô phỏng ngân hàng (SePay) báo tiền về cho hóa đơn mới nhất hôm
# nay của bệnh nhân demo. Không phải sửa gì trước khi chạy:
#   - mã hóa đơn và số tiền còn nợ lấy thẳng từ CSDL;
#   - khóa webhook đọc ngay trong container backend, không hiện lên màn hình;
#   - mã giao dịch cố định theo hóa đơn (DEMO-<mã hóa đơn>), nên chạy lại lần
#     hai máy chủ trả "duplicate" và không ghi thêm phiếu thu.
# Chỉ gửi cho hóa đơn tạo trong hôm nay, đã phát hành, còn nợ; không đụng hóa
# đơn cũ.
#
#   cd /opt/dental-clinic/production
#   bash scripts/demo-pay-vps.sh                              # bệnh nhân 0909869678
#   DEMO_PATIENT=<SĐT hoặc mã bệnh nhân> bash scripts/demo-pay-vps.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
ENV_FILE="${ENV_FILE:-.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
[ -f "$ENV_FILE" ] || die "$ENV_FILE not found in $(pwd)"

# The backend container has the webhook key, the receiving account and the
# Prisma client; the program comes in on stdin.
compose exec -T -e DEMO_PATIENT="${DEMO_PATIENT:-0909869678}" backend node - <<'JS'
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const PROVIDER = 'sepay';
const vnd = n => `${Math.round(Number(n)).toLocaleString('vi-VN')} đ`;
const fail = message => {
  console.error(`LỖI: ${message}`);
  process.exitCode = 1;
};

async function main() {
  const key = (process.env.BANK_WEBHOOK_API_KEY || '').trim();
  if (!key) return fail('BANK_WEBHOOK_API_KEY trống: máy chủ chưa bật webhook ngân hàng.');
  const who = (process.env.DEMO_PATIENT || '').trim();
  const patient = await prisma.patient.findFirst({
    where: { deletedAt: null, OR: [{ code: who }, { primaryPhone: who }] },
    select: { id: true, fullName: true },
  });
  if (!patient) return fail(`không tìm thấy bệnh nhân ${who}.`);

  // "Today" is the clinic's day (UTC+7), as on every screen.
  const clinicNow = new Date(Date.now() + 7 * 3600 * 1000);
  const dayStart = new Date(
    Date.UTC(clinicNow.getUTCFullYear(), clinicNow.getUTCMonth(), clinicNow.getUTCDate()) - 7 * 3600 * 1000,
  );
  const invoice = await prisma.invoice.findFirst({
    where: { patientId: patient.id, deletedAt: null, status: { not: 'VOIDED' }, createdAt: { gte: dayStart } },
    orderBy: { createdAt: 'desc' },
    select: { code: true, status: true, outstandingAmount: true },
  });
  if (!invoice) return fail(`${patient.fullName} chưa có hóa đơn nào hôm nay: đóng phiên khám rồi phát hành hóa đơn.`);
  if (invoice.status === 'DRAFT') return fail(`hóa đơn ${invoice.code} còn là bản nháp: bấm "Phát hành hóa đơn" trước.`);

  const externalId = `DEMO-${invoice.code}`;
  const earlier = await prisma.bankTransaction.findUnique({
    where: { provider_externalId: { provider: PROVIDER, externalId } },
    select: { amount: true },
  });
  let amount;
  if (earlier) {
    // The same notification again, as a bank's retry would send it.
    amount = Math.round(Number(earlier.amount));
    console.log(`Hóa đơn ${invoice.code} · ${patient.fullName} · gửi lại đúng thông báo trước`);
  } else if (invoice.status === 'PAID') {
    return fail(`hóa đơn ${invoice.code} đã thanh toán bằng cách khác, không gửi.`);
  } else {
    amount = Math.round(Number(invoice.outstandingAmount));
    if (!(amount > 0)) return fail(`hóa đơn ${invoice.code} không còn nợ.`);
    console.log(`Hóa đơn ${invoice.code} · ${patient.fullName} · còn nợ ${vnd(amount)}`);
  }

  const body = {
    id: externalId,
    transactionDate: clinicNow.toISOString().slice(0, 19).replace('T', ' '),
    accountNumber: (process.env.VIETQR_ACCOUNT_NO || '').replace(/\s+/g, '') || 'DEMO',
    transferType: 'in',
    transferAmount: amount,
    content: `${invoice.code.replace(/-/g, '')} thanh toan`,
    referenceCode: 'DEMO',
  };
  console.log(`Ngân hàng báo tiền về: +${vnd(amount)}, nội dung "${body.content}", mã giao dịch ${externalId}`);
  const res = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/v1/webhooks/bank/sepay`, {
    method: 'POST',
    headers: { Authorization: `Apikey ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let outcome = '';
  try {
    outcome = JSON.parse(text).outcome || '';
  } catch {
    // Not JSON: shown as is below.
  }
  let meaning = {
    recorded: 'đã ghi tiền, trang hóa đơn tự chuyển "Đã thanh toán" trong vài giây',
    duplicate: 'mã giao dịch này đã ghi rồi, bỏ qua, không ghi thêm',
    ignored: 'không phải tài khoản nhận của phòng khám, bỏ qua',
  }[outcome];
  if (outcome === 'needs_review') {
    const row = await prisma.bankTransaction.findUnique({
      where: { provider_externalId: { provider: PROVIDER, externalId } },
      select: { reason: true },
    });
    meaning = `chưa tự ghi, chờ lễ tân xử lý (lý do ${row?.reason ?? '?'})`;
  }
  console.log(`Máy chủ (HTTP ${res.status}): ${text}${meaning ? ` → ${meaning}` : ''}`);
  if (!res.ok || outcome === 'needs_review') process.exitCode = 1;
}

main()
  .catch(err => fail(err.message))
  .finally(() => prisma.$disconnect());
JS
