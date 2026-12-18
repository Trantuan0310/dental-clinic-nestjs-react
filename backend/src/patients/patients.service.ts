import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma, Gender, RecallStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../common/guards/permissions.guard';
import { isRowScoped } from '../common/row-scope';
import { PaginatedResult, PaginationSchema } from '../common/dto/pagination.dto';
import { clinicDateOnly, endOfDayInclusive, startOfClinicDay } from '../common/date-range.util';
import {
  PATIENT_CLINICAL_DATA_CHANGED_EVENT,
  PatientClinicalDataChangedEvent,
} from '../common/events/domain-events';
import {
  dentistCanReadPatient,
  dentistMayEditMedicalHistory,
  patientIdsReadableByDentist,
  patientReadableByDentistWhere,
} from '../common/dentist-patient-access';
import {
  CreatePatientDto,
  LookupPatientDto,
  ListPatientsQueryDto,
  MergePatientsDto,
  SoftDeletePatientDto,
  UpdatePatientDto,
  OverrideDobDto,
  PatientIdentifierInputDto,
  UpdateMedicalHistoryDto,
} from './dto/patient.dto';
import {
  DobLockedException,
  IdentifierAlreadyExistsException,
  IdentifierDuplicateOnPatientException,
  PatientCannotDeleteException,
  PatientCodeConflictException,
  PatientContactRequiredException,
  PatientMergeInvalidException,
  PatientNotFoundException,
  PatientVersionConflictException,
} from './domain/exceptions';
import {
  isMinor,
  isValidDob,
  isValidEmail,
  isValidIdentifierValue,
  isValidVnPhone,
  foldName,
  medicalListChanges,
  mergeStringLists,
  readJsonStringArray,
} from './domain/patient-rules';

/** `{ medicalChanges }` for the audit metadata, or nothing when no list changed. */
const medicalAudit = (changes: ReturnType<typeof medicalListChanges>) =>
  Object.keys(changes).length ? { medicalChanges: changes } : {};

/**
 * Matches the millisecond a client echoed back: timestamptz keeps
 * microseconds, JSON dates only milliseconds.
 */
function sameInstant(iso: string): Prisma.DateTimeFilter {
  const at = new Date(iso);
  return { gte: at, lt: new Date(at.getTime() + 1) };
}

/**
 * PatientsService — root aggregate for patient demographics.
 *
 * Pure module isolation (BD-0003): no inbound events. Cross-module
 * references (encounters, invoices) live in CrossModuleProxyController so
 * row-level + permission enforcement happens there.
 */
@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  /** Allergies/history feed the cached AI summary — let it drop stale copies. */
  emitClinicalDataChanged(patientId: string): void {
    const payload: PatientClinicalDataChangedEvent = { patientId };
    this.events.emit(PATIENT_CLINICAL_DATA_CHANGED_EVENT, payload);
  }

  // ============================================================================
  // Code generator (BR-PT-001)
  // ============================================================================

  private async generatePatientCode(db: Prisma.TransactionClient = this.prisma): Promise<string> {
    // Clinic calendar year, as invoice codes (A2-27): 00:00-06:59 on
    // 1 January in Vietnam is still the old year in UTC.
    const year = clinicDateOnly().slice(0, 4);
    const rows = await db.$queryRaw<Array<{ nextval: bigint }>>`
      SELECT nextval('patient_code_seq')
    `;
    const next = rows[0].nextval;
    const padded = String(Number(next)).padStart(5, '0');
    return `PAT-${year}-${padded}`;
  }

  // ============================================================================
  // CRUD
  // ============================================================================

  /**
   * `outerTx`: write inside the caller's transaction (an online booking
   * confirmed with a new record), so the record rolls back with the visit.
   */
  async create(dto: CreatePatientDto, actor: JwtPayload, outerTx?: Prisma.TransactionClient) {
    const dob = new Date(dto.dob);
    if (!isValidDob(dob)) {
      throw new PatientContactRequiredException('Ngày sinh không hợp lệ');
    }
    if (dto.primaryPhone !== undefined && dto.primaryPhone !== null) {
      if (!isValidVnPhone(dto.primaryPhone)) {
        throw new PatientContactRequiredException('Số điện thoại không hợp lệ');
      }
    }
    if (dto.email && !isValidEmail(dto.email)) {
      throw new PatientContactRequiredException('Email không hợp lệ');
    }

    this.assertContactRules(dob, dto);

    for (const ident of dto.identifiers ?? []) {
      if (!isValidIdentifierValue(ident.type, ident.value)) {
        throw new PatientContactRequiredException(
          `Giấy tờ ${ident.type} không hợp lệ: ${ident.value}`,
        );
      }
    }

    // On the caller's connection when inside its transaction (one connection
    // per online confirmation).
    const code = await this.generatePatientCode(outerTx);

    const write = async (tx: Prisma.TransactionClient) => {
      const patient = await tx.patient.create({
        data: {
          code,
          fullName: dto.fullName.trim(),
          dob,
          gender: dto.gender,
          primaryPhone: dto.primaryPhone ?? null,
          email: dto.email ? dto.email.toLowerCase() : null,
          address: dto.address ?? null,
          occupation: dto.occupation ?? null,
          allergies: (dto.allergies ?? []) as unknown as Prisma.InputJsonValue,
          chronicDiseases: (dto.chronicDiseases ?? []) as unknown as Prisma.InputJsonValue,
          currentMedications: (dto.currentMedications ?? []) as unknown as Prisma.InputJsonValue,
          contactPersonName: dto.contactPersonName ?? null,
          contactPersonPhone: dto.contactPersonPhone ?? null,
          notes: dto.notes ?? null,
          createdBy: actor.sub,
          updatedBy: actor.sub,
        },
      });

      for (const ident of dto.identifiers ?? []) {
        const existing = await tx.patientIdentifier.findFirst({
          where: { type: ident.type, value: ident.value, deletedAt: null },
          select: { id: true, patientId: true },
        });
        if (existing && existing.patientId !== patient.id) {
          throw new IdentifierAlreadyExistsException(ident.type, ident.value);
        }
        try {
          await tx.patientIdentifier.create({
            data: {
              patientId: patient.id,
              type: ident.type,
              value: ident.value,
              issuedAt: ident.issuedAt ? new Date(ident.issuedAt) : null,
              issuedBy: ident.issuedBy ?? null,
              createdBy: actor.sub,
            },
          });
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code;
          if (code === 'P2002') {
            throw new IdentifierAlreadyExistsException(ident.type, ident.value);
          }
          throw err;
        }
      }

      return patient;
    };
    const created = outerTx ? await write(outerTx) : await this.prisma.$transaction(write);

    const entry = {
      action: 'PATIENT_CREATED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: created.id,
      metadata: { code: created.code, fullName: created.fullName },
    };
    // In the caller's transaction the audit row rolls back with the record.
    if (outerTx) await this.audit.log(entry, outerTx);
    else await this.audit.log(entry);

    return created;
  }

  /** BR-PT-012 + BR-PT-013 — shared by create and update (on the merged record). */
  private assertContactRules(
    dob: Date,
    contact: {
      primaryPhone?: string | null;
      contactPersonName?: string | null;
      contactPersonPhone?: string | null;
    },
  ) {
    const hasPrimary = !!contact.primaryPhone;
    const hasContactPerson = !!contact.contactPersonPhone && !!contact.contactPersonName;
    if (!hasPrimary && !hasContactPerson) {
      throw new PatientContactRequiredException(
        'Cần ít nhất một số liên lạc: nhập số điện thoại chính, hoặc họ tên và số điện thoại người liên hệ',
      );
    }
    if (isMinor(dob) && !hasContactPerson) {
      throw new PatientContactRequiredException(
        'Bệnh nhân nhỏ hơn 12 tuổi cần bổ sung họ tên và số điện thoại người liên hệ',
      );
    }
  }

  async update(id: string, dto: UpdatePatientDto, actor: JwtPayload) {
    const current = await this.prisma.patient.findUnique({ where: { id } });
    // Archived and merged-away records are read-only; restore one first.
    if (!current || current.deletedAt) throw new PatientNotFoundException(id);

    // BR-PT-016: code immutable
    if ('code' in (dto as Record<string, unknown>)) {
      throw new PatientContactRequiredException('Không thể thay đổi mã bệnh nhân');
    }

    if (dto.dob) {
      const newDob = new Date(dto.dob);
      if (!isValidDob(newDob)) {
        throw new PatientContactRequiredException('Ngày sinh không hợp lệ');
      }
      const encounterCount = await this.prisma.encounter.count({
        where: { patientId: id },
      });
      if (encounterCount > 0) {
        throw new DobLockedException();
      }
    }

    if (dto.email && !isValidEmail(dto.email)) {
      throw new PatientContactRequiredException('Email không hợp lệ');
    }
    if (
      dto.primaryPhone !== undefined &&
      dto.primaryPhone !== null &&
      !isValidVnPhone(dto.primaryPhone)
    ) {
      throw new PatientContactRequiredException('Số điện thoại không hợp lệ');
    }

    // Create's contact rules apply to the record as it will be after this
    // update — an update used to be able to clear every number of a child,
    // or turn an adult with only a primary phone into a child. Only when the
    // request really changes dob or a contact field: a legacy record that
    // already breaks the rule can still have its other fields edited.
    type ContactKey = 'primaryPhone' | 'contactPersonName' | 'contactPersonPhone';
    const contactChanged = (k: ContactKey) =>
      dto[k] !== undefined && (dto[k] ?? '').trim() !== (current[k] ?? '').trim();
    const dobChanged = !!dto.dob && new Date(dto.dob).getTime() !== current.dob.getTime();
    if (
      dobChanged ||
      contactChanged('primaryPhone') ||
      contactChanged('contactPersonName') ||
      contactChanged('contactPersonPhone')
    ) {
      const pick = (k: ContactKey) => (dto[k] !== undefined ? dto[k] : current[k]);
      this.assertContactRules(dto.dob ? new Date(dto.dob) : current.dob, {
        primaryPhone: pick('primaryPhone'),
        contactPersonName: pick('contactPersonName'),
        contactPersonPhone: pick('contactPersonPhone'),
      });
    }

    const phoneChanged =
      dto.primaryPhone !== undefined && dto.primaryPhone !== current.primaryPhone;

    const updated = await this.prisma.$transaction(async tx => {
      const data: Prisma.PatientUncheckedUpdateManyInput = {
        ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
        ...(dto.dob !== undefined && { dob: new Date(dto.dob) }),
        ...(dto.gender !== undefined && { gender: dto.gender }),
        ...(dto.primaryPhone !== undefined && { primaryPhone: dto.primaryPhone ?? null }),
        ...(dto.email !== undefined && { email: dto.email ? dto.email.toLowerCase() : null }),
        ...(dto.address !== undefined && { address: dto.address ?? null }),
        ...(dto.occupation !== undefined && { occupation: dto.occupation ?? null }),
        ...(dto.allergies !== undefined && {
          allergies: dto.allergies as unknown as Prisma.InputJsonValue,
        }),
        ...(dto.chronicDiseases !== undefined && {
          chronicDiseases: dto.chronicDiseases as unknown as Prisma.InputJsonValue,
        }),
        ...(dto.currentMedications !== undefined && {
          currentMedications: dto.currentMedications as unknown as Prisma.InputJsonValue,
        }),
        ...(dto.contactPersonName !== undefined && {
          contactPersonName: dto.contactPersonName ?? null,
        }),
        ...(dto.contactPersonPhone !== undefined && {
          contactPersonPhone: dto.contactPersonPhone ?? null,
        }),
        ...(dto.notes !== undefined && { notes: dto.notes ?? null }),
        updatedBy: actor.sub,
      };
      let u;
      if (dto.expectedUpdatedAt !== undefined) {
        // Guarded write: only when the row is still the one the form loaded.
        const { count } = await tx.patient.updateMany({
          where: { id, updatedAt: sameInstant(dto.expectedUpdatedAt) },
          data,
        });
        if (count === 0) throw new PatientVersionConflictException();
        u = await tx.patient.findUniqueOrThrow({ where: { id } });
      } else {
        u = await tx.patient.update({ where: { id }, data });
      }

      // BR-PT-009: phone history when phone changes
      if (phoneChanged) {
        await tx.patientPhoneHistory.create({
          data: {
            patientId: id,
            oldPhone: current.primaryPhone ?? null,
            newPhone: dto.primaryPhone ?? '',
            changedBy: actor.sub,
          },
        });
      }

      return u;
    });

    await this.audit.log({
      action: 'PATIENT_UPDATED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
      metadata: {
        fields: Object.keys(dto).filter(k => k !== 'expectedUpdatedAt'),
        phoneChanged,
        ...medicalAudit(medicalListChanges(current, dto)),
      },
    });
    this.emitClinicalDataChanged(id);

    return updated;
  }

  /**
   * Admin-only DOB override (BR-PT-017; permission patient.dob.override).
   * Records audit with reason (≥ 10 chars).
   */
  async overrideDob(id: string, dto: OverrideDobDto, actor: JwtPayload) {
    const current = await this.prisma.patient.findUnique({ where: { id } });
    // Archived and merged-away records are read-only; restore one first.
    if (!current || current.deletedAt) throw new PatientNotFoundException(id);
    if ((dto.reason?.trim().length ?? 0) < 10) {
      throw new PatientContactRequiredException('Lý do sửa ngày sinh phải có ít nhất 10 ký tự');
    }

    const newDob = new Date(dto.dob);
    if (!isValidDob(newDob)) {
      throw new PatientContactRequiredException('Ngày sinh không hợp lệ');
    }
    const updated = await this.prisma.patient.update({
      where: { id },
      data: { dob: newDob, updatedBy: actor.sub },
    });

    await this.audit.log({
      action: 'PATIENT_DOB_OVERRIDDEN',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
      metadata: { oldDob: current.dob, newDob, reason: dto.reason },
    });

    return updated;
  }

  // ============================================================================
  // Soft-delete + restore
  // ============================================================================

  async softDelete(id: string, dto: SoftDeletePatientDto, actor: JwtPayload) {
    // BR-PT-010: the "no future appointments / no outstanding invoices" check
    // and the delete itself must be one atomic unit — otherwise a booking
    // created between the count and the write slips through undetected
    // (TOCTOU). Serializable makes Postgres abort+retry-safe against a
    // concurrent appointment/invoice insert for this patient.
    await this.prisma.$transaction(
      async tx => {
        const patient = await tx.patient.findUnique({ where: { id } });
        if (!patient) throw new PatientNotFoundException(id);

        const [futureAppointments, outstandingInvoices, openEncounters] = await Promise.all([
          tx.appointment.count({
            where: {
              patientId: id,
              deletedAt: null,
              OR: [
                {
                  status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN'] },
                  // From the start of today: a visit just past its start may
                  // still see the patient arrive (A3-23).
                  startAt: { gte: startOfClinicDay(clinicDateOnly()) },
                },
                // A patient in the clinic right now blocks even once the slot
                // start has passed.
                { status: { in: ['CHECKED_IN', 'IN_PROGRESS'] } },
              ],
            },
          }),
          tx.invoice.count({
            where: {
              patientId: id,
              status: { in: ['DRAFT', 'ISSUED', 'PARTIAL'] },
              deletedAt: null,
            },
          }),
          tx.encounter.count({ where: { patientId: id, status: 'IN_PROGRESS' } }),
        ]);

        if (futureAppointments > 0 || outstandingInvoices > 0 || (openEncounters ?? 0) > 0) {
          const parts = [
            futureAppointments > 0 && `${futureAppointments} lịch hẹn chưa hoàn tất`,
            outstandingInvoices > 0 && `${outstandingInvoices} hóa đơn chưa thanh toán`,
            (openEncounters ?? 0) > 0 && `${openEncounters} phiên khám đang mở`,
          ].filter(Boolean);
          throw new PatientCannotDeleteException(
            `Không thể xóa bệnh nhân: còn ${parts.join(', ')}`,
            [
              ...(futureAppointments > 0
                ? [{ field: 'appointments', code: 'future_appointment', count: futureAppointments }]
                : []),
              ...(outstandingInvoices > 0
                ? [{ field: 'invoices', code: 'outstanding_invoice', count: outstandingInvoices }]
                : []),
              ...((openEncounters ?? 0) > 0
                ? [{ field: 'encounters', code: 'open_encounter', count: openEncounters }]
                : []),
            ],
          );
        }

        await tx.patient.update({
          where: { id },
          data: { deletedAt: new Date(), deletedBy: actor.sub, updatedBy: actor.sub },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    await this.audit.log({
      action: 'PATIENT_DELETED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
      metadata: { reason: dto.reason },
    });
  }

  async restore(id: string, actor: JwtPayload) {
    const patient = await this.prisma.patient.findUnique({ where: { id } });
    if (!patient) throw new PatientNotFoundException(id);

    // A merge source is archived via deletedAt too, but its appointments,
    // encounters, invoices and identifiers now belong to the target —
    // restoring it would resurrect an empty duplicate of a real patient.
    const mergedInto = await this.prisma.patientMergeLog.findFirst({
      where: { sourcePatientId: id },
      orderBy: { mergedAt: 'desc' },
      select: { target: { select: { code: true } } },
    });
    if (mergedInto) {
      throw new PatientMergeInvalidException(
        `Hồ sơ này đã được gộp vào hồ sơ ${mergedInto.target?.code ?? 'khác'} nên không thể khôi phục`,
      );
    }

    // BR-PT-016: if another active patient already uses this code, fail.
    const conflict = await this.prisma.patient.findFirst({
      where: { code: patient.code, deletedAt: null, NOT: { id } },
      select: { id: true },
    });
    if (conflict) {
      throw new PatientCodeConflictException(patient.code);
    }

    await this.prisma.patient.update({
      where: { id },
      data: { deletedAt: null, deletedBy: null, updatedBy: actor.sub },
    });

    await this.audit.log({
      action: 'PATIENT_RESTORED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
    });

    return this.getById(id);
  }

  // ============================================================================
  // Read
  // ============================================================================

  async getById(id: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { id },
      include: {
        identifiers: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
        },
        encounters: {
          orderBy: { startedAt: 'desc' },
          take: 1,
          select: {
            startedAt: true,
            dentist: { select: { fullName: true } },
          },
        },
      },
    });
    if (!patient) throw new PatientNotFoundException(id);
    const base = this.toPatientDetail(patient);
    return {
      ...base,
      lastVisitAt: patient.encounters[0]?.startedAt ?? null,
      lastVisitBy: patient.encounters[0]?.dentist?.fullName ?? null,
    };
  }

  /**
   * Allergies, chronic diseases and current medications. A dentist (row-scoped)
   * may change them only for a patient they have treated or have checked in /
   * in the chair today (dentistMayEditMedicalHistory), so a newly found
   * allergy is recorded during the visit; other fields stay front-desk work.
   */
  async updateMedicalHistory(id: string, dto: UpdateMedicalHistoryDto, actor: JwtPayload, tx?: Prisma.TransactionClient) {
    const db = tx ?? this.prisma;
    const current = await db.patient.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, allergies: true, chronicDiseases: true, currentMedications: true },
    });
    if (!current) throw new PatientNotFoundException(id);
    if (this.isRowScopedDentist(actor)) {
      if (!(await dentistCanReadPatient(db, id, actor.sub))) {
        throw new PatientNotFoundException(id);
      }
      if (!(await dentistMayEditMedicalHistory(db, id, actor.sub))) {
        throw new ForbiddenException(
          'Bác sĩ chỉ sửa dị ứng/tiền sử khi đã khám bệnh nhân hoặc bệnh nhân đã check-in hôm nay',
        );
      }
    }
    const clean = (list?: string[]) =>
      list === undefined
        ? undefined
        : ([
            ...new Set(list.map(v => v.trim()).filter(Boolean)),
          ] as unknown as Prisma.InputJsonValue);
    const data = {
      ...(dto.allergies !== undefined && { allergies: clean(dto.allergies) }),
      ...(dto.chronicDiseases !== undefined && { chronicDiseases: clean(dto.chronicDiseases) }),
      ...(dto.currentMedications !== undefined && {
        currentMedications: clean(dto.currentMedications),
      }),
    };
    const select = {
      id: true,
      allergies: true,
      chronicDiseases: true,
      currentMedications: true,
      updatedAt: true,
    } as const;
    let updated;
    if (dto.expectedUpdatedAt !== undefined) {
      // Guarded write: a list edited elsewhere since the card loaded (e.g. an
      // allergy added at the front desk) must not be silently replaced.
      const { count } = await db.patient.updateMany({
        where: { id, updatedAt: sameInstant(dto.expectedUpdatedAt) },
        data: { ...data, updatedBy: actor.sub },
      });
      if (count === 0) throw new PatientVersionConflictException();
      updated = await db.patient.findUniqueOrThrow({ where: { id }, select });
    } else {
      updated = await db.patient.update({
        where: { id },
        data: { ...data, updatedBy: actor.sub },
        select,
      });
    }
    const auditEntry = {
      action: 'PATIENT_MEDICAL_HISTORY_UPDATED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
      metadata: {
        fields: Object.keys(data),
        ...medicalAudit(medicalListChanges(current, data)),
      },
    };
    if (tx) await this.audit.log(auditEntry, tx);
    else {
      await this.audit.log(auditEntry);
      this.emitClinicalDataChanged(id);
    }
    return {
      id: updated.id,
      allergies: readJsonStringArray(updated.allergies),
      chronicDiseases: readJsonStringArray(updated.chronicDiseases),
      currentMedications: readJsonStringArray(updated.currentMedications),
      updatedAt: updated.updatedAt,
    };
  }

  /**
   * Patient detail with summary mask (BR-PT-021).
   * Receptionists see only non-financial fields (lastVisitAt/By, totalEncounters);
   * dentists see row-level totalEncounters for encounters they own, plus
   * financial totals scoped to their own invoices if they hold invoice.read.own;
   * admins see everything, unscoped.
   */
  async getDetailWithSummary(id: string, actor: JwtPayload) {
    const detail = await this.getById(id);

    const isDentist = this.isRowScopedDentist(actor);

    // BR-PT-014: dentist row-level access — a dentist may only view patients
    // they have treated or are booked with (dentistCanReadPatient); 404, not
    // 403, for out-of-scope patients (anti-enumeration). Once in scope they
    // read the whole record, so the encounter total is patient-wide.
    if (isDentist && !(await dentistCanReadPatient(this.prisma, id, actor.sub))) {
      throw new PatientNotFoundException(id);
    }
    const encountersCount = await this.prisma.encounter.count({ where: { patientId: id } });

    // BR-PT-021: financial fields are Admin-only on this endpoint, plus a
    // dentist scoped to invoices from encounters they themselves treated
    // (invoice.read.own) — NOT everyone holding invoice.read.any. Receptionist
    // has invoice.read.any (she manages billing/payments) but the patient
    // profile card must still mask totals for her per spec §8.5; she sees
    // full invoice detail through the Billing module instead.
    const isAdmin = actor.permissions.includes('patient.delete');
    const canSeeOwnInvoicesOnly =
      !isAdmin && isDentist && actor.permissions.includes('invoice.read.own');
    const canSeeFinancials = isAdmin || canSeeOwnInvoicesOnly;
    let financials:
      | {
          totalInvoices: number;
          totalPaid: number;
          totalOutstanding: number;
        }
      | Record<string, never> = {};

    if (canSeeFinancials) {
      const invoices = await this.prisma.invoice.findMany({
        where: {
          patientId: id,
          deletedAt: null,
          ...(canSeeOwnInvoicesOnly ? { encounter: { dentistId: actor.sub } } : {}),
        },
        select: { status: true, paidAmount: true, outstandingAmount: true },
      });
      financials = {
        totalInvoices: invoices.length,
        totalPaid: invoices
          .filter(i => i.status === 'PAID' || i.status === 'PARTIAL')
          .reduce((acc, i) => acc + Number(i.paidAmount ?? 0), 0),
        totalOutstanding: invoices
          .filter(i => i.status === 'PARTIAL' || i.status === 'ISSUED')
          .reduce((acc, i) => acc + Number(i.outstandingAmount ?? 0), 0),
      };
    }

    return {
      ...detail,
      summary: {
        totalEncounters: encountersCount,
        ...financials,
        lastVisitAt: detail.lastVisitAt,
        lastVisitBy: detail.lastVisitBy,
      },
    };
  }

  async list(
    query: ListPatientsQueryDto,
    actor: JwtPayload,
  ): Promise<PaginatedResult<ReturnType<PatientsService['toPatientListItem']>>> {
    const parsed = PaginationSchema.parse({
      pageSize: (query as unknown as { pageSize?: number }).pageSize,
      cursor: (query as unknown as { cursor?: string }).cursor,
    });
    const pageSize = parsed.pageSize ?? 20;

    // status='active' (default) excludes soft-deleted rows; 'all' or any other
    // value includes them. `includeDeleted` is the legacy query knob and is
    // kept for backwards compatibility — admin permission required in both cases.
    const canSeeDeleted = actor.permissions.includes('patient.delete');
    const wantsDeleted =
      (query.status !== undefined && query.status !== 'active') ||
      (!!query.includeDeleted && canSeeDeleted);
    const includeDeleted = wantsDeleted && canSeeDeleted;
    const where: Prisma.PatientWhereInput = {
      ...(includeDeleted ? {} : { deletedAt: null }),
      ...(query.q && {
        OR: [
          { fullName: { contains: query.q, mode: 'insensitive' } },
          { primaryPhone: { contains: query.q } },
          { code: { equals: query.q } },
        ],
      }),
      ...(query.gender && { gender: query.gender }),
      // `lte: new Date(query.dobTo)` on a bare YYYY-MM-DD date is UTC
      // midnight — a zero-width instant, not "through end of that day". A
      // single-day range (dobFrom === dobTo) would always match nothing.
      ...((query.dobFrom || query.dobTo) && {
        dob: {
          ...(query.dobFrom && { gte: new Date(query.dobFrom) }),
          ...(query.dobTo && { lte: endOfDayInclusive(query.dobTo) }),
        },
      }),
    };

    // BR-PT-014: row-level filter for dentist (treated or booked with).
    if (this.isRowScopedDentist(actor)) {
      where.AND = [patientReadableByDentistWhere(actor.sub)];
    }

    const items = await this.prisma.patient.findMany({
      where,
      // id breaks ties: patients created in the same instant (an import)
      // must keep one order, or the cursor repeats or skips rows.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: pageSize + 1,
      ...(parsed.cursor ? { cursor: { id: parsed.cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > pageSize;
    const trimmed = hasMore ? items.slice(0, pageSize) : items;
    const summaries = await this.batchLastVisit(trimmed.map(p => p.id));

    return {
      data: trimmed.map(p => ({
        ...this.toPatientListItem(p),
        lastVisitAt: summaries.get(p.id)?.lastVisitAt ?? null,
        lastVisitBy: summaries.get(p.id)?.lastVisitBy ?? null,
      })),
      pagination: {
        pageSize,
        nextCursor: hasMore ? trimmed[trimmed.length - 1].id : null,
        hasMore,
      },
    };
  }

  private async batchLastVisit(
    patientIds: string[],
  ): Promise<Map<string, { lastVisitAt: Date | null; lastVisitBy: string | null }>> {
    if (patientIds.length === 0) return new Map();
    const rows = await this.prisma.encounter.findMany({
      where: { patientId: { in: patientIds } },
      orderBy: { startedAt: 'desc' },
      select: {
        patientId: true,
        startedAt: true,
        dentist: { select: { fullName: true } },
      },
      distinct: ['patientId'],
    });
    const map = new Map<string, { lastVisitAt: Date | null; lastVisitBy: string | null }>();
    for (const r of rows) {
      map.set(r.patientId, {
        lastVisitAt: r.startedAt,
        lastVisitBy: r.dentist?.fullName ?? null,
      });
    }
    return map;
  }

  async lookup(query: LookupPatientDto, actor: JwtPayload) {
    const limit = Math.min(query.limit ?? 5, 10);

    type Candidate = {
      id: string;
      code: string;
      fullName: string;
      dob: Date;
      gender: Gender;
      primaryPhone: string | null;
      lastVisitAt: Date | null;
      lastVisitBy: string | null;
      matchType: 'phone_exact' | 'cccd_exact' | 'name_dob' | 'name_fuzzy';
    };

    const candidates: Candidate[] = [];
    let matchType: Candidate['matchType'] = 'name_fuzzy';

    let patientRows: Array<{
      id: string;
      code: string;
      fullName: string;
      dob: Date;
      gender: Gender;
      primaryPhone: string | null;
    }> = [];

    if (query.phone) {
      matchType = 'phone_exact';
      patientRows = await this.prisma.patient.findMany({
        where: { primaryPhone: query.phone, deletedAt: null },
        take: limit,
      });
    } else if (query.cccd) {
      matchType = 'cccd_exact';
      const ids = await this.prisma.patientIdentifier.findMany({
        where: { value: query.cccd, deletedAt: null },
        take: limit,
        select: { patientId: true },
      });
      patientRows = await this.prisma.patient.findMany({
        where: { id: { in: ids.map(i => i.patientId) } },
        take: limit,
      });
    } else if (query.name && query.dob) {
      matchType = 'name_dob';
      patientRows = await this.prisma.patient.findMany({
        where: {
          fullName: { equals: query.name, mode: 'insensitive' },
          dob: new Date(query.dob),
          deletedAt: null,
        },
        take: limit,
      });
    } else if (query.name) {
      patientRows = await this.prisma.patient.findMany({
        where: {
          fullName: { contains: query.name, mode: 'insensitive' },
          deletedAt: null,
        },
        take: limit,
      });
    }

    if (patientRows.length === 0) {
      return { candidates, total: 0, matchType };
    }

    // BR-PT-014: same row-level scoping as list()/getDetailWithSummary() —
    // a dentist may only see patients they have actually treated. Unlike
    // list(), which bakes this into the initial query's WHERE, lookup()'s
    // 4 separate match-type branches above are cheaper to post-filter once
    // here (patientRows is already capped at `limit`, max 10) than to
    // thread the same encounter-membership condition into each of them.
    // This was previously missing entirely (actor took an unused `_actor`
    // param) — a dentist could look up ANY patient's name/DOB/gender/phone/
    // last-visit info by phone, CCCD, or name, bypassing the exact
    // row-level restriction list() enforces for the same PII.
    if (this.isRowScopedDentist(actor)) {
      const allowedIds = new Set(
        await patientIdsReadableByDentist(
          this.prisma,
          actor.sub,
          patientRows.map(p => p.id),
        ),
      );
      patientRows = patientRows.filter(p => allowedIds.has(p.id));
    }

    if (patientRows.length === 0) {
      return { candidates, total: 0, matchType };
    }

    const lastVisits = await this.batchLastVisit(patientRows.map(p => p.id));
    for (const p of patientRows) {
      candidates.push({
        id: p.id,
        code: p.code,
        fullName: p.fullName,
        dob: p.dob,
        gender: p.gender,
        primaryPhone: p.primaryPhone,
        lastVisitAt: lastVisits.get(p.id)?.lastVisitAt ?? null,
        lastVisitBy: lastVisits.get(p.id)?.lastVisitBy ?? null,
        matchType,
      });
    }

    return { candidates, total: candidates.length, matchType };
  }

  // ============================================================================
  // Phone history + identifier management
  // ============================================================================

  async getPhoneHistory(id: string, actor: JwtPayload) {
    const patient = await this.prisma.patient.findUnique({
      where: { id },
      select: { primaryPhone: true },
    });
    if (!patient) throw new PatientNotFoundException(id);

    // BR-PT-014: same row-level scoping as getDetailWithSummary.
    if (this.isRowScopedDentist(actor)) {
      if (!(await dentistCanReadPatient(this.prisma, id, actor.sub))) {
        throw new PatientNotFoundException(id);
      }
    }

    const rows = await this.prisma.patientPhoneHistory.findMany({
      where: { patientId: id },
      orderBy: { changedAt: 'desc' },
    });

    return { data: rows, currentPhone: patient.primaryPhone };
  }

  async addIdentifier(id: string, dto: PatientIdentifierInputDto, actor: JwtPayload) {
    const patient = await this.prisma.patient.findUnique({ where: { id } });
    if (!patient) throw new PatientNotFoundException(id);

    if (!isValidIdentifierValue(dto.type, dto.value)) {
      throw new PatientContactRequiredException(`Giấy tờ ${dto.type} không hợp lệ`);
    }
    const existing = await this.prisma.patientIdentifier.findFirst({
      where: { type: dto.type, value: dto.value, deletedAt: null },
      select: { id: true, patientId: true },
    });
    if (existing && existing.patientId !== id) {
      throw new IdentifierAlreadyExistsException(dto.type, dto.value);
    }
    // Same paper added twice to the same patient used to hit the unique
    // index (P2002) and surface as a 500.
    if (existing) throw new IdentifierDuplicateOnPatientException(dto.type, dto.value);

    let created;
    try {
      created = await this.prisma.patientIdentifier.create({
        data: {
          patientId: id,
          type: dto.type,
          value: dto.value,
          issuedAt: dto.issuedAt ? new Date(dto.issuedAt) : null,
          issuedBy: dto.issuedBy ?? null,
          createdBy: actor.sub,
        },
      });
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === 'P2002') {
        throw new IdentifierDuplicateOnPatientException(dto.type, dto.value);
      }
      throw err;
    }

    await this.audit.log({
      action: 'PATIENT_IDENTIFIER_ADDED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
      metadata: { identifierId: created.id, type: dto.type },
    });

    return created;
  }

  async removeIdentifier(id: string, identId: string, actor: JwtPayload) {
    const ident = await this.prisma.patientIdentifier.findUnique({ where: { id: identId } });
    if (!ident || ident.patientId !== id) throw new PatientNotFoundException(id);

    await this.prisma.patientIdentifier.update({
      where: { id: identId },
      data: { deletedAt: new Date() },
    });

    await this.audit.log({
      action: 'PATIENT_IDENTIFIER_REMOVED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: id,
      metadata: { identifierId: identId },
    });
  }

  // ============================================================================
  // Merge (BR-PT-019 / BR-PT-020)
  // ============================================================================

  async merge(dto: MergePatientsDto, actor: JwtPayload) {
    if (dto.sourcePatientId === dto.targetPatientId) {
      throw new PatientMergeInvalidException('Không thể gộp một hồ sơ vào chính nó');
    }

    // Checks and moves are one unit: both patient rows are locked (fixed
    // order, so two opposite merges can't deadlock) and Serializable catches
    // an appointment/invoice created for the source mid-merge — the checks
    // used to run before the transaction (TOCTOU).
    const result = await this.prisma.$transaction(
      async tx => {
        for (const id of [dto.sourcePatientId, dto.targetPatientId].sort()) {
          await tx.$queryRaw`SELECT id FROM patients WHERE id = ${id}::uuid FOR UPDATE`;
        }
        const source = await tx.patient.findUnique({ where: { id: dto.sourcePatientId } });
        const target = await tx.patient.findUnique({ where: { id: dto.targetPatientId } });
        if (!source) throw new PatientNotFoundException(dto.sourcePatientId);
        if (!target) throw new PatientNotFoundException(dto.targetPatientId);
        if (source.deletedAt) throw new PatientMergeInvalidException('Hồ sơ nguồn đã bị xóa');
        if (target.deletedAt) throw new PatientMergeInvalidException('Hồ sơ đích đã bị xóa');
        // Names compare the way online booking matches them: accents and case ignored.
        if (foldName(source.fullName) !== foldName(target.fullName)) {
          throw new PatientMergeInvalidException('Chỉ gộp được hai hồ sơ cùng họ tên (BR-PT-019)');
        }
        if (source.dob.getTime() !== target.dob.getTime()) {
          throw new PatientMergeInvalidException(
            'Chỉ gộp được hai hồ sơ cùng ngày sinh (BR-PT-019)',
          );
        }

        // Upcoming appointments and open invoices move to the target below, so
        // they don't block a merge (BR-PT-010); a visit being charted right now does.
        const inProgress = await tx.encounter.count({
          where: { patientId: { in: [source.id, target.id] }, status: 'IN_PROGRESS' },
        });
        if (inProgress > 0) {
          throw new PatientMergeInvalidException(
            'Một trong hai hồ sơ đang có phiên khám chưa kết thúc',
          );
        }

        const apptUpdate = await tx.appointment.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        const encUpdate = await tx.encounter.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        const invUpdate = await tx.invoice.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        // Online booking requests and the phone trail follow the person too.
        const bookingUpdate = await tx.bookingRequest.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        const phoneHistoryUpdate = await tx.patientPhoneHistory.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        const planUpdate = await tx.treatmentPlan.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        // One open recall per patient and service: where both records are due
        // back for the same service, the target's stands and the source's is
        // closed; the rest move over.
        const OPEN_RECALL: RecallStatus[] = ['PENDING', 'POSTPONED', 'BOOKED'];
        const targetOpen = await tx.recall.findMany({
          where: { patientId: target.id, status: { in: OPEN_RECALL } },
          select: { serviceId: true },
        });
        if (targetOpen.length > 0) {
          await tx.recall.updateMany({
            where: {
              patientId: source.id,
              status: { in: OPEN_RECALL },
              serviceId: { in: targetOpen.map(r => r.serviceId) },
            },
            data: { status: 'DISMISSED', closedAt: new Date(), lastContactNote: 'Gộp hồ sơ' },
          });
        }
        const recallUpdate = await tx.recall.updateMany({
          where: { patientId: source.id },
          data: { patientId: target.id },
        });
        // Asking for no recall emails on either record holds for the person.
        const inheritRecallOptOut = !target.recallOptOutAt && !!source.recallOptOutAt;
        // The source's phone is cleared below; keep it on the target when the
        // target has none, rather than losing the only number on file.
        const inheritPhone = !target.primaryPhone && !!source.primaryPhone;
        // Same for the email: reminders and confirmations go to it.
        const inheritEmail = !target.email && !!source.email;

        // Identity papers follow the person: move the source's to the target,
        // dropping only exact duplicates (same type + number) the target holds.
        const [sourceIdents, targetIdents] = await Promise.all([
          tx.patientIdentifier.findMany({
            where: { patientId: source.id, deletedAt: null },
            select: { id: true, type: true, value: true },
          }),
          tx.patientIdentifier.findMany({
            where: { patientId: target.id, deletedAt: null },
            select: { type: true, value: true },
          }),
        ]);
        const identKey = (i: { type: string; value: string }) =>
          `${i.type}:${i.value.trim().toUpperCase()}`;
        const held = new Set(targetIdents.map(identKey));
        const duplicateIds = sourceIdents.filter(i => held.has(identKey(i))).map(i => i.id);
        const movedIds = sourceIdents.filter(i => !held.has(identKey(i))).map(i => i.id);
        if (duplicateIds.length > 0) {
          await tx.patientIdentifier.updateMany({
            where: { id: { in: duplicateIds } },
            data: { deletedAt: new Date() },
          });
        }
        if (movedIds.length > 0) {
          await tx.patientIdentifier.updateMany({
            where: { id: { in: movedIds } },
            data: { patientId: target.id },
          });
        }

        // Safety-critical history is unioned, never dropped: an allergy known
        // only on the duplicate record must survive the merge.
        const medicalHistory = {
          allergies: mergeStringLists(
            readJsonStringArray(target.allergies),
            readJsonStringArray(source.allergies),
          ),
          chronicDiseases: mergeStringLists(
            readJsonStringArray(target.chronicDiseases),
            readJsonStringArray(source.chronicDiseases),
          ),
          currentMedications: mergeStringLists(
            readJsonStringArray(target.currentMedications),
            readJsonStringArray(source.currentMedications),
          ),
        };
        await tx.patient.update({
          where: { id: target.id },
          data: {
            ...medicalHistory,
            ...(inheritPhone && { primaryPhone: source.primaryPhone }),
            ...(inheritEmail && { email: source.email }),
            ...(inheritRecallOptOut && { recallOptOutAt: source.recallOptOutAt }),
            updatedBy: actor.sub,
          },
        });
        // The source's number stays findable on the target (online booking also
        // matches by phone history), whether or not it becomes the primary.
        if (source.primaryPhone) {
          await tx.patientPhoneHistory.create({
            data: {
              patientId: target.id,
              oldPhone: inheritPhone ? null : source.primaryPhone,
              newPhone: (inheritPhone ? source.primaryPhone : target.primaryPhone) as string,
              changedBy: actor.sub,
            },
          });
        }

        await tx.patientMergeLog.create({
          data: {
            sourcePatientId: source.id,
            targetPatientId: target.id,
            fieldMapping: {
              kept: {
                fullName: target.fullName,
                dob: target.dob,
                gender: target.gender,
                primaryPhone: inheritPhone ? source.primaryPhone : target.primaryPhone,
                email: inheritEmail ? source.email : target.email,
              },
              discardedFromSource: {
                primaryPhone: inheritPhone ? null : source.primaryPhone,
                email: inheritEmail ? null : source.email,
              },
              medicalHistoryBefore: {
                target: {
                  allergies: target.allergies,
                  chronicDiseases: target.chronicDiseases,
                  currentMedications: target.currentMedications,
                },
                source: {
                  allergies: source.allergies,
                  chronicDiseases: source.chronicDiseases,
                  currentMedications: source.currentMedications,
                },
              },
              medicalHistoryAfter: medicalHistory,
            },
            migratedFkCount: {
              appointments: apptUpdate.count,
              encounters: encUpdate.count,
              invoices: invUpdate.count,
              bookingRequests: bookingUpdate.count,
              phoneHistory: phoneHistoryUpdate.count,
              treatmentPlans: planUpdate.count,
              recalls: recallUpdate.count,
              identifiersMoved: movedIds.length,
              identifiersDropped: duplicateIds.length,
            },
            mergedBy: actor.sub,
          },
        });

        await tx.patient.update({
          where: { id: source.id },
          data: {
            deletedAt: new Date(),
            deletedBy: actor.sub,
            primaryPhone: null,
            notes: `[MERGED→${target.code}] ${source.notes ?? ''}`.slice(0, 2000),
          },
        });

        return {
          source: { id: source.id, code: source.code },
          target: { id: target.id, code: target.code },
          migrated: {
            appointments: apptUpdate.count,
            encounters: encUpdate.count,
            invoices: invUpdate.count,
            bookingRequests: bookingUpdate.count,
            phoneHistory: phoneHistoryUpdate.count,
            treatmentPlans: planUpdate.count,
            recalls: recallUpdate.count,
            identifiersMoved: movedIds.length,
            identifiersDropped: duplicateIds.length,
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    await this.audit.log({
      action: 'PATIENT_MERGED',
      actorUserId: actor.sub,
      actorEmail: actor.email,
      targetType: 'patient',
      targetId: result.target.id,
      metadata: {
        sourcePatientId: result.source.id,
        sourceCode: result.source.code,
        targetCode: result.target.code,
        reason: dto.reason,
        ...result.migrated,
      },
    });
    // Allergies/history and encounters moved: drop both cached AI summaries.
    this.emitClinicalDataChanged(result.target.id);
    this.emitClinicalDataChanged(result.source.id);

    return {
      merged: true,
      target: result.target,
      sourceArchived: result.source,
      migrated: result.migrated,
    };
  }

  // ============================================================================
  // Helpers
  // ============================================================================

  /**
   * BR-PT-014: true when the actor may only see patients they have
   * actually treated (row-level scope) — typically a dentist, who holds
   * patient.read but no roster-management permission. False for roles
   * with full roster access (patient.update: receptionist; patient.delete:
   * admin).
   *
   * Single source of truth for this check — list(), getDetailWithSummary()
   * and getPhoneHistory() used to each compute it independently (one
   * keyed off patient.update/.delete, the other off invoice.read.any).
   * Both happened to classify the 3 seeded roles the same way, but that
   * was coincidence, not equivalence — a new role whose permissions the
   * two formulas disagreed on would pass one gate and fail the other.
   */
  private isRowScopedDentist(actor: JwtPayload): boolean {
    // Shared rule (A6-19): roster permissions mean clinic-wide, except for a
    // caller whose own appointments are row-scoped.
    return isRowScoped(actor, 'patient');
  }

  private toPatientListItem(p: {
    id: string;
    code: string;
    fullName: string;
    dob: Date;
    gender: Gender;
    primaryPhone: string | null;
    createdAt: Date;
    deletedAt: Date | null;
  }) {
    return {
      id: p.id,
      code: p.code,
      fullName: p.fullName,
      dob: p.dob,
      gender: p.gender,
      primaryPhone: p.primaryPhone,
      createdAt: p.createdAt,
      lastVisitAt: null as Date | null,
      lastVisitBy: null as string | null,
      deletedAt: p.deletedAt ?? null,
    };
  }

  private toPatientDetail(p: {
    id: string;
    code: string;
    fullName: string;
    dob: Date;
    gender: Gender;
    primaryPhone: string | null;
    email: string | null;
    address: string | null;
    occupation: string | null;
    allergies: Prisma.JsonValue;
    chronicDiseases: Prisma.JsonValue;
    currentMedications: Prisma.JsonValue;
    contactPersonName: string | null;
    contactPersonPhone: string | null;
    notes: string | null;
    identifiers: Array<{
      id: string;
      type: import('@prisma/client').IdentifierType;
      value: string;
      issuedAt: Date | null;
      issuedBy: string | null;
      createdAt: Date;
    }>;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
  }) {
    return {
      id: p.id,
      code: p.code,
      fullName: p.fullName,
      dob: p.dob,
      gender: p.gender,
      primaryPhone: p.primaryPhone,
      email: p.email,
      address: p.address,
      occupation: p.occupation,
      allergies: readJsonStringArray(p.allergies),
      chronicDiseases: readJsonStringArray(p.chronicDiseases),
      currentMedications: readJsonStringArray(p.currentMedications),
      contactPersonName: p.contactPersonName,
      contactPersonPhone: p.contactPersonPhone,
      notes: p.notes,
      identifiers: p.identifiers.map(i => ({
        id: i.id,
        type: i.type,
        value: i.value,
        issuedAt: i.issuedAt,
        issuedBy: i.issuedBy,
        createdAt: i.createdAt,
      })),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      deletedAt: p.deletedAt ?? null,
    };
  }
}
