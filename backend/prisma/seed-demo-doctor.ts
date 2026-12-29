/**
 * Dữ liệu cho bác sĩ demo (mặc định tuanstyle0310@gmail.com), chạy lại an toàn:
 *
 * 1. Ca làm Thứ Hai–Thứ Bảy và chế độ lương phủ từ 01/10/2026.
 * 2. Mỗi ngày làm việc đã qua có đủ DEMO_PER_DAY ca hoàn thành (mặc định 8):
 *    chuyển bớt ca mẫu của bác sĩ khác sang, đúng giờ bác sĩ demo còn trống,
 *    kèm phiên khám, điều trị và hóa đơn. Ngày hôm nay và về sau không đổi.
 * 3. Tính lương tháng 10, 11, 12/2026 bằng đúng phần tính lương của ứng dụng;
 *    tháng đã hết được khóa, duyệt và đánh dấu đã trả.
 *
 *   từ backend (đã `npm run build`):  npx ts-node --transpile-only prisma/seed-demo-doctor.ts
 *   trên VPS:                          bash scripts/demo-doctor-vps.sh
 *
 *   DEMO_CHECK=1     chỉ in, không đổi gì
 *   DEMO_DENTIST     email bác sĩ demo
 *   DEMO_PER_DAY     số ca hoàn thành mỗi ngày (mặc định 8)
 */
import { PrismaClient, ShiftType } from '@prisma/client';
import { join } from 'node:path';

const prisma = new PrismaClient();
const CHECK = process.env.DEMO_CHECK === '1';
const NOTE = 'Dữ liệu mẫu (demo)';
const KEEP_PHONE = process.env.DEMO_PATIENT?.trim() || '0909869678';
const EMAIL = (process.env.DEMO_DENTIST?.trim() || 'tuanstyle0310@gmail.com').toLowerCase();
const PER_DAY = Number(process.env.DEMO_PER_DAY || 8);
const VN_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
const START = '2026-10-01';
const MONTHS: Array<[string, string]> = [
  ['2026-10-01', '2026-10-31'],
  ['2026-11-01', '2026-11-30'],
  ['2026-12-01', '2026-12-31'],
];
const SHIFTS: Array<{ start: number; end: number; type: ShiftType }> = [
  { start: 8 * 60, end: 12 * 60, type: 'MORNING' },
  { start: 13 * 60 + 30, end: 19 * 60, type: 'AFTERNOON' },
];

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const key = (d: Date) => d.toISOString().slice(0, 10);
const vnKey = (d: Date) => key(new Date(d.getTime() + VN_MS));
const vnMin = (d: Date) => {
  const local = new Date(d.getTime() + VN_MS);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
};
const timeMin = (t: Date) => t.getUTCHours() * 60 + t.getUTCMinutes();
const pgTime = (min: number) => new Date(Date.UTC(1970, 0, 1, Math.floor(min / 60), min % 60));
const money = (n: unknown) => `${Number(n).toLocaleString('vi-VN')} đ`;

async function ensureSchedules(dentistId: string) {
  const rows = await prisma.workingSchedule.findMany({
    where: { dentistId, deletedAt: null },
  });
  let added = 0;
  for (let weekday = 1; weekday <= 6; weekday++) {
    for (const shift of SHIFTS) {
      const same = rows.filter(
        r =>
          r.dayOfWeek === weekday &&
          timeMin(r.startTime) < shift.end &&
          timeMin(r.endTime) > shift.start,
      );
      const first = same.map(r => r.validFrom.getTime()).sort((a, b) => a - b)[0];
      if (first !== undefined && first <= day(START).getTime()) continue;
      added++;
      if (CHECK) continue;
      await prisma.workingSchedule.create({
        data: {
          dentistId,
          dayOfWeek: weekday,
          startTime: pgTime(shift.start),
          endTime: pgTime(shift.end),
          shiftType: shift.type,
          validFrom: day(START),
          validTo: first === undefined ? null : new Date(first - DAY_MS),
          createdBy: dentistId,
        },
      });
    }
  }
  console.log(added ? `✓ Thêm ${added} ca làm từ 01/10/2026` : '✓ Ca làm đã phủ từ 01/10/2026');
}

async function ensureCompensation(dentistId: string, adminId: string) {
  const rows = await prisma.dentistCompensation.findMany({
    where: { dentistId, deletedAt: null },
    orderBy: { effectiveFrom: 'asc' },
  });
  let terms = rows[0];
  if (!terms) {
    console.log('✓ Chế độ lương mới: cứng 18.000.000 đ, hoa hồng 20%, tăng ca 150.000 đ/giờ');
    if (CHECK) return;
    terms = await prisma.dentistCompensation.create({
      data: {
        dentistId,
        effectiveFrom: day(START),
        baseSalaryVnd: 18_000_000,
        commissionPct: 0.2,
        overtimeHourlyVnd: 150_000,
        approvedByUserId: adminId,
        approvedAt: new Date(),
        notes: NOTE,
      },
    });
  } else if (terms.effectiveFrom > day(START)) {
    console.log(`✓ Chế độ lương áp dụng từ 01/10/2026 (trước là ${key(terms.effectiveFrom)})`);
    if (!CHECK)
      await prisma.dentistCompensation.update({
        where: { id: terms.id },
        data: { effectiveFrom: day(START) },
      });
  }
  console.log(
    `✓ Lương cứng ${money(terms.baseSalaryVnd)}, hoa hồng ${Number(terms.commissionPct) * 100}%`,
  );
}

async function moveVisits(dentistId: string) {
  const from = new Date(`${START}T00:00:00+07:00`);
  const todayStart = new Date(`${vnKey(new Date())}T00:00:00+07:00`);
  const [mine, others] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        dentistId,
        deletedAt: null,
        startAt: { gte: from, lt: todayStart },
        status: { not: 'CANCELLED' },
      },
      select: { startAt: true, endAt: true, status: true },
    }),
    prisma.appointment.findMany({
      where: {
        dentistId: { not: dentistId },
        deletedAt: null,
        status: 'COMPLETED',
        startAt: { gte: from, lt: todayStart },
        patient: { notes: NOTE, NOT: { primaryPhone: KEEP_PHONE } },
        encounter: { isNot: null },
      },
      select: { id: true, startAt: true, endAt: true, encounter: { select: { id: true } } },
      orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const busy = new Map<string, Array<[number, number]>>();
  const done = new Map<string, number>();
  for (const a of mine) {
    const k = vnKey(a.startAt);
    busy.set(k, [...(busy.get(k) ?? []), [a.startAt.getTime(), a.endAt.getTime()]]);
    if (a.status === 'COMPLETED') done.set(k, (done.get(k) ?? 0) + 1);
  }
  const moved: Array<{ id: string; encounterId: string }> = [];
  for (const a of others) {
    const k = vnKey(a.startAt);
    if ((done.get(k) ?? 0) >= PER_DAY) continue;
    const s = vnMin(a.startAt);
    const e = vnMin(a.endAt);
    if (!SHIFTS.some(x => s >= x.start && e <= x.end)) continue;
    const span: [number, number] = [a.startAt.getTime(), a.endAt.getTime()];
    const taken = busy.get(k) ?? [];
    if (taken.some(([x, y]) => span[0] < y && x < span[1])) continue;
    busy.set(k, [...taken, span]);
    done.set(k, (done.get(k) ?? 0) + 1);
    moved.push({ id: a.id, encounterId: a.encounter!.id });
  }
  console.log(`✓ Chuyển ${moved.length} ca hoàn thành sang bác sĩ demo`);
  if (CHECK || !moved.length) return;
  for (let i = 0; i < moved.length; i += 500) {
    const part = moved.slice(i, i + 500);
    const ids = part.map(m => m.id);
    const encounterIds = part.map(m => m.encounterId);
    await prisma.$transaction([
      prisma.appointment.updateMany({ where: { id: { in: ids } }, data: { dentistId } }),
      prisma.encounter.updateMany({ where: { id: { in: encounterIds } }, data: { dentistId } }),
      prisma.queueEntry.updateMany({ where: { appointmentId: { in: ids } }, data: { dentistId } }),
      prisma.dentistReview.updateMany({
        where: { encounterId: { in: encounterIds } },
        data: { dentistId },
      }),
    ]);
  }
}

async function payroll(dentistId: string, adminId: string) {
  // The application's own calculation, from the build inside the image.
  const dist = (p: string) => join(__dirname, '..', 'dist', p);
  const { PayrollService } = await import(dist('payroll/payroll.service.js'));
  const { AuditService } = await import(dist('audit/audit.service.js'));
  const service = new PayrollService(prisma, new AuditService(prisma));
  const today = vnKey(new Date());

  for (const [start, end] of MONTHS) {
    const label = `${start.slice(5, 7)}/${start.slice(0, 4)}`;
    try {
      let period = await prisma.payrollPeriod.findFirst({
        where: { periodStart: day(start), periodEnd: day(end), openedFromPeriodId: null },
      });
      if (!period) {
        await service.createPeriod(
          { periodStart: start, periodEnd: end, payrollCycle: 'MONTHLY' },
          adminId,
        );
        period = await prisma.payrollPeriod.findFirstOrThrow({
          where: { periodStart: day(start), periodEnd: day(end), openedFromPeriodId: null },
        });
      }
      if (period.status === 'DRAFT' || period.status === 'REVIEWING') {
        await service.computePeriod(period.id, adminId);
        if (end < today) {
          if (period.status === 'DRAFT') await service.lockPeriod(period.id, adminId);
          await service.approvePeriod(period.id, adminId);
          await service.markPaid(
            period.id,
            { paymentDate: today, paymentReference: `DEMO-${start.slice(0, 7)}` },
            adminId,
          );
        }
      }
      const [line, now] = await Promise.all([
        prisma.payrollLineItem.findUnique({
          where: { payrollPeriodId_dentistId: { payrollPeriodId: period.id, dentistId } },
        }),
        prisma.payrollPeriod.findUniqueOrThrow({ where: { id: period.id } }),
      ]);
      console.log(
        line
          ? `✓ Lương ${label} (${now.status}): ${line.encountersCount} phiên, doanh thu ${money(line.totalRevenueVnd)}, ` +
              `hoa hồng ${money(line.commissionVnd)}, thực lĩnh ${money(line.netPayVnd)}`
          : `! Lương ${label}: chưa có dòng cho bác sĩ demo`,
      );
    } catch (e) {
      console.log(`! Lương ${label}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

async function main() {
  if (CHECK) console.log('(chỉ kiểm tra, không đổi gì)');
  const sample = await prisma.patient.count({ where: { notes: NOTE } });
  if (!sample) throw new Error('Không có bệnh nhân mẫu: đây không phải CSDL demo, dừng lại.');
  const dentist = await prisma.user.findFirst({
    where: { email: { equals: EMAIL, mode: 'insensitive' }, deletedAt: null },
    select: { id: true, fullName: true },
  });
  if (!dentist) throw new Error(`Không có tài khoản ${EMAIL}`);
  const admin = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      status: 'ACTIVE',
      id: { not: dentist.id },
      userRoles: { some: { role: { code: 'clinic_admin' } } },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!admin) throw new Error('Không có tài khoản quản trị đang hoạt động');
  console.log(`✓ Bác sĩ demo: ${dentist.fullName} (${EMAIL})`);
  await ensureSchedules(dentist.id);
  await ensureCompensation(dentist.id, admin.id);
  await moveVisits(dentist.id);
  if (!CHECK) await payroll(dentist.id, admin.id);
}

main()
  .catch(e => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
