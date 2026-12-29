/**
 * Dọn và kiểm tra dữ liệu ngay trước phần demo (docs/10_Thesis/KICH_BAN_10_PHUT.md).
 *
 * Không có DEMO_CHECK: xóa dấu vết các lượt tập thử của bệnh nhân demo (mọi lượt
 * hôm nay và các lịch hẹn demo trong 7 ngày gần đây): hủy phiên khám, ẩn hóa đơn,
 * phiếu thu mô phỏng, đơn thuốc; trả trống hàng chờ và giờ hiện tại của bác sĩ demo.
 * Chỉ đụng tới bệnh nhân mẫu.
 *
 * DEMO_CHECK=1: không ghi gì, in kết quả kiểm tra từng bước demo.
 *
 *   trên VPS: bash scripts/demo-ready-vps.sh
 */
import { PrismaClient } from '@prisma/client';
import { isPenicillin } from './demo-teeth';
import { DEMO_PATIENT_NOTE } from './seed-demo-charts';

const DEMO_COMPLAINT = 'Đau răng hàm dưới bên trái khi ăn nhai';
const REASON = 'Dọn lượt tập demo';
const DEMO_REASONS = [
  REASON,
  'Dọn dữ liệu trước buổi demo',
  'Thay bằng lịch hẹn demo mới',
  'Bỏ lượt tập demo làm dở',
];
const OPEN = ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'] as const;
const DAY = 86_400_000;
const VN = 7 * 3600_000;

const fmt = (d: Date) => new Date(d.getTime() + VN).toISOString().slice(0, 16).replace('T', ' ');
const hhmm = (d: Date) => fmt(d).slice(11);

/** Work that leaves no natural tooth to fill: a composite filling on it would be wrong. */
const NOT_FILLABLE = /implant|nhổ|mão|sứ|abutment|phục hình|cầu răng/i;
const BAD_STATUS = ['implant', 'missing', 'crowned', 'extraction_needed'];

/**
 * The demo adds a composite filling to tooth 37, so its history must be that of
 * a natural tooth: implant-like work moves to tooth 47, and when nothing is
 * left on 37 an earlier filling of this patient is recorded there instead.
 */
async function fitTooth37(prisma: PrismaClient, patientId: string) {
  const teethOf = (v: unknown) => (Array.isArray(v) ? v.map(Number) : []);
  const treatments = await prisma.treatment.findMany({
    where: { deletedAt: null, encounter: { patientId, status: 'COMPLETED' } },
    select: { id: true, procedure: true, toothNumbers: true },
    orderBy: { createdAt: 'desc' },
  });
  let moved = 0;
  for (const t of treatments) {
    const teeth = teethOf(t.toothNumbers);
    if (!teeth.includes(37) || !NOT_FILLABLE.test(t.procedure)) continue;
    await prisma.treatment.update({
      where: { id: t.id },
      data: { toothNumbers: teeth.map(n => (n === 37 ? 47 : n)) },
    });
    moved++;
  }
  const onTooth = treatments.some(
    t => teethOf(t.toothNumbers).includes(37) && !NOT_FILLABLE.test(t.procedure),
  );
  if (!onTooth) {
    const filling = treatments.find(
      t => /trám/i.test(t.procedure) && teethOf(t.toothNumbers).length > 0,
    );
    if (filling) {
      await prisma.treatment.update({ where: { id: filling.id }, data: { toothNumbers: [37] } });
      console.log(`Ghi lần trám cũ "${filling.procedure}" vào răng 37.`);
    }
  }
  const charts = await prisma.dentalChartSnapshot.findMany({
    where: { encounter: { patientId } },
    select: { id: true, teeth: true },
  });
  for (const chart of charts) {
    const teeth = { ...(chart.teeth as Record<string, { status?: string }>) };
    if (!BAD_STATUS.includes(teeth['37']?.status ?? '')) continue;
    teeth['47'] = teeth['37'];
    delete teeth['37'];
    await prisma.dentalChartSnapshot.update({ where: { id: chart.id }, data: { teeth } });
    moved++;
  }
  if (moved) console.log(`Chuyển ${moved} mục implant/phục hình từ răng 37 sang răng 47.`);
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const check = !!process.env.DEMO_CHECK;
    const phone = process.env.DEMO_PATIENT?.trim() || '0909869678';
    const email = process.env.DEMO_DENTIST?.trim() || 'tuanstyle0310@gmail.com';
    const now = new Date();
    const dayStart = new Date(
      Math.floor((now.getTime() + VN) / DAY) * DAY - VN, // 00:00 giờ Việt Nam
    );
    const dayEnd = new Date(dayStart.getTime() + DAY);
    const at = process.env.DEMO_APPT_AT?.trim().replace(' ', 'T');
    const target = at && at !== 'now' ? new Date(`${at}:00+07:00`) : now;

    const patients = await prisma.patient.findMany({
      where: { deletedAt: null, OR: [{ code: phone }, { primaryPhone: phone }] },
      select: { id: true, fullName: true, notes: true, allergies: true },
    });
    if (patients.length !== 1) {
      throw new Error(`"${phone}" khớp ${patients.length} bệnh nhân, cần đúng 1`);
    }
    const patient = patients[0];
    if (patient.notes !== DEMO_PATIENT_NOTE) {
      throw new Error(`${patient.fullName} không phải bệnh nhân mẫu, không đụng tới`);
    }
    const dentist = await prisma.user.findFirst({
      where: { deletedAt: null, email: { equals: email, mode: 'insensitive' } },
      select: { id: true, fullName: true, email: true, status: true },
    });
    if (!dentist) throw new Error(`Không có tài khoản ${email}`);
    const admin = await prisma.user.findFirstOrThrow({
      where: { deletedAt: null, userRoles: { some: { role: { code: 'clinic_admin' } } } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });

    if (!check) {
      const cancel = {
        status: 'CANCELLED' as const,
        cancelledAt: now,
        cancelledBy: admin.id,
        cancelledReason: REASON,
      };

      // 1. Lượt tập của bệnh nhân demo.
      const runs = await prisma.appointment.findMany({
        where: {
          patientId: patient.id,
          deletedAt: null,
          OR: [
            { startAt: { gte: dayStart, lt: dayEnd } },
            {
              chiefComplaint: DEMO_COMPLAINT,
              startAt: { gte: new Date(dayStart.getTime() - 7 * DAY), lt: dayEnd },
            },
          ],
        },
        select: { id: true, encounter: { select: { id: true } } },
      });
      const apptIds = runs.map(r => r.id);
      const encIds = runs.flatMap(r => (r.encounter ? [r.encounter.id] : []));
      const invoices = await prisma.invoice.findMany({
        where: {
          patientId: patient.id,
          deletedAt: null,
          OR: [{ encounterId: { in: encIds } }, { createdAt: { gte: dayStart } }],
        },
        select: { id: true, encounterId: true },
      });
      const invoiceIds = invoices.map(i => i.id);
      // A visit made without an appointment today is found through its invoice
      // or its start time.
      const extra = await prisma.encounter.findMany({
        where: { patientId: patient.id, startedAt: { gte: dayStart } },
        select: { id: true },
      });
      const allEnc = [
        ...new Set([...encIds, ...extra.map(e => e.id), ...invoices.map(i => i.encounterId)]),
      ];

      await prisma.$transaction([
        prisma.bankTransaction.deleteMany({
          where: { invoiceId: { in: invoiceIds }, externalId: { startsWith: 'DEMO-' } },
        }),
        prisma.payment.updateMany({
          where: { invoiceId: { in: invoiceIds }, status: 'COMPLETED' },
          data: { status: 'VOIDED', voidedAt: now, voidedBy: admin.id, voidReason: REASON },
        }),
        prisma.invoice.updateMany({
          where: { id: { in: invoiceIds } },
          data: {
            status: 'VOIDED',
            paidAmount: 0,
            outstandingAmount: 0,
            voidedAt: now,
            voidedBy: admin.id,
            voidReason: REASON,
            deletedAt: now,
          },
        }),
        prisma.prescription.updateMany({
          where: { encounterId: { in: allEnc }, deletedAt: null },
          data: { deletedAt: now },
        }),
        prisma.treatment.updateMany({
          where: { encounterId: { in: allEnc }, deletedAt: null },
          data: { deletedAt: now },
        }),
        prisma.recall.deleteMany({ where: { sourceEncounterId: { in: allEnc } } }),
        prisma.dentistReview.deleteMany({ where: { encounterId: { in: allEnc } } }),
        prisma.encounter.updateMany({ where: { id: { in: allEnc } }, data: cancel }),
        prisma.queueEntry.updateMany({
          where: { appointmentId: { in: apptIds } },
          data: { status: 'CANCELLED', closeReason: 'CANCELLED', doneAt: now, updatedBy: admin.id },
        }),
        prisma.appointment.updateMany({
          where: { id: { in: apptIds } },
          data: { ...cancel, deletedAt: now },
        }),
      ]);
      console.log(`Đã dọn ${runs.length} lượt hẹn, ${invoices.length} hóa đơn của lượt tập.`);
      await fitTooth37(prisma, patient.id);

      // 2. Bác sĩ demo: không còn phiên dở, hàng chờ và 1 giờ tới để trống.
      const busy = await prisma.appointment.findMany({
        where: {
          dentistId: dentist.id,
          deletedAt: null,
          patient: { notes: DEMO_PATIENT_NOTE },
          status: { in: [...OPEN] },
          OR: [
            { status: { in: ['CHECKED_IN', 'IN_PROGRESS'] } },
            ...[now, target].map(t => ({
              startAt: { lt: new Date(t.getTime() + 3600_000) },
              endAt: { gt: new Date(t.getTime() - 3600_000) },
            })),
          ],
        },
        select: { id: true },
      });
      const busyIds = busy.map(b => b.id);
      await prisma.$transaction([
        prisma.encounter.updateMany({
          where: {
            dentistId: dentist.id,
            status: 'IN_PROGRESS',
            patient: { notes: DEMO_PATIENT_NOTE },
          },
          data: cancel,
        }),
        prisma.queueEntry.updateMany({
          where: { appointmentId: { in: busyIds }, doneAt: null },
          data: { status: 'CANCELLED', closeReason: 'CANCELLED', doneAt: now, updatedBy: admin.id },
        }),
        prisma.appointment.updateMany({ where: { id: { in: busyIds } }, data: cancel }),
      ]);
      console.log(`Đã trả trống ${busy.length} lịch hẹn mẫu đang vướng của bác sĩ.`);

      // 3. Rác chung của dữ liệu mẫu: lượt khám treo từ ngày trước, lịch hẹn
      // demo đã hủy còn hiện trong danh sách, thông báo tồn của tài khoản demo.
      const stale = await prisma.appointment.findMany({
        where: {
          deletedAt: null,
          patient: { notes: DEMO_PATIENT_NOTE },
          OR: [
            { status: { in: ['CHECKED_IN', 'IN_PROGRESS'] }, startAt: { lt: dayStart } },
            // Today's sample bookings before the demo would show as no-shows.
            {
              status: { in: ['SCHEDULED', 'CONFIRMED', 'NO_SHOW'] },
              startAt: { gte: dayStart, lt: new Date(target.getTime() - 30 * 60_000) },
            },
            {
              status: 'CANCELLED',
              OR: [{ cancelledReason: { in: DEMO_REASONS } }, { chiefComplaint: DEMO_COMPLAINT }],
            },
          ],
        },
        select: { id: true },
      });
      const staleIds = stale.map(a => a.id);
      await prisma.$transaction([
        prisma.encounter.updateMany({
          where: { appointmentId: { in: staleIds }, status: 'IN_PROGRESS' },
          data: cancel,
        }),
        prisma.queueEntry.updateMany({
          where: { appointmentId: { in: staleIds }, doneAt: null },
          data: { status: 'CANCELLED', closeReason: 'CANCELLED', doneAt: now, updatedBy: admin.id },
        }),
        prisma.appointment.updateMany({
          where: { id: { in: staleIds }, status: { not: 'CANCELLED' } },
          data: cancel,
        }),
        prisma.appointment.updateMany({
          where: { id: { in: staleIds } },
          data: { deletedAt: now },
        }),
      ]);
      const read = await prisma.notification.updateMany({
        where: {
          readAt: null,
          user: {
            OR: [
              { id: dentist.id },
              { userRoles: { some: { role: { code: { in: ['clinic_admin', 'receptionist'] } } } } },
            ],
          },
        },
        data: { readAt: now },
      });
      console.log(`Đã ẩn ${stale.length} lịch hẹn rác, đánh dấu đã đọc ${read.count} thông báo.`);
      return;
    }

    // Kiểm tra.
    let failed = 0;
    const line = (ok: boolean, text: string) => {
      if (!ok) failed++;
      console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${text}`);
    };
    console.log(`\n=== Kiểm tra demo (${fmt(now)}) ===`);

    line(
      dentist.status === 'ACTIVE',
      `Tài khoản bác sĩ ${dentist.fullName} <${dentist.email}> (${dentist.status})`,
    );

    const today = await prisma.appointment.findMany({
      where: { patientId: patient.id, deletedAt: null, startAt: { gte: dayStart, lt: dayEnd } },
      select: { startAt: true, status: true, dentistId: true, chiefComplaint: true },
      orderBy: { startAt: 'asc' },
    });
    const next = today.length === 1 ? today[0] : undefined;
    const from = next && new Date(next.startAt.getTime() - 15 * 60_000);
    const to = next && new Date(next.startAt.getTime() + 30 * 60_000);
    line(
      !!next && next.status === 'CONFIRMED' && next.dentistId === dentist.id && now <= to!,
      next
        ? `Lịch hẹn ${patient.fullName} ${hhmm(next.startAt)}, CHECK-IN TỪ ${hhmm(from!)} ĐẾN ${hhmm(to!)}`
        : `${patient.fullName} có ${today.length} lịch hẹn hôm nay, cần đúng 1`,
    );

    const allergies = Array.isArray(patient.allergies) ? patient.allergies.map(String) : [];
    line(allergies.includes('Penicillin'), `Dị ứng: ${allergies.join(', ') || '(không có)'}`);

    const tooth = await prisma.encounter.findMany({
      where: {
        patientId: patient.id,
        status: 'COMPLETED',
        treatments: { some: { deletedAt: null, toothNumbers: { array_contains: [37] } } },
      },
      select: {
        treatments: { where: { deletedAt: null }, select: { procedure: true, toothNumbers: true } },
      },
    });
    const done = tooth.flatMap(e =>
      e.treatments
        .filter(t => Array.isArray(t.toothNumbers) && t.toothNumbers.map(Number).includes(37))
        .map(t => t.procedure),
    );
    line(
      done.length > 0 && !done.some(p => NOT_FILLABLE.test(p)),
      `Răng 37 đã làm: ${done.join('; ') || '(chưa có lịch sử)'}`,
    );

    const composite = await prisma.service.findFirst({
      where: {
        code: 'TRAM_COMPOSITE',
        isActive: true,
        dentistServices: { some: { dentistId: dentist.id, effectiveTo: null } },
      },
      select: { name: true, basePrice: true },
    });
    line(
      !!composite && Number(composite.basePrice) > 0,
      composite
        ? `Dịch vụ "${composite.name}" giá ${Number(composite.basePrice).toLocaleString('vi-VN')} đ`
        : 'Bác sĩ chưa được gán dịch vụ trám composite',
    );

    const open = await prisma.encounter.count({
      where: { dentistId: dentist.id, status: 'IN_PROGRESS' },
    });
    const waiting = await prisma.queueEntry.count({
      where: {
        dentistId: dentist.id,
        doneAt: null,
        queueDate: { gte: new Date(fmt(now).slice(0, 10)) },
      },
    });
    line(open === 0 && waiting === 0, `Bác sĩ: ${open} phiên đang mở, ${waiting} người đang chờ`);

    const drugs = await prisma.prescriptionLine.findMany({
      where: {
        deletedAt: null,
        prescription: {
          deletedAt: null,
          encounter: { patientId: patient.id, status: 'COMPLETED' },
        },
      },
      select: { drugName: true },
    });
    const bad = drugs.filter(d => isPenicillin(d.drugName)).length;
    line(bad === 0, `Đơn thuốc cũ: ${bad} dòng thuốc nhóm Penicillin`);

    const paid = await prisma.payrollPeriod.count({
      where: {
        status: { in: ['APPROVED', 'PAID', 'LOCKED'] },
        lineItems: { some: { dentistId: dentist.id } },
      },
    });
    line(paid >= 2, `Lương của tôi: ${paid} kỳ đã duyệt/đã trả`);

    console.log(failed ? `\nCÒN ${failed} MỤC LỖI.` : '\nTẤT CẢ ĐẠT.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
