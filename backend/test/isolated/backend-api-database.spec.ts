import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as request from 'supertest';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BillingService } from '../../src/billing/billing.service';
import { InboxService } from '../../src/notifications/inbox.service';
import { JwtService } from '@nestjs/jwt';
import { createTestApp } from '../helpers/create-test-app';
import { clinicDateOnly } from '../../src/common/date-range.util';
import { issueAppointmentLink } from '../../src/booking/appointment-link-access';

describe('Real HTTP and PostgreSQL regression', () => {
  let app: INestApplication;
  let db: PrismaClient;
  const tokens: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const users: Record<string, string> = {};
  let serial = 0;
  let patientId: string;
  let appointmentId: string;
  let encounterId: string;
  let invoiceId: string;
  const password = 'Password123!';
  const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, role = 'admin') =>
    request(app.getHttpServer())[method](`/api/v1${path}`).auth(tokens[role], { type: 'bearer' });
  const patientBody = () => ({
    fullName: `Test patient ${++serial}`,
    dob: '1995-01-15',
    gender: 'MALE',
    primaryPhone: '0912345678',
  });
  async function patient() {
    const result = await api('post', '/patients').send(patientBody()).expect(201);
    return result.body.data.id as string;
  }
  // A distinct 15-minute slot 2+ days ahead, always 08:00–21:00 clinic time:
  // "now + 48h + n×30min" used to run past the dentist's 23:59 day end
  // depending on the wall clock, failing the suite at some hours.
  function slot() {
    const n = ++serial;
    const day = new Date(Date.now() + (2 + Math.floor(n / 40)) * 86400000 + 7 * 3600000)
      .toISOString()
      .slice(0, 10);
    const start = new Date(new Date(`${day}T08:00:00+07:00`).getTime() + (n % 40) * 20 * 60000);
    return {
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + 15 * 60000).toISOString(),
    };
  }
  async function fixtureEncounter() {
    const p = await patient();
    // A distinct start earlier today: "now - serial minutes" alone fell on
    // yesterday just after midnight, and an encounter of an earlier day
    // cancels to LEFT instead of back to the queue.
    const n = ++serial;
    const todayStart = new Date(`${clinicDateOnly()}T00:00:00+07:00`).getTime();
    const start = new Date(Math.max(Date.now() - n * 60000, todayStart + n * 1000));
    const a = await db.appointment.create({
      data: {
        patientId: p,
        dentistId: users.dentist,
        startAt: start,
        endAt: new Date(start.getTime() + 60000),
        status: 'CHECKED_IN',
        // Seeds the clinical note an encounter needs before it closes (BR-MR-013).
        chiefComplaint: 'Đau răng',
      },
    });
    const result = await api('post', '/medical-records/encounters/start', 'dentist')
      .send({ appointmentId: a.id })
      .expect(200);
    return result.body.data.encounterId as string;
  }
  async function invoiceFor(id: string) {
    for (let i = 0; i < 100; i++) {
      const invoice = await db.invoice.findFirst({ where: { encounterId: id } });
      if (invoice) return invoice;
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    throw new Error(`No invoice generated for encounter ${id}`);
  }
  beforeAll(async () => {
    const name = process.env.ISOLATED_TEST_DB;
    if (
      !name ||
      !/^dental_clinic_test_\d+_\d+$/.test(name) ||
      new URL(process.env.DATABASE_URL!).pathname !== `/${name}`
    )
      throw new Error('Dedicated test database required');
    db = new PrismaClient();
    const hash = await argon2.hash(password);
    const admin = await db.user.findFirstOrThrow({ where: { email: 'admin@clinic.local' } });
    await db.user.update({
      where: { id: admin.id },
      data: { status: 'ACTIVE', passwordHash: hash },
    });
    users.admin = admin.id;
    for (const [key, roleCode] of [
      ['dentist', 'dentist'],
      ['other', 'dentist'],
      ['reception', 'receptionist'],
    ]) {
      const role = await db.role.findFirstOrThrow({ where: { code: roleCode } });
      const u = await db.user.create({
        data: {
          email: `${key}@test.local`,
          fullName: key,
          passwordHash: hash,
          status: 'ACTIVE',
          userRoles: { create: { roleId: role.id } },
        },
      });
      users[key] = u.id;
    }
    for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
      await db.workingSchedule.create({
        data: {
          dentistId: users.dentist,
          dayOfWeek,
          startTime: new Date('1970-01-01T00:00:00Z'),
          endTime: new Date('1970-01-01T23:59:00Z'),
          validFrom: new Date('2020-01-01'),
          isPaidShift: false,
        },
      });
    }
    app = await createTestApp();
    for (const key of Object.keys(users)) {
      const result = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: key === 'admin' ? 'admin@clinic.local' : `${key}@test.local`, password })
        .expect(200);
      tokens[key] = result.body.data.accessToken;
      expect(tokens[key]).toEqual(expect.any(String));
      const header = result.headers['set-cookie'][0];
      expect(header).toContain('HttpOnly');
      expect(header).toContain('SameSite=Strict');
      cookies[key] = header.split(';')[0];
      expect(result.body.data.refreshToken).toBeUndefined();
    }
  }, 60000);
  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
  });

  it('exposes unversioned production readiness with a live database', async () => {
    const response = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('rejects unauthenticated HTTP requests', async () => {
    await request(app.getHttpServer()).get('/api/v1/patients').expect(401);
  });
  it('keeps intake pending until reception approves, then exposes the merged history to the assigned dentist', async () => {
    const patientId = await patient();
    const appointment = await db.appointment.create({
      data: { patientId, dentistId: users.dentist, ...slot(), status: 'SCHEDULED' },
    });
    const token = await issueAppointmentLink(db, appointment.id);
    expect(token).toBeTruthy();
    const url = '/api/v1/public/appointment-links/' + token + '/intake';
    const answers = {
      allergies: ['Latex'],
      currentMedications: [],
      chronicDiseases: [],
      reason: 'Exam',
      emergencyContact: '',
      consent: true,
      consentVersion: 'C3-v1',
    };
    await request(app.getHttpServer())
      .post(url)
      .send({ ...answers, consent: false })
      .expect(400);
    await request(app.getHttpServer())
      .post(url)
      .send({ ...answers, consentVersion: 'stale' })
      .expect(409);
    await request(app.getHttpServer()).post(url).send(answers).expect(201);
    await request(app.getHttpServer()).post(url).send(answers).expect(409);
    const history = await api('get', '/patients/' + patientId + '/consents', 'reception').expect(
      200,
    );
    expect(history.body.data).toEqual([
      expect.objectContaining({ channel: 'INTAKE', version: 'C3-v1' }),
    ]);
    const review = '/appointments/' + appointment.id + '/intake';
    await api('get', review, 'other').expect(404);
    const pending = await api('get', review, 'reception').expect(200);
    expect(pending.body.data.status).toBe('PENDING');
    expect(pending.body.data.current.allergies ?? []).not.toContain('Latex');
    await db.patient.update({ where: { id: patientId }, data: { allergies: ['Penicillin'] } });
    await api('post', review + '/approve', 'reception').expect(201);
    await api('post', review + '/approve', 'reception').expect(201);
    const result = await api('get', '/patients/' + patientId, 'dentist').expect(200);
    expect(result.body.data.allergies).toEqual(['Penicillin', 'Latex']);
    const followUp = await db.appointment.create({
      data: { patientId, dentistId: users.dentist, ...slot(), status: 'SCHEDULED' },
    });
    const secondToken = await issueAppointmentLink(db, followUp.id);
    await request(app.getHttpServer())
      .post('/api/v1/public/appointment-links/' + secondToken + '/intake')
      .send({ ...answers, allergies: ['Unverified'] })
      .expect(201);
    const followUpReview = '/appointments/' + followUp.id + '/intake';
    await api('post', followUpReview + '/discard', 'reception').expect(201);
    await api('post', followUpReview + '/approve', 'reception').expect(409);
    const unchanged = await api('get', '/patients/' + patientId, 'dentist').expect(200);
    expect(unchanged.body.data.allergies).toEqual(['Penicillin', 'Latex']);
  });

  it('records desk consent once, restricts export, and preserves withdrawal history', async () => {
    const p = await patient();
    const path = '/patients/' + p + '/consents';
    const notices = await request(app.getHttpServer())
      .get('/api/v1/public/consent-notices')
      .expect(200);
    const { purpose, version, text } = notices.body.data.desk;
    await api('post', path, 'reception').send({ purpose, version });
    await api('post', path, 'reception').send({ purpose, version });
    const ledger = await api('get', path, 'reception').expect(200);
    expect(ledger.body.data).toEqual([
      expect.objectContaining({ channel: 'DESK', purpose, version, text, withdrawnAt: null }),
    ]);
    const id = ledger.body.data[0].id;
    await api('post', path + '/' + id + '/withdraw', 'reception').send({});
    const after = await api('get', path, 'reception').expect(200);
    expect(after.body.data).toEqual([
      expect.objectContaining({ id, text, withdrawnAt: expect.any(String) }),
    ]);
    await api('get', '/admin/consents/export', 'reception').expect(403);
    const csv = await api('get', '/admin/consents/export').expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(text);
  });
  it('rejects invalid access tokens', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .auth('invalid', { type: 'bearer' })
      .expect(401);
  });
  it('rejects an expired signed access token', async () => {
    const token = app
      .get(JwtService)
      .sign({ sub: users.admin, email: 'admin@clinic.local' }, { expiresIn: -10 });
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .auth(token, { type: 'bearer' })
      .expect(401);
  });
  it('returns current authenticated identity', async () => {
    const r = await api('get', '/auth/me', 'dentist').expect(200);
    expect(r.body.data.id).toBe(users.dentist);
  });
  it('rejects wrong login password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@clinic.local', password: 'Wrong123!' })
      .expect(401);
  });
  it('enforces the login rate limit', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@clinic.local', password })
      .expect(429);
  });
  it('blocks receptionist payroll access', async () => {
    await api('get', '/payroll/config', 'reception').expect(403);
  });
  it('rejects invalid resource UUID', async () => {
    await api('get', '/patients/not-a-uuid').expect(400);
  });
  it('returns 404 for absent patient', async () => {
    await api('get', `/patients/${randomUUID()}`).expect(404);
  });
  it('rejects future date of birth', async () => {
    await api('post', '/patients')
      .send({ ...patientBody(), dob: '2099-01-01' })
      .expect(400);
  });
  it('requires guardian contact for children', async () => {
    await api('post', '/patients')
      .send({ ...patientBody(), dob: new Date().toISOString().slice(0, 10) })
      .expect(400);
  });
  it('creates a patient with a unique code and UUID v7', async () => {
    patientId = await patient();
    const p = await db.patient.findUniqueOrThrow({ where: { id: patientId } });
    expect(p.id[14]).toBe('7');
    expect(p.code).toBeTruthy();
    expect(p.fullName).toContain('Test patient');
  });
  it('distinguishes the twelfth birthday from the day before it', async () => {
    // The clinic's date, not the runner's: from 00:00 to 07:00 clinic time
    // the UTC runner is still on yesterday and the check was off by a day.
    const [y, m, d] = clinicDateOnly().split('-').map(Number);
    const birthday = new Date(Date.UTC(y - 12, m - 1, d));
    const today = birthday.toISOString().slice(0, 10);
    await api('post', '/patients')
      .send({ ...patientBody(), dob: today })
      .expect(201);
    birthday.setUTCDate(birthday.getUTCDate() + 1);
    const tomorrow = birthday.toISOString().slice(0, 10);
    await api('post', '/patients')
      .send({ ...patientBody(), dob: tomorrow })
      .expect(400);
  });
  it('rejects malformed patient phone numbers', async () => {
    await api('post', '/patients')
      .send({ ...patientBody(), primaryPhone: '123' })
      .expect(400);
  });
  it('validates appointment interval', async () => {
    const s = slot();
    await api('post', '/appointments')
      .send({ patientId, dentistId: users.dentist, ...s, endAt: s.startAt, source: 'PHONE' })
      .expect(400);
  });
  it('creates an appointment through the real API and moves it to now', async () => {
    // Booked on a safe slot days ahead (the API refuses the past and
    // seconds), then moved in the database to start this clinic minute so
    // the chain below can check in: a visit booked "now + 3 min" ran past
    // midnight after 23:42 and failed every test that follows.
    const r = await api('post', '/appointments', 'reception')
      .send({ patientId, dentistId: users.dentist, ...slot(), source: 'PHONE' })
      .expect(201);
    appointmentId = r.body.data.id;
    const start = new Date(Math.floor(Date.now() / 60000) * 60000);
    await db.appointment.update({
      where: { id: appointmentId },
      data: { startAt: start, endAt: new Date(start.getTime() + 15 * 60000) },
    });
    expect((await db.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).status).toBe(
      'SCHEDULED',
    );
  });
  it('restricts appointment detail to the assigned dentist', async () => {
    await api('get', `/appointments/${appointmentId}`, 'other').expect(404);
  });
  it('checks in and persists the actor', async () => {
    await api('post', `/appointments/${appointmentId}/check-in`, 'reception').send({}).expect(200);
    const a = await db.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
    expect(a.status).toBe('CHECKED_IN');
    expect(a.checkedInBy).toBe(users.reception);
  });
  it('starts a real encounter and synchronizes appointment status', async () => {
    const r = await api('post', '/medical-records/encounters/start', 'dentist')
      .send({ appointmentId })
      .expect(200);
    encounterId = r.body.data.encounterId;
    expect((await db.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).status).toBe(
      'IN_PROGRESS',
    );
    expect(await db.encounter.count({ where: { appointmentId } })).toBe(1);
  });
  it('starts the same encounter idempotently under concurrent requests', async () => {
    const responses = await Promise.all([
      api('post', '/medical-records/encounters/start', 'dentist').send({ appointmentId }),
      api('post', '/medical-records/encounters/start', 'dentist').send({ appointmentId }),
    ]);
    expect(responses.map(r => r.status)).toEqual([200, 200]);
    expect(responses.map(r => r.body.data.encounterId)).toEqual([encounterId, encounterId]);
    expect(await db.encounter.count({ where: { appointmentId } })).toBe(1);
  });
  it('locks date of birth after an encounter exists', async () => {
    await api('patch', `/patients/${patientId}`).send({ dob: '1996-01-15' }).expect(409);
  });
  it('blocks receptionist clinical note writes', async () => {
    await api('put', `/medical-records/encounters/${encounterId}/clinical-note`, 'reception')
      .send({ diagnosis: 'Unauthorized' })
      .expect(403);
  });
  it('blocks another dentist from accessing the encounter', async () => {
    await api('get', `/medical-records/encounters/${encounterId}`, 'other').expect(404);
  });
  it('lets a dentist booked with the patient read, but not write, the encounter', async () => {
    const booked = await db.appointment.create({
      data: { patientId, dentistId: users.other, ...slot(), status: 'SCHEDULED' },
    });
    try {
      await api('get', `/medical-records/encounters/${encounterId}`, 'other').expect(200);
      await api('get', `/patients/${patientId}`, 'other').expect(200);
      await api('put', `/medical-records/encounters/${encounterId}/clinical-note`, 'other')
        .send({ diagnosis: 'Not mine' })
        .expect(404);
      // An upcoming booking reads the history but may not edit it.
      await api('patch', `/patients/${patientId}/medical-history`, 'other')
        .send({ allergies: ['Latex'] })
        .expect(403);
      // Upcoming bookings count only within the next 7 days.
      const far = Date.now() + 10 * 86400000;
      await db.appointment.update({
        where: { id: booked.id },
        data: { startAt: new Date(far), endAt: new Date(far + 15 * 60000) },
      });
      await api('get', `/medical-records/encounters/${encounterId}`, 'other').expect(404);
      await db.appointment.update({
        where: { id: booked.id },
        data: { startAt: booked.startAt, endAt: booked.endAt },
      });
      await api('get', `/medical-records/encounters/${encounterId}`, 'other').expect(200);
      // A cancelled booking grants nothing.
      await db.appointment.update({ where: { id: booked.id }, data: { status: 'CANCELLED' } });
      await api('get', `/medical-records/encounters/${encounterId}`, 'other').expect(404);
    } finally {
      await db.appointment.delete({ where: { id: booked.id } });
    }
  });
  it('writes a clinical note', async () => {
    await api('put', `/medical-records/encounters/${encounterId}/clinical-note`, 'dentist')
      .send({ diagnosis: 'Dental caries', notes: 'Test consultation' })
      .expect(200);
    expect(await db.clinicalNote.count({ where: { encounterId } })).toBe(1);
  });
  it('adds a treatment and persists its decimal price', async () => {
    await api('post', `/medical-records/encounters/${encounterId}/treatments`, 'dentist')
      .send({
        procedure: 'Dental filling',
        toothNumbers: [16],
        unitPrice: 350000,
        priceReason: 'Ngoài danh mục',
      })
      .expect(201);
    const t = await db.treatment.findFirstOrThrow({ where: { encounterId } });
    expect(Number(t.unitPrice)).toBe(350000);
  });
  it('persists prescription quantities and units', async () => {
    await api('post', `/medical-records/encounters/${encounterId}/prescription`, 'dentist')
      .send({
        diagnosis: 'Dental caries',
        lines: [
          {
            drugName: 'Paracetamol',
            dosage: '500 mg',
            frequency: 'Twice daily',
            durationDays: 3,
            quantity: 6,
            unit: 'tablet',
          },
        ],
      })
      .expect(201);
    const p = await db.prescription.findUniqueOrThrow({
      where: { encounterId },
      include: { lines: true },
    });
    expect(p.lines[0].quantity).toBe(6);
    expect(p.lines[0].unit).toBe('tablet');
  });
  it('closes the encounter, locks its note and creates exactly one draft invoice', async () => {
    await api('post', `/medical-records/encounters/${encounterId}/close`, 'dentist')
      .send({ summary: 'Completed filling' })
      .expect(200);
    const i = await invoiceFor(encounterId);
    invoiceId = i.id;
    expect(Number(i.total)).toBe(350000);
    expect(i.status).toBe('DRAFT');
    expect((await db.clinicalNote.findUniqueOrThrow({ where: { encounterId } })).isLocked).toBe(
      true,
    );
    expect((await db.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).status).toBe(
      'COMPLETED',
    );
  });
  it('adds an addendum without editing the sealed note and enforces the 30-day window', async () => {
    const e = await db.encounter.findUniqueOrThrow({ where: { id: encounterId } });
    await api(
      'post',
      `/medical-records/encounters/${encounterId}/clinical-note/addendums`,
      'dentist',
    )
      .send({ content: 'Follow-up correction' })
      .expect(201);
    await db.encounter.update({
      where: { id: encounterId },
      data: { closedAt: new Date(Date.now() - 31 * 86400000) },
    });
    try {
      await api(
        'post',
        `/medical-records/encounters/${encounterId}/clinical-note/addendums`,
        'dentist',
      )
        .send({ content: 'Too late correction' })
        .expect(403);
    } finally {
      await db.encounter.update({ where: { id: encounterId }, data: { closedAt: e.closedAt } });
    }
    expect((await db.clinicalNote.findUniqueOrThrow({ where: { encounterId } })).diagnosis).toBe(
      'Dental caries',
    );
  });
  it('rejects closing the same encounter twice', async () => {
    await api('post', `/medical-records/encounters/${encounterId}/close`, 'dentist')
      .send({})
      .expect(409);
    expect(await db.invoice.count({ where: { encounterId } })).toBe(1);
  });
  it('blocks clinical note changes after close', async () => {
    await api('put', `/medical-records/encounters/${encounterId}/clinical-note`, 'dentist')
      .send({ diagnosis: 'Modified' })
      .expect(409);
  });
  it('rejects payment before issuing invoice', async () => {
    await api('post', `/billing/invoices/${invoiceId}/payments`)
      .send({ amount: 100000, method: 'CASH' })
      .expect(409);
  });
  it('enforces optimistic invoice version checks', async () => {
    await api('post', `/billing/invoices/${invoiceId}/issue`).send({ version: 999 }).expect(409);
  });
  it('applies decimal invoice discounts and refuses stale versions', async () => {
    const original = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    await api('put', `/billing/invoices/${invoiceId}/discount`)
      .send({
        discountType: 'PERCENT',
        discountValue: 10,
        reason: 'Khách quen',
        version: original.version,
      })
      .expect(200);
    const discounted = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(Number(discounted.total)).toBe(315000);
    expect(Number(discounted.outstandingAmount)).toBe(315000);
    await api('put', `/billing/invoices/${invoiceId}/discount`)
      .send({ discountType: 'PERCENT', discountValue: 0, version: original.version })
      .expect(409);
    await api('put', `/billing/invoices/${invoiceId}/discount`)
      .send({ discountType: 'PERCENT', discountValue: 0, version: discounted.version })
      .expect(200);
  });
  it('issues the invoice, and the "waiting to be issued" notice settles by itself', async () => {
    const inbox = app.get(InboxService);
    await inbox.scanEvents();
    const unread = { type: 'draftInvoice', targetId: invoiceId, readAt: null };
    expect(await db.notification.count({ where: unread })).toBeGreaterThan(0);
    await inbox.settleHandled();
    // Still a draft: the notice stays.
    expect(await db.notification.count({ where: unread })).toBeGreaterThan(0);
    const i = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    await api('post', `/billing/invoices/${invoiceId}/issue`)
      .send({ version: i.version })
      .expect(200);
    await inbox.settleHandled();
    expect(await db.notification.count({ where: unread })).toBe(0);
  });
  it('rejects overpayment without a payment row', async () => {
    const r = await api('post', `/billing/invoices/${invoiceId}/payments`).send({
      amount: 350001,
      method: 'CASH',
    });
    expect(r.status).toBe(400);
    expect(await db.payment.count({ where: { invoiceId } })).toBe(0);
  });
  it('records partial payment and reconciles the balance', async () => {
    await api('post', `/billing/invoices/${invoiceId}/payments`)
      .send({ amount: 100000, method: 'CASH' })
      .expect(201);
    const i = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(Number(i.paidAmount)).toBe(100000);
    expect(Number(i.outstandingAmount)).toBe(250000);
  });
  it('settles the invoice and reconciles the payment ledger', async () => {
    await api('post', `/billing/invoices/${invoiceId}/payments`)
      .send({ amount: 250000, method: 'BANK_TRANSFER' })
      .expect(201);
    const i = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    const sum = await db.payment.aggregate({ where: { invoiceId }, _sum: { amount: true } });
    expect(i.status).toBe('PAID');
    expect(Number(i.outstandingAmount)).toBe(0);
    expect(Number(sum._sum.amount)).toBe(Number(i.paidAmount));
  });
  it('blocks other dentist invoice access', async () => {
    await api('get', `/billing/invoices/${invoiceId}`, 'other').expect(404);
  });
  it('serializes competing overlapping bookings', async () => {
    const s = slot();
    const p = await patient();
    const body = { patientId: p, dentistId: users.dentist, ...s, source: 'PHONE' };
    const results = await Promise.all([
      api('post', '/appointments').send(body),
      api('post', '/appointments').send(body),
    ]);
    // A5-15: the same booking sent twice by the same person is one booking;
    // the repeat answers with it instead of "the slot is taken".
    expect(results.map(r => r.status)).toEqual([201, 201]);
    expect(results[0].body.data.id).toBe(results[1].body.data.id);
    expect(
      await db.appointment.count({
        where: { dentistId: users.dentist, startAt: new Date(s.startAt) },
      }),
    ).toBe(1);
    // Another patient competing for the same slot is still refused.
    const other = await api('post', '/appointments')
      .send({ ...body, patientId: await patient() })
      .expect(409);
    expect(other.body.code).toBe('SLOT_CONFLICT');
  });
  it('allows a new booking after cancelling the same slot', async () => {
    const s = slot();
    const p = await patient();
    const body = { patientId: p, dentistId: users.dentist, ...s, source: 'PHONE' };
    const r = await api('post', '/appointments').send(body).expect(201);
    await api('post', `/appointments/${r.body.data.id}/cancel`)
      .send({ reason: 'Test cancellation' })
      .expect(200);
    await api('post', '/appointments').send(body).expect(201);
  });
  it('rejects competing payments without double collecting or a server error', async () => {
    const id = await fixtureEncounter();
    await api('post', `/medical-records/encounters/${id}/treatments`, 'dentist')
      .send({
        procedure: 'Concurrent payment fixture',
        unitPrice: 100000,
        priceReason: 'Ngoài danh mục',
      })
      .expect(201);
    await api('post', `/medical-records/encounters/${id}/close`, 'dentist').send({}).expect(200);
    const invoice = await invoiceFor(id);
    await api('post', `/billing/invoices/${invoice.id}/issue`)
      .send({ version: invoice.version })
      .expect(200);
    const results = await Promise.all([
      api('post', `/billing/invoices/${invoice.id}/payments`).send({
        amount: 100000,
        method: 'CASH',
      }),
      api('post', `/billing/invoices/${invoice.id}/payments`).send({
        amount: 100000,
        method: 'CASH',
      }),
    ]);
    expect(results.filter(r => r.status === 201)).toHaveLength(1);
    expect([400, 409]).toContain(results.find(r => r.status !== 201)!.status);
    expect(await db.payment.count({ where: { invoiceId: invoice.id } })).toBe(1);
    expect(
      Number((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).outstandingAmount),
    ).toBe(0);
  });
  it('records a bank transfer once from the webhook, however often the bank sends it', async () => {
    const saved = { ...process.env };
    process.env.BANK_WEBHOOK_API_KEY = 'isolated-test-key';
    process.env.BANK_WEBHOOK_ACTOR_EMAIL = 'admin@clinic.local';
    process.env.VIETQR_ACCOUNT_NO = '0011004123456';
    try {
      const id = await fixtureEncounter();
      await api('post', `/medical-records/encounters/${id}/treatments`, 'dentist')
        .send({
          procedure: 'Bank webhook fixture',
          unitPrice: 100000,
          priceReason: 'Ngoài danh mục',
        })
        .expect(201);
      await api('post', `/medical-records/encounters/${id}/close`, 'dentist').send({}).expect(200);
      const invoice = await invoiceFor(id);
      await api('post', `/billing/invoices/${invoice.id}/issue`)
        .send({ version: invoice.version })
        .expect(200);

      const hook = (body: object, auth = 'Apikey isolated-test-key') =>
        request(app.getHttpServer())
          .post('/api/v1/webhooks/bank/sepay')
          .set('Authorization', auth)
          .send(body);
      const transfer = (over: Record<string, unknown> = {}) => ({
        id: 880000 + ++serial,
        transactionDate: '2026-11-05 09:30:15',
        accountNumber: '0011004123456',
        content: invoice.code.replace(/-/g, ''),
        transferType: 'in',
        transferAmount: 100000,
        referenceCode: 'MBVCB.1',
        ...over,
      });

      const first = transfer();
      await hook(first, 'Apikey wrong').expect(401);
      expect(await db.payment.count({ where: { invoiceId: invoice.id } })).toBe(0);

      // The bank resends on any hiccup: three copies at once are still one payment.
      const copies = await Promise.all([hook(first), hook(first), hook(first)]);
      expect(copies.map(r => r.status)).toEqual([200, 200, 200]);
      expect(await db.payment.count({ where: { invoiceId: invoice.id } })).toBe(1);
      expect(await db.bankTransaction.count({ where: { externalId: String(first.id) } })).toBe(1);
      const paid = await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
      expect(paid.status).toBe('PAID');
      expect(Number(paid.outstandingAmount)).toBe(0);
      const row = await db.bankTransaction.findFirstOrThrow({
        where: { externalId: String(first.id) },
      });
      expect(row).toMatchObject({ status: 'RECORDED', invoiceId: invoice.id });
      expect(row.paymentId).not.toBeNull();

      // A later transfer for the same, now paid, invoice is not recorded: it waits for a person.
      const late = transfer();
      await hook(late).expect(200);
      expect(await db.payment.count({ where: { invoiceId: invoice.id } })).toBe(1);
      expect(
        await db.bankTransaction.findFirstOrThrow({ where: { externalId: String(late.id) } }),
      ).toMatchObject({ status: 'NEEDS_REVIEW', reason: 'NOT_PAYABLE' });

      // And the front desk sees it, and can close it.
      const list = await api('get', '/billing/bank-transactions', 'reception').expect(200);
      const listed = list.body.data.find((r: { content: string }) => r.content === late.content);
      expect(listed).toBeDefined();
      await api('post', `/billing/bank-transactions/${listed.id}/resolve`, 'reception')
        .send({ note: 'Khách chuyển nhầm, đã hoàn tiền' })
        .expect(200);
      await api('post', `/billing/bank-transactions/${listed.id}/resolve`, 'reception')
        .send({ note: 'lần hai' })
        .expect(404);
    } finally {
      process.env = saved;
    }
  });
  it('keeps front-desk contact history separate for two plans of the same patient', async () => {
    const p = await patient();
    const create = (title: string) =>
      db.treatmentPlan.create({
        data: {
          title,
          patientId: p,
          dentistId: users.dentist,
          createdBy: users.dentist,
          status: 'ACCEPTED',
          acceptedAt: new Date(),
          items: { create: { procedure: 'Test', quantity: 1, unitPrice: 1000 } },
        },
      });
    const [a, b] = await Promise.all([create('First plan'), create('Second plan')]);
    const url = '/treatment-plans/' + a.id + '/contacts';
    const draft = await api('post', '/ai/drafts/message', 'reception')
      .send({ kind: 'plan_invite', planId: a.id })
      .expect(200);
    expect(draft.body.data.text.length).toBeGreaterThan(0);
    expect(await db.treatmentPlanContact.count({ where: { planId: a.id } })).toBe(0);
    const contact = {
      channel: 'PHONE',
      outcome: 'CALL_BACK',
      contactedAt: new Date().toISOString(),
    };
    await api('post', url, 'reception')
      .send({ ...contact, channel: 'invalid' })
      .expect(400);
    await api('post', url, 'reception').send(contact).expect(201);
    const result = await api('get', '/treatment-plans/pending', 'reception').expect(200);
    const row = result.body.data.rows.find((r: { patientId: string }) => r.patientId === p);
    expect(row.plans).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: a.id, contacts: [expect.objectContaining(contact)] }),
        expect.objectContaining({ id: b.id, contacts: [] }),
      ]),
    );
  });

  it('previews a template, appends once on concurrent apply and deducts stock only on close', async () => {
    const id = await fixtureEncounter();
    const service = await db.service.create({
      data: {
        code: 'TEMPLATE-UAT',
        name: 'Template test',
        defaultDurationMin: 30,
        basePrice: 100000,
        category: { create: { code: 'TEMPLATE-UAT', name: 'Template tests' } },
      },
    });
    const item = await db.inventoryItem.create({
      data: { sku: 'TEMPLATE-UAT', name: 'Test item', unit: 'piece', quantityOnHand: 10 },
    });
    const templates = '/medical-records/visit-templates';
    const encounter = '/medical-records/encounters/' + id;
    const draft = {
      name: 'Template UAT',
      serviceId: service.id,
      soap: {
        subjective: 'Additional history',
        objective: 'UAT',
        assessment: 'Test',
        plan: 'Test',
      },
      treatments: [
        {
          serviceId: service.id,
          quantity: 1,
          inventoryUsages: [{ inventoryItemId: item.id, quantity: 2, unit: 'piece' }],
        },
      ],
    };
    await api('post', templates, 'reception').send(draft).expect(403);
    const created = await api('post', templates, 'dentist').send(draft).expect(201);
    const templateId = created.body.data.id;
    const preview = encounter + '/visit-templates/' + templateId + '/preview';
    const first = (await api('get', preview, 'dentist').expect(200)).body.data;
    await api('put', templates + '/' + templateId, 'dentist')
      .send({ ...draft, name: 'Updated UAT' })
      .expect(200);
    const apply = (version: string) =>
      api('post', encounter + '/visit-templates/apply', 'dentist').send({ templateId, version });
    await apply(first.version).expect(409);
    expect(await db.treatment.count({ where: { encounterId: id } })).toBe(0);
    const current = (await api('get', preview, 'dentist').expect(200)).body.data;
    const responses = await Promise.all([
      apply(current.version).expect(200),
      apply(current.version).expect(200),
    ]);
    expect(responses.map(r => r.body.data.alreadyApplied).sort()).toEqual([false, true]);
    const note = await db.clinicalNote.findUniqueOrThrow({ where: { encounterId: id } });
    expect(note.chiefComplaint).toBe('Đau răng\n\nAdditional history');
    expect(await db.treatment.count({ where: { encounterId: id } })).toBe(1);
    const stock = async () =>
      Number((await db.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantityOnHand);
    expect(await stock()).toBe(10);
    await api('post', encounter + '/close', 'dentist')
      .send({})
      .expect(200);
    expect(await stock()).toBe(8);
    await api('delete', templates + '/' + templateId).expect(204);
    expect(
      (await api('get', templates).expect(200)).body.data.map((r: { id: string }) => r.id),
    ).not.toContain(templateId);
  });

  it('rolls back all inventory changes when closing with insufficient stock', async () => {
    const id = await fixtureEncounter();
    const first = await db.inventoryItem.create({
      data: {
        sku: `rollback-a-${++serial}`,
        name: 'Enough stock',
        unit: 'piece',
        quantityOnHand: 10,
      },
    });
    const second = await db.inventoryItem.create({
      data: {
        sku: `rollback-b-${++serial}`,
        name: 'Insufficient stock',
        unit: 'piece',
        quantityOnHand: 0,
      },
    });
    await api('post', `/medical-records/encounters/${id}/treatments`, 'dentist')
      .send({
        procedure: 'Stock rollback treatment',
        priceReason: 'Ngoài danh mục',
        unitPrice: 100000,
        inventoryUsages: [
          { inventoryItemId: first.id, quantity: 2, unit: 'piece' },
          { inventoryItemId: second.id, quantity: 1, unit: 'piece' },
        ],
      })
      .expect(201);
    await api('post', `/medical-records/encounters/${id}/close`, 'dentist').send({}).expect(422);
    expect(
      Number(
        (await db.inventoryItem.findUniqueOrThrow({ where: { id: first.id } })).quantityOnHand,
      ),
    ).toBe(10);
    expect((await db.encounter.findUniqueOrThrow({ where: { id } })).status).toBe('IN_PROGRESS');
    expect(await db.invoice.count({ where: { encounterId: id } })).toBe(0);
    expect(await db.stockMovement.count({ where: { inventoryItemId: first.id } })).toBe(0);
  });
  it('rejects invalid expense dates as client errors', async () => {
    await api('post', '/expenses')
      .send({ amount: 1000, description: 'Bad date', expenseDate: 'invalid' })
      .expect(400);
  });
  it('creates, approves and reimburses an expense', async () => {
    const r = await api('post', '/expenses')
      .send({
        amount: 125000,
        description: 'Test supplies',
        expenseDate: new Date().toISOString().slice(0, 10),
      })
      .expect(201);
    const id = r.body.data.id;
    await api('post', `/expenses/${id}/approve`).send({}).expect(403);
    const role = await db.role.findFirstOrThrow({ where: { code: 'clinic_admin' } });
    await db.userRole.create({ data: { userId: users.other, roleId: role.id } });
    try {
      await api('post', `/expenses/${id}/approve`, 'other').send({}).expect(200);
    } finally {
      await db.userRole.deleteMany({ where: { userId: users.other, roleId: role.id } });
    }
    await api('post', `/expenses/${id}/reimburse`).send({}).expect(200);
    expect((await db.expense.findUniqueOrThrow({ where: { id } })).status).toBe('REIMBURSED');
    await api('post', `/expenses/${id}/reimburse`).send({}).expect(409);
  });
  it('loads actual payroll configuration', async () => {
    const r = await api('get', '/payroll/config').expect(200);
    expect(r.body.data).toBeTruthy();
  });
  it('computes payroll and persists each approved payment transition', async () => {
    const r = await api('post', '/payroll/periods')
      .send({ periodStart: '2025-02-01', periodEnd: '2025-02-28', payrollCycle: 'MONTHLY' })
      .expect(201);
    const id = r.body.data.id;
    await api('post', `/payroll/periods/${id}/compute`).send({}).expect(200);
    await api('post', `/payroll/periods/${id}/lock`).send({}).expect(200);
    await api('post', `/payroll/periods/${id}/approve`).send({}).expect(200);
    await api('post', `/payroll/periods/${id}/mark-paid`)
      .send({ paymentDate: '2025-03-01', paymentReference: 'ISOLATED-TEST' })
      .expect(200);
    expect((await db.payrollPeriod.findUniqueOrThrow({ where: { id } })).status).toBe('PAID');
    await api('post', `/payroll/periods/${id}/compute`).send({}).expect(409);
  });
  it('creates inventory and records incoming and outgoing stock', async () => {
    const r = await api('post', '/inventory/items')
      .send({ sku: `HTTP-${++serial}`, name: 'Test stock', quantityOnHand: 5, unit: 'piece' })
      .expect(201);
    const id = r.body.data.id;
    await api('post', `/inventory/items/${id}/stock-in`)
      .send({ quantity: 2, reason: 'Test receipt' })
      .expect(200);
    await api('post', `/inventory/items/${id}/stock-out`)
      .send({ quantity: 3, reason: 'Test consumption' })
      .expect(200);
    expect(
      Number((await db.inventoryItem.findUniqueOrThrow({ where: { id } })).quantityOnHand),
    ).toBe(4);
    // The opening stock of 5 is recorded as a receipt too, so the history
    const reorder = await api('get', '/inventory/reorder?leadDays=60').expect(200);
    expect(reorder.body.data.find((r: { id: string }) => r.id === id)).toMatchObject({
      stock: 4,
      daily30: 0.1,
      daysLeft: 40,
      suggested: 2,
    });
    await api('get', '/inventory/reorder?leadDays=0').expect(400);
    // adds up to what is on hand: +5 +2 -3 = 4.
    const moves = await db.stockMovement.findMany({
      where: { inventoryItemId: id },
      // uuid v7 ids sort by creation time, also within one millisecond.
      orderBy: [{ performedAt: 'asc' }, { id: 'asc' }],
    });
    expect(moves.map(m => [m.type, Number(m.quantityBefore), Number(m.quantityAfter)])).toEqual([
      ['STOCK_IN', 0, 5],
      ['STOCK_IN', 5, 7],
      ['STOCK_OUT', 7, 4],
    ]);
  });
  it('rejects foreign keys and rolls back the enclosing transaction', async () => {
    const code = `ROLLBACK-${++serial}`;
    await expect(
      db.$transaction(async tx => {
        const p = await tx.patient.create({
          data: { code, fullName: 'Rollback fixture', dob: new Date('1990-01-01'), gender: 'MALE' },
        });
        await tx.appointment.create({
          data: {
            patientId: p.id,
            dentistId: randomUUID(),
            startAt: new Date(),
            endAt: new Date(),
          },
        });
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await db.patient.count({ where: { code } })).toBe(0);
  });
  it('enforces unique patient codes', async () => {
    const p = await db.patient.findUniqueOrThrow({ where: { id: patientId } });
    await expect(
      db.patient.create({
        data: { code: p.code, fullName: 'Duplicate', dob: new Date('1990-01-01'), gender: 'MALE' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
  it('rotates refresh tokens and rejects reuse', async () => {
    const r = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies.other)
      .expect(200);
    expect(r.body.data.accessToken).toEqual(expect.any(String));
    // The same browser asking again at once (a second tab, a double reload)
    // keeps its session: only a replay after the grace is reuse.
    const again = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer()).post('/api/v1/auth/refresh').set('Cookie', cookies.other),
      ),
    );
    expect(again.map(x => x.status)).toEqual([200, 200]);
    const live = { userId: users.other, revokedAt: null };
    expect(await db.refreshToken.count({ where: live })).toBeGreaterThanOrEqual(3);
    await db.refreshToken.updateMany({
      where: { userId: users.other, replacedByToken: { not: null } },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies.other)
      .expect(401);
    expect(await db.refreshToken.count({ where: live })).toBe(0);
  });
  it('logs out and revokes the refresh cookie', async () => {
    const r = await api('post', '/auth/logout', 'reception')
      .set('Cookie', cookies.reception)
      .expect(204);
    expect(r.headers['set-cookie'][0]).toContain('refreshToken=;');
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies.reception)
      .expect(401);
  });
  it('rejects a soft-deleted user with a previously valid access token', async () => {
    await db.user.update({ where: { id: users.other }, data: { deletedAt: new Date() } });
    await api('get', '/auth/me', 'other').expect(401);
  });
  it('keeps calendar filtering within the Vietnam day at UTC boundaries', async () => {
    const p = await patient();
    const inside = await db.appointment.create({
      data: {
        patientId: p,
        dentistId: users.dentist,
        startAt: new Date('2025-01-14T17:30:00Z'),
        endAt: new Date('2025-01-14T17:45:00Z'),
      },
    });
    await db.appointment.create({
      data: {
        patientId: p,
        dentistId: users.dentist,
        startAt: new Date('2025-01-14T16:59:00Z'),
        endAt: new Date('2025-01-14T17:14:00Z'),
      },
    });
    const r = await api('get', '/appointments')
      .query({ patientId: p, from: '2025-01-15', to: '2025-01-15' })
      .expect(200);
    expect(r.body.data.map((a: { id: string }) => a.id)).toEqual([inside.id]);
  });
  it('cannot expand dentist list visibility by changing dentistId', async () => {
    const r = await api('get', '/appointments', 'dentist')
      .query({ dentistId: users.other })
      .expect(200);
    expect(r.body.data.length).toBeGreaterThan(0);
    expect(r.body.data.every((a: { dentistId: string }) => a.dentistId === users.dentist)).toBe(
      true,
    );
  });
  it('supports cursor pagination without repeating appointments', async () => {
    const first = await api('get', '/appointments').query({ pageSize: 1 }).expect(200);
    expect(first.body.pagination.hasMore).toBe(true);
    const next = await api('get', '/appointments')
      .query({ pageSize: 1, cursor: first.body.pagination.nextCursor })
      .expect(200);
    expect(next.body.data[0].id).not.toBe(first.body.data[0].id);
  });
  it('upgrades an invoice sequence behind existing data without code collisions', async () => {
    await db.invoice.update({ where: { id: invoiceId }, data: { code: 'INV-2026-900000' } });
    await db.$queryRawUnsafe("SELECT setval('invoice_code_seq', 1, false)");
    const sql = readFileSync(
      'prisma/migrations/015_sync_invoice_code_sequence/migration.sql',
      'utf8',
    );
    await db.$queryRawUnsafe(sql.slice(sql.indexOf('WITH current_codes')));
    const code = await app.get(BillingService).generateInvoiceCode();
    expect(Number(code.split('-')[2])).toBeGreaterThan(900000);
  });
  it('filters repeated lower-case appointment statuses without server errors', async () => {
    const r = await api('get', '/appointments?status=checked_in&status=in_progress').expect(200);
    expect(
      r.body.data.every((a: { status: string }) =>
        ['CHECKED_IN', 'IN_PROGRESS'].includes(a.status),
      ),
    ).toBe(true);
  });
  it('rejects an invalid appointment status filter', async () => {
    await api('get', '/appointments?status=INVALID').expect(400);
  });
  it('soft deletes and restores a patient without removing the database row', async () => {
    const p = await patient();
    await request(app.getHttpServer())
      .delete(`/api/v1/patients/${p}`)
      .auth(tokens.admin, { type: 'bearer' })
      .send({ reason: 'Test soft delete' })
      .expect(204);
    expect((await db.patient.findUniqueOrThrow({ where: { id: p } })).deletedAt).not.toBeNull();
    await api('post', `/patients/${p}/restore`).send({}).expect(200);
    expect((await db.patient.findUniqueOrThrow({ where: { id: p } })).deletedAt).toBeNull();
  });
  it('serializes stock deductions without negative inventory', async () => {
    const item = await db.inventoryItem.create({
      data: { sku: `RACE-${++serial}`, name: 'Concurrent stock', unit: 'piece', quantityOnHand: 5 },
    });
    const results = await Promise.all([
      api('post', `/inventory/items/${item.id}/stock-out`).send({
        quantity: 4,
        reason: 'Concurrent usage',
      }),
      api('post', `/inventory/items/${item.id}/stock-out`).send({
        quantity: 4,
        reason: 'Concurrent usage',
      }),
    ]);
    expect(results.filter(r => r.status === 200)).toHaveLength(1);
    expect([400, 409, 422]).toContain(results.find(r => r.status !== 200)!.status);
    expect(
      Number((await db.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })).quantityOnHand),
    ).toBe(1);
    expect(await db.stockMovement.count({ where: { inventoryItemId: item.id } })).toBe(1);
  });
  it('groups issued revenue on the Vietnam calendar day', async () => {
    const invoice = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    await db.invoice.update({
      where: { id: invoiceId },
      data: { issuedAt: new Date('2025-01-14T17:30:00Z') },
    });
    const r = await api('get', '/billing/reports/revenue-by-day')
      .query({ from: '2025-01-15', to: '2025-01-15' })
      .expect(200);
    expect(r.body.data).toEqual([
      { date: '2025-01-15', revenue: Number(invoice.total), invoiceCount: 1 },
    ]);
  });
  it('blocks check-in outside the time window', async () => {
    const p = await patient();
    const s = slot();
    const r = await api('post', '/appointments')
      .send({ patientId: p, dentistId: users.dentist, ...s, source: 'PHONE' })
      .expect(201);
    await api('post', `/appointments/${r.body.data.id}/check-in`, 'reception').send({}).expect(400);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: r.body.data.id } })).status).toBe(
      'SCHEDULED',
    );
  });
  it('rejects bookings during dentist time off', async () => {
    const p = await patient();
    const s = slot();
    const leave = await db.timeOff.create({
      data: {
        dentistId: users.dentist,
        startAt: new Date(s.startAt),
        endAt: new Date(s.endAt),
        type: 'VACATION',
        createdBy: users.admin,
        // Only approved time-off blocks bookings (BR-SCH-001).
        status: 'APPROVED',
      },
    });
    try {
      await api('post', '/appointments')
        .send({ patientId: p, dentistId: users.dentist, ...s, source: 'PHONE' })
        .expect(400);
    } finally {
      await db.timeOff.delete({ where: { id: leave.id } });
    }
  });
  it('accepts both shifts and rejects a booking spanning the lunch break', async () => {
    const role = await db.role.findFirstOrThrow({ where: { code: 'dentist' } });
    const dentist = await db.user.create({
      data: {
        email: 'split-shift@test.local',
        fullName: 'Split shift',
        passwordHash: 'fixture-not-used-for-login',
        userRoles: { create: { roleId: role.id } },
      },
    });
    const p = await patient();
    const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    for (const [start, end] of [
      ['08:00', '12:00'],
      ['14:00', '17:00'],
    ])
      await db.workingSchedule.create({
        data: {
          dentistId: dentist.id,
          dayOfWeek: new Date(date).getUTCDay(),
          validFrom: new Date('2020-01-01'),
          startTime: new Date(`1970-01-01T${start}:00Z`),
          endTime: new Date(`1970-01-01T${end}:00Z`),
          isPaidShift: false,
        },
      });
    for (const [start, end, status] of [
      ['08:00', '08:30', 201],
      ['14:00', '14:30', 201],
      ['11:45', '12:15', 400],
    ] as const)
      await api('post', '/appointments')
        .send({
          patientId: p,
          dentistId: dentist.id,
          startAt: `${date}T${start}:00+07:00`,
          endAt: `${date}T${end}:00+07:00`,
          source: 'PHONE',
        })
        .expect(status);
  });
  it('blocks writes to cancelled encounters', async () => {
    const id = await fixtureEncounter();
    await api('post', `/medical-records/encounters/${id}/cancel`)
      .send({ reason: 'Patient declined treatment' })
      .expect(200);
    await api('put', `/medical-records/encounters/${id}/clinical-note`, 'dentist')
      .send({ diagnosis: 'Blocked change' })
      .expect(409);
    await api('post', `/medical-records/encounters/${id}/treatments`, 'dentist')
      .send({ procedure: 'Blocked treatment', unitPrice: 1000, priceReason: 'Ngoài danh mục' })
      .expect(409);
  });
  it('cancelling an encounter started by mistake returns the appointment to CHECKED_IN and allows a restart', async () => {
    const id = await fixtureEncounter();
    const { appointmentId: apptId } = await db.encounter.findUniqueOrThrow({ where: { id } });
    // The queue entry the start closed (the fixture books straight into CHECKED_IN).
    const now = new Date();
    await db.queueEntry.create({
      data: {
        appointmentId: apptId,
        dentistId: users.dentist,
        queueDate: new Date(clinicDateOnly()),
        status: 'CALLED',
        priority: 'ON_TIME',
        checkedInAt: now,
        doneAt: now,
        closeReason: 'STARTED',
      },
    });
    await api('post', `/medical-records/encounters/${id}/cancel`)
      .send({ reason: 'Nhầm' })
      .expect(400);
    await api('post', `/medical-records/encounters/${id}/cancel`)
      .send({ reason: 'Bắt đầu nhầm phiên khám' })
      .expect(200);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: apptId } })).status).toBe(
      'CHECKED_IN',
    );
    const queued = await db.queueEntry.findUniqueOrThrow({ where: { appointmentId: apptId } });
    expect(queued.status).toBe('WAITING');
    expect(queued.doneAt).toBeNull();
    const restarted = await api('post', '/medical-records/encounters/start', 'dentist')
      .send({ appointmentId: apptId })
      .expect(200);
    expect(restarted.body.data.encounterId).toBe(id);
    expect((await db.encounter.findUniqueOrThrow({ where: { id } })).status).toBe('IN_PROGRESS');
    expect(await db.encounterAudit.count({ where: { encounterId: id, action: 'REOPENED' } })).toBe(
      1,
    );
  });
  it('re-issues a deleted prescription and replaces lines when the version is echoed', async () => {
    const id = await fixtureEncounter();
    const body = (drugName: string) => ({
      lines: [{ drugName, dosage: '500 mg', frequency: 'Twice daily', durationDays: 3 }],
    });
    const first = await api('post', `/medical-records/encounters/${id}/prescription`, 'dentist')
      .send(body('Paracetamol'))
      .expect(201);
    await api('post', `/medical-records/encounters/${id}/prescription`, 'dentist')
      .send(body('Paracetamol'))
      .expect(409);
    await api('delete', `/medical-records/prescriptions/${first.body.data.id}`, 'dentist').expect(
      204,
    );
    let read = await api('get', `/medical-records/encounters/${id}`, 'dentist').expect(200);
    expect(read.body.data.prescriptions).toEqual([]);
    await api('post', `/medical-records/encounters/${id}/prescription`, 'dentist')
      .send(body('Ibuprofen'))
      .expect(201);
    read = await api('get', `/medical-records/encounters/${id}`, 'dentist').expect(200);
    const [rx] = read.body.data.prescriptions;
    await api('post', `/medical-records/encounters/${id}/prescription`, 'dentist')
      .send({ ...body('Chlorhexidine 0.12%'), version: rx.version })
      .expect(201);
    read = await api('get', `/medical-records/encounters/${id}`, 'dentist').expect(200);
    expect(
      read.body.data.prescriptions[0].items.map((l: { drugName: string }) => l.drugName),
    ).toEqual(['Chlorhexidine 0.12%']);
  });
  it('rejects overlapping payroll periods and reversed date ranges', async () => {
    await api('post', '/payroll/periods')
      .send({ periodStart: '2025-02-15', periodEnd: '2025-03-15', payrollCycle: 'MONTHLY' })
      .expect(409);
    await api('post', '/payroll/periods')
      .send({ periodStart: '2025-04-30', periodEnd: '2025-04-01', payrollCycle: 'MONTHLY' })
      .expect(400);
  });
  it('allows reuse of a soft-deleted email and prevents duplicate active accounts', async () => {
    const original = await db.user.create({
      data: {
        email: 'reusable@test.local',
        fullName: 'Original',
        passwordHash: 'fixture',
        deletedAt: new Date(),
      },
    });
    const active = await db.user.create({
      data: { email: original.email, fullName: 'Active replacement', passwordHash: 'fixture' },
    });
    expect(active.id).not.toBe(original.id);
    await expect(
      db.user.create({
        data: { email: original.email, fullName: 'Duplicate active', passwordHash: 'fixture' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  describe('staff: employees and dentist profiles (ADR-0009 phase 1)', () => {
    let employeeId: string;

    // A dentist of its own: earlier tests soft-delete `other` and give
    // `dentist` future bookings. Signed directly (the login route is
    // rate-limited and the rate-limit test above has used it up).
    beforeAll(async () => {
      const role = await db.role.findFirstOrThrow({
        where: { code: 'dentist' },
        include: { rolePermissions: { include: { permission: true } } },
      });
      const u = await db.user.create({
        data: {
          email: 'staff-dentist@test.local',
          fullName: 'Staff dentist',
          passwordHash: 'fixture',
          status: 'ACTIVE',
          userRoles: { create: { roleId: role.id } },
        },
      });
      users.staffDentist = u.id;
      tokens.staffDentist = app.get(JwtService).sign({
        sub: u.id,
        email: u.email,
        permissions: role.rolePermissions.map(rp => rp.permission.code),
      });
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        await db.workingSchedule.create({
          data: {
            dentistId: u.id,
            dayOfWeek,
            startTime: new Date('1970-01-01T00:00:00Z'),
            endTime: new Date('1970-01-01T23:59:00Z'),
            validFrom: new Date('2020-01-01'),
            isPaidShift: false,
          },
        });
      }
    });

    it('backfilled the seeded admin as a MANAGER employee', async () => {
      const admin = await db.employee.findFirstOrThrow({ where: { userId: users.admin } });
      expect(admin).toMatchObject({ employeeType: 'MANAGER', employmentStatus: 'ACTIVE' });
      expect(admin.code).toMatch(/^NV-\d{5}$/);
    });

    // HR records are the clinic admin's (migration 027): front desk neither
    // reads nor creates them; it still lists dentists for booking below.
    it('keeps employee records away from reception', async () => {
      await api('get', '/employees', 'reception').expect(403);
      await api('post', '/employees', 'reception')
        .send({ fullName: 'Không được tạo', employeeType: 'ASSISTANT' })
        .expect(403);
    });

    it('creates an employee, links an account and makes them a dentist', async () => {
      const created = await api('post', '/employees')
        .send({ fullName: 'Staff dentist', employeeType: 'ASSISTANT', phone: '0901234567' })
        .expect(201);
      employeeId = created.body.data.id;
      expect(created.body.data.code).toMatch(/^NV-\d{5}$/);

      await api('post', `/employees/${employeeId}/dentist-profile`).send({}).expect(409);
      await api('post', `/employees/${employeeId}/account`)
        .send({ userId: users.staffDentist })
        .expect(200);
      const profile = await api('post', `/employees/${employeeId}/dentist-profile`)
        .send({ licenseNumber: 'CCHN-TEST-001', calendarColor: '#0891B2', defaultSlotMinutes: 45 })
        .expect(201);
      expect(profile.body.data.userId).toBe(users.staffDentist);

      const options = await api('get', '/appointments/dentists', 'reception').expect(200);
      expect(options.body.data).toContainEqual(
        expect.objectContaining({
          id: users.staffDentist,
          calendarColor: '#0891B2',
          practiceStatus: 'ACTIVE',
        }),
      );
    });

    it('refuses to link an account that already belongs to an employee', async () => {
      const second = await api('post', '/employees')
        .send({ fullName: 'Second', employeeType: 'OTHER' })
        .expect(201);
      const res = await api('post', `/employees/${second.body.data.id}/account`)
        .send({ userId: users.staffDentist })
        .expect(409);
      expect(res.body.code).toBe('STAFF_LINK_CONFLICT');
    });

    it('rejects a duplicate license number', async () => {
      const emp = await api('post', '/employees')
        .send({ fullName: 'dentist', employeeType: 'DENTIST' })
        .expect(201);
      await api('post', `/employees/${emp.body.data.id}/account`)
        .send({ userId: users.dentist })
        .expect(200);
      const res = await api('post', `/employees/${emp.body.data.id}/dentist-profile`)
        .send({ licenseNumber: 'CCHN-TEST-001' })
        .expect(409);
      expect(res.body.code).toBe('LICENSE_NUMBER_TAKEN');
    });

    it('lets a dentist edit only the self-service fields of their own profile', async () => {
      await api('patch', `/dentists/${users.staffDentist}`, 'staffDentist')
        .send({ bio: 'Nha chu', specialties: ['NHA_CHU'] })
        .expect(200);
      await api('patch', `/dentists/${users.staffDentist}`, 'staffDentist')
        .send({ licenseNumber: 'CCHN-FAKE' })
        .expect(403);
      await api('patch', `/dentists/${users.staffDentist}`, 'dentist')
        .send({ bio: 'x' })
        .expect(403);
    });

    it('blocks suspending a dentist with upcoming bookings, then refuses new bookings once suspended', async () => {
      const start = new Date(Date.now() + 5 * 24 * 60 * 60000);
      const booked = await db.appointment.create({
        data: {
          patientId,
          dentistId: users.staffDentist,
          startAt: start,
          endAt: new Date(start.getTime() + 30 * 60000),
          status: 'CONFIRMED',
        },
      });
      const blocked = await api('post', `/dentists/${users.staffDentist}/deactivate`)
        .send({ status: 'SUSPENDED', reason: 'Tạm nghỉ phép dài' })
        .expect(409);
      expect(blocked.body.code).toBe('DENTIST_HAS_FUTURE_APPOINTMENTS');
      expect(blocked.body.details.appointments.map((a: { id: string }) => a.id)).toContain(
        booked.id,
      );

      await db.appointment.update({ where: { id: booked.id }, data: { status: 'CANCELLED' } });
      await api('post', `/dentists/${users.staffDentist}/deactivate`)
        .send({ status: 'SUSPENDED', reason: 'Tạm nghỉ phép dài' })
        .expect(200);

      const s = slot();
      await api('post', '/appointments', 'reception')
        .send({ patientId, dentistId: users.staffDentist, ...s, source: 'PHONE' })
        .expect(404);
      const options = await api('get', '/appointments/dentists', 'reception').expect(200);
      expect(options.body.data.map((d: { id: string }) => d.id)).not.toContain(users.staffDentist);
    });

    it('terminating an employee deactivates the linked account', async () => {
      const emp = await api('post', '/employees')
        .send({ fullName: 'reception', employeeType: 'RECEPTIONIST' })
        .expect(201);
      await api('post', `/employees/${emp.body.data.id}/account`)
        .send({ userId: users.reception })
        .expect(200);
      await api('post', `/employees/${emp.body.data.id}/terminate`)
        .send({ reason: 'Hết hợp đồng lao động' })
        .expect(200);
      const account = await db.user.findUniqueOrThrow({ where: { id: users.reception } });
      expect(account.status).toBe('DEACTIVATED');
      expect(
        await db.refreshToken.count({ where: { userId: users.reception, revokedAt: null } }),
      ).toBe(0);
    });
  });

  describe('service catalogue (ADR-0009 phase 2)', () => {
    let categoryId: string;
    let serviceId: string;
    let dentistId: string;

    beforeAll(async () => {
      const role = await db.role.findFirstOrThrow({ where: { code: 'dentist' } });
      const u = await db.user.create({
        data: {
          email: 'catalog-dentist@test.local',
          fullName: 'Catalog dentist',
          passwordHash: 'fixture',
          status: 'ACTIVE',
          userRoles: { create: { roleId: role.id } },
        },
      });
      dentistId = u.id;
      const employee = await db.employee.create({
        data: {
          code: 'NV-CAT01',
          fullName: 'Catalog dentist',
          employeeType: 'DENTIST',
          userId: u.id,
        },
      });
      await db.dentistProfile.create({
        data: {
          employeeId: employee.id,
          userId: u.id,
          calendarColor: '#65A30D',
          specialties: ['TONG_QUAT'],
        },
      });
    });

    it('lets only admins manage the catalogue', async () => {
      await api('post', '/service-categories', 'dentist')
        .send({ code: 'TEST_CAT', name: 'Nhóm thử' })
        .expect(403);
      const category = await api('post', '/service-categories')
        .send({ code: 'TEST_CAT', name: 'Nhóm thử', sortOrder: 99 })
        .expect(201);
      categoryId = category.body.data.id;
      const created = await api('post', '/services')
        .send({
          code: 'TEST_SVC',
          categoryId,
          name: 'Dịch vụ thử',
          defaultDurationMin: 25,
          bufferAfterMin: 5,
          basePrice: 300000,
        })
        .expect(201);
      serviceId = created.body.data.id;
      expect(created.body.data.basePrice).toBe(300000);
      const duplicate = await api('post', '/services')
        .send({ code: 'TEST_SVC', categoryId, name: 'Trùng mã', defaultDurationMin: 30 })
        .expect(409);
      expect(duplicate.body.code).toBe('CATALOG_CODE_TAKEN');
      await api('get', '/services', 'dentist').expect(200);
    });

    it('rejects a service requiring a specialty the dentist lacks', async () => {
      const implant = await api('post', '/services')
        .send({
          code: 'TEST_IMPLANT',
          categoryId,
          name: 'Implant thử',
          defaultDurationMin: 90,
          basePrice: 20000000,
          requiredSpecialty: 'IMPLANT',
        })
        .expect(201);
      const res = await api('post', `/dentists/${dentistId}/services`)
        .send({ serviceId: implant.body.data.id })
        .expect(409);
      expect(res.body.code).toBe('SPECIALTY_REQUIRED');
    });

    it('assigns a service once and lists the dentist as able to perform it', async () => {
      const assigned = await api('post', `/dentists/${dentistId}/services`)
        .send({ serviceId, durationMin: 30 })
        .expect(201);
      expect(assigned.body.data).toMatchObject({
        effectiveDurationMin: 30,
        effectivePrice: 300000,
        current: true,
      });
      const overlap = await api('post', `/dentists/${dentistId}/services`)
        .send({ serviceId })
        .expect(409);
      expect(overlap.body.code).toBe('ASSIGNMENT_OVERLAP');
      const performers = await api('get', `/services/${serviceId}/dentists`, 'dentist').expect(200);
      expect(performers.body.data.map((a: { dentist: { id: string } }) => a.dentist.id)).toContain(
        dentistId,
      );
    });

    it('deactivating a service ends its assignments and blocks new ones', async () => {
      await api('post', `/services/${serviceId}/deactivate`).expect(200);
      const rows = await db.dentistService.findMany({ where: { serviceId } });
      expect(rows.every(r => r.effectiveTo !== null)).toBe(true);
      await api('post', `/dentists/${dentistId}/services`)
        .send({
          serviceId,
          effectiveFrom: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        })
        .expect(409);
      const listed = await api('get', '/services').expect(200);
      expect(listed.body.data.map((s: { id: string }) => s.id)).not.toContain(serviceId);
    });
  });

  it("a custom role holding encounter.cancel cannot cancel another dentist's encounter", async () => {
    // The seeded dentist holds encounter.cancel for its own encounters
    // (migration 042); any role holding it is limited to its own encounters
    // like every other clinical write (404, not 403, so ids can't be probed).
    const encounterId = await fixtureEncounter();
    // Permissions are reloaded from the database on every request
    // (JwtStrategy), so the custom role has to exist for real.
    const perms = await db.permission.findMany({
      where: { code: { in: ['encounter.read.own', 'encounter.cancel'] } },
    });
    const role = await db.role.create({
      data: {
        code: 'senior_dentist_test',
        name: 'Bác sĩ trưởng (test)',
        rolePermissions: { create: perms.map(p => ({ permissionId: p.id })) },
      },
    });
    const senior = await db.user.create({
      data: {
        email: 'senior-dentist@test.local',
        fullName: 'Senior dentist',
        passwordHash: 'fixture',
        status: 'ACTIVE',
        userRoles: { create: { roleId: role.id } },
      },
    });
    const token = app
      .get(JwtService)
      .sign({ sub: senior.id, email: senior.email, permissions: [] });
    await request(app.getHttpServer())
      .post(`/api/v1/medical-records/encounters/${encounterId}/cancel`)
      .auth(token, { type: 'bearer' })
      .send({ reason: 'Không phải lượt khám của tôi' })
      .expect(404);
    expect((await db.encounter.findUniqueOrThrow({ where: { id: encounterId } })).status).toBe(
      'IN_PROGRESS',
    );
    await api('post', `/medical-records/encounters/${encounterId}/cancel`)
      .send({ reason: 'Quản trị hủy' })
      .expect(200);
  });

  describe('time-off approval and schedule overrides (ADR-0009 phase 3)', () => {
    // Front-desk calls use the admin token: the reception account is
    // terminated by the staff tests above. A clinic day well clear of the
    // other tests' bookings.
    const day = new Date(Date.now() + 20 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
    const at = (hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`).toISOString();
    let bookedId: string;

    it('a dentist request stays PENDING and does not block bookings until approved', async () => {
      const booked = await api('post', '/appointments')
        .send({
          patientId,
          dentistId: users.dentist,
          startAt: at('09:00'),
          endAt: at('09:30'),
          source: 'PHONE',
        })
        .expect(201);
      bookedId = booked.body.data.id;

      const request = await api('post', '/appointments/time-offs', 'dentist')
        .send({
          dentistId: users.dentist,
          startAt: at('10:00'),
          endAt: at('12:00'),
          type: 'VACATION',
        })
        .expect(201);
      expect(request.body.data.status).toBe('PENDING');
      const timeOffId = request.body.data.id;

      // Still bookable while pending.
      const inside = await api('post', '/appointments')
        .send({
          patientId,
          dentistId: users.dentist,
          startAt: at('10:30'),
          endAt: at('11:00'),
          source: 'PHONE',
        })
        .expect(201);

      await api('post', `/appointments/time-offs/${timeOffId}/approve`, 'dentist')
        .send({})
        .expect(403);
      const approved = await api('post', `/appointments/time-offs/${timeOffId}/approve`)
        .send({ note: 'Đồng ý' })
        .expect(200);
      expect(approved.body.data.status).toBe('APPROVED');
      expect(approved.body.data.affectedAppointments.map((a: { id: string }) => a.id)).toContain(
        inside.body.data.id,
      );

      const refused = await api('post', '/appointments')
        .send({
          patientId,
          dentistId: users.dentist,
          startAt: at('11:00'),
          endAt: at('11:30'),
          source: 'PHONE',
        })
        .expect(400);
      expect(refused.body.message).toMatch(/nghỉ phép/);
      await api('post', `/appointments/${inside.body.data.id}/cancel`)
        .send({ reason: 'Bác sĩ nghỉ phép' })
        .expect(200);
    });

    it('closing the day lists the booking in the impact report until the override is removed', async () => {
      await api('post', '/appointments/schedule-overrides', 'dentist')
        .send({ dentistId: users.dentist, date: day, kind: 'CLOSED', reason: 'Tự đóng lịch' })
        .expect(403);
      const closed = await api('post', '/appointments/schedule-overrides')
        .send({ dentistId: users.dentist, date: day, kind: 'CLOSED', reason: 'Sửa ghế nha' })
        .expect(201);
      expect(closed.body.data.affectedAppointments.map((a: { id: string }) => a.id)).toContain(
        bookedId,
      );

      const impact = await api(
        'get',
        `/appointments/schedule-impact?dentistId=${users.dentist}&from=${day}&to=${day}`,
      ).expect(200);
      expect(impact.body.data).toContainEqual(
        expect.objectContaining({ id: bookedId, reason: 'CLOSED' }),
      );

      const availability = await api(
        'get',
        `/appointments/availability?dentistId=${users.dentist}&date=${day}`,
      ).expect(200);
      expect(availability.body.data ?? availability.body).toMatchObject({
        blockedReason: 'CLOSED',
      });

      await api('delete', `/appointments/schedule-overrides/${closed.body.data.id}`).expect(200);
      const after = await api(
        'get',
        `/appointments/schedule-impact?dentistId=${users.dentist}&from=${day}&to=${day}`,
      ).expect(200);
      expect(after.body.data.map((a: { id: string }) => a.id)).not.toContain(bookedId);
    });
  });

  it('availability search lists active dentists with free starts and skips suspended ones', async () => {
    const day = new Date(Date.now() + 25 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
    const res = await api(
      'get',
      `/appointments/availability/search?date=${day}&durationMin=45`,
    ).expect(200);
    const rows = res.body.data as Array<{
      dentistId: string;
      durationMin: number;
      availableSlots: string[];
    }>;
    const mine = rows.find(r => r.dentistId === users.dentist);
    expect(mine).toBeDefined();
    expect(mine!.durationMin).toBe(45);
    expect(mine!.availableSlots.length).toBeGreaterThan(0);
    // Suspended by the staff tests above (BR-STAFF-006).
    expect(rows.map(r => r.dentistId)).not.toContain(users.staffDentist);
    // Every listed start really is bookable for that length.
    const first = mine!.availableSlots[0];
    const startAt = new Date(`${day}T${first}:00+07:00`);
    await api('post', '/appointments')
      .send({
        patientId,
        dentistId: users.dentist,
        startAt: startAt.toISOString(),
        endAt: new Date(startAt.getTime() + 45 * 60000).toISOString(),
        source: 'PHONE',
      })
      .expect(201);
  });

  describe('multi-service appointments, walk-in and LEFT (ADR-0009 phase 5)', () => {
    let serviceA: string;
    let serviceB: string;
    const day = new Date(Date.now() + 30 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
    const at = (hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`).toISOString();

    beforeAll(async () => {
      const category = await db.serviceCategory.create({
        data: { code: 'P5_TEST', name: 'Phase 5' },
      });
      const mk = (code: string, minutes: number, before: number, after: number) =>
        db.service.create({
          data: {
            code,
            categoryId: category.id,
            name: code,
            defaultDurationMin: minutes,
            bufferBeforeMin: before,
            bufferAfterMin: after,
            basePrice: 200000,
          },
        });
      serviceA = (await mk('P5_A', 30, 0, 10)).id;
      serviceB = (await mk('P5_B', 20, 5, 0)).id;
      for (const serviceId of [serviceA, serviceB]) {
        await db.dentistService.create({
          data: { dentistId: users.dentist, serviceId, effectiveFrom: new Date('2020-01-01') },
        });
      }
    });

    it('matches a waiting patient by clinic half-day and books the request once', async () => {
      const p = await patient();
      const { body } = await api('post', '/waitlist')
        .send({
          patientId: p,
          serviceId: serviceA,
          dentistId: null,
          fromDate: day,
          toDate: day,
          period: 'PM',
          note: '',
        })
        .expect(201);
      const id = body.data.id;
      const match = (time: string) =>
        api('get', '/waitlist')
          .query({
            serviceId: serviceA,
            dentistId: users.dentist,
            startAt: at(time),
          })
          .expect(200);
      expect((await match('09:00')).body.data.map((r: { id: string }) => r.id)).not.toContain(id);
      expect((await match('14:00')).body.data.map((r: { id: string }) => r.id)).toContain(id);
      const booking = {
        patientId: p,
        dentistId: users.dentist,
        serviceIds: [serviceA],
        startAt: at('14:00'),
        source: 'PHONE',
        waitlistEntryId: id,
      };
      const booked = await api('post', '/appointments').send(booking).expect(201);
      await api('post', '/appointments')
        .send({ ...booking, startAt: at('15:00') })
        .expect(409);
      expect(await db.appointment.count({ where: { patientId: p } })).toBe(1);
      expect(await db.waitlistEntry.findUnique({ where: { id } })).toMatchObject({
        status: 'BOOKED',
        appointmentId: booked.body.data.id,
      });
    });

    it('books services as one visit with snapshots and buffers', async () => {
      const res = await api('post', '/appointments')
        .send({
          patientId,
          dentistId: users.dentist,
          startAt: at('09:00'),
          serviceIds: [serviceA, serviceB],
          source: 'PHONE',
        })
        .expect(201);
      const appt = await db.appointment.findUniqueOrThrow({
        where: { id: res.body.data.id },
        include: { services: true },
      });
      expect(appt.endAt.toISOString()).toBe(at('09:50'));
      expect(appt).toMatchObject({
        calculatedDurationMin: 50,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
      });
      expect(appt.services.map(sv => sv.serviceCode).sort()).toEqual(['P5_A', 'P5_B']);

      // 09:50 + 10 min clean-up: 09:55 is taken, 10:00 is free.
      const p2 = await patient();
      await api('post', '/appointments')
        .send({
          patientId: p2,
          dentistId: users.dentist,
          startAt: at('09:55'),
          endAt: at('10:10'),
          source: 'PHONE',
        })
        .expect(409);
      await api('post', '/appointments')
        .send({
          patientId: p2,
          dentistId: users.dentist,
          startAt: at('10:00'),
          endAt: at('10:15'),
          source: 'PHONE',
        })
        .expect(201);

      const history = await api('get', `/appointments/${res.body.data.id}/history`).expect(200);
      expect(history.body.data.events[0]).toMatchObject({ action: 'APPOINTMENT_CREATED' });
    });

    it('a walk-in is checked in now; LEFT releases the slot', async () => {
      // A dentist of its own: the other tests keep users.dentist busy around now.
      const role = await db.role.findFirstOrThrow({ where: { code: 'dentist' } });
      const walkInDentist = await db.user.create({
        data: {
          email: 'walkin-dentist@test.local',
          fullName: 'Walk-in dentist',
          passwordHash: 'fixture',
          status: 'ACTIVE',
          userRoles: { create: { roleId: role.id } },
        },
      });
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        await db.workingSchedule.create({
          data: {
            dentistId: walkInDentist.id,
            dayOfWeek,
            startTime: new Date('1970-01-01T00:00:00Z'),
            endTime: new Date('1970-01-01T23:59:00Z'),
            validFrom: new Date('2020-01-01'),
            isPaidShift: false,
          },
        });
      }
      const walkIn = await api('post', '/appointments/walk-in')
        .send({ patientId: await patient(), dentistId: walkInDentist.id, durationMin: 5 })
        .expect(201);
      expect(walkIn.body.data).toMatchObject({ status: 'CHECKED_IN', visitKind: 'WALK_IN' });

      await api('post', `/appointments/${walkIn.body.data.id}/left`, 'dentist')
        .send({ reason: 'Bệnh nhân có việc gấp' })
        .expect(403);
      const left = await api('post', `/appointments/${walkIn.body.data.id}/left`)
        .send({ reason: 'Bệnh nhân có việc gấp' })
        .expect(200);
      expect(left.body.data).toMatchObject({ status: 'LEFT', leftReason: 'Bệnh nhân có việc gấp' });
      // Sent twice (A3-21): the first answer again, nothing changes.
      await api('post', `/appointments/${walkIn.body.data.id}/left`)
        .send({ reason: 'Lần thứ hai' })
        .expect(200);
      // A3-04: "Đã về" by mistake is undone the same day, back in line.
      const back = await api('post', `/appointments/${walkIn.body.data.id}/undo-left`)
        .send({ reason: 'Bấm nhầm Đã về' })
        .expect(200);
      expect(back.body.data).toMatchObject({ status: 'CHECKED_IN', leftAt: null });
      const reopened = await db.queueEntry.findUniqueOrThrow({
        where: { appointmentId: walkIn.body.data.id },
      });
      expect(reopened).toMatchObject({ status: 'WAITING', doneAt: null });
      // A3-02: a second walk-in for the busy dentist joins the queue.
      const second = await api('post', '/appointments/walk-in')
        .send({ patientId: await patient(), dentistId: walkInDentist.id, durationMin: 5 })
        .expect(201);
      expect(new Date(second.body.data.startAt).getTime()).not.toBe(
        new Date(walkIn.body.data.startAt).getTime(),
      );
    });
  });

  describe('dispatch queue (ADR-0009 phase 6)', () => {
    let d1: string;
    let d2: string;

    async function allDayDentist(email: string) {
      const role = await db.role.findFirstOrThrow({ where: { code: 'dentist' } });
      const u = await db.user.create({
        data: {
          email,
          fullName: email,
          passwordHash: 'fixture',
          status: 'ACTIVE',
          userRoles: { create: { roleId: role.id } },
        },
      });
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        await db.workingSchedule.create({
          data: {
            dentistId: u.id,
            dayOfWeek,
            startTime: new Date('1970-01-01T00:00:00Z'),
            endTime: new Date('1970-01-01T23:59:00Z'),
            validFrom: new Date('2020-01-01'),
            isPaidShift: false,
          },
        });
      }
      return u.id;
    }

    /** A 1-minute booking starting `offsetMin` from now, checked in through the API. */
    async function checkedIn(dentistId: string, offsetMin: number) {
      const start = new Date(Math.floor(Date.now() / 60000) * 60000 + offsetMin * 60000);
      const a = await db.appointment.create({
        data: {
          patientId: await patient(),
          dentistId,
          startAt: start,
          endAt: new Date(start.getTime() + 60000),
          status: 'SCHEDULED',
        },
      });
      await api('post', `/appointments/${a.id}/check-in`).send({}).expect(200);
      return a.id;
    }

    const queueOf = async (dentistId: string) =>
      (await api('get', `/queue?dentistId=${dentistId}`).expect(200)).body.data as Array<{
        id: string;
        appointmentId: string;
        status: string;
        priority: string;
        position: number | null;
      }>;

    beforeAll(async () => {
      d1 = await allDayDentist('queue-d1@test.local');
      d2 = await allDayDentist('queue-d2@test.local');
    });

    it('orders by class, calls one at a time, skips, transfers and closes', async () => {
      const late = await checkedIn(d1, -20);
      const onTime = await checkedIn(d1, -5);
      const walkIn = (
        await api('post', '/appointments/walk-in')
          .send({ patientId: await patient(), dentistId: d1, durationMin: 5 })
          .expect(201)
      ).body.data.id as string;

      let q = await queueOf(d1);
      expect(q.map(e => [e.appointmentId, e.priority, e.position])).toEqual([
        [onTime, 'ON_TIME', 1],
        [late, 'LATE', 2],
        [walkIn, 'WALK_IN', 3],
      ]);
      const entry = (id: string) => q.find(e => e.appointmentId === id)!.id;

      // BR-DSP-004: an emergency jumps the line.
      await api('post', `/queue/${entry(walkIn)}/emergency`)
        .send({ reason: 'Sưng mặt, sốt cao' })
        .expect(200);
      q = await queueOf(d1);
      expect(q[0]).toMatchObject({ appointmentId: walkIn, priority: 'EMERGENCY', position: 1 });

      // Another dentist cannot touch this queue; one called patient per dentist.
      await api('post', `/queue/${entry(walkIn)}/call`, 'dentist').expect(404);
      await api('post', `/queue/${entry(walkIn)}/call`).expect(200);
      const busy = await api('post', `/queue/${entry(onTime)}/call`).expect(409);
      expect(busy.body.code).toBe('QUEUE_DENTIST_BUSY');

      // BR-DSP-003: skipped goes to the end, and the next one can be called.
      await api('post', `/queue/${entry(walkIn)}/skip`)
        .send({ reason: 'Gọi 2 lần' })
        .expect(200);
      await api('post', `/queue/${entry(onTime)}/call`).expect(200);
      q = await queueOf(d1);
      expect(q.map(e => e.status)).toEqual(['CALLED', 'WAITING', 'SKIPPED']);

      // BR-DSP-005: the late patient moves to d2, keeping their class.
      await api('post', `/queue/${entry(late)}/transfer`)
        .send({ dentistId: d2, reason: 'BS 1 quá tải' })
        .expect(200);
      expect((await db.appointment.findUniqueOrThrow({ where: { id: late } })).dentistId).toBe(d2);
      expect((await queueOf(d2)).map(e => [e.appointmentId, e.priority])).toEqual([[late, 'LATE']]);
      expect(await db.appointmentRescheduleLog.count({ where: { appointmentId: late } })).toBe(1);

      // Starting the exam and LEFT close entries (D5). Starting is the
      // dentist's step (migration 027): the admin token is refused.
      await api('post', `/appointments/${onTime}/start-encounter`).expect(403);
      const dentistRole = await db.role.findFirstOrThrow({
        where: { code: 'dentist' },
        include: { rolePermissions: { include: { permission: true } } },
      });
      tokens.queueD1 = app.get(JwtService).sign({
        sub: d1,
        email: 'queue-d1@test.local',
        permissions: dentistRole.rolePermissions.map(rp => rp.permission.code),
      });
      await api('post', `/appointments/${onTime}/start-encounter`, 'queueD1').expect(200);
      await api('post', `/appointments/${walkIn}/left`)
        .send({ reason: 'Chờ lâu, xin về' })
        .expect(200);
      expect(await queueOf(d1)).toEqual([]);
      const closed = await db.queueEntry.findMany({
        where: { appointmentId: { in: [onTime, walkIn] } },
        orderBy: { closeReason: 'asc' },
      });
      expect(closed.map(c => [c.closeReason, c.status])).toEqual([
        ['LEFT', 'LEFT'],
        ['STARTED', 'DONE'],
      ]);

      const history = await api('get', `/appointments/${walkIn}/history`).expect(200);
      expect(history.body.data.events.map((e: { action: string }) => e.action)).toEqual(
        expect.arrayContaining([
          'QUEUE_EMERGENCY',
          'QUEUE_CALLED',
          'QUEUE_SKIPPED',
          'APPOINTMENT_LEFT',
        ]),
      );
    });

    it("reassigns a day's bookings to a substitute, listing what it could not move", async () => {
      const day = new Date(Date.now() + 3 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
      const at = (hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
      const book = async (dentistId: string, hhmm: string) =>
        (
          await db.appointment.create({
            data: {
              patientId: await patient(),
              dentistId,
              startAt: at(hhmm),
              endAt: new Date(at(hhmm).getTime() + 30 * 60000),
              status: 'SCHEDULED',
            },
          })
        ).id;
      const free = await book(d1, '10:00');
      const clash = await book(d1, '11:00');
      await book(d2, '11:15');

      await api('post', '/queue/reassign-day', 'dentist')
        .send({ fromDentistId: d1, toDentistId: d2, date: day, reason: 'BS 1 nghỉ ốm' })
        .expect(403);
      const res = await api('post', '/queue/reassign-day')
        .send({ fromDentistId: d1, toDentistId: d2, date: day, reason: 'BS 1 nghỉ ốm' })
        .expect(200);
      expect(res.body.data.moved.map((m: { appointmentId: string }) => m.appointmentId)).toEqual([
        free,
      ]);
      expect(res.body.data.failed.map((f: { appointmentId: string }) => f.appointmentId)).toEqual([
        clash,
      ]);
      expect((await db.appointment.findUniqueOrThrow({ where: { id: clash } })).dentistId).toBe(d1);
    });

    it('a treatment may name an active catalogue service (D6)', async () => {
      const enc = await fixtureEncounter();
      const category = await db.serviceCategory.create({ data: { code: 'P6_TEST', name: 'P6' } });
      const mk = (code: string, isActive: boolean) =>
        db.service.create({
          data: {
            code,
            categoryId: category.id,
            name: code,
            defaultDurationMin: 30,
            basePrice: 300000,
            isActive,
          },
        });
      const active = await mk('P6_ON', true);
      const inactive = await mk('P6_OFF', false);
      const body = (serviceId: string) => ({ serviceId, procedure: 'Trám', unitPrice: 300000 });
      await api('post', `/medical-records/encounters/${enc}/treatments`, 'dentist')
        .send(body(inactive.id))
        .expect(400);
      const ok = await api('post', `/medical-records/encounters/${enc}/treatments`, 'dentist')
        .send(body(active.id))
        .expect(201);
      expect(
        (await db.treatment.findUniqueOrThrow({ where: { id: ok.body.data.id } })).serviceId,
      ).toBe(active.id);
    });
  });

  describe('ADR-0009 acceptance (phase 7)', () => {
    const acc: Record<string, string> = {};
    const as = (who: string, method: 'get' | 'post' | 'put' | 'patch', path: string) =>
      request(app.getHttpServer())[method](`/api/v1${path}`).auth(acc[`${who}Token`], {
        type: 'bearer',
      });

    /** A fresh user with one role and a signed token (permissions come from the DB). */
    async function member(key: string, roleCode: string) {
      const role = await db.role.findFirstOrThrow({ where: { code: roleCode } });
      const u = await db.user.create({
        data: {
          email: `acc-${key}@test.local`,
          fullName: `Acceptance ${key}`,
          passwordHash: 'fixture',
          status: 'ACTIVE',
          userRoles: { create: { roleId: role.id } },
        },
      });
      acc[key] = u.id;
      acc[`${key}Token`] = app.get(JwtService).sign({ sub: u.id, email: u.email });
    }

    beforeAll(async () => {
      await member('desk', 'receptionist');
      await member('doc', 'dentist');
      acc.adminToken = tokens.admin;
    });

    it('runs from a new employee to a paid invoice, with audit and business codes', async () => {
      // 1. HR: the employee gets an account and a dentist profile (phase 1).
      const employee = await as('admin', 'post', '/employees')
        .send({ fullName: 'Acceptance doc', employeeType: 'ASSISTANT' })
        .expect(201);
      await as('admin', 'post', `/employees/${employee.body.data.id}/account`)
        .send({ userId: acc.doc })
        .expect(200);
      await as('admin', 'post', `/employees/${employee.body.data.id}/dentist-profile`)
        .send({ licenseNumber: 'CCHN-ACC-001' })
        .expect(201);

      // 2. Catalogue: a service with clean-up time, assigned to the dentist (phase 2).
      const category = await as('admin', 'post', '/service-categories')
        .send({ code: 'ACC', name: 'Acceptance' })
        .expect(201);
      const service = await as('admin', 'post', '/services')
        .send({
          code: 'ACC_FILL',
          recallIntervalMonths: 6,
          categoryId: category.body.data.id,
          name: 'Trám răng (nghiệm thu)',
          defaultDurationMin: 15,
          bufferBeforeMin: 0,
          bufferAfterMin: 5,
          basePrice: 400000,
          requiredSpecialty: null,
        })
        .expect(201);
      const serviceId = service.body.data.id as string;
      await as('admin', 'post', `/dentists/${acc.doc}/services`).send({ serviceId }).expect(201);

      // 3. Schedule: the whole day, every day (phase 3).
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        await as('admin', 'post', '/appointments/schedules')
          .send({
            dentistId: acc.doc,
            dayOfWeek,
            startTime: '00:00',
            endTime: '23:59',
            validFrom: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
          })
          .expect(201);
      }

      // 4. Front desk books by service (phases 4–5), on a safe day ahead; the
      // visit is moved to now in the database just before the check-in.
      const p = await patient();
      const startAt = new Date(
        `${new Date(Date.now() + 3 * 86400000 + 7 * 3600000).toISOString().slice(0, 10)}T09:00:00+07:00`,
      );
      const day = clinicDateOnly(startAt);
      const waiting = await as('desk', 'post', '/waitlist')
        .send({
          patientId: p,
          serviceId,
          dentistId: acc.doc,
          fromDate: day,
          toDate: day,
          period: 'AM',
          note: '',
        })
        .expect(201);
      const booked = await as('desk', 'post', '/appointments')
        .send({
          waitlistEntryId: waiting.body.data.id,
          patientId: p,
          dentistId: acc.doc,
          startAt: startAt.toISOString(),
          serviceIds: [serviceId],
          source: 'PHONE',
        })
        .expect(201);
      const appointmentId = booked.body.data.id as string;
      const coverage =
        '/billing/reports/shift-coverage?from=' + day + '&to=' + day + '&dentistId=' + acc.doc;
      await as('doc', 'get', coverage).expect(403);
      const report = await as('admin', 'get', coverage).expect(200);
      expect(report.body.data.cells.find((c: { hour: number }) => c.hour === 9)).toMatchObject({
        availableMin: 60,
        demandMin: 20,
        bookedMin: 20,
      });
      // The same slot again is refused with its business code (issue #8).
      const clash = await as('desk', 'post', '/appointments')
        .send({
          patientId: await patient(),
          dentistId: acc.doc,
          startAt: new Date(startAt.getTime() + 15 * 60000).toISOString(),
          endAt: new Date(startAt.getTime() + 30 * 60000).toISOString(),
          source: 'PHONE',
        })
        .expect(409);
      expect(clash.body.code).toBe('SLOT_CONFLICT');

      // 5. Check-in puts the patient in the queue; the dentist calls and starts (phase 6).
      const now = new Date(Math.floor(Date.now() / 60000) * 60000);
      await db.appointment.update({
        where: { id: appointmentId },
        data: { startAt: now, endAt: new Date(now.getTime() + 15 * 60000) },
      });
      await as('desk', 'post', `/appointments/${appointmentId}/check-in`).send({}).expect(200);
      const queue = await as('doc', 'get', '/queue').expect(200);
      expect(queue.body.data).toEqual([
        expect.objectContaining({
          appointmentId,
          status: 'WAITING',
          priority: 'ON_TIME',
          position: 1,
        }),
      ]);
      await as('doc', 'post', `/queue/${queue.body.data[0].id}/call`).expect(200);
      const chairs = await as('doc', 'get', '/queue/chairs').expect(200);
      expect(chairs.body.data).toEqual([
        expect.objectContaining({
          next: expect.objectContaining({ id: queue.body.data[0].id, called: true }),
        }),
      ]);
      const started = await as(
        'doc',
        'post',
        `/appointments/${appointmentId}/start-encounter`,
      ).expect(200);
      const encounterId = started.body.data.encounter.id as string;
      expect((await as('doc', 'get', '/queue').expect(200)).body.data).toEqual([]);
      const afterExam = await as('doc', 'get', '/queue/chairs').expect(200);
      expect(afterExam.body.data[0]).toMatchObject({
        next: null,
        current: expect.arrayContaining([
          expect.objectContaining({
            name: queue.body.data[0].appointment.patient.fullName,
            startedAt: expect.any(String),
          }),
        ]),
      });

      // 6. Exam: a catalogue treatment, the note, close → draft invoice.
      const template = await as('doc', 'post', '/medical-records/visit-templates')
        .send({
          name: 'Nghiệm thu',
          serviceId,
          soap: { subjective: '', objective: 'Ghi chú UAT', assessment: '', plan: '' },
          treatments: [],
        })
        .expect(201);
      const base = '/medical-records/encounters/' + encounterId + '/visit-templates';
      const preview = await as(
        'doc',
        'get',
        base + '/' + template.body.data.id + '/preview',
      ).expect(200);
      await as('doc', 'post', base + '/apply')
        .send({ templateId: template.body.data.id, version: preview.body.data.version })
        .expect(200);
      await as('doc', 'post', `/medical-records/encounters/${encounterId}/treatments`)
        .send({
          serviceId,
          procedure: 'Trám răng (nghiệm thu)',
          unitPrice: 400000,
          toothNumbers: [26],
        })
        .expect(201);
      await as('doc', 'put', `/medical-records/encounters/${encounterId}/clinical-note`)
        .send({ diagnosis: 'Sâu răng 26' })
        .expect(200);
      await as('doc', 'post', `/medical-records/encounters/${encounterId}/close`)
        .send({ summary: 'Đã trám' })
        .expect(200);
      const invoice = await invoiceFor(encounterId);
      expect(Number(invoice.total)).toBe(400000);
      const dates = await as(
        'desk',
        'get',
        '/appointments/follow-up/' + encounterId + '/' + p,
      ).expect(200);
      expect(dates.body.data).toEqual([
        expect.objectContaining({
          service: 'Trám răng (nghiệm thu)',
          date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        }),
      ]);

      // 7. Billing: issue and pay in full.
      await as('admin', 'post', `/billing/invoices/${invoice.id}/issue`)
        .send({ version: invoice.version })
        .expect(200);
      await as('admin', 'post', `/billing/invoices/${invoice.id}/payments`)
        .send({ amount: 400000, method: 'CASH' })
        .expect(201);
      expect((await db.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).status).toBe(
        'PAID',
      );
      expect(
        (await db.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).status,
      ).toBe('COMPLETED');

      // 8. Audit trail: every step left its record.
      const actions = async (targetId: string) =>
        (await db.auditLog.findMany({ where: { targetId }, select: { action: true } })).map(
          a => a.action,
        );
      expect(await actions(employee.body.data.id)).toEqual(
        expect.arrayContaining(['EMPLOYEE_CREATED', 'EMPLOYEE_ACCOUNT_LINKED']),
      );
      expect(await actions(serviceId)).toContain('SERVICE_CREATED');
      const history = await as('desk', 'get', `/appointments/${appointmentId}/history`).expect(200);
      expect(history.body.data.events.map((e: { action: string }) => e.action)).toEqual(
        expect.arrayContaining([
          'APPOINTMENT_CREATED',
          'APPOINTMENT_CHECKED_IN',
          'QUEUE_CALLED',
          'APPOINTMENT_EXAM_STARTED',
          'APPOINTMENT_COMPLETED',
        ]),
      );
    });

    // Guards run before validation, so an invalid body tells "allowed" (400)
    // from "forbidden" (403) without changing any data.
    it.each<[string, 'desk' | 'doc', 'get' | 'post', string, number]>([
      ['front desk reads the queue', 'desk', 'get', '/queue', 200],
      ['front desk reassigns a day', 'desk', 'post', '/queue/reassign-day', 400],
      ['front desk takes a walk-in', 'desk', 'post', '/appointments/walk-in', 400],
      ['front desk cannot manage the catalogue', 'desk', 'post', '/services', 403],
      [
        'front desk cannot approve time-off',
        'desk',
        'post',
        `/appointments/time-offs/${randomUUID()}/approve`,
        403,
      ],
      ['front desk cannot read payroll', 'desk', 'get', '/payroll/config', 403],
      ['dentist reads their queue', 'doc', 'get', '/queue', 200],
      ['dentist cannot reassign a day', 'doc', 'post', '/queue/reassign-day', 403],
      ['dentist cannot flag an emergency', 'doc', 'post', `/queue/${randomUUID()}/emergency`, 403],
      ['dentist cannot move a patient', 'doc', 'post', `/queue/${randomUUID()}/transfer`, 403],
      ['dentist cannot take a walk-in', 'doc', 'post', '/appointments/walk-in', 403],
      ['dentist cannot manage employees', 'doc', 'post', '/employees', 403],
      ['dentist cannot manage the catalogue', 'doc', 'post', '/services', 403],
    ])('permission matrix: %s', async (_name, who, method, path, status) => {
      await as(who, method, path).send({}).expect(status);
    });
  });

  describe('performance smoke (phase 7)', () => {
    // Generous budgets: they catch an N+1 or a missing index turning a
    // screen into seconds, not CI-machine jitter. Measured locally:
    // docs/08_Testing/adr-0009-acceptance.md.
    it('searches 20 busy dentists and lists a 60-patient queue quickly', async () => {
      const role = await db.role.findFirstOrThrow({ where: { code: 'dentist' } });
      const day = new Date(Date.now() + 9 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
      const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
      for (let d = 0; d < 20; d++) {
        const u = await db.user.create({
          data: {
            email: `perf-${d}@test.local`,
            fullName: `Perf ${d}`,
            passwordHash: 'fixture',
            status: 'ACTIVE',
            userRoles: { create: { roleId: role.id } },
          },
        });
        await db.workingSchedule.createMany({
          data: [0, 1, 2, 3, 4, 5, 6].map(dayOfWeek => ({
            dentistId: u.id,
            dayOfWeek,
            startTime: new Date('1970-01-01T01:00:00Z'),
            endTime: new Date('1970-01-01T20:00:00Z'),
            validFrom: new Date('2020-01-01'),
            isPaidShift: false,
          })),
        });
        const p = await patient();
        // 20 bookings on the searched day, and 3 queued patients today.
        await db.appointment.createMany({
          data: Array.from({ length: 20 }, (_, i) => {
            const start = new Date(`${day}T08:00:00+07:00`).getTime() + i * 30 * 60000;
            return {
              patientId: p,
              dentistId: u.id,
              startAt: new Date(start),
              endAt: new Date(start + 15 * 60000),
              status: 'SCHEDULED' as const,
            };
          }),
        });
        for (let q = 0; q < 3; q++) {
          const start = new Date(Date.now() - (q + 1) * 60000);
          const a = await db.appointment.create({
            data: {
              patientId: p,
              dentistId: u.id,
              startAt: start,
              endAt: new Date(start.getTime() + 30000),
              status: 'CHECKED_IN',
              checkedInAt: start,
            },
          });
          await db.queueEntry.create({
            data: {
              appointmentId: a.id,
              dentistId: u.id,
              queueDate: new Date(today),
              priority: 'ON_TIME',
              checkedInAt: start,
            },
          });
        }
      }
      const timed = async (path: string) => {
        const t0 = Date.now();
        const res = await api('get', path).expect(200);
        return { ms: Date.now() - t0, body: res.body };
      };
      const search = await timed(`/appointments/availability/search?date=${day}`);
      expect(search.body.data.length).toBeGreaterThanOrEqual(20);
      expect(search.ms).toBeLessThan(3000);
      const queue = await timed('/queue');
      expect(queue.body.data.length).toBeGreaterThanOrEqual(60);
      expect(queue.ms).toBeLessThan(1500);
      process.stdout.write(`[perf] availability search ${search.ms} ms, queue ${queue.ms} ms\n`);
    }, 60000);
  });
});
