/**
 * Dọn những chỗ lộ ra trên trang đặt lịch trước buổi bảo vệ, chạy lại an toàn:
 *
 * 1. Giờ làm của bác sĩ ngoài 08:00–19:00 (còn lại từ lần thử 24/24) được cắt về
 *    giờ phòng khám, áp dụng từ hôm nay: ngày đã qua giữ giờ cũ để tính lương.
 * 2. Bác sĩ còn tên tạm kiểu "Bs1" được đổi tên.
 * 3. Dịch vụ cạo vôi chuyển về nhóm "Dự phòng & nha chu", lấy lại tên và giá
 *    của danh mục gốc; nhóm thừa đã trống thì xóa.
 * 4. Bác sĩ chưa có ảnh được gắn chân dung minh họa (prisma/demo-portraits,
 *    hình vẽ, không phải ảnh người thật). Ảnh đã tải lên giữ nguyên.
 *
 *   từ backend:  npx ts-node --transpile-only prisma/seed-demo-polish.ts
 *   trên VPS:    bash scripts/demo-polish-vps.sh
 *
 *   DEMO_CHECK=1            chỉ in những gì sẽ đổi
 *   DEMO_DENTIST_NAME       tên mới cho "Bs1" (mặc định BS. Trần Thu Hà)
 *   DEMO_SCALING_PRICE      giá cạo vôi (mặc định 450000)
 *   DEMO_HOURS_FROM         ngày áp dụng giờ mới (mặc định hôm nay; ngày cũ hơn
 *                           thì sửa cả giờ công đã tính từ ngày đó)
 */
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const prisma = new PrismaClient();
const CHECK = process.env.DEMO_CHECK === '1';
const NOTE = 'Dữ liệu mẫu (demo)';
const KEEP_PHONE = process.env.DEMO_PATIENT?.trim() || '0909869678';
const OPEN = 8 * 60;
const CLOSE = 19 * 60;
const DAY_MS = 86_400_000;
const VN_MS = 7 * 3_600_000;

const MALE = ['Trần Tuấn Anh', 'Lê Quang Huy', 'Nguyễn Minh Khoa'];
const FEMALE = ['Trần Thu Hà', 'Phạm Ngọc Anh', 'Vũ Hoài An', 'Đỗ Thanh Mai'];
const NEW_NAMES = ['BS. Trần Thu Hà', 'BS. Vũ Hoài An', 'BS. Đỗ Thanh Mai'];

const bare = (name: string) => name.replace(/^\s*(ThS\.?\s*)?(BS|Bs)\.?\s+/, '').trim();
const timeMin = (t: Date) => t.getUTCHours() * 60 + t.getUTCMinutes();
const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const pgTime = (min: number) => new Date(`1970-01-01T${hhmm(min)}:00Z`);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

async function fixHours(now: Date) {
  const today = new Date(`${dayKey(new Date(now.getTime() + VN_MS))}T00:00:00Z`);
  const wanted = process.env.DEMO_HOURS_FROM?.trim();
  if (wanted && !/^\d{4}-\d{2}-\d{2}$/.test(wanted))
    throw new Error(`DEMO_HOURS_FROM phải có dạng YYYY-MM-DD, nhận "${wanted}"`);
  const from = wanted ? new Date(`${wanted}T00:00:00Z`) : today;
  const dentists = await prisma.dentistProfile.findMany({
    where: { deletedAt: null },
    select: { userId: true, user: { select: { fullName: true } } },
  });
  const names = new Map(dentists.map(d => [d.userId, d.user.fullName]));
  const rows = await prisma.workingSchedule.findMany({
    where: {
      deletedAt: null,
      dentistId: { in: [...names.keys()] },
      OR: [{ validTo: null }, { validTo: { gte: from } }],
    },
    orderBy: [{ dentistId: 'asc' }, { dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });

  const touched = new Set<string>();
  for (const r of rows) {
    const start = timeMin(r.startTime);
    const end = timeMin(r.endTime);
    const newStart = Math.max(start, OPEN);
    const newEnd = Math.min(end, CLOSE);
    if (newStart === start && newEnd === end) continue;
    touched.add(r.dentistId);
    const empty = newEnd <= newStart;
    console.log(
      `✓ Giờ làm ${names.get(r.dentistId)} ${WEEKDAYS[r.dayOfWeek % 7]}: ` +
        `${hhmm(start)}–${hhmm(end)} → ${empty ? 'kết thúc ca' : `${hhmm(newStart)}–${hhmm(newEnd)}`}`,
    );
    if (CHECK) continue;
    const times = { startTime: pgTime(newStart), endTime: pgTime(newEnd) };
    await prisma.$transaction(async tx => {
      if (r.validFrom >= from) {
        await tx.workingSchedule.update({
          where: { id: r.id },
          data: empty ? { deletedAt: now } : times,
        });
        return;
      }
      // Keep the past as it was worked: end the old row, start a new one.
      await tx.workingSchedule.update({
        where: { id: r.id },
        data: { validTo: new Date(from.getTime() - DAY_MS) },
      });
      if (!empty) {
        await tx.workingSchedule.create({
          data: {
            dentistId: r.dentistId,
            dayOfWeek: r.dayOfWeek,
            ...times,
            slotDurationMin: r.slotDurationMin,
            validFrom: from,
            validTo: r.validTo,
            isPaidShift: r.isPaidShift,
            shiftType: r.shiftType,
            createdBy: r.createdBy,
          },
        });
      }
    });
  }
  if (!touched.size) console.log('✓ Giờ làm: mọi ca đã nằm trong 08:00–19:00');

  // Visits left outside the new hours would show as "affected appointments".
  const upcoming = await prisma.appointment.findMany({
    where: {
      deletedAt: null,
      dentistId: { in: [...touched] },
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      startAt: { gt: now },
    },
    select: {
      id: true,
      dentistId: true,
      startAt: true,
      endAt: true,
      patient: { select: { fullName: true, notes: true, primaryPhone: true } },
    },
    orderBy: { startAt: 'asc' },
  });
  const clinicMin = (d: Date) => timeMin(new Date(d.getTime() + VN_MS));
  const outside = upcoming.filter(a => clinicMin(a.startAt) < OPEN || clinicMin(a.endAt) > CLOSE);
  const sample = outside.filter(
    a => a.patient.notes === NOTE && a.patient.primaryPhone !== KEEP_PHONE,
  );
  if (sample.length) {
    console.log(`✓ Bỏ ${sample.length} lịch mẫu sắp tới nằm ngoài giờ làm`);
    if (!CHECK)
      await prisma.appointment.updateMany({
        where: { id: { in: sample.map(a => a.id) } },
        data: { deletedAt: now },
      });
  }
  for (const a of outside.filter(x => !sample.includes(x))) {
    const at = new Date(a.startAt.getTime() + VN_MS).toISOString().slice(0, 16).replace('T', ' ');
    console.log(
      `! Lịch ngoài giờ cần xem tay: ${at} ${a.patient.fullName} (${names.get(a.dentistId)})`,
    );
  }
}

async function renameDentists() {
  const dentists = await prisma.dentistProfile.findMany({
    where: { deletedAt: null },
    select: { userId: true, employeeId: true, user: { select: { fullName: true } } },
  });
  const temporary = dentists.filter(d => /^\s*(bs|bác sĩ)\.?\s*\d+\s*$/i.test(d.user.fullName));
  if (!temporary.length) {
    console.log('✓ Tên bác sĩ: không còn tên tạm');
    return;
  }
  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    select: { fullName: true },
  });
  const taken = new Set(users.map(u => bare(u.fullName).toLowerCase()));
  const asked = process.env.DEMO_DENTIST_NAME?.trim();
  const free = [...(asked ? [asked] : []), ...NEW_NAMES].filter(
    n => !taken.has(bare(n).toLowerCase()),
  );
  for (const d of temporary) {
    const name = free.shift();
    if (!name) throw new Error('Hết tên gợi ý: đặt DEMO_DENTIST_NAME="BS. Họ Tên"');
    console.log(`✓ Đổi tên bác sĩ "${d.user.fullName}" → "${name}"`);
    if (CHECK) continue;
    await prisma.$transaction([
      prisma.employee.update({ where: { id: d.employeeId }, data: { fullName: name } }),
      prisma.user.update({ where: { id: d.userId }, data: { fullName: name } }),
    ]);
  }
}

async function fixScaling(now: Date) {
  const service = await prisma.service.findUnique({
    where: { code: 'CAO_VOI' },
    include: { category: true },
  });
  const target = await prisma.serviceCategory.findFirst({
    where: { OR: [{ code: 'DU_PHONG' }, { name: 'Dự phòng & nha chu' }] },
  });
  if (!service || !target) {
    console.log('! Không thấy dịch vụ CAO_VOI hoặc nhóm "Dự phòng & nha chu": bỏ qua');
    return;
  }
  const price = Number(process.env.DEMO_SCALING_PRICE || 450_000);
  if (!Number.isInteger(price) || price <= 0)
    throw new Error('DEMO_SCALING_PRICE phải là số tiền nguyên dương');
  const name = 'Cạo vôi + đánh bóng';
  const wrong =
    service.categoryId !== target.id ||
    service.name !== name ||
    Number(service.basePrice) !== price;
  const overrides = await prisma.dentistService.count({
    where: { serviceId: service.id, price: { not: null } },
  });
  if (wrong || overrides) {
    console.log(
      `✓ Dịch vụ: "${service.name}" (${service.category.name}, ` +
        `${Number(service.basePrice).toLocaleString('vi-VN')} đ) → "${name}" ` +
        `(${target.name}, ${price.toLocaleString('vi-VN')} đ)` +
        (overrides ? `; bỏ ${overrides} giá riêng theo bác sĩ` : ''),
    );
    if (!CHECK) {
      await prisma.service.update({
        where: { id: service.id },
        data: { categoryId: target.id, name, basePrice: price },
      });
      await prisma.dentistService.updateMany({
        where: { serviceId: service.id, price: { not: null } },
        data: { price: null, updatedAt: now },
      });
    }
  } else console.log('✓ Dịch vụ cạo vôi đã đúng nhóm và giá');

  // The stray group CAO_VOI was filed under, once nothing else is in it.
  if (service.categoryId === target.id) return;
  const others = await prisma.service.count({
    where: { categoryId: service.categoryId, id: { not: service.id } },
  });
  if (others) return;
  console.log(`✓ Xóa nhóm dịch vụ thừa "${service.category.name}"`);
  if (!CHECK) await prisma.serviceCategory.delete({ where: { id: service.categoryId } });
}

async function addPortraits() {
  const admin = await prisma.user.findFirst({
    where: { deletedAt: null, userRoles: { some: { role: { code: 'clinic_admin' } } } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  const dentists = await prisma.dentistProfile.findMany({
    where: { deletedAt: null, practiceStatus: 'ACTIVE' },
    select: { userId: true, user: { select: { fullName: true, deletedAt: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const have = new Set(
    (
      await prisma.mediaAsset.findMany({
        where: { purpose: 'DENTIST_PHOTO' },
        select: { dentistId: true },
      })
    ).map(m => m.dentistId),
  );
  const used = { male: 0, female: 0 };
  let added = 0;
  for (const [i, d] of dentists.filter(x => !x.user.deletedAt).entries()) {
    const name = bare(d.user.fullName);
    const gender = MALE.includes(name)
      ? 'male'
      : FEMALE.includes(name)
        ? 'female'
        : i % 2
          ? 'female'
          : 'male';
    const file = `${gender}-${(used[gender]++ % 2) + 1}.jpg`;
    if (have.has(d.userId)) continue;
    console.log(`✓ Ảnh minh họa cho ${d.user.fullName}: ${file}`);
    added++;
    if (CHECK) continue;
    const bytes = readFileSync(join(__dirname, 'demo-portraits', file));
    await prisma.mediaAsset.create({
      data: {
        purpose: 'DENTIST_PHOTO',
        dentistId: d.userId,
        mimeType: 'image/jpeg',
        bytes,
        byteSize: bytes.length,
        createdBy: admin?.id,
      },
    });
  }
  if (!added) console.log('✓ Ảnh bác sĩ: ai cũng đã có ảnh');
}

async function main() {
  const now = new Date();
  if (CHECK) console.log('(chỉ kiểm tra, không đổi gì)');
  await renameDentists();
  await fixHours(now);
  await fixScaling(now);
  await addPortraits();
}

main()
  .catch(e => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
