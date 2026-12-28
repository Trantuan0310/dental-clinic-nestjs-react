/**
 * Demo data for the months shown at the defense (default October 2026 to
 * January 2027), and a check of the demo data. For a DEMO site only.
 *
 *  1. Check: prints what looks wrong (past visits still waiting, visits the
 *     system marked "no-show" after an earlier demo run's dates passed, old
 *     draft invoices, open encounters, double-booked dentists).
 *  2. Past demo visits left waiting, or auto-marked no-show, get a realistic
 *     outcome: most are completed (exam, treatment, notes, prescription,
 *     invoice, payment), a few no-shows and cancellations.
 *  3. Busy months: every dentist who has demo visits gets visits in the free
 *     gaps of their working hours, 3–4 a shift: completed (a few no-shows and
 *     cancellations) before now, confirmed or booked from now on. Only inside
 *     the normal shifts (08:00–12:00, 13:30–19:00), never on a closed day,
 *     time off or over another visit.
 *  4. Treatment plans proposed at some of the new visits (4 in 5 accepted),
 *     old draft invoices issued and paid, monthly expenses, chart snapshots.
 *  5. A month-by-month summary.
 *
 * Only demo patients (patients.notes = 'Dữ liệu mẫu (demo)') are booked or
 * changed, never the demo patient of the defense (DEMO_PATIENT, a phone,
 * default 0909869678). New visits carry the same note. Safe to run again: it
 * only fills what is missing.
 *
 *   from backend: npx ts-node --transpile-only prisma/seed-demo-months.ts
 *   on the VPS:   bash scripts/demo-months-vps.sh
 *
 *   DEMO_FROM=2026-10-01 DEMO_TO=2027-01-31   months to fill (clinic dates)
 *   DEMO_FREE=<email or name> DEMO_FREE_DATE=YYYY-MM-DD
 *                                             keep this dentist free that day
 *                                             (the live demo; default today)
 *   DEMO_CHECK=1                              only check and print
 */
import { Prisma, PrismaClient, type Service } from '@prisma/client';
import { clinicalFor, fitsAge, isPenicillin, teethFor } from './demo-teeth';
import { DEMO_PATIENT_NOTE as NOTE, DEMO_SUMMARY, seedDemoCharts } from './seed-demo-charts';

const prisma = new PrismaClient();
type Tx = Prisma.TransactionClient;

const VN_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;
/** The clinic's normal shifts: demo visits stay inside them even while a rehearsal opened 24/7. */
const SHIFTS: Array<[number, number]> = [
  [8 * 60, 12 * 60],
  [13 * 60 + 30, 19 * 60],
];
const HOLDING = new Set(['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED']);

const opt = (k: string) => process.env[k]?.trim() || undefined;
function parseDay(s: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`Ngày không hợp lệ: "${s}" (cần YYYY-MM-DD)`);
  return new Date(`${s}T00:00:00Z`);
}
const FROM = parseDay(opt('DEMO_FROM') ?? '2026-10-01');
const TO = parseDay(opt('DEMO_TO') ?? '2027-01-31');
const CHECK_ONLY = opt('DEMO_CHECK') === '1';
const KEEP_PHONE = opt('DEMO_PATIENT') ?? '0909869678';
const FREE = opt('DEMO_FREE');
/** Public holidays the clinic closes on, inside the months this script fills. */
const HOLIDAYS: ReadonlyArray<readonly [string, string]> = [['2027-01-01', 'Tết Dương lịch']];

// ---------------------------------------------------------------- random
let state = 0x5eed1234;
const rand = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const randInt = (a: number, b: number) => Math.floor(rand() * (b - a + 1)) + a;
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const chance = (p: number) => rand() < p;
/** A stable number for a key (FNV-1a), so a rerun aims at the same count per shift. */
const stable = (k: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 0x01000193) >>> 0;
  return h;
};

// ---------------------------------------------------------------- dates (clinic = UTC+7)
/** A clinic day is its midnight in UTC, the way Prisma reads a DATE column. */
const clinicDay = (d: Date) => new Date(Math.floor((d.getTime() + VN_MS) / DAY_MS) * DAY_MS);
/** The instant of clinic wall-clock `minutes` after midnight on clinic `day`. */
const at = (day: Date, minutes: number) => new Date(day.getTime() + minutes * 60_000 - VN_MS);
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const nextDay = (d: Date) => new Date(d.getTime() + DAY_MS);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);
/** Minutes after midnight of a TIME column (stored as 1970-01-01 wall-clock). */
const timeMin = (t: Date) => t.getUTCHours() * 60 + t.getUTCMinutes();
/** Clinic wall-clock minutes of an instant. */
const clinicMin = (d: Date) => timeMin(new Date(d.getTime() + VN_MS));
const later = (a: Date, b: Date) => (a > b ? a : b);
const earlier = (a: Date, b: Date) => (a < b ? a : b);

const DRUGS = [
  ['Amoxicillin 500mg', '1 viên', '3 lần/ngày', '5 ngày', 'Uống sau ăn'],
  ['Paracetamol 500mg', '1 viên', 'Khi đau', '3 ngày', 'Cách nhau 4-6 giờ'],
  ['Ibuprofen 400mg', '1 viên', '2 lần/ngày', '3 ngày', 'Uống sau ăn'],
  ['Metronidazole 250mg', '1 viên', '2 lần/ngày', '5 ngày', 'Không uống rượu bia'],
  ['Nước súc miệng Chlorhexidine 0.12%', '15ml', '2 lần/ngày', '7 ngày', 'Súc 30 giây rồi nhổ'],
] as const;
const CANCEL_REASONS = [
  'Khách bận việc đột xuất',
  'Khách bị ốm',
  'Khách đổi ý',
  'Khách đi công tác',
];

type Svc = Service;
interface Line {
  serviceId: string;
  code: string;
  name: string;
  price: Prisma.Decimal;
  durationMin: number;
}
interface Pt {
  id: string;
  dob: Date;
  allergies: Prisma.JsonValue;
  createdAt: Date;
}
const isChild = (p: Pt, day: Date) => day.getTime() - p.dob.getTime() < 16 * 365.25 * DAY_MS;
const penicillin = (p: Pt) => /penicillin/i.test(JSON.stringify(p.allergies ?? []));
const lineOf = (s: Svc): Line => ({
  serviceId: s.id,
  code: s.code,
  name: s.name,
  price: s.basePrice,
  durationMin: s.defaultDurationMin,
});

async function nextval(seq: string): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<Array<{ n: bigint }>>(`SELECT nextval('${seq}') AS n`);
  return Number(rows[0].n);
}

// ---------------------------------------------------------------- check
async function autoNoShowIds(keep: string[]): Promise<string[]> {
  // An older run's "no-show" is always exactly one hour after the start; the
  // system's own marks come when its job ran. Those without an encounter are
  // visits nobody came to only because the demo dates went by.
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT a.id FROM appointments a
      JOIN patients p ON p.id = a.patient_id
      LEFT JOIN encounters e ON e.appointment_id = a.id
     WHERE a.deleted_at IS NULL AND a.status = 'NO_SHOW' AND p.notes = ${NOTE}
       AND e.id IS NULL AND a.no_show_at IS NOT NULL
       AND abs(extract(epoch FROM (a.no_show_at - a.start_at)) - 3600) > 60
       AND NOT (a.patient_id = ANY(${keep}::uuid[]))`;
  return rows.map(r => r.id);
}

async function check(now: Date, keep: string[]) {
  const today = clinicDay(now);
  const demo = { patient: { notes: NOTE }, patientId: { notIn: keep }, deletedAt: null };
  const [waiting, autoNoShow, oldDrafts, openEncounters, overlap, twins] = await Promise.all([
    prisma.appointment.count({
      where: {
        ...demo,
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        startAt: { lt: addMin(now, -30) },
      },
    }),
    autoNoShowIds(keep).then(r => r.length),
    prisma.invoice.count({
      where: {
        status: 'DRAFT',
        deletedAt: null,
        patient: { notes: NOTE },
        patientId: { notIn: keep },
        createdAt: { lt: addMin(now, -3 * 1440) },
      },
    }),
    prisma.encounter.count({ where: { status: 'IN_PROGRESS', startedAt: { lt: at(today, 0) } } }),
    prisma.$queryRaw<Array<{ n: number }>>`
      SELECT count(*)::int AS n FROM appointments a
        JOIN appointments b ON b.dentist_id = a.dentist_id AND b.id > a.id
         AND a.start_at < b.end_at AND b.start_at < a.end_at
       WHERE a.deleted_at IS NULL AND b.deleted_at IS NULL
         AND a.status NOT IN ('CANCELLED', 'NO_SHOW', 'LEFT')
         AND b.status NOT IN ('CANCELLED', 'NO_SHOW', 'LEFT')
         AND a.start_at >= ${at(FROM, 0)} AND a.start_at < ${at(nextDay(TO), 0)}`,
    prisma.$queryRaw<Array<{ n: number }>>`
      SELECT count(*)::int AS n FROM appointments a
        JOIN appointments b ON b.patient_id = a.patient_id AND b.id > a.id
         AND a.start_at < b.end_at AND b.start_at < a.end_at
       WHERE a.deleted_at IS NULL AND b.deleted_at IS NULL
         AND a.status NOT IN ('CANCELLED', 'NO_SHOW', 'LEFT')
         AND b.status NOT IN ('CANCELLED', 'NO_SHOW', 'LEFT')`,
  ]);
  return {
    waiting,
    autoNoShow,
    oldDrafts,
    openEncounters,
    overlap: overlap[0]?.n ?? 0,
    twins: twins[0]?.n ?? 0,
  };
}

function printCheck(title: string, c: Awaited<ReturnType<typeof check>>) {
  console.log(`\n${title}`);
  console.log(`  Lịch hẹn mẫu đã qua giờ mà vẫn chờ khám ......... ${c.waiting}`);
  console.log(`  Lịch hẹn mẫu bị hệ thống tự đánh "vắng" ......... ${c.autoNoShow}`);
  console.log(`  Hóa đơn mẫu còn nháp quá 3 ngày ................. ${c.oldDrafts}`);
  console.log(`  Phiên khám chưa đóng từ ngày trước (để nguyên) .. ${c.openEncounters}`);
  console.log(`  Cặp lịch hẹn trùng giờ cùng bác sĩ .............. ${c.overlap}`);
  console.log(`  Cặp lịch hẹn trùng giờ cùng bệnh nhân ........... ${c.twins}`);
}

async function summary() {
  const range = { from: at(FROM, 0), to: at(nextDay(TO), 0) };
  const visits = await prisma.$queryRaw<
    Array<{ m: string; done: number; noshow: number; cancelled: number; upcoming: number }>
  >`
    SELECT to_char(start_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS m,
           (count(*) FILTER (WHERE status = 'COMPLETED'))::int AS done,
           (count(*) FILTER (WHERE status = 'NO_SHOW'))::int AS noshow,
           (count(*) FILTER (WHERE status = 'CANCELLED'))::int AS cancelled,
           (count(*) FILTER (WHERE status IN ('SCHEDULED', 'CONFIRMED')))::int AS upcoming
      FROM appointments
     WHERE deleted_at IS NULL AND start_at >= ${range.from} AND start_at < ${range.to}
     GROUP BY 1 ORDER BY 1`;
  const money = await prisma.$queryRaw<Array<{ m: string; issued: number; paid: number }>>`
    SELECT m, sum(issued)::float AS issued, sum(paid)::float AS paid FROM (
      SELECT to_char(issued_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS m, total AS issued, 0 AS paid
        FROM invoices WHERE deleted_at IS NULL AND status <> 'VOIDED' AND issued_at >= ${range.from} AND issued_at < ${range.to}
      UNION ALL
      SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 0, amount
        FROM payments WHERE status = 'COMPLETED' AND kind = 'PAYMENT' AND paid_at >= ${range.from} AND paid_at < ${range.to}
    ) x GROUP BY m`;
  const byMonth = new Map(money.map(r => [r.m, r]));
  const vnd = (n: number | undefined) => `${Math.round((n ?? 0) / 1e6).toLocaleString('vi-VN')} tr`;
  console.log('\nTháng    | Hoàn thành | Vắng | Hủy | Sắp tới | Vắng %  | Doanh thu | Đã thu');
  for (const r of visits) {
    const came = r.done + r.noshow;
    const rate = came ? ((100 * r.noshow) / came).toFixed(1) + '%' : '—';
    const m = byMonth.get(r.m);
    console.log(
      `${r.m}  | ${String(r.done).padStart(10)} | ${String(r.noshow).padStart(4)} | ${String(r.cancelled).padStart(3)} | ` +
        `${String(r.upcoming).padStart(7)} | ${rate.padStart(7)} | ${vnd(m?.issued).padStart(9)} | ${vnd(m?.paid)}`,
    );
  }
}

// ---------------------------------------------------------------- main
async function main() {
  if (TO < FROM) throw new Error('DEMO_TO phải sau DEMO_FROM');
  const now = new Date();
  const today = clinicDay(now);
  console.log(
    `Dữ liệu demo theo tháng: ${dayKey(FROM)} → ${dayKey(TO)}${CHECK_ONLY ? ' (chỉ kiểm tra)' : ''}`,
  );

  const all = await prisma.patient.findMany({
    where: { notes: NOTE, deletedAt: null },
    select: {
      id: true,
      dob: true,
      allergies: true,
      createdAt: true,
      primaryPhone: true,
      contactPersonPhone: true,
    },
  });
  if (all.length === 0)
    throw new Error(`Không có bệnh nhân mẫu ("${NOTE}"): đây không phải CSDL demo, dừng lại.`);
  const keep = all
    .filter(p => p.primaryPhone === KEEP_PHONE || p.contactPersonPhone === KEEP_PHONE)
    .map(p => p.id);
  const pool: Pt[] = all.filter(p => !keep.includes(p.id));
  const patientById = new Map(pool.map(p => [p.id, p]));
  console.log(
    `✓ ${pool.length} bệnh nhân mẫu` +
      (keep.length ? ` (giữ nguyên bệnh nhân demo SĐT ${KEEP_PHONE})` : ''),
  );

  printCheck('Kiểm tra trước khi sửa:', await check(now, keep));
  if (CHECK_ONLY) return summary();

  // ------------------------------------------------------------ staff
  const active = { deletedAt: null, status: { not: 'DEACTIVATED' as const } };
  const withDemo = await prisma.appointment.findMany({
    where: { patient: { notes: NOTE }, deletedAt: null },
    select: { dentistId: true },
    distinct: ['dentistId'],
  });
  const dentists = await prisma.user.findMany({
    where: {
      ...active,
      id: { in: withDemo.map(d => d.dentistId) },
      userRoles: { some: { role: { code: 'dentist' } } },
    },
    select: { id: true, fullName: true, email: true },
    orderBy: { createdAt: 'asc' },
  });
  const receptionists = await prisma.user.findMany({
    where: { ...active, userRoles: { some: { role: { code: 'receptionist' } } } },
    select: { id: true },
  });
  const admin = await prisma.user.findFirst({
    where: { ...active, userRoles: { some: { role: { code: 'clinic_admin' } } } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!dentists.length || !admin)
    throw new Error('Chưa có bác sĩ có lịch hẹn mẫu hoặc tài khoản quản trị.');
  const staff = receptionists.length ? receptionists : [admin];
  console.log(`✓ ${dentists.length} bác sĩ: ${dentists.map(d => d.fullName).join(', ')}`);

  // The dentist of the live demo stays free on the defense day.
  const freeDay = FREE ? parseDay(opt('DEMO_FREE_DATE') ?? dayKey(today)) : null;
  const freeDentist = FREE
    ? dentists.find(
        d =>
          d.email.toLowerCase() === FREE.toLowerCase() ||
          d.fullName.toLowerCase().includes(FREE.toLowerCase()),
      )
    : undefined;
  if (FREE && !freeDentist) {
    // A dentist without sample visits is free already: say so and go on, the
    // rest of the data still has to be refreshed.
    const other = await prisma.user.findFirst({
      where: {
        ...active,
        userRoles: { some: { role: { code: 'dentist' } } },
        OR: [
          { email: { equals: FREE, mode: 'insensitive' } },
          { fullName: { contains: FREE, mode: 'insensitive' } },
        ],
      },
      select: { fullName: true },
    });
    if (!other) throw new Error(`DEMO_FREE="${FREE}" không khớp bác sĩ nào.`);
    console.log(`✓ ${other.fullName} không có lịch hẹn mẫu nào, vốn đã trống`);
  }
  if (freeDentist && freeDay) {
    const freed = await prisma.appointment.updateMany({
      where: {
        dentistId: freeDentist.id,
        notes: NOTE,
        deletedAt: null,
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        // A sample visit running right now would block "in 5 minutes" as well.
        startAt: { gte: at(freeDay, 0), lt: at(nextDay(freeDay), 0) },
        endAt: { gt: now },
      },
      data: { deletedAt: now },
    });
    console.log(
      `✓ Giữ trống ${freeDentist.fullName} ngày ${dayKey(freeDay)}` +
        (freed.count ? ` (bỏ ${freed.count} lịch mẫu đã có)` : ''),
    );
  }

  // New Year's Day: a full calendar on a public holiday looks made up.
  for (const [day, reason] of HOLIDAYS) {
    const date = parseDay(day);
    if (date < today || date < FROM || date > TO) continue;
    const known = await prisma.clinicClosure.findFirst({
      where: { deletedAt: null, startDate: { lte: date }, endDate: { gte: date } },
      select: { id: true },
    });
    if (!known) {
      await prisma.clinicClosure.create({
        data: { startDate: date, endDate: date, reason, createdBy: admin.id },
      });
    }
    // Visits of the first load are tagged on the patient, not on the visit.
    const dropped = await prisma.appointment.updateMany({
      where: {
        patient: { notes: NOTE },
        patientId: { notIn: keep },
        deletedAt: null,
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        startAt: { gte: later(at(date, 0), now), lt: at(nextDay(date), 0) },
      },
      data: { deletedAt: now },
    });
    if (!known || dropped.count)
      console.log(`✓ Nghỉ ${reason} ngày ${day} (bỏ ${dropped.count} lịch mẫu)`);
  }

  // ------------------------------------------------------------ hours
  const ids = dentists.map(d => d.id);
  const [schedules, overrides, timeOffs, closures, services, assigned] = await Promise.all([
    prisma.workingSchedule.findMany({ where: { dentistId: { in: ids }, deletedAt: null } }),
    prisma.scheduleOverride.findMany({
      where: { dentistId: { in: ids }, deletedAt: null, date: { gte: FROM, lte: TO } },
    }),
    prisma.timeOff.findMany({
      where: {
        dentistId: { in: ids },
        deletedAt: null,
        status: 'APPROVED',
        startAt: { lt: at(nextDay(TO), 0) },
        endAt: { gt: at(FROM, 0) },
      },
    }),
    prisma.clinicClosure.findMany({
      where: { deletedAt: null, startDate: { lte: TO }, endDate: { gte: FROM } },
    }),
    prisma.service.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.dentistService.findMany({ where: { dentistId: { in: ids } } }),
  ]);
  const serviceById = new Map(services.map(s => [s.id, s]));

  /** The dentist's bookable windows on `day` (clinic minutes), as the app builds them. */
  const windowsFor = (dentistId: string, day: Date, past: boolean): Array<[number, number]> => {
    if (closures.some(c => !c.startTime && c.startDate <= day && day <= c.endDate)) return [];
    const ov = overrides.filter(
      o => o.dentistId === dentistId && o.date.getTime() === day.getTime(),
    );
    if (ov.some(o => o.kind === 'CLOSED' && !o.startTime)) return [];
    // A rehearsal's 00:00–23:59 opening is not the clinic's real day: keep the weekly hours.
    const changed = ov
      .filter(o => o.kind === 'CHANGED_HOURS' && o.startTime && o.endTime)
      .map(o => [timeMin(o.startTime!), timeMin(o.endTime!)] as [number, number])
      .filter(([a, b]) => b - a < 23 * 60);
    const weekly = schedules
      .filter(
        s =>
          s.dentistId === dentistId &&
          s.dayOfWeek === day.getUTCDay() &&
          (past || s.validFrom <= day) &&
          (!s.validTo || s.validTo >= day),
      )
      .map(s => [timeMin(s.startTime), timeMin(s.endTime)] as [number, number]);
    const out: Array<[number, number]> = [];
    for (const [a, b] of changed.length ? changed : weekly)
      for (const [c, e] of SHIFTS) {
        const s = Math.max(a, c);
        const t = Math.min(b, e);
        if (t - s >= 30 && !out.some(([x, y]) => x === s && y === t)) out.push([s, t]);
      }
    return out.sort((x, y) => x[0] - y[0]);
  };

  /** Time the dentist cannot see anyone that day: closed hours, clinic closing early, time off. */
  const blockedFor = (dentistId: string, day: Date): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (const o of overrides)
      if (
        o.dentistId === dentistId &&
        o.date.getTime() === day.getTime() &&
        o.kind === 'CLOSED' &&
        o.startTime &&
        o.endTime
      )
        out.push([timeMin(o.startTime), timeMin(o.endTime)]);
    for (const c of closures)
      if (c.startTime && c.startDate <= day && day <= c.endDate)
        out.push([timeMin(c.startTime), 24 * 60]);
    const dayStart = at(day, 0);
    const dayEnd = at(nextDay(day), 0);
    for (const t of timeOffs)
      if (t.dentistId === dentistId && t.startAt < dayEnd && t.endAt > dayStart)
        out.push([
          t.startAt <= dayStart ? 0 : clinicMin(t.startAt),
          t.endAt >= dayEnd ? 24 * 60 : clinicMin(t.endAt),
        ]);
    return out;
  };

  // ------------------------------------------------------------ what is booked already
  const booked = await prisma.appointment.findMany({
    where: { deletedAt: null, startAt: { gte: at(FROM, 0), lt: at(nextDay(TO), 0) } },
    select: {
      id: true,
      dentistId: true,
      patientId: true,
      startAt: true,
      endAt: true,
      status: true,
    },
  });
  /** Visits holding a slot, per dentist and day, in clinic minutes. */
  const busy = new Map<string, Array<[number, number, string]>>();
  const busyOf = (dentistId: string, day: Date) => {
    const k = `${dentistId}|${dayKey(day)}`;
    let list = busy.get(k);
    if (!list) busy.set(k, (list = []));
    return list;
  };
  const patientDays = new Set<string>();
  /** Start minutes of every booking (kept, cancelled or missed), per dentist and day: the count a shift aims at. */
  const starts = new Map<string, number[]>();
  const startsOf = (dentistId: string, day: Date) => {
    const k = `${dentistId}|${dayKey(day)}`;
    let list = starts.get(k);
    if (!list) starts.set(k, (list = []));
    return list;
  };
  for (const a of booked) {
    startsOf(a.dentistId, clinicDay(a.startAt)).push(clinicMin(a.startAt));
    if (!HOLDING.has(a.status)) continue;
    const day = clinicDay(a.startAt);
    const from = clinicMin(a.startAt);
    busyOf(a.dentistId, day).push([
      from,
      from + (a.endAt.getTime() - a.startAt.getTime()) / 60_000,
      a.id,
    ]);
    patientDays.add(`${a.patientId}|${dayKey(day)}`);
  }
  const clashes = (list: Array<[number, number, string]>, s: number, e: number, self?: string) =>
    list.some(([a, b, id]) => id !== self && s < b && a < e);
  const inShifts = (s: number, e: number) => SHIFTS.some(([a, b]) => a <= s && e <= b);

  // ------------------------------------------------------------ one visit's record
  /**
   * The record of a finished visit: encounter, treatments, notes, maybe a
   * prescription, the invoice and its payment; sometimes a treatment plan.
   */
  async function finishVisit(
    tx: Tx,
    v: {
      id: string;
      patient: Pt;
      dentistId: string;
      startAt: Date;
      endAt: Date;
      reason: string | null;
    },
    lines: Line[],
    recept: string,
  ) {
    const child = isChild(v.patient, v.startAt);
    const main = lines.find(l => Number(l.price) > 0) ?? lines[0];
    const [complaint, diagnosis] = clinicalFor(main.code);
    const closedAt = earlier(addMin(v.endAt, randInt(0, 10)), now);
    const enc = await tx.encounter.create({
      data: {
        appointmentId: v.id,
        patientId: v.patient.id,
        dentistId: v.dentistId,
        status: 'COMPLETED',
        startedAt: addMin(v.startAt, randInt(0, 12)),
        closedAt,
        chiefComplaint: v.reason ?? complaint,
        diagnosis,
        summary: DEMO_SUMMARY,
        treatmentPlanText: 'Theo kế hoạch đã tư vấn với bệnh nhân.',
      },
    });
    const treatments = [];
    for (const [i, l] of lines.entries())
      treatments.push(
        await tx.treatment.create({
          data: {
            encounterId: enc.id,
            serviceId: l.serviceId,
            procedure: l.name,
            listPrice: l.price,
            unitPrice: l.price,
            quantity: 1,
            durationMinutes: l.durationMin,
            toothNumbers: (chance(0.85) && teethFor(l.code, child, pick)) || Prisma.JsonNull,
            sequence: i,
            createdBy: v.dentistId,
          },
        }),
      );
    await tx.clinicalNote.create({
      data: {
        encounterId: enc.id,
        chiefComplaint: v.reason ?? complaint,
        diagnosis,
        treatmentPlan: 'Theo kế hoạch đã tư vấn với bệnh nhân.',
        notes: pick([
          'Bệnh nhân hợp tác tốt.',
          'Bệnh nhân hơi lo lắng, đã giải thích kỹ.',
          'Hướng dẫn chải răng đúng cách.',
        ]),
        lastEditedBy: v.dentistId,
        isLocked: true,
        lockedAt: closedAt,
      },
    });
    if (chance(0.35)) {
      const drugs = penicillin(v.patient) ? DRUGS.filter(d => !isPenicillin(d[0])) : DRUGS;
      await tx.prescription.create({
        data: {
          encounterId: enc.id,
          diagnosis,
          instructions: 'Dùng thuốc theo hướng dẫn, tái khám nếu còn đau.',
          createdBy: v.dentistId,
          createdAt: closedAt,
          lines: {
            create: Array.from({ length: randInt(1, 2) }, (_, i) => {
              const d = pick(drugs);
              return {
                sequence: i,
                drugName: d[0],
                dosage: d[1],
                frequency: d[2],
                duration: d[3],
                instructions: d[4],
              };
            }),
          },
        },
      });
    }

    const subtotal = treatments.reduce((a, t) => a + Number(t.unitPrice), 0);
    if (subtotal > 0) {
      const discount = chance(0.08)
        ? Math.round((subtotal * pick([5, 10])) / 100 / 1000) * 1000
        : 0;
      const total = subtotal - discount;
      const recent = now.getTime() - closedAt.getTime() < 2 * DAY_MS;
      const r = rand();
      const status =
        recent && r < 0.1 ? 'DRAFT' : r < 0.02 ? 'ISSUED' : r < 0.06 ? 'PARTIAL' : 'PAID';
      const paid =
        status === 'PAID'
          ? total
          : status === 'PARTIAL'
            ? Math.round((total * randInt(30, 70)) / 100 / 10_000) * 10_000
            : 0;
      const issuedAt = status === 'DRAFT' ? null : earlier(addMin(closedAt, randInt(2, 15)), now);
      const seq = await nextval('invoice_code_seq');
      await tx.invoice.create({
        data: {
          code: `INV-${(issuedAt ?? closedAt).getUTCFullYear()}-${String(seq).padStart(6, '0')}`,
          encounterId: enc.id,
          patientId: v.patient.id,
          status,
          subtotal: new Prisma.Decimal(subtotal),
          discountType: discount ? 'AMOUNT' : null,
          discountValue: discount ? new Prisma.Decimal(discount) : null,
          total: new Prisma.Decimal(total),
          paidAmount: new Prisma.Decimal(paid),
          outstandingAmount: new Prisma.Decimal(total - paid),
          issuedAt,
          issuedBy: issuedAt ? recept : null,
          createdAt: closedAt,
          createdBy: recept,
          items: {
            create: treatments.map((t, i) => ({
              treatmentId: t.id,
              sequence: i,
              description: t.procedure,
              quantity: new Prisma.Decimal(1),
              unitPrice: t.unitPrice,
              lineTotal: t.unitPrice,
            })),
          },
          payments:
            paid > 0
              ? {
                  create: [
                    {
                      amount: new Prisma.Decimal(paid),
                      method: chance(0.55) ? 'BANK_TRANSFER' : 'CASH',
                      kind: 'PAYMENT',
                      status: 'COMPLETED',
                      paidAt: earlier(addMin(issuedAt!, randInt(1, 20)), now),
                      receivedBy: recept,
                    },
                  ],
                }
              : undefined,
        },
      });
    }
    if (!child && chance(0.12))
      await proposePlan(tx, v.patient, v.dentistId, enc.id, closedAt, recept);
    stats.completed++;
  }

  /** A plan for bigger work proposed at the visit; 4 in 5 accepted within days. */
  async function proposePlan(
    tx: Tx,
    p: Pt,
    dentistId: string,
    encounterId: string,
    proposedAt: Date,
    recept: string,
  ) {
    const big = servicesFor(dentistId, false, proposedAt).filter(
      s => Number(s.basePrice) >= 1_500_000,
    );
    if (!big.length) return;
    const items: Svc[] = [];
    for (let i = randInt(1, 3); i > 0; i--) {
      const s = pick(big);
      if (!items.includes(s)) items.push(s);
    }
    const r = rand();
    const acceptedAt = addMin(proposedAt, randInt(0, 3 * 1440));
    const status = r < 0.8 && acceptedAt <= now ? 'ACCEPTED' : r < 0.93 ? 'PROPOSED' : 'CANCELLED';
    const cancelledAt = earlier(addMin(proposedAt, randInt(3, 10) * 1440), now);
    const teeth = items.map(s => teethFor(s.code, false, pick));
    const first = teeth[0] ? ` răng ${teeth[0].join(', ')}` : '';
    await tx.treatmentPlan.create({
      data: {
        patientId: p.id,
        dentistId,
        title:
          `${items[0].name}${first}${items.length > 1 ? ` và ${items.length - 1} hạng mục khác` : ''}`.slice(
            0,
            200,
          ),
        status,
        sourceEncounterId: encounterId,
        proposedAt,
        acceptedAt: status === 'ACCEPTED' ? acceptedAt : null,
        acceptedBy: status === 'ACCEPTED' ? recept : null,
        cancelledAt: status === 'CANCELLED' ? cancelledAt : null,
        cancelReason: status === 'CANCELLED' ? 'Bệnh nhân chưa sắp xếp được chi phí' : null,
        createdBy: dentistId,
        createdAt: proposedAt,
        items: {
          create: items.map((s, i) => ({
            sequence: i,
            serviceId: s.id,
            procedure: s.name,
            toothNumbers: teeth[i] ?? Prisma.JsonNull,
            quantity: 1,
            unitPrice: s.basePrice,
          })),
        },
      },
    });
    stats.plans++;
  }

  /** Services the dentist does on `day` for a child or an adult; everything if none is assigned. */
  function servicesFor(dentistId: string, child: boolean, day: Date): Svc[] {
    const mine = assigned
      .filter(
        a =>
          a.dentistId === dentistId &&
          a.effectiveFrom <= day &&
          (!a.effectiveTo || a.effectiveTo >= day),
      )
      .map(a => serviceById.get(a.serviceId))
      .filter((s): s is Svc => !!s)
      // A rehearsal assigned every service once more: count each one once.
      .filter((s, i, xs) => xs.indexOf(s) === i);
    return (mine.length ? mine : services).filter(s => fitsAge(s, child));
  }

  // Common work is more frequent than bigger work.
  const PREMIUM = 8_000_000;
  const weightOf = (s: Svc) => {
    const p = Number(s.basePrice);
    return p <= 500_000 ? 10 : p <= 2_000_000 ? 6 : 3;
  };
  // Braces and implants (about half the revenue each one is worth a month of
  // fillings) come at a steady pace, one paid visit in 60, rather than by
  // chance: a few more or less would double or halve a month's revenue.
  let paidVisits = 0;
  function pickLines(dentistId: string, child: boolean, day: Date): Line[] | null {
    const list = servicesFor(dentistId, child, day);
    if (!list.length) return null;
    const exam = list.find(s => /^(KHAM_TQ|TE_KHAM)/.test(s.code));
    const paid = list.filter(s => Number(s.basePrice) > 0);
    const premium = paid.filter(s => Number(s.basePrice) > PREMIUM);
    const common = paid.filter(s => Number(s.basePrice) <= PREMIUM);
    const bag = (common.length ? common : list).flatMap(s => Array<Svc>(weightOf(s)).fill(s));
    if (exam && chance(0.35)) return [lineOf(exam)];
    const chosen = [premium.length && ++paidVisits % 60 === 0 ? pick(premium) : pick(bag)];
    const extra = pick(bag);
    if (chance(0.18) && !chosen.includes(extra)) chosen.push(extra);
    return chosen.map(lineOf);
  }

  const stats = {
    resolved: 0,
    completed: 0,
    noShow: 0,
    cancelled: 0,
    upcoming: 0,
    plans: 0,
    drafts: 0,
  };

  // ------------------------------------------------------------ 2. past visits left open
  const noShowIds = await autoNoShowIds(keep);
  const stale = await prisma.appointment.findMany({
    where: {
      deletedAt: null,
      patientId: { in: pool.map(p => p.id) },
      encounter: { is: null },
      OR: [
        { status: { in: ['SCHEDULED', 'CONFIRMED'] }, startAt: { lt: addMin(now, -30) } },
        { id: { in: noShowIds } },
      ],
    },
    include: { services: { orderBy: { sortOrder: 'asc' } } },
    orderBy: { startAt: 'asc' },
  });
  /** Patient-days given a completed visit in this loop: two old bookings of one patient on one day keep one. */
  const resolvedDays = new Set<string>();
  for (const a of stale) {
    const patient = patientById.get(a.patientId)!;
    const day = clinicDay(a.startAt);
    const from = clinicMin(a.startAt);
    const to = from + (a.endAt.getTime() - a.startAt.getTime()) / 60_000;
    const list = busyOf(a.dentistId, day);
    const recept = pick(staff).id;
    const lines: Line[] = a.services.map(s => ({
      serviceId: s.serviceId,
      code: s.serviceCode,
      name: s.serviceName,
      price: s.price,
      durationMin: s.durationMin,
    }));
    const otherVisit =
      resolvedDays.has(`${a.patientId}|${dayKey(day)}`) ||
      booked.some(
        b =>
          b.id !== a.id &&
          b.patientId === a.patientId &&
          HOLDING.has(b.status) &&
          clinicDay(b.startAt).getTime() === day.getTime(),
      );
    const r = rand();
    // A visit at night (24/7 rehearsal) or over another booking was never kept.
    const outcome =
      !inShifts(from, to) || clashes(list, from, to, a.id) || otherVisit || !lines.length
        ? 'CANCELLED'
        : r < 0.05
          ? 'NO_SHOW'
          : r < 0.1
            ? 'CANCELLED'
            : 'COMPLETED';
    await prisma.$transaction(async tx => {
      if (outcome === 'COMPLETED') {
        await tx.appointment.update({
          where: { id: a.id },
          data: {
            status: 'COMPLETED',
            noShowAt: null,
            confirmedAt: a.confirmedAt ?? later(a.createdAt, addMin(a.startAt, -1440)),
            confirmedBy: a.confirmedBy ?? recept,
            checkedInAt: addMin(a.startAt, -randInt(0, 10)),
            checkedInBy: recept,
            reminderStatus: null,
            reminderNote: null,
          },
        });
        await finishVisit(tx, { ...a, patient }, lines, recept);
      } else if (outcome === 'NO_SHOW') {
        await tx.appointment.update({
          where: { id: a.id },
          data: { status: 'NO_SHOW', noShowAt: addMin(a.startAt, 60) },
        });
        stats.noShow++;
      } else {
        await tx.appointment.update({
          where: { id: a.id },
          data: {
            status: 'CANCELLED',
            noShowAt: null,
            cancelledAt: later(addMin(a.createdAt, 30), addMin(a.startAt, -randInt(25, 72) * 60)),
            cancelledBy: recept,
            cancelledReason: pick(CANCEL_REASONS),
          },
        });
        stats.cancelled++;
      }
    });
    if (outcome !== 'COMPLETED') {
      const i = list.findIndex(([, , id]) => id === a.id);
      if (i >= 0) list.splice(i, 1);
    } else {
      if (!list.some(([, , id]) => id === a.id)) list.push([from, to, a.id]);
      patientDays.add(`${a.patientId}|${dayKey(day)}`);
      resolvedDays.add(`${a.patientId}|${dayKey(day)}`);
    }
    stats.resolved++;
  }
  console.log(`✓ ${stats.resolved} lịch hẹn mẫu đã qua được cập nhật kết quả`);

  // ------------------------------------------------------------ one patient, two visits at once
  // An older seed could book a patient with two dentists at the same time.
  // The later visit moves to its dentist's first free time that day, with its
  // whole record (encounter, notes, prescription, invoice, payment, chart).
  const twins = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT DISTINCT b.id FROM appointments a
      JOIN appointments b ON b.patient_id = a.patient_id AND b.id > a.id
       AND a.start_at < b.end_at AND b.start_at < a.end_at
      JOIN patients p ON p.id = b.patient_id
     WHERE a.deleted_at IS NULL AND b.deleted_at IS NULL AND p.notes = ${NOTE}
       AND a.status NOT IN ('CANCELLED', 'NO_SHOW', 'LEFT')
       AND b.status NOT IN ('CANCELLED', 'NO_SHOW', 'LEFT')
       AND b.end_at <= ${now}
       AND NOT (b.patient_id = ANY(${keep}::uuid[]))`;
  let moved = 0;
  for (const { id } of twins) {
    const v = await prisma.appointment.findUnique({
      where: { id },
      select: { id: true, dentistId: true, patientId: true, startAt: true, endAt: true },
    });
    if (!v) continue;
    const day = clinicDay(v.startAt);
    const minutes = (v.endAt.getTime() - v.startAt.getTime()) / 60_000;
    const others = await prisma.appointment.findMany({
      where: {
        id: { not: v.id },
        deletedAt: null,
        status: { notIn: ['CANCELLED', 'NO_SHOW', 'LEFT'] },
        startAt: { gte: at(day, 0), lt: at(nextDay(day), 0) },
        OR: [{ dentistId: v.dentistId }, { patientId: v.patientId }],
      },
      select: { startAt: true, endAt: true },
    });
    const taken = others.map(o => {
      const s0 = clinicMin(o.startAt);
      return [s0, s0 + (o.endAt.getTime() - o.startAt.getTime()) / 60_000];
    });
    const hours = windowsFor(v.dentistId, day, true);
    let slot: number | null = null;
    for (const [a, b] of hours.length ? hours : SHIFTS) {
      for (let s0 = a; slot === null && s0 + minutes <= b; s0 += 15)
        if (!taken.some(([x, y]) => s0 < y && x < s0 + minutes) && at(day, s0 + minutes) <= now)
          slot = s0;
      if (slot !== null) break;
    }
    if (slot === null) continue;
    const sec = (at(day, slot).getTime() - v.startAt.getTime()) / 1000;
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`UPDATE appointments SET start_at = start_at + ${sec} * interval '1 second',
          end_at = end_at + ${sec} * interval '1 second', checked_in_at = checked_in_at + ${sec} * interval '1 second'
        WHERE id = ${v.id}::uuid`;
      const enc = await tx.encounter.findUnique({
        where: { appointmentId: v.id },
        select: { id: true },
      });
      if (!enc) return;
      await tx.$executeRaw`UPDATE encounters SET started_at = started_at + ${sec} * interval '1 second',
          closed_at = closed_at + ${sec} * interval '1 second' WHERE id = ${enc.id}::uuid`;
      await tx.$executeRaw`UPDATE clinical_notes SET locked_at = locked_at + ${sec} * interval '1 second' WHERE encounter_id = ${enc.id}::uuid`;
      await tx.$executeRaw`UPDATE prescriptions SET created_at = created_at + ${sec} * interval '1 second' WHERE encounter_id = ${enc.id}::uuid`;
      await tx.$executeRaw`UPDATE payments SET paid_at = paid_at + ${sec} * interval '1 second'
        WHERE invoice_id IN (SELECT id FROM invoices WHERE encounter_id = ${enc.id}::uuid)`;
      await tx.$executeRaw`UPDATE invoices SET created_at = created_at + ${sec} * interval '1 second',
          issued_at = issued_at + ${sec} * interval '1 second' WHERE encounter_id = ${enc.id}::uuid`;
      await tx.$executeRaw`UPDATE dental_chart_snapshots SET snapshot_at = snapshot_at + ${sec} * interval '1 second' WHERE encounter_id = ${enc.id}::uuid`;
    });
    const list = busyOf(v.dentistId, day);
    const i = list.findIndex(([, , x]) => x === v.id);
    if (i >= 0) list.splice(i, 1);
    list.push([slot, slot + minutes, v.id]);
    moved++;
  }
  if (twins.length)
    console.log(
      `✓ ${moved}/${twins.length} lịch trùng giờ của cùng một bệnh nhân đã dời sang giờ trống trong ngày`,
    );

  // ------------------------------------------------------------ draft invoices left behind
  const drafts = await prisma.invoice.findMany({
    where: {
      status: 'DRAFT',
      deletedAt: null,
      patientId: { in: pool.map(p => p.id) },
      createdAt: { lt: addMin(now, -3 * 1440) },
    },
    select: { id: true, total: true, createdAt: true },
  });
  for (const inv of drafts) {
    const recept = pick(staff).id;
    const issuedAt = addMin(inv.createdAt, randInt(2, 15));
    // As the app issues it: a 0đ invoice is settled with no payment.
    const free = Number(inv.total) <= 0;
    await prisma.invoice.update({
      where: { id: inv.id },
      data: {
        status: 'PAID',
        issuedAt,
        issuedBy: recept,
        paidAmount: inv.total,
        outstandingAmount: new Prisma.Decimal(0),
        payments: free
          ? undefined
          : {
              create: {
                amount: inv.total,
                method: chance(0.55) ? 'BANK_TRANSFER' : 'CASH',
                kind: 'PAYMENT',
                status: 'COMPLETED',
                paidAt: addMin(issuedAt, randInt(1, 20)),
                receivedBy: recept,
              },
            },
      },
    });
    stats.drafts++;
  }
  if (stats.drafts) console.log(`✓ ${stats.drafts} hóa đơn nháp cũ đã phát hành và thu`);

  // ------------------------------------------------------------ 3. fill the months
  const resolvedCompleted = stats.completed;
  let monthMark = { completed: stats.completed, upcoming: stats.upcoming };
  for (let day = FROM; day <= TO; day = nextDay(day)) {
    const dayPast = day < today;
    for (const dentist of dentists) {
      if (
        freeDentist &&
        freeDay &&
        dentist.id === freeDentist.id &&
        day.getTime() === freeDay.getTime()
      )
        continue;
      const list = busyOf(dentist.id, day);
      const blocked = blockedFor(dentist.id, day).map(
        ([a, b]) => [a, b, 'blocked'] as [number, number, string],
      );
      for (const w of windowsFor(dentist.id, day, day <= today)) {
        const target = 3 + (stable(`${dentist.id}|${dayKey(day)}|${w[0]}`) % 2);
        const booked = startsOf(dentist.id, day);
        let have = booked.filter(a => a >= w[0] && a < w[1]).length;
        let cursor = w[0] + pick([0, 15, 30]);
        for (let tries = 0; have < target && tries < 25; tries++) {
          // A patient who is a patient by then and has no other visit that day.
          let patient: Pt | undefined;
          for (let t = 0; t < 12 && !patient; t++) {
            const p = pick(pool);
            if (
              p.createdAt <= (dayPast ? at(nextDay(day), 0) : now) &&
              !patientDays.has(`${p.id}|${dayKey(day)}`)
            )
              patient = p;
          }
          if (!patient) continue;
          const lines = pickLines(dentist.id, isChild(patient, day), day);
          if (!lines) continue;
          const minutes = Math.max(
            30,
            Math.ceil(lines.reduce((a, l) => a + l.durationMin, 0) / 15) * 15,
          );
          // The earliest gap from the cursor that fits the visit.
          let s = Math.ceil(Math.max(cursor, w[0]) / 15) * 15;
          for (;;) {
            const hit = [...list, ...blocked].find(([a, b]) => s < b && a < s + minutes);
            if (!hit) break;
            s = Math.ceil(hit[1] / 15) * 15;
          }
          // No room for this one: a shorter visit may still fit, or the shift is full.
          if (s + minutes > w[1]) {
            if (w[1] - s < 30) break;
            continue;
          }
          const startAt = at(day, s);
          const endAt = at(day, s + minutes);
          cursor = s + minutes + pick([0, 0, 15, 30]);
          // Nothing that is under way now or about to start.
          const past = endAt <= addMin(now, -30);
          if (!past && startAt < addMin(now, 15)) continue;
          await createVisit(dentist.id, patient, startAt, endAt, lines, past);
          list.push([s, s + minutes, 'new']);
          booked.push(s);
          patientDays.add(`${patient.id}|${dayKey(day)}`);
          have++;
        }
      }
    }
    if (nextDay(day).getUTCDate() === 1 || day.getTime() === TO.getTime()) {
      console.log(
        `  … ${dayKey(day).slice(0, 7)}: +${stats.completed - monthMark.completed} lượt khám xong, ` +
          `+${stats.upcoming - monthMark.upcoming} lịch sắp tới`,
      );
      monthMark = { completed: stats.completed, upcoming: stats.upcoming };
    }
  }

  async function createVisit(
    dentistId: string,
    patient: Pt,
    startAt: Date,
    endAt: Date,
    lines: Line[],
    past: boolean,
  ) {
    const recept = pick(staff).id;
    const main = lines.find(l => Number(l.price) > 0) ?? lines[0];
    const reason = clinicalFor(main.code)[0];
    const r = rand();
    const status = past
      ? r < 0.045
        ? 'NO_SHOW'
        : r < 0.1
          ? 'CANCELLED'
          : 'COMPLETED'
      : chance(0.65)
        ? 'CONFIRMED'
        : 'SCHEDULED';
    const source = past
      ? pick(['PHONE', 'PHONE', 'WALK_IN', 'ONLINE', 'RETURNING'] as const)
      : pick(['PHONE', 'PHONE', 'ONLINE', 'RETURNING'] as const);
    const bookedAt = later(
      patient.createdAt,
      past
        ? addMin(startAt, -randInt(1, 14) * 1440)
        : addMin(now, -randInt(0, 10) * 1440 - randInt(0, 600)),
    );
    const createdAt = earlier(bookedAt, addMin(startAt, -60));
    const confirmed = status !== 'SCHEDULED' && status !== 'CANCELLED';
    const late = chance(0.3);
    await prisma.$transaction(async tx => {
      const appt = await tx.appointment.create({
        data: {
          patientId: patient.id,
          dentistId,
          startAt,
          endAt,
          status,
          source,
          visitKind: source === 'WALK_IN' ? 'WALK_IN' : 'BOOKED',
          appointmentType: /^(KHAM_TQ|TE_KHAM)/.test(lines[0].code)
            ? 'CONSULTATION'
            : chance(0.2)
              ? 'FOLLOW_UP'
              : 'TREATMENT',
          reason,
          notes: NOTE,
          calculatedDurationMin: Math.round((endAt.getTime() - startAt.getTime()) / 60_000),
          // Demo patients have @example.com addresses: no reminder is sent.
          reminderSentAt: past ? null : now,
          createdAt,
          createdBy: recept,
          confirmedAt: confirmed ? earlier(later(createdAt, addMin(startAt, -1440)), now) : null,
          confirmedBy: confirmed ? recept : null,
          checkedInAt: status === 'COMPLETED' ? addMin(startAt, -randInt(0, 10)) : null,
          checkedInBy: status === 'COMPLETED' ? recept : null,
          noShowAt: status === 'NO_SHOW' ? addMin(startAt, 60) : null,
          cancelledAt:
            status === 'CANCELLED'
              ? later(
                  addMin(createdAt, 30),
                  addMin(startAt, -(late ? randInt(2, 20) : randInt(25, 96)) * 60),
                )
              : null,
          cancelledBy: status === 'CANCELLED' ? recept : null,
          cancelledReason: status === 'CANCELLED' ? pick(CANCEL_REASONS) : null,
          services: {
            create: lines.map((l, i) => ({
              serviceId: l.serviceId,
              serviceCode: l.code,
              serviceName: l.name,
              price: l.price,
              durationMin: l.durationMin,
              sortOrder: i,
            })),
          },
        },
      });
      if (status === 'COMPLETED') await finishVisit(tx, { ...appt, patient }, lines, recept);
    });
    if (status === 'NO_SHOW') stats.noShow++;
    else if (status === 'CANCELLED') stats.cancelled++;
    else if (status !== 'COMPLETED') stats.upcoming++;
  }

  console.log(
    `✓ Thêm ${stats.completed - resolvedCompleted} lượt khám xong, ${stats.upcoming} lịch sắp tới; ` +
      `${stats.noShow} vắng, ${stats.cancelled} hủy; ${stats.plans} kế hoạch điều trị`,
  );

  // ------------------------------------------------------------ 4. monthly expenses up to today
  const cats = await prisma.expenseCategory.findMany({ where: { isActive: true } });
  if (cats.length) {
    const [{ n }] = await prisma.$queryRaw<Array<{ n: number | null }>>`
      SELECT max((regexp_match(code, '^EXP-(\\d+)$'))[1]::int) AS n FROM expenses`;
    let seq = n ?? 0;
    let added = 0;
    for (
      let m = new Date(Date.UTC(FROM.getUTCFullYear(), FROM.getUTCMonth(), 1));
      m <= TO && m <= today;
      m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))
    ) {
      const label = `${m.getUTCMonth() + 1}/${m.getUTCFullYear()}`;
      if (
        await prisma.expense.findFirst({
          where: { description: `Tiền thuê mặt bằng tháng ${label}` },
        })
      )
        continue;
      const items: Array<[string, number, string]> = [
        ['Tiền thuê mặt bằng tháng', 25_000_000, 'Thuê mặt bằng'],
        ['Tiền điện tháng', randInt(4, 7) * 1_000_000, 'Điện nước'],
        ['Tiền nước, internet tháng', randInt(8, 15) * 100_000, 'Internet & điện thoại'],
        ['Quảng cáo Facebook/Google tháng', randInt(3, 8) * 1_000_000, 'Marketing & quảng cáo'],
        ['Mua vật tư tiêu hao', randInt(5, 15) * 1_000_000, 'Vật tư tiêu hao'],
      ];
      for (const [desc, amount, cat] of items) {
        await prisma.expense.create({
          data: {
            code: `EXP-${String(++seq).padStart(5, '0')}`,
            amount: new Prisma.Decimal(amount),
            description: `${desc} ${label}`,
            // Before today: bills of the running month must not pile up on today's figures.
            expenseDate: new Date(
              Math.min(
                m.getTime() + (4 + randInt(0, 20)) * DAY_MS,
                Math.max(m.getTime(), today.getTime() - DAY_MS),
              ),
            ),
            status: 'APPROVED',
            categoryId: (cats.find(c => c.name === cat) ?? pick(cats)).id,
            notes: NOTE,
            createdBy: admin.id,
          },
        });
        added++;
      }
    }
    if (added) console.log(`✓ ${added} khoản chi phí tháng`);
  }

  console.log(`✓ ${await seedDemoCharts(prisma)} sơ đồ răng mẫu mới`);
  printCheck('Kiểm tra sau khi sửa:', await check(now, keep));
  await summary();
}

main()
  .catch(e => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
