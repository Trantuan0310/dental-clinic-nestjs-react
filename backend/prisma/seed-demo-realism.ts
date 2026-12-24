/**
 * Rebuilds the content of the demo data so it reads like a real clinic. For a
 * DEMO site only.
 *
 * The older demo seeds drew every visit at random: a patient could have twenty
 * unrelated visits in six months, a prescription for "healthy teeth", a
 * 30-year-old "retired". This keeps the appointments' times, dentists and
 * outcomes, and rewrites who came and what was done from the treatment stories
 * in demo-cases.ts: reason, findings, diagnosis, treatments, prescription,
 * plan, invoice and instalments follow from one another across the visits.
 *
 *  - Patients: job by age, address with a street that is in that district,
 *    chronic illness and its drugs by age, a guardian for children; codes in
 *    the order they first came. New ones are added so people come 2–3 times,
 *    not eight.
 *  - Stock: monthly purchases and weekly use, a few items under the minimum.
 *  - Expenses: rent, wages, lab, supplies… in proportion to the takings.
 *  - Front desk: recalls due, a short waitlist, the online booking requests
 *    behind the online visits, calls to patients with agreed treatment.
 *  - Demo staff (@demo.gensmile.online): hire date, phone, birth date if blank.
 *
 * Touches only patients noted 'Dữ liệu mẫu (demo)' and their records. The
 * patient of the live demo (DEMO_PATIENT, default 0909869678) keeps their name,
 * phone, birth date, code and allergies, and gets a short history that leads to
 * tooth 37. Visits of today's live demo and online bookings are left alone.
 * Everything happens in one transaction. Safe to run again.
 *
 *   from backend: npx ts-node --transpile-only prisma/seed-demo-realism.ts
 *   on the VPS:   bash scripts/demo-months-vps.sh (runs this last)
 */
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient, type Service } from '@prisma/client';
import {
  type AgeGroup,
  type Case,
  type Course,
  type Rand,
  type Step,
  STORIES,
  recallCheckup,
  recallChildCheckup,
} from './demo-cases';
import { clinicDateOnly } from '../src/common/date-range.util';
import { addMonthsToDate } from '../src/recalls/domain/recall-schedule';
import { atClinicTime, freeSlots } from '../src/appointments/domain/day-calendar';
import { dayKey, loadDayCalendars } from '../src/appointments/domain/day-calendar-loader';
import { DEMO_PATIENT_NOTE as NOTE, seedDemoCharts } from './seed-demo-charts';

const prisma = new PrismaClient();
type Tx = Prisma.TransactionClient;
const opt = (k: string) => process.env[k]?.trim() || undefined;
const KEEP_PHONE = opt('DEMO_PATIENT') ?? '0909869678';
/** Marks the online requests made here: never the hash of a real access token. */
const OUR_REQUEST = 'demo-';
const DEMO_COMPLAINT = 'Đau răng hàm dưới bên trái khi ăn nhai';

const MIN = 60_000;
const DAY = 86_400_000;
const VN = 7 * 3600_000;
const add = (d: Date, minutes: number) => new Date(d.getTime() + minutes * MIN);
/** Clinic day number (UTC+7), and the minute of the clinic day. */
const dayNo = (d: Date) => Math.floor((d.getTime() + VN) / DAY);
const minuteOf = (d: Date) => Math.floor(((d.getTime() + VN) % DAY) / MIN);
const atDay = (day: number, minute: number) => new Date(day * DAY - VN + minute * MIN);
const weekday = (day: number) => new Date(day * DAY).getUTCDay();
const dec = (n: number) => new Prisma.Decimal(n);

// ---------------------------------------------------------------- random, the same on every run
function randomFrom(seed: string): Rand {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: xs => xs[Math.floor(next() * xs.length)],
    chance: p => next() < p,
  };
}
function weighted<T>(r: Rand, entries: Array<[number, T]>): T {
  let x = (r.int(0, 999_999) / 1_000_000) * entries.reduce((a, [w]) => a + w, 0);
  for (const [w, v] of entries) if ((x -= w) < 0) return v;
  return entries[entries.length - 1][1];
}

// ---------------------------------------------------------------- people
// prettier-ignore
const FAMILY: Array<[number, string]> = [
  [31, 'Nguyễn'], [11, 'Trần'], [9, 'Lê'], [7, 'Phạm'], [5, 'Huỳnh'], [5, 'Hoàng'], [5, 'Phan'],
  [4, 'Vũ'], [4, 'Võ'], [2, 'Đặng'], [2, 'Bùi'], [2, 'Đỗ'], [2, 'Hồ'], [1.5, 'Ngô'],
  [1.5, 'Dương'], [1, 'Lý'], [1, 'Đinh'], [1, 'Trương'], [1, 'Mai'], [1, 'Lâm'], [0.7, 'Châu'],
  [0.7, 'Tạ'],
];
// prettier-ignore
/** Given names with their usual middle names, by the generation they belong to. */
const NAMES = {
  olderF: [
    'Thị Lan', 'Thị Hoa', 'Thị Hồng', 'Thị Mai', 'Thị Nga', 'Thị Thủy', 'Thị Hạnh', 'Thị Sáu',
    'Thị Bích Liên', 'Kim Phượng', 'Thị Tuyết', 'Ngọc Diệp', 'Thị Cúc', 'Thị Liễu', 'Kim Loan',
    'Thị Thu Vân',
  ],
  olderM: [
    'Văn Hùng', 'Văn Tám', 'Văn Thành', 'Hữu Phước', 'Văn Sang', 'Đình Lộc', 'Công Danh',
    'Văn Tư', 'Quang Vinh', 'Văn Bảy', 'Ngọc Ẩn', 'Văn Lợi', 'Trọng Nghĩa', 'Xuân Hòa',
    'Văn Đức',
  ],
  adultF: [
    'Thị Thu Hà', 'Ngọc Trâm', 'Thị Mỹ Linh', 'Thanh Thảo', 'Thị Hồng Nhung', 'Phương Anh',
    'Thị Kim Ngân', 'Bích Ngọc', 'Thùy Dung', 'Thị Thanh Tâm', 'Hoàng Yến', 'Minh Thư',
    'Ngọc Hân', 'Thị Diễm My', 'Thu Trang', 'Quỳnh Như', 'Thị Mai Hương', 'Khánh Linh', 'Cẩm Tú',
    'Thị Vân Anh',
  ],
  adultM: [
    'Minh Tuấn', 'Quốc Bảo', 'Thanh Tùng', 'Hoàng Nam', 'Đức Anh', 'Văn Hiếu', 'Trung Kiên',
    'Tấn Phát', 'Quang Huy', 'Hữu Nghĩa', 'Anh Tú', 'Minh Quân', 'Ngọc Sơn', 'Thành Đạt',
    'Hoàng Long', 'Quốc Thịnh', 'Duy Khánh', 'Văn Toàn', 'Thanh Phong', 'Xuân Trường',
  ],
  childF: [
    'Bảo Ngọc', 'Gia Hân', 'An Nhiên', 'Khánh An', 'Tuệ Lâm', 'Minh Châu', 'Bảo Trân',
    'Ngọc Diệp', 'Phương Nghi', 'Thiên Kim', 'Tường Vy', 'Nhã Uyên',
  ],
  childM: [
    'Gia Bảo', 'Minh Khang', 'Phúc An', 'Hoàng Bách', 'Đăng Khoa', 'Thiên Phúc', 'Bảo Long',
    'Nhật Minh', 'Tuấn Kiệt', 'Gia Huy', 'Khôi Nguyên', 'Minh Đăng',
  ],
};
// prettier-ignore
const PREFIXES = [
  '090', '091', '093', '094', '096', '097', '098', '086', '088', '089', '070', '079', '077',
  '032', '033', '035', '037', '038', '039',
];

// prettier-ignore
const HCM: Array<[string, string[]]> = [
  [
    'Quận 1, TP.HCM',
    ['Nguyễn Trãi', 'Hai Bà Trưng', 'Trần Hưng Đạo', 'Nguyễn Thị Minh Khai', 'Cô Giang'],
  ],
  [
    'Quận 3, TP.HCM',
    ['Võ Văn Tần', 'Lê Văn Sỹ', 'Cách Mạng Tháng 8', 'Nguyễn Đình Chiểu', 'Bàn Cờ'],
  ],
  ['Quận 4, TP.HCM', ['Khánh Hội', 'Hoàng Diệu', 'Đoàn Văn Bơ']],
  ['Quận 5, TP.HCM', ['Nguyễn Trãi', 'Trần Hưng Đạo', 'An Dương Vương', 'Nguyễn Tri Phương']],
  ['Quận 7, TP.HCM', ['Nguyễn Thị Thập', 'Huỳnh Tấn Phát', 'Lâm Văn Bền', 'Nguyễn Văn Linh']],
  ['Quận 10, TP.HCM', ['Ba Tháng Hai', 'Lý Thường Kiệt', 'Sư Vạn Hạnh', 'Thành Thái']],
  [
    'Bình Thạnh, TP.HCM',
    ['Điện Biên Phủ', 'Xô Viết Nghệ Tĩnh', 'Nơ Trang Long', 'Bùi Đình Túy', 'Phan Văn Trị'],
  ],
  ['Phú Nhuận, TP.HCM', ['Phan Xích Long', 'Phan Đăng Lưu', 'Huỳnh Văn Bánh', 'Nguyễn Kiệm']],
  ['Gò Vấp, TP.HCM', ['Quang Trung', 'Phan Văn Trị', 'Nguyễn Oanh', 'Lê Đức Thọ', 'Thống Nhất']],
  ['Tân Bình, TP.HCM', ['Trường Chinh', 'Cộng Hòa', 'Hoàng Văn Thụ', 'Bàu Cát', 'Lạc Long Quân']],
  ['Tân Phú, TP.HCM', ['Lũy Bán Bích', 'Âu Cơ', 'Tân Sơn Nhì', 'Vườn Lài']],
  ['Bình Tân, TP.HCM', ['Tên Lửa', 'Kinh Dương Vương', 'Hương Lộ 2', 'Lê Văn Quới']],
  [
    'Thủ Đức, TP.HCM',
    ['Võ Văn Ngân', 'Kha Vạn Cân', 'Phạm Văn Đồng', 'Lê Văn Việt', 'Đặng Văn Bi'],
  ],
];
// prettier-ignore
const HANOI: Array<[string, string[]]> = [
  ['Hà Đông, Hà Nội', ['Quang Trung', 'Tố Hữu', 'Lê Trọng Tấn', 'Nguyễn Văn Trỗi', 'Phùng Hưng']],
  ['Thanh Xuân, Hà Nội', ['Nguyễn Trãi', 'Khương Trung', 'Lê Văn Lương', 'Nguyễn Tuân']],
  ['Cầu Giấy, Hà Nội', ['Xuân Thủy', 'Trần Duy Hưng', 'Cầu Giấy', 'Nguyễn Khánh Toàn']],
  ['Đống Đa, Hà Nội', ['Tây Sơn', 'Thái Hà', 'Láng', 'Xã Đàn', 'Khâm Thiên']],
  ['Hai Bà Trưng, Hà Nội', ['Bạch Mai', 'Minh Khai', 'Trương Định', 'Lò Đúc']],
  ['Hoàng Mai, Hà Nội', ['Giải Phóng', 'Tam Trinh', 'Trương Định', 'Định Công']],
  ['Ba Đình, Hà Nội', ['Đội Cấn', 'Kim Mã', 'Hoàng Hoa Thám', 'Ngọc Khánh']],
  ['Nam Từ Liêm, Hà Nội', ['Mỹ Đình', 'Lê Đức Thọ', 'Trần Hữu Dực', 'Đại Mỗ']],
  ['Bắc Từ Liêm, Hà Nội', ['Phạm Văn Đồng', 'Cổ Nhuế', 'Xuân Đỉnh']],
  ['Long Biên, Hà Nội', ['Nguyễn Văn Cừ', 'Ngọc Lâm', 'Ngô Gia Tự']],
];
const PLACES = /hà nội/i.test(opt('CLINIC_ADDRESS') ?? '') ? HANOI : HCM;

const ascii = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

function jobFor(r: Rand, age: number, male: boolean): string {
  if (age < 6) return 'Trẻ em';
  if (age < 18) return 'Học sinh';
  if (age < 23) return r.chance(0.8) ? 'Sinh viên' : r.pick(['Nhân viên bán hàng', 'Công nhân']);
  if (age >= (male ? 61 : 57))
    return r.chance(0.72) ? 'Hưu trí' : r.pick(['Buôn bán', male ? 'Lái xe' : 'Nội trợ']);
  return weighted(r, [
    [24, 'Nhân viên văn phòng'],
    [10, 'Kinh doanh tự do'],
    [9, 'Công nhân'],
    [7, 'Kế toán'],
    [8, 'Giáo viên'],
    [male ? 11 : 3, 'Kỹ sư'],
    [6, 'Buôn bán'],
    [5, 'Nhân viên bán hàng'],
    [male ? 6 : 0, 'Lái xe'],
    [male ? 0 : 11, 'Nội trợ'],
    [3, 'Dược sĩ'],
    [3, 'Công chức'],
    [age < 45 ? 5 : 0, 'Lập trình viên'],
  ]);
}

const MEDICINE: Record<string, string> = {
  'Tăng huyết áp': 'Amlodipine 5mg, 1 viên buổi sáng',
  'Tiểu đường type 2': 'Metformin 500mg, 2 lần/ngày',
  'Hen suyễn': 'Salbutamol xịt khi khó thở',
  'Viêm dạ dày': 'Omeprazole 20mg trước ăn sáng',
};
function illnessFor(r: Rand, age: number): string[] {
  const out: string[] = [];
  if (age >= 60 ? r.chance(0.42) : age >= 45 && r.chance(0.18)) out.push('Tăng huyết áp');
  if (age >= 60 ? r.chance(0.18) : age >= 45 && r.chance(0.08)) out.push('Tiểu đường type 2');
  if (age >= 20 && r.chance(0.05)) out.push('Viêm dạ dày');
  if (age < 45 && r.chance(0.03)) out.push('Hen suyễn');
  return out;
}

interface Person {
  id: string;
  code: string;
  fullName: string;
  dob: Date;
  male: boolean;
  phone: string | null;
  allergies: string[];
  chronic: string[];
  isNew: boolean;
  keep: boolean;
  /** Clinic day and minute of the first booking, once they have one. */
  since?: Date;
  lastDay: number;
  /** Teeth already treated and stories already lived: neither comes twice. */
  teeth: Set<number>;
  kinds: Map<string, number>;
}
const ageOn = (dob: Date, day: number) => {
  const d = new Date(day * DAY);
  const years = d.getUTCFullYear() - dob.getUTCFullYear();
  const before =
    d.getUTCMonth() < dob.getUTCMonth() ||
    (d.getUTCMonth() === dob.getUTCMonth() && d.getUTCDate() < dob.getUTCDate());
  return before ? years - 1 : years;
};
const groupOf = (age: number): AgeGroup =>
  age < 12 ? 'child' : age < 18 ? 'teen' : age < 60 ? 'adult' : 'senior';

// ---------------------------------------------------------------- drugs
type Drug = [string, string, string, string, number, string, string];
// prettier-ignore
const DRUG: Record<string, Drug> = {
  amox: ['Amoxicillin', '500mg', '3 lần/ngày', '5 ngày', 15, 'viên', 'Uống sau ăn, uống đủ 5 ngày'],
  clinda: [
    'Clindamycin', '300mg', '3 lần/ngày', '5 ngày',
    15,
    'viên', 'Uống với nhiều nước, uống đủ 5 ngày',
  ],
  metro: [
    'Metronidazole', '250mg', '3 lần/ngày', '5 ngày',
    15,
    'viên', 'Không uống rượu bia khi dùng thuốc',
  ],
  ibu: ['Ibuprofen', '400mg', '2 lần/ngày', '3 ngày', 6, 'viên', 'Uống sau ăn no'],
  para: [
    'Paracetamol', '500mg', 'Khi đau, cách nhau 6 giờ', '3 ngày',
    10,
    'viên', 'Không quá 4 viên mỗi ngày',
  ],
  paraKid: [
    'Paracetamol', '250mg', 'Khi đau, cách nhau 6 giờ', '2 ngày',
    6,
    'gói', 'Pha với nước, không quá 4 gói mỗi ngày',
  ],
  rinse: [
    'Nước súc miệng Chlorhexidine 0,12%', '15ml', '2 lần/ngày', '7 ngày',
    1,
    'chai', 'Súc 30 giây rồi nhổ, không ăn uống trong 30 phút',
  ],
};
function drugsFor(course: Course | undefined, p: Person): Drug[] {
  if (!course) return [];
  const antibiotic = p.allergies.includes('Penicillin') ? DRUG.clinda : DRUG.amox;
  const noNsaid =
    p.allergies.includes('Aspirin') ||
    p.chronic.some(c => c === 'Viêm dạ dày' || c === 'Hen suyễn');
  const pain = noNsaid ? DRUG.para : DRUG.ibu;
  switch (course) {
    case 'infection':
      return [antibiotic, DRUG.metro, pain];
    case 'surgery':
      return [antibiotic, pain, DRUG.rinse];
    case 'pain':
      return [pain];
    case 'childPain':
      return [DRUG.paraKid];
    case 'rinse':
      return [DRUG.rinse];
  }
}

// ---------------------------------------------------------------- stories being played
interface Running {
  person: Person;
  story: Case;
  at: number;
  due: number;
  dentistId: string;
  /** End of the last visit of the story: the next one was booked there. */
  bookedAt?: Date;
  planId?: string;
  planItems: Map<number, string>;
  invoiceId?: string;
}

/** Care that may come up again for the same person; the rest happens once. */
const AGAIN = new Set(['caries', 'babyFilling', 'babyTooth']);
const CHECKUPS = new Set(['checkup', 'childCheckup']);

const SHIFT_END = [12 * 60, 19 * 60];

async function nextval(tx: Tx, seq: string, n: number): Promise<number[]> {
  if (!n) return [];
  const rows = await tx.$queryRawUnsafe<Array<{ n: bigint }>>(
    `SELECT nextval('${seq}') AS n FROM generate_series(1, ${n})`,
  );
  return rows.map(r => Number(r.n));
}
async function insertAll<T>(rows: T[], write: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 1000) await write(rows.slice(i, i + 1000));
}

async function rebuild(tx: Tx) {
  const now = new Date();
  const today = dayNo(now);

  // ------------------------------------------------------------ what is there
  const services = await tx.service.findMany({ where: { isActive: true } });
  const byCode = new Map<string, Service>(services.map(s => [s.code, s]));
  const profiles = await tx.dentistProfile.findMany({
    select: { userId: true, specialties: true },
  });
  const skills = new Map(profiles.map(p => [p.userId, new Set<string>(p.specialties)]));
  const staff = (role: string) =>
    tx.user.findMany({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        userRoles: { some: { role: { code: role } } },
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
  const admins = await staff('clinic_admin');
  if (!admins.length) throw new Error('Chưa có tài khoản quản trị');
  const desk = await staff('receptionist');
  const reception = (desk.length ? desk : admins).map(u => u.id);

  const found = await tx.patient.findMany({
    where: { deletedAt: null, notes: NOTE },
    orderBy: [{ code: 'asc' }],
  });
  if (!found.length) throw new Error('Chưa có bệnh nhân mẫu: chạy seed-demo-clinic.ts trước.');
  const people: Person[] = found.map(p => ({
    id: p.id,
    code: p.code,
    fullName: p.fullName,
    dob: p.dob,
    male: p.gender === 'MALE',
    phone: p.primaryPhone,
    allergies: (p.allergies as string[] | null) ?? [],
    chronic: [],
    isNew: false,
    keep: p.primaryPhone === KEEP_PHONE,
    lastDay: -1,
    teeth: new Set(),
    kinds: new Map(),
  }));
  const star = people.find(p => p.keep);

  const all = await tx.appointment.findMany({
    where: { deletedAt: null, patient: { notes: NOTE } },
    orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
    include: {
      encounter: { select: { id: true, status: true, startedAt: true, closedAt: true } },
      bookingRequest: { select: { accessTokenHash: true } },
    },
  });
  // Left as they are: a live demo of today, open visits, online bookings.
  const pinned = all.filter(
    a =>
      (a.bookingRequest && !a.bookingRequest.accessTokenHash.startsWith(OUR_REQUEST)) ||
      a.status === 'CHECKED_IN' ||
      a.status === 'IN_PROGRESS' ||
      a.status === 'LEFT' ||
      (a.status === 'COMPLETED' && a.encounter?.status !== 'COMPLETED') ||
      (a.chiefComplaint === DEMO_COMPLAINT && dayNo(a.startAt) >= today),
  );
  const pinnedIds = new Set(pinned.map(a => a.id));
  const rehearsals = all.filter(
    a =>
      !pinnedIds.has(a.id) &&
      a.chiefComplaint === DEMO_COMPLAINT &&
      (a.status === 'CANCELLED' || a.status === 'NO_SHOW'),
  );
  const slots = all.filter(a => !pinnedIds.has(a.id) && !rehearsals.includes(a));
  const encIds = slots.flatMap(a => (a.encounter ? [a.encounter.id] : []));
  /** Patients that keep a visit made by hand stay who they are. */
  const personById = new Map(people.map(p => [p.id, p]));
  const busyDays = new Set(pinned.map(a => `${a.patientId}|${dayNo(a.startAt)}`));

  // ------------------------------------------------------------ clear the old content
  const invoices = await tx.invoice.findMany({
    where: { encounterId: { in: encIds } },
    select: { id: true, code: true },
  });
  const invIds = invoices.map(i => i.id);
  const treatIds = (
    await tx.treatment.findMany({ where: { encounterId: { in: encIds } }, select: { id: true } })
  ).map(t => t.id);
  const noteIds = (
    await tx.clinicalNote.findMany({ where: { encounterId: { in: encIds } }, select: { id: true } })
  ).map(n => n.id);
  const payroll = await tx.payrollEncounterDetail.deleteMany({
    where: { encounterId: { in: encIds } },
  });
  if (payroll.count) console.log('  ! Kỳ lương đã tính theo dữ liệu cũ: bấm "Tính lương" lại.');
  await tx.bankTransaction.deleteMany({
    where: { invoiceId: { in: invIds }, externalId: { startsWith: 'DEMO-' } },
  });
  await tx.notification.deleteMany({ where: { targetId: { in: invIds } } });
  await tx.invoiceAudit.deleteMany({ where: { invoiceId: { in: invIds } } });
  await tx.invoiceAdjustment.deleteMany({ where: { invoiceId: { in: invIds } } });
  await tx.payment.deleteMany({ where: { invoiceId: { in: invIds } } });
  await tx.invoiceItem.deleteMany({ where: { invoiceId: { in: invIds } } });
  await tx.invoice.deleteMany({ where: { id: { in: invIds } } });
  await tx.treatmentInventoryUsage.deleteMany({ where: { treatmentId: { in: treatIds } } });
  await tx.treatment.deleteMany({ where: { id: { in: treatIds } } });
  await tx.prescriptionLine.deleteMany({
    where: { prescription: { encounterId: { in: encIds } } },
  });
  await tx.prescription.deleteMany({ where: { encounterId: { in: encIds } } });
  await tx.clinicalNoteAddendum.deleteMany({ where: { clinicalNoteId: { in: noteIds } } });
  await tx.clinicalNote.deleteMany({ where: { id: { in: noteIds } } });
  await tx.dentalChartSnapshot.deleteMany({ where: { encounterId: { in: encIds } } });
  await tx.visitTemplateApplication.deleteMany({ where: { encounterId: { in: encIds } } });
  await tx.encounterAudit.deleteMany({ where: { encounterId: { in: encIds } } });
  const demoIds = people.map(p => p.id);
  await tx.bookingRequest.deleteMany({
    where: { accessTokenHash: { startsWith: OUR_REQUEST } },
  });
  await tx.waitlistEntry.deleteMany({ where: { patientId: { in: demoIds } } });
  await tx.recall.deleteMany({
    where: {
      patientId: { in: demoIds },
      OR: [{ sourceEncounterId: { in: encIds } }, { sourceEncounterId: null }],
    },
  });
  await tx.treatmentPlanContact.deleteMany({ where: { plan: { patientId: { in: demoIds } } } });
  await tx.treatmentPlan.deleteMany({ where: { patientId: { in: demoIds } } });
  await tx.appointmentService.deleteMany({
    where: { appointmentId: { in: slots.map(s => s.id) } },
  });
  await tx.appointment.updateMany({
    where: { id: { in: rehearsals.map(a => a.id) } },
    data: { deletedAt: now },
  });

  // ------------------------------------------------------------ play the stories
  const r = randomFrom('gensmile-demo');
  const waitingRoom: Record<AgeGroup, Person[]> = { child: [], teen: [], adult: [], senior: [] };
  const firstDay = dayNo(slots[0].startAt);
  for (const p of people)
    if (!p.keep && !pinned.some(a => a.patientId === p.id))
      waitingRoom[groupOf(ageOn(p.dob, firstDay))].push(p);
  const phones = new Set(
    (await tx.patient.findMany({ select: { primaryPhone: true } })).map(p => p.primaryPhone),
  );
  const born = (group: AgeGroup): Person => {
    const age = {
      child: () => r.int(5, 11),
      teen: () => r.int(12, 17),
      adult: () =>
        weighted(r, [
          [45, r.int(18, 34)],
          [38, r.int(35, 47)],
          [17, r.int(48, 59)],
        ]),
      senior: () => r.int(60, 74),
    }[group]();
    const male = r.chance(0.44);
    const list =
      group === 'child' || group === 'teen'
        ? male
          ? NAMES.childM
          : NAMES.childF
        : age >= 48
          ? male
            ? NAMES.olderM
            : NAMES.olderF
          : male
            ? NAMES.adultM
            : NAMES.adultF;
    let phone: string | null = null;
    while (group !== 'child' && !phone) {
      const s = r.pick(PREFIXES) + String(r.int(0, 9_999_999)).padStart(7, '0');
      if (!phones.has(s)) phones.add((phone = s));
    }
    const p: Person = {
      id: randomUUID(),
      code: '',
      fullName: `${weighted(r, FAMILY)} ${r.pick(list)}`,
      dob: new Date((firstDay - Math.round(age * 365.25) - r.int(1, 360)) * DAY),
      male,
      phone,
      allergies: r.chance(0.05) ? [r.pick(['Penicillin', 'Aspirin', 'Hải sản'])] : [],
      chronic: [],
      isNew: true,
      keep: false,
      lastDay: -1,
      teeth: new Set(),
      kinds: new Map(),
    };
    people.push(p);
    personById.set(p.id, p);
    return p;
  };

  const running: Running[] = [];
  /** Patients whose care ended, due for a check-up. */
  const recalls: Array<{ person: Person; due: number }> = [];
  const can = (dentistId: string, skill?: string) =>
    !skill || skills.get(dentistId)?.has(skill) || !someoneHas.has(skill);
  const working = new Set(slots.map(s => s.dentistId));
  const someoneHas = new Set([...working].flatMap(d => [...(skills.get(d) ?? [])]));
  const usable = (step: Step) => step.lines.every(l => byCode.has(l.code));
  let orthoRunning = 0;
  const teethOf = (story: Case) => story.steps.flatMap(x => x.lines.flatMap(l => l.teeth ?? []));
  /** New trouble only: not a tooth already treated, not another cleaning within five months. */
  const suits = (p: Person, story: Case, day: number) => {
    const before = p.kinds.get(story.kind);
    if (
      before !== undefined &&
      !(CHECKUPS.has(story.kind) ? day - before >= 150 : AGAIN.has(story.kind))
    )
      return false;
    return !teethOf(story).some(t => p.teeth.has(t));
  };
  /** Patients with nothing going on: they come back with something new. */
  const resting: Person[] = [];

  const out = {
    appt: [] as Array<{ id: string; data: Prisma.AppointmentUncheckedUpdateInput }>,
    apptServices: [] as Prisma.AppointmentServiceCreateManyInput[],
    enc: [] as Array<{ id: string; data: Prisma.EncounterUncheckedUpdateInput }>,
    notes: [] as Prisma.ClinicalNoteCreateManyInput[],
    treatments: [] as Prisma.TreatmentCreateManyInput[],
    rx: [] as Prisma.PrescriptionCreateManyInput[],
    rxLines: [] as Prisma.PrescriptionLineCreateManyInput[],
    plans: [] as Prisma.TreatmentPlanCreateManyInput[],
    planItems: [] as Prisma.TreatmentPlanItemCreateManyInput[],
    invoices: [] as Array<Prisma.InvoiceCreateManyInput & { total: number; paidAmount: number }>,
    items: [] as Prisma.InvoiceItemCreateManyInput[],
    payments: [] as Prisma.PaymentCreateManyInput[],
  };
  const invoiceById = new Map<string, (typeof out.invoices)[number]>();

  // The live demo's patient: a check-up, a temporary filling on 37, a control.
  const starVisits = new Map<string, Step>();
  if (star) {
    const done = slots.filter(s => s.status === 'COMPLETED' && s.encounter?.closedAt);
    const from = Math.max(firstDay, today - 150);
    const near = (day: number) =>
      done.find(
        s => dayNo(s.startAt) >= day && !starVisits.has(s.id) && minuteOf(s.startAt) >= 8 * 60 + 30,
      );
    const story: Array<[number, Step]> = [
      [
        from,
        {
          lines: [{ code: 'KHAM_TQ' }, { code: 'CAO_VOI' }],
          minutes: 30,
          reason: 'Khám tổng quát, lấy cao răng',
          found:
            'Cao răng độ II, nướu viền đỏ nhẹ. R37 sâu ngà nông mặt nhai, chưa ê. Bệnh nhân báo từng nổi mề đay khi dùng Penicillin.',
          diagnosis: 'Viêm nướu, sâu ngà R37',
          plan: 'Cạo vôi, hẹn trám R37. Ghi nhận dị ứng Penicillin vào hồ sơ.',
          summary: 'Đã cạo vôi, đánh bóng. Hẹn trám R37.',
        },
      ],
      [
        from + 7,
        {
          lines: [{ code: 'TRAM_GIC', teeth: [37] }],
          minutes: 30,
          reason: 'Trám răng 37 theo hẹn',
          found: 'R37 sâu ngà mặt nhai, tủy bình thường.',
          diagnosis: 'Sâu ngà R37',
          plan: 'Trám GIC theo dõi. Nếu mòn hoặc ê thì thay bằng composite.',
          summary: 'Đã trám GIC R37, chỉnh khớp cắn.',
        },
      ],
      [
        from + 95,
        {
          lines: [{ code: 'TAI_KHAM' }],
          minutes: 15,
          reason: 'Kiểm tra định kỳ',
          found: 'Nướu hồng, hết viêm. R37 miếng trám GIC mòn bờ ngoài, chưa sâu tái phát.',
          diagnosis: 'Miếng trám R37 mòn',
          plan: 'Khuyên thay miếng trám composite khi có ê hoặc đau.',
          summary: 'Đã kiểm tra, tư vấn thay miếng trám R37.',
        },
      ],
    ];
    for (const [day, step] of story) {
      const slot = near(day);
      if (slot && usable(step)) starVisits.set(slot.id, step);
    }
  }

  const nextStart = new Map<string, number>();
  {
    const last = new Map<string, number>();
    for (const s of [...all].reverse()) {
      const k = `${s.dentistId}|${dayNo(s.startAt)}`;
      nextStart.set(s.id, last.get(k) ?? 24 * 60);
      if (s.status !== 'CANCELLED' && s.status !== 'NO_SHOW') last.set(k, minuteOf(s.startAt));
    }
  }

  for (const slot of slots) {
    const day = dayNo(slot.startAt);
    const start = minuteOf(slot.startAt);
    const shiftEnd = SHIFT_END.find(e => start < e) ?? 24 * 60;
    const ownEnd = start + (slot.endAt.getTime() - slot.startAt.getTime()) / MIN;
    const room = Math.max(
      15,
      Math.min(nextStart.get(slot.id)!, Math.max(shiftEnd, ownEnd)) - start,
    );
    const held = slot.status === 'COMPLETED';
    const missed = slot.status === 'NO_SHOW' || slot.status === 'CANCELLED';
    const future = !held && !missed;
    const free = (p: Person) => p.lastDay !== day && !busyDays.has(`${p.id}|${day}`);

    let run: Running | undefined;
    let step: Step;
    let fresh = false;
    let walkIn = false;
    const starStep = starVisits.get(slot.id);
    if (starStep) {
      step = starStep;
      run = {
        person: star!,
        story: { kind: 'star', steps: [step] },
        at: 0,
        due: day,
        dentistId: slot.dentistId,
        planItems: new Map(),
      };
      fresh = !star!.since;
    } else {
      // Next visit of a story whose time has come, the most overdue first.
      const ready = running
        .filter(x => {
          const s = x.story.steps[x.at];
          return (
            x.due <= day &&
            s.minutes <= room &&
            free(x.person) &&
            can(slot.dentistId, s.needs) &&
            // General follow-ups stay with their dentist unless they wait too long.
            (s.needs || x.dentistId === slot.dentistId || day - x.due > 4)
          );
        })
        .sort((a, b) => a.due - b.due)[0];
      if (ready) run = ready;
      else {
        const back = recalls.findIndex(x => x.due <= day && free(x.person) && room >= 30);
        const kids = skills.get(slot.dentistId)?.has('NHA_TRE_EM');
        if (back >= 0 && (future || r.chance(0.6))) {
          const [{ person }] = recalls.splice(back, 1);
          if (resting.includes(person)) resting.splice(resting.indexOf(person), 1);
          const story = (ageOn(person.dob, day) < 12 ? recallChildCheckup : recallCheckup)(r);
          story.steps[0].reason = 'Kiểm tra định kỳ 6 tháng';
          run = { person, story, at: 0, due: day, dentistId: slot.dentistId, planItems: new Map() };
          running.push(run);
        } else {
          let group = weighted<AgeGroup>(r, [
            [kids ? 46 : 3, 'child'],
            [kids ? 12 : 8, 'teen'],
            [kids ? 32 : 68, 'adult'],
            [kids ? 10 : 21, 'senior'],
          ]);
          let story: Case | undefined;
          for (let tries = 0; tries < 60 && !story; tries++) {
            const pickOne = weighted(r, STORIES[group])(r);
            const first = pickOne.steps[0];
            const orthoFull = pickOne.kind === 'ortho' && orthoRunning >= 95;
            if (
              first.minutes <= room &&
              can(slot.dentistId, first.needs) &&
              !orthoFull &&
              pickOne.steps.every(usable)
            )
              story = pickOne;
            else if (tries > 30) group = 'child';
          }
          story ??= recallChildCheckup(r);
          // A little under half the time it is someone the clinic already knows.
          const known = r.chance(0.58)
            ? resting.findIndex(
                p =>
                  day - p.lastDay >= 25 &&
                  groupOf(ageOn(p.dob, day)) === group &&
                  free(p) &&
                  suits(p, story!, day),
              )
            : -1;
          const person =
            known >= 0 ? resting.splice(known, 1)[0] : (waitingRoom[group].shift() ?? born(group));
          if (known >= 0)
            recalls.splice(0, recalls.length, ...recalls.filter(x => x.person !== person));
          run = { person, story, at: 0, due: day, dentistId: slot.dentistId, planItems: new Map() };
          running.push(run);
          fresh = known < 0;
          walkIn = held && r.chance(0.13);
          if (story.kind === 'ortho') orthoRunning++;
        }
      }
      step = run.story.steps[run.at];
    }
    const person = run.person;
    person.lastDay = day;
    if (run.at === 0) {
      person.kinds.set(run.story.kind, day);
      for (const t of teethOf(run.story)) person.teeth.add(t);
    }

    // -------------------------------------------------------- the booking
    const priced = step.lines.map(l => ({ ...l, service: byCode.get(l.code)! }));
    const main = priced.find(l => Number(l.service.basePrice) > 0) ?? priced[0];
    const minutes = Math.min(step.minutes, room);
    let createdAt: Date;
    let source: 'WALK_IN' | 'PHONE' | 'ONLINE' | 'RETURNING';
    if (walkIn) {
      source = 'WALK_IN';
      createdAt = add(slot.checkedInAt ?? slot.startAt, -r.int(1, 4));
    } else if (run.bookedAt) {
      source = 'RETURNING';
      createdAt = add(run.bookedAt, r.int(4, 15));
    } else {
      source = fresh ? (r.chance(0.42) ? 'ONLINE' : 'PHONE') : 'PHONE';
      let ahead = Math.min(day, today) - (day > today ? r.int(0, 6) : r.int(1, 6));
      if (source === 'PHONE' && weekday(ahead) === 0) ahead--;
      createdAt = atDay(
        ahead,
        source === 'ONLINE' ? r.int(7 * 60, 22 * 60 + 30) : r.int(8 * 60 + 5, 18 * 60 + 40),
      );
    }
    const latest = [
      now,
      add(slot.startAt, -20),
      ...(slot.cancelledAt ? [add(slot.cancelledAt, -45)] : []),
    ].reduce((a, b) => (a < b ? a : b));
    if (!walkIn && createdAt > latest) createdAt = latest;
    // Someone may book a later visit first: they are known since the earliest booking.
    const known = add(createdAt, -r.int(1, 3));
    if (!person.since || known < person.since) person.since = known;
    const cancelledReason = slot.cancelledByClinic
      ? slot.cancelledReason
      : r.pick([
          'Bận việc đột xuất',
          'Bị ốm, xin dời lịch',
          'Đi công tác',
          'Kẹt giờ làm, sẽ gọi lại',
          'Con nhỏ ốm',
          'Đã khám ở nơi khác',
          'Trời mưa lớn, không tới được',
        ]);
    out.appt.push({
      id: slot.id,
      data: {
        patientId: person.id,
        reason: step.reason,
        chiefComplaint: null,
        source,
        visitKind: walkIn ? 'WALK_IN' : 'BOOKED',
        appointmentType:
          main.code === 'TAI_KHAM' || main.code === 'CN_TAI_KHAM'
            ? 'FOLLOW_UP'
            : fresh
              ? 'CONSULTATION'
              : 'TREATMENT',
        endAt: add(slot.startAt, minutes),
        calculatedDurationMin: minutes,
        createdAt,
        ...(slot.confirmedAt
          ? {
              confirmedAt: walkIn
                ? createdAt
                : slot.confirmedAt > createdAt && slot.confirmedAt <= now
                  ? slot.confirmedAt
                  : add(createdAt, r.int(2, 25)),
            }
          : {}),
        ...(slot.status === 'CANCELLED' ? { cancelledReason } : {}),
        createdBy: source === 'ONLINE' ? null : r.pick(reception),
      },
    });
    priced.forEach((l, i) =>
      out.apptServices.push({
        appointmentId: slot.id,
        serviceId: l.service.id,
        serviceCode: l.service.code,
        serviceName: l.service.name,
        price: l.service.basePrice,
        durationMin: l.service.defaultDurationMin,
        bufferBeforeMin: l.service.bufferBeforeMin,
        bufferAfterMin: l.service.bufferAfterMin,
        sortOrder: i,
      }),
    );

    // -------------------------------------------------------- not there: comes back later, or gives up
    if (!held) {
      if (future) {
        // Booked: what follows is only decided at that visit.
        drop(run);
      } else if (starStep) {
        // never missed
      } else if (fresh && r.chance(0.45)) drop(run);
      else {
        run.due = day + r.int(2, 9);
        run.bookedAt = undefined;
      }
      continue;
    }

    // -------------------------------------------------------- the visit
    const enc = slot.encounter!;
    const begun = enc.startedAt;
    const closedAt = [add(begun, Math.round(minutes * (0.75 + r.int(0, 35) / 100))), now].reduce(
      (a, b) => (a < b ? a : b),
    );
    out.enc.push({
      id: enc.id,
      data: {
        patientId: person.id,
        chiefComplaint: step.reason,
        diagnosis: step.diagnosis,
        treatmentPlanText: step.plan,
        summary: step.summary,
        closedAt,
      },
    });
    out.notes.push({
      encounterId: enc.id,
      chiefComplaint: step.reason,
      diagnosis: step.diagnosis,
      treatmentPlan: step.plan,
      notes: step.found,
      lastEditedBy: slot.dentistId,
      isLocked: true,
      lockedAt: closedAt,
      createdAt: begun,
      updatedAt: closedAt,
    });

    // The plan proposed at the first visit, and whether the patient goes on.
    let goesOn = run.at + 1 < run.story.steps.length;
    if (run.at === 0 && run.story.planTitle && goesOn) {
      const later = run.story.steps
        .slice(1)
        .flatMap((s, i) =>
          s.lines
            .filter(l => Number(byCode.get(l.code)!.basePrice) > 0)
            .map(l => ({ ...l, step: i + 1, service: byCode.get(l.code)! })),
        );
      const decided = add(closedAt, r.int(1, 3 * 1440));
      const yes = r.chance(0.8);
      const waits = !yes && today - day < 30;
      const status = yes ? 'ACCEPTED' : waits ? 'PROPOSED' : 'CANCELLED';
      if (later.length) {
        run.planId = randomUUID();
        out.plans.push({
          id: run.planId,
          patientId: person.id,
          dentistId: slot.dentistId,
          title: run.story.planTitle,
          notes: step.plan,
          status,
          sourceEncounterId: enc.id,
          proposedAt: closedAt,
          acceptedAt: yes ? (decided <= now ? decided : closedAt) : null,
          acceptedBy: yes ? r.pick(reception) : null,
          cancelledAt: status === 'CANCELLED' ? add(closedAt, r.int(3, 14) * 1440) : null,
          cancelReason:
            status === 'CANCELLED'
              ? r.pick([
                  'Chưa sắp xếp được chi phí',
                  'Muốn tham khảo thêm nơi khác',
                  'Chưa có thời gian điều trị',
                  'Hết đau nên chưa muốn làm',
                ])
              : null,
          createdBy: slot.dentistId,
          createdAt: closedAt,
        });
        later.forEach((l, i) => {
          const id = randomUUID();
          run.planItems.set(l.step * 100 + i, id);
          out.planItems.push({
            id,
            planId: run.planId!,
            sequence: i,
            serviceId: l.service.id,
            procedure: l.service.name,
            toothNumbers: l.teeth ?? Prisma.JsonNull,
            quantity: l.quantity ?? 1,
            unitPrice: l.service.basePrice,
            createdAt: closedAt,
          });
        });
      }
      if (!yes) goesOn = false;
      // Agreed but not booked yet: what the "waiting to be booked" page is for.
      else if (r.chance(0.09)) goesOn = false;
    }

    const itemsHere = [...run.planItems]
      .filter(([k]) => Math.floor(k / 100) === run.at)
      .map(([, id]) => id);
    const rows = priced.map((l, i) => {
      const price = Number(l.service.basePrice);
      const planItemId = price > 0 ? (itemsHere.shift() ?? null) : null;
      if (planItemId) {
        const item = out.planItems.find(x => x.id === planItemId)!;
        item.status = 'DONE';
        item.doneAt = closedAt;
      }
      return {
        id: randomUUID(),
        encounterId: enc.id,
        serviceId: l.service.id,
        procedure: l.service.name,
        listPrice: dec(price),
        unitPrice: dec(price),
        quantity: l.quantity ?? 1,
        durationMinutes: l.service.defaultDurationMin,
        toothNumbers: l.teeth ?? Prisma.JsonNull,
        sequence: i,
        createdBy: slot.dentistId,
        createdAt: add(begun, 3 + i * 4),
        planItemId,
        price,
      };
    });
    if (run.planId) {
      const items = out.planItems.filter(x => x.planId === run!.planId);
      const done = items.filter(x => x.status === 'DONE').length;
      const plan = out.plans.find(x => x.id === run!.planId)!;
      if (done && done === items.length) {
        plan.status = 'COMPLETED';
        plan.completedAt ??= closedAt;
      } else if (done) plan.status = 'IN_PROGRESS';
    }
    out.treatments.push(...rows.map(({ price: _price, ...t }) => t));

    const drugs = drugsFor(step.course, person);
    if (drugs.length) {
      const id = randomUUID();
      out.rx.push({
        id,
        encounterId: enc.id,
        diagnosis: step.diagnosis,
        instructions:
          'Dùng thuốc đúng liều. Sưng đau tăng hoặc nổi mẩn thì ngừng thuốc và gọi phòng khám.',
        createdBy: slot.dentistId,
        createdAt: closedAt,
      });
      drugs.forEach((d, i) =>
        out.rxLines.push({
          prescriptionId: id,
          sequence: i,
          drugName: d[0],
          dosage: d[1],
          frequency: d[2],
          duration: d[3],
          quantity: d[4],
          unit: d[5],
          instructions: d[6],
        }),
      );
    }

    // -------------------------------------------------------- money
    const cashier = r.pick(reception);
    const pay = (invoiceId: string, amount: number, when: Date) => {
      const inv = invoiceById.get(invoiceId)!;
      const sum = Math.min(amount, inv.total - inv.paidAmount);
      if (sum <= 0) return;
      inv.paidAmount += sum;
      out.payments.push({
        invoiceId,
        amount: dec(sum),
        method: r.chance(sum >= 2_000_000 ? 0.85 : 0.6) ? 'BANK_TRANSFER' : 'CASH',
        kind: 'PAYMENT',
        status: 'COMPLETED',
        paidAt: when <= now ? when : now,
        createdAt: when <= now ? when : now,
        receivedBy: cashier,
      });
    };
    const subtotal = rows.reduce((a, t) => a + t.price * t.quantity, 0);
    const atDesk = add(closedAt, r.int(3, 12));
    if (run.invoiceId && !subtotal) {
      // A follow-up of a package paid by instalments.
      const inv = invoiceById.get(run.invoiceId)!;
      const last = run.at === run.story.steps.length - 1;
      if (run.story.instalments === 'monthly' && r.chance(0.94))
        pay(
          run.invoiceId,
          Math.max(1_500_000, Math.round(inv.total / 10 / 500_000) * 500_000),
          atDesk,
        );
      else if (last) pay(run.invoiceId, inv.total, atDesk);
    }
    if (subtotal > 0) {
      const percent = !run.story.instalments && r.chance(0.07) ? r.pick([5, 10]) : 0;
      const total = subtotal - Math.round((subtotal * percent) / 100 / 1000) * 1000;
      const id = randomUUID();
      const inv = {
        id,
        code: '',
        encounterId: enc.id,
        patientId: person.id,
        status: 'ISSUED' as const,
        subtotal: dec(subtotal),
        discountType: percent ? ('PERCENT' as const) : null,
        discountValue: percent ? dec(percent) : null,
        total,
        paidAmount: 0,
        notes: percent
          ? r.pick(['Khách hàng thân thiết', 'Ưu đãi khám theo gia đình', 'Ưu đãi sinh viên'])
          : null,
        issuedAt: add(closedAt, 2) <= now ? add(closedAt, 2) : closedAt,
        issuedBy: cashier,
        createdAt: closedAt,
        createdBy: slot.dentistId,
      };
      out.invoices.push(inv);
      invoiceById.set(id, inv);
      rows.forEach((t, i) =>
        out.items.push({
          invoiceId: id,
          treatmentId: t.id,
          sequence: i,
          description: t.procedure,
          quantity: dec(t.quantity),
          unitPrice: t.unitPrice,
          lineTotal: dec(t.price * t.quantity),
        }),
      );
      const bulk = subtotal >= 10_000_000 && run.story.instalments;
      if (bulk === 'monthly') pay(id, Math.round((total * 0.4) / 1_000_000) * 1_000_000, atDesk);
      else if (bulk === 'half') pay(id, Math.round((total * 0.6) / 1_000_000) * 1_000_000, atDesk);
      else {
        const recent = today - day;
        const x = r.int(1, 1000);
        // Someone forgets the wallet now and then; most settle within weeks.
        if (x <= (recent < 21 ? 30 : 6)) void 0;
        else if (x <= (recent < 30 ? 70 : 22))
          pay(
            id,
            Math.max(100_000, Math.round((total * r.int(4, 7)) / 10 / 100_000) * 100_000),
            atDesk,
          );
        else pay(id, total, atDesk);
      }
      if (run.invoiceId && run.story.instalments === 'half') pay(run.invoiceId, Infinity, atDesk);
      if (bulk) run.invoiceId = id;
    }

    // -------------------------------------------------------- what comes next
    if (starStep) continue;
    if (goesOn && step.next) {
      // A few never come back, as everywhere.
      if (r.chance(run.story.instalments ? 0.01 : 0.05)) drop(run);
      else {
        run.at++;
        run.due = day + r.int(step.next[0], step.next[1]);
        run.dentistId = slot.dentistId;
        run.bookedAt = closedAt;
      }
    } else {
      drop(run);
      if (run.story.kind !== 'ortho' && r.chance(0.75))
        recalls.push({ person, due: day + r.int(165, 200) });
    }
  }
  function drop(run: Running) {
    const i = running.indexOf(run);
    if (i >= 0) running.splice(i, 1);
    if (run.story.kind === 'ortho' && i >= 0) orthoRunning--;
    // In random order, so the same few do not always come first.
    if (!run.person.keep && run.person.since)
      resting.splice(r.int(0, resting.length), 0, run.person);
  }

  // ------------------------------------------------------------ people: who they are, codes in order of arrival
  const came = people.filter(p => p.since || pinned.some(a => a.patientId === p.id));
  const never = people.filter(p => !came.includes(p) && !p.isNew && !p.keep);
  const fresh = came.filter(p => p.isNew);
  const codes = [
    ...people.filter(p => !p.isNew && !p.keep && p.since).map(p => p.code),
    ...(await nextval(tx, 'patient_code_seq', fresh.length)).map(
      n => `PAT-${new Date(now.getTime() + VN).getUTCFullYear()}-${String(n).padStart(5, '0')}`,
    ),
  ].sort();
  const ordered = came
    .filter(p => p.since && !p.keep)
    .sort((a, b) => a.since!.getTime() - b.since!.getTime());
  const olds = ordered.filter(p => !p.isNew);
  // Two steps, so no code is taken twice on the way.
  await tx.$executeRaw`UPDATE patients p SET code = 'T' || x.n FROM (SELECT id, row_number() OVER () n FROM patients WHERE id = ANY(${olds.map(p => p.id)}::uuid[])) x WHERE p.id = x.id`;
  ordered.forEach((p, i) => (p.code = codes[i]));

  const details = (p: Person) => {
    const q = randomFrom(`person-${p.id}`);
    const age = ageOn(p.dob, today);
    const [district, streets] = q.pick(PLACES);
    const lane = q.chance(0.35) ? `/${q.int(2, 48)}` : '';
    p.chronic = illnessFor(q, age);
    const words = p.fullName.split(' ');
    const mail = `${ascii(words[words.length - 1])}.${ascii(words[0])}${String(p.dob.getUTCFullYear()).slice(2)}${q.int(1, 99)}@example.com`;
    const parent =
      age < 18
        ? q.chance(0.7)
          ? `${q.pick(['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Võ'])} ${q.pick(NAMES.adultF)} (mẹ)`
          : `${words[0]} ${q.pick(NAMES.adultM)} (bố)`
        : null;
    return {
      occupation: jobFor(q, age, p.male),
      address: `${q.int(3, 480)}${lane} ${q.pick(streets)}, ${district}`,
      email: age >= 18 && q.chance(age < 45 ? 0.45 : 0.18) ? mail : null,
      chronicDiseases: p.chronic,
      currentMedications: p.chronic.map(c => MEDICINE[c]),
      ...(parent
        ? {
            contactPersonName: parent,
            contactPersonPhone: q.pick(PREFIXES) + String(q.int(0, 9_999_999)).padStart(7, '0'),
          }
        : { contactPersonName: null, contactPersonPhone: null }),
    };
  };
  await insertAll(fresh, part =>
    tx.patient.createMany({
      data: part.map(p => ({
        id: p.id,
        code: p.code,
        fullName: p.fullName,
        dob: p.dob,
        gender: p.male ? ('MALE' as const) : ('FEMALE' as const),
        primaryPhone: p.phone,
        allergies: p.allergies,
        notes: NOTE,
        createdAt: p.since!,
        createdBy: reception[0],
        ...details(p),
      })),
    }),
  );
  for (const p of came.filter(x => !x.isNew)) {
    await tx.patient.update({
      where: { id: p.id },
      data: { code: p.code, ...(p.since ? { createdAt: p.since } : {}), ...details(p) },
    });
  }
  // Registered but never seen nor booked: not worth showing.
  await tx.patient.updateMany({
    where: { id: { in: never.map(p => p.id) } },
    data: { deletedAt: now },
  });

  const demoIdsNow = came.map(p => p.id);

  // ------------------------------------------------------------ write the visits
  for (const a of out.appt) await tx.appointment.update({ where: { id: a.id }, data: a.data });
  await insertAll(out.apptServices, data =>
    tx.appointmentService.createMany({ data, skipDuplicates: true }),
  );
  for (const e of out.enc) await tx.encounter.update({ where: { id: e.id }, data: e.data });
  await tx.$executeRaw`UPDATE dentist_reviews v SET patient_id = e.patient_id FROM encounters e WHERE e.id = v.encounter_id AND v.patient_id <> e.patient_id`;
  await insertAll(out.notes, data => tx.clinicalNote.createMany({ data }));
  await insertAll(out.plans, data => tx.treatmentPlan.createMany({ data }));
  await insertAll(out.planItems, data => tx.treatmentPlanItem.createMany({ data }));
  await insertAll(out.treatments, data => tx.treatment.createMany({ data }));
  await insertAll(out.rx, data => tx.prescription.createMany({ data }));
  await insertAll(out.rxLines, data => tx.prescriptionLine.createMany({ data }));

  // Invoice numbers follow the day they were made; numbers no longer used stay free.
  const reuse = invoices.map(i => i.code).sort();
  const missing = out.invoices.length - reuse.length;
  const year = new Date(now.getTime() + VN).getUTCFullYear();
  for (const n of await nextval(tx, 'invoice_code_seq', Math.max(0, missing)))
    reuse.push(`INV-${year}-${String(n).padStart(6, '0')}`);
  out.invoices.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime());
  out.invoices.forEach((inv, i) => {
    inv.code = reuse[i];
    inv.outstandingAmount = inv.total - inv.paidAmount;
    inv.status = inv.paidAmount >= inv.total ? 'PAID' : inv.paidAmount > 0 ? 'PARTIAL' : 'ISSUED';
  });
  await insertAll(out.invoices, data => tx.invoice.createMany({ data }));
  await insertAll(out.items, data => tx.invoiceItem.createMany({ data }));
  await insertAll(out.payments, data => tx.payment.createMany({ data }));

  await frontDesk(tx, now, today, reception, demoIdsNow);
  await staffFiles(tx, firstDay, today);
  await stockAndExpenses(tx, now, firstDay, today, admins[0].id, reception[0]);
  console.log(
    `✓ ${slots.length} lịch hẹn viết lại theo ${out.plans.length} kế hoạch điều trị và các ca khám; ` +
      `${came.length} bệnh nhân (${fresh.length} mới)`,
  );
}

// ---------------------------------------------------------------- the front desk's lists
/** Calls about agreed treatment, recalls, the waitlist and online requests. */
async function frontDesk(tx: Tx, now: Date, today: number, reception: string[], ids: string[]) {
  const r = randomFrom('front-desk');
  const deskHours = (day: number) => atDay(day, r.int(8 * 60 + 30, 17 * 60 + 30));
  const lastWorkday = (day: number) => (weekday(day) === 0 ? day - 1 : day);

  // Agreed treatment with nothing booked: called within weeks, or it ends.
  const waiting = await tx.treatmentPlan.findMany({
    where: { patientId: { in: ids }, status: { in: ['ACCEPTED', 'IN_PROGRESS'] } },
    orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      patientId: true,
      acceptedAt: true,
      createdAt: true,
      items: { select: { doneAt: true } },
    },
  });
  const nextVisit = new Map<string, Date>();
  for (const a of await tx.appointment.findMany({
    where: {
      patientId: { in: ids },
      deletedAt: null,
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      startAt: { gt: now },
    },
    orderBy: { startAt: 'asc' },
    select: { patientId: true, startAt: true },
  })) {
    if (!nextVisit.has(a.patientId)) nextVisit.set(a.patientId, a.startAt);
  }
  const contacts: Prisma.TreatmentPlanContactCreateManyInput[] = [];
  let ended = 0;
  for (const p of waiting) {
    if (nextVisit.has(p.patientId)) continue;
    const from = dayNo(
      p.items.reduce<Date>(
        (last, x) => (x.doneAt && x.doneAt > last ? x.doneAt : last),
        p.acceptedAt ?? p.createdAt,
      ),
    );
    const stops = today - from > 32;
    const calls = stops ? 2 : Math.min(2, Math.floor((today - from) / 8));
    for (let i = 0; i < calls; i++) {
      const at = deskHours(lastWorkday(from + 8 + i * r.int(7, 10)));
      if (at >= now) continue;
      contacts.push({
        planId: p.id,
        channel: r.pick(['PHONE', 'PHONE', 'ZALO']),
        outcome: stops && i === calls - 1 ? 'DECLINED' : r.pick(['CALL_BACK', 'UNREACHABLE']),
        contactedAt: at,
        createdBy: r.pick(reception),
      });
    }
    if (stops) {
      ended++;
      await tx.treatmentPlan.update({
        where: { id: p.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: deskHours(lastWorkday(from + 26)),
          cancelReason: r.pick([
            'Bệnh nhân đi làm xa, chưa quay lại được',
            'Chuyển điều trị gần nhà',
            'Chưa sắp xếp được chi phí',
            'Gọi hai lần, bệnh nhân xin dừng',
          ]),
        },
      });
    }
  }
  await tx.treatmentPlanContact.createMany({ data: contacts });

  // Recalls: the clinic asks patients back six months after a cleaning.
  if (!(await tx.service.count({ where: { recallIntervalMonths: { not: null } } })))
    await tx.service.updateMany({ where: { code: 'CAO_VOI' }, data: { recallIntervalMonths: 6 } });
  const cleaned = await tx.treatment.findMany({
    where: {
      deletedAt: null,
      service: { recallIntervalMonths: { gt: 0 } },
      encounter: { status: 'COMPLETED', patientId: { in: ids } },
    },
    orderBy: { encounter: { closedAt: 'asc' } },
    select: {
      serviceId: true,
      encounterId: true,
      service: { select: { recallIntervalMonths: true } },
      encounter: { select: { patientId: true, closedAt: true, startedAt: true } },
    },
  });
  const kept = new Set(
    (
      await tx.recall.findMany({
        where: { patientId: { in: ids } },
        select: { patientId: true, serviceId: true },
      })
    ).map(x => `${x.patientId}|${x.serviceId}`),
  );
  const mails = new Map(
    (
      await tx.patient.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } })
    ).map(p => [p.id, p.email]),
  );
  const open = new Map<string, Prisma.RecallCreateManyInput>();
  const recalls: Prisma.RecallCreateManyInput[] = [];
  for (const t of cleaned) {
    const { patientId, closedAt, startedAt } = t.encounter;
    const key = `${patientId}|${t.serviceId}`;
    if (kept.has(key)) continue;
    const at = closedAt ?? startedAt;
    const before = open.get(key);
    if (before) {
      if (before.sourceEncounterId === t.encounterId) continue;
      Object.assign(before, {
        status: 'DONE',
        resolvedByEncounterId: t.encounterId,
        closedAt: at,
      });
    }
    const row: Prisma.RecallCreateManyInput = {
      patientId,
      serviceId: t.serviceId!,
      sourceEncounterId: t.encounterId,
      dueDate: new Date(
        `${addMonthsToDate(clinicDateOnly(at), t.service!.recallIntervalMonths!)}T00:00:00Z`,
      ),
      status: 'PENDING',
      createdAt: at,
    };
    open.set(key, row);
    recalls.push(row);
  }
  for (const row of open.values()) {
    const due = Math.floor((row.dueDate as Date).getTime() / DAY);
    const late = today - due;
    const booked = nextVisit.has(row.patientId);
    if (late > 0 && mails.get(row.patientId)) row.emailedAt = atDay(due, 9 * 60 + 10);
    if (late < 2 && !(booked && late > -14)) continue;
    const called = deskHours(lastWorkday(Math.min(today - 1, due + r.int(1, 6))));
    const by = {
      contactAttempts: 1,
      lastContactAt: called,
      lastContactBy: r.pick(reception),
    };
    if (booked) Object.assign(row, by, { status: 'BOOKED', lastContactResult: 'BOOKED' });
    else if (late > 18)
      // Called twice by now: they came back, moved on, or asked for a later date.
      Object.assign(
        row,
        by,
        r.chance(0.7)
          ? {
              status: 'DISMISSED',
              contactAttempts: 2,
              closedAt: called,
              lastContactResult: 'DISMISSED',
              lastContactNote: r.pick([
                'Đã làm ở nơi khác',
                'Chuyển nhà, không đi được',
                'Bệnh nhân chưa có nhu cầu',
              ]),
            }
          : {
              status: 'POSTPONED',
              lastContactResult: 'POSTPONED',
              postponedUntil: new Date((today + r.int(-1, 9)) * DAY),
              lastContactNote: r.pick(['Hẹn gọi lại sau Tết Dương lịch', 'Đang đi công tác']),
            },
      );
    else if (late > 5) Object.assign(row, by, { lastContactResult: 'UNREACHABLE' });
  }
  await insertAll(recalls, data => tx.recall.createMany({ data }));

  // Waitlist: booked, but would like to come sooner.
  const later = await tx.appointment.findMany({
    where: {
      patientId: { in: ids },
      deletedAt: null,
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      source: { not: 'ONLINE' },
      startAt: { gte: atDay(today + 6, 0), lt: atDay(today + 16, 0) },
      createdAt: { lt: atDay(today - 1, 0) },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    distinct: ['patientId'],
    take: 40,
    select: {
      patientId: true,
      dentistId: true,
      startAt: true,
      createdAt: true,
      services: { select: { serviceId: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
    },
  });
  const wishes: Array<[string, string]> = [
    ['Đang ê buốt, muốn khám sớm hơn nếu có giờ trống', 'ANY'],
    ['Chỉ rảnh sau 16 giờ', 'PM'],
    ['Sắp đi công tác, xin dời sớm', 'AM'],
    ['Gọi trước 30 phút là tới được', 'ANY'],
  ];
  const wait = later.filter(a => a.services[0]?.serviceId).slice(0, wishes.length);
  await tx.waitlistEntry.createMany({
    data: wait.map((a, i) => ({
      patientId: a.patientId,
      serviceId: a.services[0].serviceId!,
      dentistId: i % 2 ? a.dentistId : null,
      fromDate: new Date(today * DAY),
      toDate: new Date((dayNo(a.startAt) - 1) * DAY),
      period: wishes[i][1],
      note: wishes[i][0],
      createdAt: [add(a.createdAt, 3), now].reduce((x, y) => (x < y ? x : y)),
    })),
  });

  // Online visits of the last weeks came in as requests; a few still wait.
  const online = await tx.appointment.findMany({
    where: {
      patientId: { in: ids },
      deletedAt: null,
      source: 'ONLINE',
      createdAt: { gte: atDay(today - 30, 0) },
      bookingRequest: null,
    },
    orderBy: { createdAt: 'asc' },
    include: {
      patient: true,
      services: { select: { serviceId: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
    },
  });
  const ref = () =>
    'GS-' + Array.from({ length: 10 }, () => r.pick([...'0123456789ABCDEF'])).join('');
  const hash = () => (OUR_REQUEST + randomUUID() + randomUUID()).slice(0, 64);
  const requests: Prisma.BookingRequestCreateManyInput[] = [];
  for (const a of online) {
    const p = a.patient;
    const phone = p.primaryPhone ?? p.contactPersonPhone;
    if (!phone || !a.services[0]?.serviceId) continue;
    const sent = add(a.createdAt, -r.int(3, 25));
    requests.push({
      referenceCode: ref(),
      accessTokenHash: hash(),
      fullName: p.fullName,
      dob: p.dob,
      gender: p.gender,
      phone,
      email: p.email,
      contactPersonName: p.contactPersonName,
      contactPersonPhone: p.contactPersonPhone,
      serviceId: a.services[0].serviceId,
      preferredDentistId: a.dentistId,
      requestedStartAt: a.startAt,
      reason: a.reason,
      status: 'CONFIRMED',
      patientId: p.id,
      appointmentId: a.id,
      handledBy: r.pick(reception),
      consentedAt: sent,
      notificationSentAt: p.email ? a.createdAt : null,
      staffRemindedAt: a.createdAt,
      createdAt: sent,
      updatedAt: a.createdAt,
    });
  }

  // Still open: times that are free, over a week ahead.
  const dentists = await tx.dentistProfile.findMany({
    where: { acceptsOnlineBooking: true, practiceStatus: 'ACTIVE', deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { userId: true },
  });
  const bookable = new Map(
    (
      await tx.service.findMany({
        where: {
          isActive: true,
          code: { in: ['KHAM_TQ', 'CAO_VOI', 'TRAM_COMPOSITE', 'TAY_TRANG'] },
        },
      })
    ).map(s => [s.code, s]),
  );
  const asks = [
    ['Nguyễn Thị Hải Yến', '1994-03-18', 'FEMALE', 'KHAM_TQ', 'Hay chảy máu nướu khi đánh răng'],
    [
      'Phan Trọng Nhân',
      '1987-11-02',
      'MALE',
      'CAO_VOI',
      'Lấy cao răng định kỳ, lần cuối cách đây 1 năm',
    ],
    ['Lê Hoàng Phúc', '2001-06-25', 'MALE', 'KHAM_TQ', 'Răng khôn hàm dưới bên phải hay sưng'],
    ['Trần Thị Bảo Châu', '1990-08-09', 'FEMALE', 'CAO_VOI', 'Muốn khám và lấy cao răng trước Tết'],
  ] as const;
  const used = new Set(
    (await tx.patient.findMany({ where: { deletedAt: null }, select: { primaryPhone: true } })).map(
      p => p.primaryPhone,
    ),
  );
  const days = Array.from({ length: 8 }, (_, i) => clinicDateOnly(atDay(today + 8 + i, 720)));
  const keys = dentists.flatMap(d => days.map(date => ({ dentistId: d.userId, date })));
  const calendars = await loadDayCalendars(tx, keys, { withBookings: true });
  for (const [i, [fullName, dob, gender, code, reason]] of asks.entries()) {
    const service = bookable.get(code);
    if (!service || !dentists.length) continue;
    const minutes = service.defaultDurationMin;
    const dentistId = dentists[i % dentists.length].userId;
    const starts = days.flatMap(date => {
      const cal = calendars.get(dayKey(dentistId, date));
      return cal
        ? freeSlots(cal, minutes, 30, now, {
            beforeMin: service.bufferBeforeMin,
            afterMin: service.bufferAfterMin,
          })
            .map(t => atClinicTime(date, t))
            .filter(t => minuteOf(t) >= 8 * 60 && minuteOf(t) <= 18 * 60)
        : [];
    });
    if (!starts.length) continue;
    const requestedStartAt = starts[(i * 7) % starts.length];
    let phone = '';
    while (!phone || used.has(phone))
      phone = r.pick(PREFIXES) + String(r.int(0, 9_999_999)).padStart(7, '0');
    used.add(phone);
    const sent = add(now, -(i < 2 ? r.int(4, 22) : r.int(20, 34) * 60));
    const declined = i === 3;
    const proposed = i === 2;
    requests.push({
      referenceCode: ref(),
      accessTokenHash: hash(),
      fullName,
      dob: new Date(dob),
      gender,
      phone,
      serviceId: service.id,
      preferredDentistId: dentistId,
      requestedStartAt,
      reason,
      status: declined ? 'CANCELLED' : proposed ? 'PROPOSED' : 'PENDING_REVIEW',
      ...(proposed
        ? {
            proposedStartAt: starts[(i * 7 + 3) % starts.length],
            proposedDentistId: dentistId,
            responseMessage: 'Giờ bạn chọn bác sĩ có ca dài, phòng khám đề xuất giờ gần nhất.',
            handledBy: reception[0],
          }
        : {}),
      ...(declined
        ? { patientMessage: 'Tôi bận, xin hủy giúp.', patientCancelledAt: add(sent, 95) }
        : {}),
      consentedAt: sent,
      // Set, so no reminder email goes to the staff for these.
      staffRemindedAt: now,
      createdAt: sent,
      updatedAt: declined ? add(sent, 95) : sent,
    });
  }
  await insertAll(requests, data => tx.bookingRequest.createMany({ data }));
  console.log(
    `✓ Lễ tân: ${contacts.length} lượt gọi về kế hoạch (${ended} kế hoạch dừng), ` +
      `${recalls.length} lượt nhắc tái khám, ${wait.length} người chờ, ${requests.length} yêu cầu đặt lịch`,
  );
}

/**
 * Demo accounts were made the day the site was set up: long after "their" first
 * visits. The 24-hour days opened for a rehearsal (seed-demo-defense.ts) end once
 * over, or they stretch the chair-use chart to midnight.
 */
async function staffFiles(tx: Tx, firstDay: number, today: number) {
  await tx.scheduleOverride.updateMany({
    where: {
      reason: 'Ca demo bảo vệ đồ án',
      deletedAt: null,
      date: { lt: new Date(today * DAY) },
    },
    data: { deletedAt: new Date() },
  });
  // prettier-ignore
  const FILES: Record<string, [hired: string, born: string, gender: 'MALE' | 'FEMALE', phone: string]> = {
    'bacsi1@demo.gensmile.online': ['2019-03-04', '1985-05-12', 'MALE', '0903118246'],
    'bacsi2@demo.gensmile.online': ['2020-07-01', '1990-09-27', 'FEMALE', '0918452307'],
    'bacsi3@demo.gensmile.online': ['2021-02-22', '1992-01-15', 'MALE', '0937260581'],
    'bacsi4@demo.gensmile.online': ['2022-05-16', '1994-11-03', 'FEMALE', '0976031864'],
    'letan1@demo.gensmile.online': ['2022-09-05', '1998-04-20', 'FEMALE', '0389174625'],
    'letan2@demo.gensmile.online': ['2024-03-11', '2000-08-08', 'MALE', '0357406918'],
  };
  const rows = await tx.employee.findMany({
    where: { deletedAt: null, user: { email: { in: Object.keys(FILES) } } },
    include: { user: { select: { email: true } } },
  });
  for (const e of rows) {
    const [hired, born, gender, phone] = FILES[e.user!.email];
    await tx.employee.update({
      where: { id: e.id },
      data: {
        ...(e.hireDate.getTime() / DAY > firstDay ? { hireDate: new Date(hired) } : {}),
        dob: e.dob ?? new Date(born),
        gender: e.gender ?? gender,
        phone: e.phone ?? phone,
        email: e.email ?? e.user!.email,
      },
    });
  }
}

// ---------------------------------------------------------------- stock and running costs
/** What the dentists use up in a month of each kind of item, against its minimum. */
async function stockAndExpenses(
  tx: Tx,
  now: Date,
  firstDay: number,
  today: number,
  admin: string,
  clerk: string,
) {
  const OPENING = 'Nhập kho đầu kỳ';
  const BUY = 'Nhập hàng theo đơn đặt tháng';
  const USE = 'Xuất dùng tuần';
  const months: Array<{ y: number; m: number; first: number; last: number }> = [];
  for (let d = new Date(firstDay * DAY); d.getTime() <= today * DAY;) {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const first = Date.UTC(y, m, 1) / DAY;
    months.push({ y, m: m + 1, first, last: Date.UTC(y, m + 1, 1) / DAY - 1 });
    d = new Date(Date.UTC(y, m + 1, 1));
  }
  const bought = new Map<string, number>();
  const items = await tx.inventoryItem.findMany({
    where: { deletedAt: null },
    include: { movements: { select: { reason: true } }, category: { select: { name: true } } },
  });
  let low = 0;
  for (const it of items) {
    const ours = (x: string | null) => !!x && [OPENING, BUY, USE].some(k => x.startsWith(k));
    if (it.movements.some(m => !ours(m.reason))) continue;
    await tx.stockMovement.deleteMany({ where: { inventoryItemId: it.id } });
    const q = randomFrom(`stock-${it.sku}`);
    const min = Math.max(1, Number(it.minStockLevel));
    const cost = Number(it.costPrice ?? 0);
    const weekly = Math.max(1, Math.round((min * q.int(20, 45)) / 100));
    const pace = min <= 3 ? 2 : 1; // small stocks move every other week
    let qty = Math.round(min * (q.int(20, 32) / 10));
    const rows: Prisma.StockMovementCreateManyInput[] = [];
    const move = (type: 'STOCK_IN' | 'STOCK_OUT', diff: number, reason: string, when: Date) => {
      rows.push({
        inventoryItemId: it.id,
        type,
        refType: 'MANUAL',
        quantityBefore: dec(qty),
        quantityAfter: dec(qty + diff),
        diff: dec(diff),
        reason,
        performedBy: clerk,
        performedAt: when,
      });
      qty += diff;
    };
    const openWith = qty;
    qty = 0;
    move('STOCK_IN', openWith, OPENING, atDay(firstDay - 2, 9 * 60 + q.int(0, 60)));
    let week = 0;
    const wantLow = q.chance(0.12);
    for (let d = firstDay; d < today; d++) {
      if (weekday(d) === 6) {
        week++;
        // A shelf runs low, it is not left empty.
        const use = Math.min(qty - Math.ceil(min * 0.35), Math.max(1, weekly + q.int(-1, 1)));
        if (week % pace === 0 && use > 0)
          move('STOCK_OUT', -use, `${USE} ${week}`, atDay(d, 18 * 60 + q.int(0, 45)));
      }
      const buyDay = weekday(d) === 2 && qty <= min * 1.4;
      if (buyDay && !(wantLow && today - d < 50)) {
        const n = Math.round(min * (q.int(18, 30) / 10));
        const date = new Date(d * DAY);
        move(
          'STOCK_IN',
          n,
          `${BUY} ${date.getUTCMonth() + 1}/${date.getUTCFullYear()}`,
          atDay(d, 10 * 60 + q.int(0, 90)),
        );
        const k = `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}`;
        bought.set(k, (bought.get(k) ?? 0) + n * cost);
      }
    }
    if (qty < min) low++;
    await tx.stockMovement.createMany({ data: rows });
    await tx.inventoryItem.update({ where: { id: it.id }, data: { quantityOnHand: dec(qty) } });
  }

  // Seeded expenses carry one of these texts; anything typed by hand stays.
  const old = await tx.expense.findMany({
    where: { notes: NOTE },
    select: { id: true, code: true },
  });
  const byText = await tx.expense.findMany({
    where: {
      OR: [
        ...['Tiền thuê mặt bằng tháng', 'Tiền điện', 'Tiền nước, internet', 'Mua vật tư tiêu hao'],
        ...['Quảng cáo Facebook', 'Lương nhân viên và thù lao bác sĩ', 'Thanh toán labo răng sứ'],
        ...['Đóng BHXH, BHYT', 'Internet, điện thoại, tổng đài', 'Thu gom rác thải y tế, giặt là'],
        ...['Phí ngân hàng', 'Giấy in, văn phòng phẩm', 'Vật tư, thuốc, vật liệu nhập kho'],
        'Bảo trì ghế nha, máy nén khí',
      ].map(s => ({ description: { startsWith: s } })),
    },
    select: { id: true, code: true },
  });
  const gone = new Map([...old, ...byText].map(e => [e.id, e.code]));
  await tx.expenseAudit.deleteMany({ where: { expenseId: { in: [...gone.keys()] } } });
  await tx.expense.deleteMany({ where: { id: { in: [...gone.keys()] } } });
  const cats = new Map((await tx.expenseCategory.findMany()).map(c => [c.name, c.id]));
  const lab = await tx.$queryRaw<Array<{ k: string; n: number }>>`
    SELECT to_char(e.started_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-FMMM') k,
           sum(t.unit_price * t.quantity)::float8 n
    FROM treatments t JOIN encounters e ON e.id = t.encounter_id JOIN services s ON s.id = t.service_id
    WHERE t.deleted_at IS NULL AND (s.code LIKE 'MAO_%' OR s.code IN ('MAT_DAN_SU','HAM_THAO_LAP','INLAY_ONLAY','CN_KHAY_TRONG')) GROUP BY 1`;
  const income = await tx.$queryRaw<Array<{ k: string; n: number }>>`
    SELECT to_char(paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-FMMM') k, sum(amount)::float8 n
    FROM payments WHERE status = 'COMPLETED' AND kind = 'PAYMENT' GROUP BY 1`;
  const sumOf = (rows: Array<{ k: string; n: number }>, k: string) =>
    rows.find(x => x.k === k)?.n ?? 0;
  const round = (n: number, to: number) => Math.round(n / to) * to;
  const rows: Array<{ day: number; text: string; amount: number; cat: string }> = [];
  for (const [i, { y, m, first, last }] of months.entries()) {
    const q = randomFrom(`cost-${y}-${m}`);
    const label = `tháng ${m}/${y}`;
    const k = `${y}-${m}`;
    const hot = m >= 4 && m <= 10 ? 1.25 : 1;
    const put = (day: number, cat: string, text: string, amount: number) =>
      rows.push({ day: first + day - 1, cat, text, amount });
    put(5, 'Thuê mặt bằng', `Tiền thuê mặt bằng ${label}`, 45_000_000);
    if (i > 0) {
      const prev = months[i - 1];
      const before = sumOf(income, `${prev.y}-${prev.m}`);
      put(
        7,
        'Lương & phụ cấp',
        `Lương nhân viên và thù lao bác sĩ tháng ${prev.m}/${prev.y}`,
        round(48_000_000 + before * 0.27, 10_000),
      );
      put(
        12,
        'Labo phục hình',
        `Thanh toán labo răng sứ, hàm giả tháng ${prev.m}/${prev.y}`,
        round(sumOf(lab, `${prev.y}-${prev.m}`) * 0.28, 10_000),
      );
      put(
        10,
        'Điện nước',
        `Tiền điện nước kỳ ${prev.m}/${prev.y}`,
        round(q.int(6_800_000, 8_300_000) * hot, 1000),
      );
    }
    put(20, 'Bảo hiểm xã hội', `Đóng BHXH, BHYT ${label}`, 11_830_000);
    put(8, 'Internet & điện thoại', `Internet, điện thoại, tổng đài ${label}`, 1_265_000);
    put(
      2,
      'Marketing & quảng cáo',
      `Quảng cáo Facebook, Google ${label}`,
      round(q.int(9_000_000, 16_000_000), 100_000),
    );
    put(
      28,
      'Vệ sinh & rác thải y tế',
      `Thu gom rác thải y tế, giặt là ${label}`,
      round(q.int(2_100_000, 2_700_000), 10_000),
    );
    put(28, 'Phí ngân hàng & POS', `Phí ngân hàng ${label}`, round(q.int(280_000, 520_000), 1000));
    put(
      15,
      'Văn phòng phẩm',
      `Giấy in, văn phòng phẩm, nước uống ${label}`,
      round(q.int(650_000, 1_350_000), 5000),
    );
    const goods = round(bought.get(k) ?? 0, 1000);
    if (goods) put(25, 'Vật tư tiêu hao', `Vật tư, thuốc, vật liệu nhập kho ${label}`, goods);
    if (m % 3 === 0)
      put(
        18,
        'Bảo trì thiết bị',
        `Bảo trì ghế nha, máy nén khí quý ${Math.ceil(m / 3)}/${y}`,
        4_500_000,
      );
    void last;
  }
  const due = rows
    .filter(x => x.day < today && x.amount > 0 && cats.has(x.cat))
    .sort((a, b) => a.day - b.day);
  const codes = [...gone.values()].filter(c => /^EXP-\d{4}-\d{6}$/.test(c)).sort();
  for (const n of await nextval(tx, 'expense_code_seq', Math.max(0, due.length - codes.length)))
    codes.push(
      `EXP-${new Date(now.getTime() + VN).getUTCFullYear()}-${String(n).padStart(6, '0')}`,
    );
  await tx.expense.createMany({
    data: due.map((x, i) => ({
      code: codes[i],
      amount: dec(x.amount),
      description: x.text,
      expenseDate: new Date(x.day * DAY),
      status: 'APPROVED' as const,
      categoryId: cats.get(x.cat)!,
      createdBy: admin,
      createdAt: atDay(x.day, 16 * 60 + (i % 50)),
    })),
  });
  console.log(
    `✓ Kho: ${items.length} mặt hàng, ${low} dưới mức tối thiểu; ${due.length} khoản chi phí`,
  );
}

async function main() {
  const t = Date.now();
  await prisma.$transaction(tx => rebuild(tx), { maxWait: 20_000, timeout: 15 * 60_000 });
  console.log(`✓ ${await seedDemoCharts(prisma)} sơ đồ răng`);
  console.log(`  (${Math.round((Date.now() - t) / 1000)} giây)`);
}

if (require.main === module)
  main()
    .catch(e => {
      console.error(e instanceof Error ? e.message : e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
