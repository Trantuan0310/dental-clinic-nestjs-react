/**
 * Đặt sẵn một lịch hẹn đã xác nhận cho buổi demo (thay cho bước bệnh nhân tự đặt online).
 *
 *   DEMO_APPT_AT="2026-12-01 09:30"      giờ hẹn (giờ Việt Nam), bắt buộc; "now" = 5–10 phút nữa,
 *                                        check-in và khám được ngay
 *   DEMO_DENTIST="tuanstyle0310@gmail.com"  email hoặc một phần họ tên bác sĩ, bắt buộc
 *   DEMO_SERVICE=KHAM_TQ                 mã dịch vụ (mặc định Khám tổng quát & tư vấn)
 *   DEMO_PATIENT=0909869678              mã hoặc SĐT bệnh nhân; bỏ trống thì chỉ được khi có
 *                                        đúng một bệnh nhân demo dị ứng Penicillin
 *
 *   từ backend: DEMO_APPT_AT=… DEMO_DENTIST=… npx ts-node --transpile-only prisma/seed-demo-appointment.ts
 *   trên VPS:   DEMO_APPT_AT=… DEMO_DENTIST=… bash scripts/demo-appointment-vps.sh
 *
 * Bác sĩ được gán (lâu dài) hai dịch vụ dùng trong demo: khám tổng quát và trám composite.
 * Lịch hẹn còn mở khác của bệnh nhân trong ngày đó bị hủy. Chạy lại an toàn: lịch hẹn
 * trùng bệnh nhân, bác sĩ, giờ thì giữ nguyên; lượt tập làm dở trong ngày (đã check-in
 * hoặc đang khám) bị bỏ.
 */
import { PrismaClient } from '@prisma/client';
import { DEMO_PATIENT_NOTE } from './seed-demo-charts';

const DEMO_TREATMENT = 'TRAM_COMPOSITE';
/** Marks the visits this script makes, so a re-run may replace them. */
const DEMO_COMPLAINT = 'Đau răng hàm dưới bên trái khi ăn nhai';
const OPEN = ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] as const;
const fmt = (d: Date) =>
  new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');

/**
 * A rehearsal stopped half-way leaves its visit checked in or in the chair:
 * the next run would show the patient twice in the list and in the queue, and
 * a click on the old row stalls the demo. Ends those visits, only the ones
 * this script made that day for this patient or this dentist.
 */
async function dropUnfinishedRuns(
  prisma: PrismaClient,
  run: { admin: string; dentistId: string; patientId: string; dayStart: Date; dayEnd: Date },
) {
  const stuck = await prisma.appointment.findMany({
    where: {
      OR: [{ patientId: run.patientId }, { dentistId: run.dentistId }],
      chiefComplaint: DEMO_COMPLAINT,
      deletedAt: null,
      startAt: { gte: run.dayStart, lt: run.dayEnd },
      status: { in: ['CHECKED_IN', 'IN_PROGRESS'] },
    },
    select: { id: true, startAt: true, patient: { select: { fullName: true } } },
  });
  const reason = 'Bỏ lượt tập demo làm dở';
  const now = new Date();
  for (const visit of stuck) {
    await prisma.$transaction([
      prisma.encounter.updateMany({
        where: { appointmentId: visit.id, status: 'IN_PROGRESS' },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancelledBy: run.admin,
          cancelledReason: reason,
        },
      }),
      prisma.queueEntry.updateMany({
        where: { appointmentId: visit.id, doneAt: null },
        data: { status: 'CANCELLED', closeReason: 'CANCELLED', doneAt: now, updatedBy: run.admin },
      }),
      prisma.appointment.update({
        where: { id: visit.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancelledBy: run.admin,
          cancelledReason: reason,
        },
      }),
    ]);
    console.log(`✓ Bỏ lượt tập làm dở: ${visit.patient.fullName}, ${fmt(visit.startAt)}`);
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    let at = process.env.DEMO_APPT_AT?.trim() ?? '';
    // "now": the next 5-minute mark at least 5 minutes ahead, inside the
    // check-in window (15 minutes before the start), so the visit can start at once.
    if (at.toLowerCase() === 'now')
      at = fmt(new Date(Math.ceil((Date.now() + 5 * 60_000) / 300_000) * 300_000));
    const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(at);
    if (!m) throw new Error(`DEMO_APPT_AT phải có dạng "YYYY-MM-DD HH:MM", nhận "${at}"`);
    const startAt = new Date(`${m[1]}T${m[2]}:00+07:00`);
    const wanted = process.env.DEMO_DENTIST?.trim();
    if (!wanted) throw new Error('Thiếu DEMO_DENTIST (email hoặc họ tên bác sĩ)');

    const admin =
      (await prisma.user.findFirst({
        where: { deletedAt: null, userRoles: { some: { role: { code: 'clinic_admin' } } } },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      })) ?? (await prisma.user.findFirst({ select: { id: true }, orderBy: { createdAt: 'asc' } }));
    if (!admin) throw new Error('Cơ sở dữ liệu chưa có tài khoản nào');

    // Dentist.
    const dentists = await prisma.user.findMany({
      where: {
        deletedAt: null,
        status: { not: 'DEACTIVATED' },
        userRoles: { some: { role: { code: 'dentist' } } },
      },
      select: { id: true, fullName: true, email: true, status: true },
    });
    const exact = dentists.filter(d => d.email.toLowerCase() === wanted.toLowerCase());
    const found = exact.length
      ? exact
      : dentists.filter(d => d.fullName.toLowerCase().includes(wanted.toLowerCase()));
    if (found.length !== 1) {
      throw new Error(
        `DEMO_DENTIST="${wanted}" khớp ${found.length} bác sĩ. Bác sĩ hiện có: ` +
          dentists.map(d => `${d.fullName} <${d.email}>`).join('; '),
      );
    }
    const dentist = found[0];

    // Service, and the two services the demo uses assigned to this dentist.
    const service = await prisma.service.findUnique({
      where: { code: process.env.DEMO_SERVICE?.trim() || 'KHAM_TQ' },
    });
    if (!service) throw new Error(`Không có dịch vụ mã ${process.env.DEMO_SERVICE}`);
    const assignCodes = [...new Set([service.code, DEMO_TREATMENT])];
    for (const s of await prisma.service.findMany({ where: { code: { in: assignCodes } } })) {
      const open = await prisma.dentistService.findFirst({
        where: { dentistId: dentist.id, serviceId: s.id, effectiveTo: null },
      });
      if (!open) {
        await prisma.dentistService.create({
          data: {
            dentistId: dentist.id,
            serviceId: s.id,
            effectiveFrom: new Date('2026-01-01'),
            createdBy: admin.id,
          },
        });
      }
    }

    // Patient.
    const key = process.env.DEMO_PATIENT?.trim();
    const patients = await prisma.patient.findMany({
      where: key
        ? { deletedAt: null, OR: [{ code: key }, { primaryPhone: key }] }
        : {
            deletedAt: null,
            notes: DEMO_PATIENT_NOTE,
            allergies: { array_contains: ['Penicillin'] },
          },
      select: { id: true, code: true, fullName: true, primaryPhone: true, dob: true },
      orderBy: { code: 'asc' },
    });
    // Without DEMO_PATIENT, never guess between several patients: say who they are.
    if (!key && patients.length > 1) {
      throw new Error(
        'Có nhiều bệnh nhân demo dị ứng Penicillin, hãy ghi DEMO_PATIENT=<SĐT hoặc mã>: ' +
          patients.map(p => `${p.fullName} ${p.code} ${p.primaryPhone}`).join('; '),
      );
    }
    const patient = patients[0];
    if (!patient) {
      throw new Error(
        key
          ? `Không có bệnh nhân mã/SĐT ${key}`
          : 'Chưa có bệnh nhân demo dị ứng Penicillin: chạy scripts/demo-defense-vps.sh trước, hoặc ghi DEMO_PATIENT',
      );
    }

    const endAt = new Date(startAt.getTime() + service.defaultDurationMin * 60_000);
    const dayStart = new Date(`${m[1]}T00:00:00+07:00`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);

    // Re-run: keep the same visit.
    let appt = await prisma.appointment.findFirst({
      where: {
        patientId: patient.id,
        dentistId: dentist.id,
        startAt,
        deletedAt: null,
        status: { in: [...OPEN] },
      },
      select: { id: true, status: true },
    });
    if (!appt) {
      await dropUnfinishedRuns(prisma, {
        admin: admin.id,
        dentistId: dentist.id,
        patientId: patient.id,
        dayStart,
        dayEnd,
      });
      await prisma.appointment.updateMany({
        where: {
          patientId: patient.id,
          deletedAt: null,
          startAt: { gte: dayStart, lt: dayEnd },
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelledBy: admin.id,
          cancelledReason: 'Dọn dữ liệu trước buổi demo',
        },
      });
      // A visit an earlier run made at this time (e.g. for another patient) gives way.
      await prisma.appointment.updateMany({
        where: {
          dentistId: dentist.id,
          deletedAt: null,
          chiefComplaint: DEMO_COMPLAINT,
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelledBy: admin.id,
          cancelledReason: 'Thay bằng lịch hẹn demo mới',
        },
      });
      const clash = await prisma.appointment.findFirst({
        where: {
          dentistId: dentist.id,
          deletedAt: null,
          status: { in: [...OPEN] },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: { startAt: true, patient: { select: { fullName: true } } },
      });
      if (clash) {
        throw new Error(
          `Bác sĩ đã có lịch hẹn ${fmt(clash.startAt)} với ${clash.patient.fullName}; chọn giờ khác`,
        );
      }
      appt = await prisma.appointment.create({
        data: {
          patientId: patient.id,
          dentistId: dentist.id,
          startAt,
          endAt,
          status: 'CONFIRMED',
          confirmedAt: new Date(),
          confirmedBy: admin.id,
          source: 'PHONE',
          appointmentType: 'CONSULTATION',
          visitKind: 'BOOKED',
          reason: service.name,
          chiefComplaint: DEMO_COMPLAINT,
          bufferBeforeMin: service.bufferBeforeMin,
          bufferAfterMin: service.bufferAfterMin,
          calculatedDurationMin: service.defaultDurationMin,
          services: {
            create: {
              serviceId: service.id,
              serviceCode: service.code,
              serviceName: service.name,
              price: service.basePrice,
              durationMin: service.defaultDurationMin,
              bufferBeforeMin: service.bufferBeforeMin,
              bufferAfterMin: service.bufferAfterMin,
            },
          },
        },
        select: { id: true, status: true },
      });
    }

    const dob = patient.dob.toISOString().slice(0, 10).split('-').reverse().join('/');
    console.log(`
=== Lịch hẹn demo ===
Giờ hẹn    : ${fmt(startAt)}–${fmt(endAt).slice(11)} (${appt.status === 'CONFIRMED' ? 'đã xác nhận' : appt.status})
Dịch vụ    : ${service.name}
Bác sĩ     : ${dentist.fullName} <${dentist.email}>${dentist.status === 'ACTIVE' ? '' : ` — tài khoản ${dentist.status}: cần đặt mật khẩu trước khi đăng nhập`}
Bệnh nhân  : ${patient.fullName} (${patient.code}), SĐT ${patient.primaryPhone}, sinh ${dob}
${startAt.getTime() < Date.now() - 30 * 60_000 ? 'CẢNH BÁO: giờ hẹn đã qua quá 30 phút — hệ thống sẽ tự đánh dấu "không đến". Chọn giờ sắp tới.\n' : ''}Check-in mở từ 15 phút trước giờ hẹn (sớm hơn thì dùng "Check-in sớm" kèm lý do).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
