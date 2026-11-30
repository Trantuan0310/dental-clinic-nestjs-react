/**
 * Chuẩn bị dữ liệu cho buổi demo bảo vệ (docs/10_Thesis/HUONG_DAN_THUYET_TRINH_DEMO.md).
 *
 * 1. Chọn bệnh nhân demo: nam, 25–60 tuổi, là dữ liệu mẫu, số điện thoại không trùng
 *    người khác, có ít nhất 3 lần khám đã đóng và đã điều trị răng 37 (không có thì răng
 *    hàm 36/46/47). Ưu tiên răng 37, rồi người tên Sơn; người đã có dị ứng Penicillin (lần chạy trước) thắng khi ngang điểm.
 * 2. Thêm dị ứng "Penicillin"; đơn thuốc cũ nhóm Penicillin của người này đổi sang Clindamycin.
 * 3. Bác sĩ demo = DEMO_DENTIST (một phần họ tên hoặc email) nếu có, không thì bác sĩ đã
 *    điều trị răng đó gần nhất. Mọi bác sĩ đang làm được gán mọi dịch vụ đang hoạt động
 *    (dòng gán thêm bắt đầu từ 01/01/2000 để DEMO_CLEANUP gỡ đúng những dòng đó).
 * 4. Mở ca 00:00–23:59 cho mọi bác sĩ đang làm, DEMO_DAYS ngày (mặc định 7) từ ngày demo:
 *    ngoại lệ "Thay đổi giờ làm trong ngày". Cùng giờ mở cửa 24/24 (scripts/clinic-hours-vps.sh 24h),
 *    bệnh nhân đặt online được mọi giờ (vẫn trước ít nhất BOOKING_MIN_LEAD_MIN, mặc định 2 giờ).
 * 5. Hủy lịch hẹn còn mở và yêu cầu đặt lịch đang chờ của bệnh nhân này trong ngày demo,
 *    để chạy lại kịch bản từ đầu.
 * 6. In ra thông tin cần nhập khi demo và email các tài khoản (không in, không đổi mật khẩu).
 *
 *   từ backend:  DEMO_DATE=2026-12-05 npx ts-node --transpile-only prisma/seed-demo-defense.ts
 *   trên VPS:    DEMO_DATE=2026-12-05 bash scripts/demo-defense-vps.sh
 * DEMO_DATE mặc định là hôm nay (giờ Việt Nam). Chạy lại an toàn.
 * Sau buổi bảo vệ: DEMO_CLEANUP=1 … để xóa ca mở thêm và gỡ dịch vụ gán thêm.
 */
import { PrismaClient } from '@prisma/client';
import { isPenicillin } from './demo-teeth';
import { DEMO_PATIENT_NOTE } from './seed-demo-charts';

const REASON = 'Ca demo bảo vệ đồ án';
const ALLERGY = 'Penicillin';
const TEETH = [37, 36, 47, 46];
/** Start date marking the dentist–service assignments this script adds. */
const DEMO_SERVICE_FROM = new Date('2000-01-01');
const YEAR_MS = 365.25 * 24 * 3600 * 1000;

const vnToday = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const time = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00Z`);
const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

async function main() {
  const prisma = new PrismaClient();
  try {
    const day = process.env.DEMO_DATE || vnToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
      throw new Error(`DEMO_DATE phải có dạng YYYY-MM-DD, nhận "${day}"`);
    const date = new Date(`${day}T00:00:00Z`);
    const dayStart = new Date(`${day}T00:00:00+07:00`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);

    if (process.env.DEMO_CLEANUP) {
      const r = await prisma.scheduleOverride.updateMany({
        where: { reason: REASON, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      const sv = await prisma.dentistService.updateMany({
        where: { effectiveFrom: DEMO_SERVICE_FROM, effectiveTo: null },
        data: { effectiveTo: new Date(`${vnToday()}T00:00:00Z`) },
      });
      console.log(
        `Đã xóa ${r.count} ca "${REASON}" và gỡ ${sv.count} dịch vụ gán thêm cho bác sĩ.`,
      );
      return;
    }

    // Recorded as the author of the changes below: the first administrator, else
    // the first account at all (the field only needs a user).
    const admin =
      (await prisma.user.findFirst({
        where: { deletedAt: null, userRoles: { some: { role: { code: 'clinic_admin' } } } },
        select: { id: true, email: true },
        orderBy: { createdAt: 'asc' },
      })) ??
      (await prisma.user.findFirst({
        select: { id: true, email: true },
        orderBy: { createdAt: 'asc' },
      }));
    if (!admin) throw new Error('Cơ sở dữ liệu chưa có tài khoản nào');

    // 1. Patient.
    const now = Date.now();
    const candidates = await prisma.patient.findMany({
      where: {
        notes: DEMO_PATIENT_NOTE,
        deletedAt: null,
        gender: 'MALE',
        primaryPhone: { not: null },
        dob: { lte: new Date(now - 25 * YEAR_MS), gte: new Date(now - 60 * YEAR_MS) },
      },
      select: {
        id: true,
        code: true,
        fullName: true,
        dob: true,
        primaryPhone: true,
        allergies: true,
        encounters: {
          where: { status: 'COMPLETED' },
          orderBy: { startedAt: 'desc' },
          select: {
            dentistId: true,
            startedAt: true,
            treatments: { select: { toothNumbers: true, procedure: true } },
          },
        },
      },
      orderBy: { code: 'asc' },
    });
    const phones = await prisma.patient.groupBy({
      by: ['primaryPhone'],
      where: { deletedAt: null, primaryPhone: { in: candidates.map(c => c.primaryPhone!) } },
      _count: true,
    });
    const shared = new Set(phones.filter(p => p._count > 1).map(p => p.primaryPhone));
    const dentists = new Set((await usersWithRole(prisma, 'dentist')).map(u => u.id));
    if (dentists.size === 0) {
      const roles = await prisma.role.findMany({ select: { code: true, name: true } });
      throw new Error(
        `Không có bác sĩ đang hoạt động (vai trò mã "dentist"). Vai trò hiện có: ${roles
          .map(r => `${r.code} (${r.name})`)
          .join(', ')}`,
      );
    }

    // DEMO_DENTIST (part of the name, or the e-mail) picks the demo dentist; by
    // default it is whoever last treated the demo tooth.
    const wanted = process.env.DEMO_DENTIST?.trim();
    let chosenDentist: string | undefined;
    if (wanted) {
      const found = await prisma.user.findMany({
        where: {
          id: { in: [...dentists] },
          OR: [
            { email: { equals: wanted, mode: 'insensitive' } },
            { fullName: { contains: wanted, mode: 'insensitive' } },
          ],
        },
        select: { id: true, fullName: true, email: true },
      });
      if (found.length !== 1) {
        const all = await prisma.user.findMany({
          where: { id: { in: [...dentists] } },
          select: { fullName: true, email: true },
        });
        throw new Error(
          `DEMO_DENTIST="${wanted}" khớp ${found.length} bác sĩ. Bác sĩ đang làm: ` +
            all.map(u => `${u.fullName} <${u.email}>`).join('; '),
        );
      }
      chosenDentist = found[0].id;
    }

    type Pick = { p: (typeof candidates)[number]; tooth: number; dentistId: string; score: number };
    const picks: Pick[] = [];
    for (const p of candidates) {
      if (p.encounters.length < 3 || shared.has(p.primaryPhone)) continue;
      for (const [rank, tooth] of TEETH.entries()) {
        const e = p.encounters.find(
          x =>
            dentists.has(x.dentistId) &&
            x.treatments.some(t => asList(t.toothNumbers).includes(String(tooth))),
        );
        if (!e) continue;
        // Tooth 37 first, then a "Sơn", then history with the chosen dentist; the
        // allergy breaks ties so a re-run keeps the same patient.
        const seenByChosen = p.encounters.some(x => x.dentistId === chosenDentist);
        const score =
          -100 * rank +
          (/Sơn$/.test(p.fullName) ? 10 : 0) +
          (seenByChosen ? 5 : 0) +
          (asList(p.allergies).includes(ALLERGY) ? 1 : 0);
        picks.push({ p, tooth, dentistId: chosenDentist ?? e.dentistId, score });
        break;
      }
    }
    picks.sort((a, b) => b.score - a.score);
    const pick = picks[0];
    if (!pick) throw new Error('Không tìm được bệnh nhân demo phù hợp (cần dữ liệu mẫu 6 tháng)');
    const { p, tooth, dentistId } = pick;

    // 2. Allergy, and no penicillin-group drug in his old prescriptions.
    const allergies = asList(p.allergies);
    if (!allergies.includes(ALLERGY)) {
      await prisma.patient.update({
        where: { id: p.id },
        data: { allergies: [...allergies, ALLERGY] },
      });
    }
    const lines = await prisma.prescriptionLine.findMany({
      where: { deletedAt: null, prescription: { encounter: { patientId: p.id } } },
      select: { id: true, drugName: true },
    });
    let swapped = 0;
    for (const l of lines.filter(x => isPenicillin(x.drugName))) {
      await prisma.prescriptionLine.update({
        where: { id: l.id },
        data: { drugName: 'Clindamycin 300mg', dosage: '1 viên', frequency: '3 lần/ngày' },
      });
      swapped++;
    }

    // 3. Every active dentist can do every active service. Rows added here start
    // on DEMO_SERVICE_FROM, so DEMO_CLEANUP closes exactly these.
    const services = await prisma.service.findMany({
      where: { isActive: true, category: { isActive: true } },
      select: { id: true },
    });
    const open = await prisma.dentistService.findMany({
      where: { effectiveTo: null, dentistId: { in: [...dentists] } },
      select: { dentistId: true, serviceId: true },
    });
    const has = new Set(open.map(o => `${o.dentistId}|${o.serviceId}`));
    const toAdd = [...dentists].flatMap(d =>
      services
        .filter(sv => !has.has(`${d}|${sv.id}`))
        .map(sv => ({ dentistId: d, serviceId: sv.id })),
    );
    await prisma.dentistService.createMany({
      data: toAdd.map(x => ({ ...x, effectiveFrom: DEMO_SERVICE_FROM, createdBy: admin.id })),
    });

    // 4. Every active dentist works 00:00–23:59 for DEMO_DAYS days from the demo
    // day, so a patient can book any hour with any dentist (the clinic's own
    // opening hours are CLINIC_HOURS: scripts/clinic-hours-vps.sh 24h).
    const days = Math.max(1, Number(process.env.DEMO_DAYS) || 7);
    const dates = Array.from(
      { length: days },
      (_, i) => new Date(date.getTime() + i * 24 * 3600 * 1000),
    );
    const allDentists = [...dentists];
    const dentistNames = (await usersWithRole(prisma, 'dentist')).map(
      u => `${u.fullName} <${u.email}>`,
    );
    await prisma.scheduleOverride.updateMany({
      where: { reason: REASON, deletedAt: null },
      data: { deletedAt: new Date(), deletedBy: admin.id },
    });
    await prisma.scheduleOverride.createMany({
      data: allDentists.flatMap(id =>
        dates.map(d => ({
          dentistId: id,
          date: d,
          kind: 'CHANGED_HOURS' as const,
          startTime: time('00:00'),
          endTime: time('23:59'),
          reason: REASON,
          createdBy: admin.id,
        })),
      ),
    });
    const lastDay = dates[dates.length - 1]
      .toISOString()
      .slice(0, 10)
      .split('-')
      .reverse()
      .join('/');

    // 5. A clean demo day for this patient.
    const cancelled = await prisma.appointment.updateMany({
      where: {
        patientId: p.id,
        deletedAt: null,
        startAt: { gte: dayStart, lt: dayEnd },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN'] },
      },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelledBy: admin.id,
        cancelledReason: 'Dọn dữ liệu trước buổi demo',
      },
    });
    const requests = await prisma.bookingRequest.updateMany({
      where: {
        phone: p.primaryPhone!,
        status: { in: ['PENDING_REVIEW', 'NEEDS_INFORMATION', 'PROPOSED', 'PATIENT_ACCEPTED'] },
      },
      data: { status: 'CANCELLED' },
    });

    // 6. What to type during the demo.
    const dentist = await prisma.user.findUnique({
      where: { id: dentistId },
      select: { fullName: true, email: true },
    });
    const desk = await firstUser(prisma, 'receptionist');
    const dob = p.dob.toISOString().slice(0, 10).split('-').reverse().join('/');
    console.log(`
=== Dữ liệu demo ngày ${day.split('-').reverse().join('/')} ===
Bệnh nhân   : ${p.fullName} (${p.code})
  SĐT       : ${p.primaryPhone}
  Ngày sinh : ${dob}
  Dị ứng    : ${[...new Set([...allergies, ALLERGY])].join(', ')}
  Răng demo : ${tooth} (${p.encounters.length} lần khám đã đóng)
Bác sĩ demo : ${dentist?.fullName} — đăng nhập ${dentist?.email}
Ca làm      : ${allDentists.length} bác sĩ làm 00:00–23:59 từ ${day.split('-').reverse().join('/')} đến ${lastDay} ("${REASON}")
${dentistNames.map(n => '  - ' + n).join('\n')}
Dịch vụ     : mọi bác sĩ nhận cả ${services.length} dịch vụ (gán thêm ${toAdd.length})
Lễ tân      : ${desk?.email ?? '(chưa có tài khoản lễ tân)'}
Quản trị    : ${admin.email}
Đã đổi ${swapped} thuốc nhóm Penicillin sang Clindamycin; hủy ${cancelled.count} lịch hẹn và ${requests.count} yêu cầu đặt lịch còn mở trong ngày/đang chờ.
Mật khẩu giữ nguyên, script không đọc hay đổi mật khẩu.`);
  } finally {
    await prisma.$disconnect();
  }
}

async function usersWithRole(prisma: PrismaClient, role: string) {
  return prisma.user.findMany({
    // Not only ACTIVE: an account still waiting for its first password is
    // already listed on the booking page.
    where: {
      status: { not: 'DEACTIVATED' },
      deletedAt: null,
      userRoles: { some: { role: { code: role } } },
    },
    select: { id: true, email: true, fullName: true },
    orderBy: { createdAt: 'asc' },
  });
}

async function firstUser(prisma: PrismaClient, role: string) {
  return (await usersWithRole(prisma, role))[0];
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
