import { BadRequestException, Injectable } from '@nestjs/common';
import { agingSnapshot, waterfallSteps } from './financial-math';
import {
  AppointmentStatus,
  InvoiceStatus,
  PaymentKind,
  PayrollPeriodStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExpenseService } from '../expense/expense.service';
import { JwtPayload } from '../common/guards/permissions.guard';
import { isRowScoped } from '../common/row-scope';
import { clinicDateOnly, endOfClinicDay, startOfClinicDay } from '../common/date-range.util';
import {
  collectedPaymentWhere,
  countsAsRevenue,
  revenueInvoiceWhere,
  revenueAdjustmentWhere,
  revenueRefundWhere,
  revenueRowsSql,
  signedPaymentAmount,
  voidReversalAmount,
  voidedRevenueWhere,
} from './revenue-basis';

/** The patient came in (counted by the appointment's final status, never by audit events). */
export const ARRIVED_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.CHECKED_IN,
  AppointmentStatus.IN_PROGRESS,
  AppointmentStatus.COMPLETED,
  AppointmentStatus.LEFT,
];
const PENDING_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
];

const SOURCE_LABELS: Record<string, string> = {
  WALK_IN: 'Khách vãng lai',
  PHONE: 'Qua điện thoại',
  ONLINE: 'Trực tuyến',
  RETURNING: 'Khách quay lại',
};

/** Booking requests closed because the patient came to the desk (FC, 044). */
const ARRIVED_CLOSE_REASONS = ['ARRIVED_WALK_IN', 'ARRIVED_NO_VISIT'];

export interface OnlineFunnel {
  /** Requests sent in the range, junk (SPAM) left out. */
  requests: number;
  booked: number;
  arrived: number;
  /** Withdrawn or cancelled by the patient (online or by phone). */
  patientCancelled: number;
  /** Declined by the clinic. */
  declined: number;
  expired: number;
  spam: number;
}

/** Aging buckets of an open balance, by whole clinic days since issue. */
export const AGING_BUCKETS = [
  { key: 'D0_7', label: 'Dưới 7 ngày', max: 7 },
  { key: 'D8_30', label: '8–30 ngày', max: 30 },
  { key: 'D31_60', label: '31–60 ngày', max: 60 },
  { key: 'D61_90', label: '61–90 ngày', max: 90 },
  { key: 'D90_PLUS', label: 'Trên 90 ngày', max: Infinity },
] as const;

const DAY_MS = 86_400_000;
/** Longest range a report reads in one call (a year, leap day included). */
export const MAX_RANGE_DAYS = 366;

interface CollectionRow {
  amount: Prisma.Decimal;
  kind: PaymentKind;
  method: string;
  paidAt: Date;
  invoice: {
    status: InvoiceStatus;
    issuedAt: Date | null;
    voidedAt: Date | null;
    encounter: { dentistId: string } | null;
  } | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (part: number, whole: number) => (whole > 0 ? round1((part / whole) * 100) : 0);
const clinicMonth = (d: Date) => clinicDateOnly(d).slice(0, 7);

/**
 * Reports & Dashboard aggregates. Every revenue figure goes through
 * revenue-basis.ts (issued invoices by issuedAt; collections by paidAt net of
 * refunds) so the Reports page and the Dashboard always agree.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly expense: ExpenseService,
  ) {}

  // ==========================================================================
  // Shared loaders
  // ==========================================================================

  resolveRange(from?: string, to?: string): { fromDate: Date; toDate: Date } {
    // Clinic calendar boundaries are independent of the server's timezone.
    const toDate = endOfClinicDay(to ?? clinicDateOnly());
    let fromDate: Date;
    if (from) {
      fromDate = startOfClinicDay(from);
    } else {
      fromDate = startOfClinicDay(clinicDateOnly(toDate));
      fromDate.setUTCDate(fromDate.getUTCDate() - 6);
    }
    this.assertRange(fromDate, toDate);
    return { fromDate, toDate };
  }

  /** From before to, at most MAX_RANGE_DAYS: a report never reads a whole table. */
  private assertRange(fromDate: Date, toDate: Date) {
    if (fromDate.getTime() > toDate.getTime()) {
      throw new BadRequestException('"Từ ngày" phải trước hoặc bằng "Đến ngày".');
    }
    if (toDate.getTime() - fromDate.getTime() > MAX_RANGE_DAYS * DAY_MS) {
      throw new BadRequestException(
        'Khoảng thời gian tối đa ' +
          MAX_RANGE_DAYS +
          ' ngày. Hãy chọn khoảng ngắn hơn hoặc xem từng năm.',
      );
    }
  }

  /** The previous range of equal length immediately before [from, to]. */
  private previousRange(fromDate: Date, toDate: Date): { prevFrom: Date; prevTo: Date } {
    const lengthMs = toDate.getTime() - fromDate.getTime();
    const prevTo = new Date(fromDate.getTime() - 1);
    const prevFrom = new Date(prevTo.getTime() - lengthMs);
    return { prevFrom, prevTo };
  }

  private pctChange(current: number, previous: number): number {
    if (!Number.isFinite(current) || !Number.isFinite(previous)) return 0;
    if (previous === 0) return current === 0 ? 0 : 100;
    return Math.round(((current - previous) / previous) * 1000) / 10;
  }

  /** Payments and refunds dated in range; amounts signed (refund < 0). */
  private async loadCollections(
    from: Date,
    to: Date,
    invoice: Prisma.InvoiceWhereInput = {},
  ): Promise<Array<CollectionRow & { signed: number; refund: boolean; lowersRevenue: boolean }>> {
    const rows: CollectionRow[] = await this.prisma.payment.findMany({
      where: collectedPaymentWhere(from, to, invoice),
      select: {
        amount: true,
        kind: true,
        method: true,
        paidAt: true,
        invoice: {
          select: {
            status: true,
            issuedAt: true,
            voidedAt: true,
            encounter: { select: { dentistId: true } },
          },
        },
      },
    });
    return rows.map(r => {
      const refund = r.kind === PaymentKind.REFUND;
      return {
        ...r,
        signed: signedPaymentAmount(r),
        refund,
        // Same rule as revenueRefundWhere: on an invoice counted at issue.
        lowersRevenue: refund && !!r.invoice && countsAsRevenue(r.invoice),
      };
    });
  }

  /** Issued revenue minus refunds and voids of issued invoices, all dated in range. */
  /** Revenue and collections of a range on the shared basis, for the scorecard's collection rate. */
  async revenueAndCollected(from: Date, to: Date): Promise<{ revenue: number; collected: number }> {
    const [revenue, collected] = await Promise.all([
      this.revenueTotal(from, to),
      this.collectedTotal(from, to),
    ]);
    return { revenue, collected };
  }

  private async revenueTotal(from: Date, to: Date): Promise<number> {
    const [issued, refunds, adjustments, voids] = await Promise.all([
      this.prisma.invoice.aggregate({
        _sum: { total: true },
        where: revenueInvoiceWhere(from, to),
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: revenueRefundWhere(from, to),
      }),
      this.prisma.invoiceAdjustment.aggregate({
        _sum: { amount: true },
        where: revenueAdjustmentWhere(from, to),
      }),
      this.prisma.invoice.aggregate({
        _sum: { total: true, refundedAmount: true, adjustedAmount: true },
        where: voidedRevenueWhere(from, to),
      }),
    ]);
    return (
      Number(issued._sum.total ?? 0) -
      Number(refunds._sum.amount ?? 0) -
      Number(adjustments?._sum.amount ?? 0) +
      voidReversalAmount({
        total: voids._sum.total ?? 0,
        refundedAmount: voids._sum.refundedAmount ?? 0,
        adjustedAmount: voids._sum.adjustedAmount ?? 0,
      })
    );
  }

  private async collectedTotal(from: Date, to: Date): Promise<number> {
    const rows = await this.loadCollections(from, to);
    return rows.reduce((acc, r) => acc + r.signed, 0);
  }

  // ==========================================================================
  // Reports page
  // ==========================================================================

  async financialWaterfall(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const [report, expenses, payrollPaid] = await Promise.all([
      this.revenueReport({ from: clinicDateOnly(fromDate), to: clinicDateOnly(toDate) }),
      this.expense.aggregateApproved(fromDate, toDate),
      this.payrollPaidTotal(fromDate, toDate),
    ]);
    const remaining = report.totalCollected - expenses - payrollPaid;
    return {
      from: report.from,
      to: report.to,
      basis: {
        revenue: 'issuedAt/refund paidAt/adjustedAt/voidedAt',
        collected: 'paidAt',
        expenses: 'expenseDate APPROVED/REIMBURSED',
        payroll: 'period.paidAt PAID/LOCKED',
      },
      netRevenue: report.totalInvoiced,
      netCollected: report.totalCollected,
      remaining,
      steps: waterfallSteps([
        { key: 'gross', amount: report.grossIssued },
        { key: 'discount', amount: -report.issuedDiscount },
        { key: 'refund', amount: -report.revenueRefunded },
        { key: 'adjustment', amount: -report.totalAdjusted },
        { key: 'void', amount: -report.totalVoided },
        { key: 'netRevenue', amount: report.totalInvoiced, total: true },
        { key: 'collectionBridge', amount: report.totalCollected - report.totalInvoiced },
        { key: 'collected', amount: report.totalCollected, total: true },
        { key: 'expense', amount: -expenses },
        { key: 'payroll', amount: -payrollPaid },
        { key: 'remaining', amount: remaining, total: true },
      ]),
    };
  }

  async dentistPanels(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const [revenues, visits, plans, dentists] = await Promise.all([
      this.revenueByDentist(query),
      this.prisma.encounter.groupBy({
        by: ['dentistId'],
        where: {
          status: { not: 'CANCELLED' },
          startedAt: { gte: fromDate, lte: toDate },
          appointment: { deletedAt: null },
        },
        _count: { _all: true },
      }),
      this.prisma.treatmentPlan.findMany({
        where: { proposedAt: { gte: fromDate, lte: toDate } },
        select: { dentistId: true, acceptedAt: true },
      }),
      this.prisma.user.findMany({
        where: {
          deletedAt: null,
          deactivatedAt: null,
          userRoles: { some: { role: { code: 'dentist' } } },
        },
        select: { id: true, fullName: true },
      }),
    ]);
    const ids = new Set([
      ...dentists.map(d => d.id),
      ...revenues.map(d => d.dentistId),
      ...visits.map(d => d.dentistId),
      ...plans.map(d => d.dentistId),
    ]);
    const names = await this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, fullName: true },
    });
    return [...ids]
      .map(id => {
        const proposed = plans.filter(p => p.dentistId === id);
        const accepted = proposed.filter(p => p.acceptedAt !== null).length;
        return {
          dentistId: id,
          dentistName: names.find(d => d.id === id)?.fullName ?? 'Chưa rõ',
          revenue: revenues.find(d => d.dentistId === id)?.revenue ?? 0,
          visits: visits.find(d => d.dentistId === id)?._count._all ?? 0,
          proposed: proposed.length,
          accepted,
          acceptancePct: proposed.length ? pct(accepted, proposed.length) : null,
        };
      })
      .sort((a, b) => a.dentistName.localeCompare(b.dentistName));
  }

  async monthlyAging(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const last = new Date(Math.min(toDate.getTime(), Date.now()));
    if (fromDate > last) return [];
    // shortcut: reconstructs history in memory; use SQL aggregation when invoice history outgrows report memory.
    const invoices = await this.prisma.invoice.findMany({
      where: {
        deletedAt: null,
        issuedAt: { not: null, lte: last },
        OR: [
          { status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIAL, InvoiceStatus.PAID] } },
          { status: InvoiceStatus.VOIDED, voidedAt: { not: null } },
        ],
      },
      select: {
        issuedAt: true,
        voidedAt: true,
        total: true,
        payments: {
          where: {
            kind: PaymentKind.PAYMENT,
            paidAt: { lte: last },
            OR: [
              { status: 'COMPLETED', voidedAt: null },
              { status: 'VOIDED', voidedAt: { not: null } },
            ],
          },
          select: { amount: true, paidAt: true, voidedAt: true },
        },
        adjustments: {
          where: { adjustedAt: { lte: last } },
          select: { amount: true, adjustedAt: true },
        },
      },
    });
    const months = [];
    let month = clinicDateOnly(fromDate).slice(0, 7);
    while (month <= clinicDateOnly(last).slice(0, 7)) {
      const next = new Date(`${month}-01T00:00:00Z`);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const nextMonth = next.toISOString().slice(0, 7);
      const cutoff = new Date(
        Math.min(startOfClinicDay(`${nextMonth}-01`).getTime() - 1, last.getTime()),
      );
      months.push({ month, asOf: cutoff.toISOString(), ...agingSnapshot(invoices, cutoff) });
      month = nextMonth;
    }
    return months;
  }

  /**
   * BR-BILL-008 revenue report. Revenue = issued invoices by issue date, less
   * refunds and voids by their own date; "Đã thu" = payments by payment date
   * net of refunds. DRAFT, and VOIDED never issued, only in `excluded`.
   * `dentistId` filters every section.
   */
  async revenueReport(query: { from: string; to: string; dentistId?: string }) {
    const fromDate = startOfClinicDay(query.from);
    const toDate = endOfClinicDay(query.to);
    this.assertRange(fromDate, toDate);
    const byDentistFilter: Prisma.InvoiceWhereInput = query.dentistId
      ? { encounter: { dentistId: query.dentistId } }
      : {};
    const invoiceWhere: Prisma.InvoiceWhereInput = {
      ...revenueInvoiceWhere(fromDate, toDate),
      ...byDentistFilter,
    };
    const inRange = { gte: fromDate, lte: toDate };

    const dentistSelect = {
      encounter: { select: { dentistId: true, dentist: { select: { fullName: true } } } },
    } as const;
    const [invoices, voids, services, collections, drafts, voided, adjustmentRows] =
      await Promise.all([
        this.prisma.invoice.findMany({
          where: invoiceWhere,
          select: {
            status: true,
            subtotal: true,
            total: true,
            outstandingAmount: true,
            issuedAt: true,
            ...dentistSelect,
          },
        }),
        // Issued invoices voided in the range: taken back on the void date (5.3).
        this.prisma.invoice.findMany({
          where: voidedRevenueWhere(fromDate, toDate, byDentistFilter),
          select: {
            total: true,
            refundedAmount: true,
            adjustedAmount: true,
            voidedAt: true,
            ...dentistSelect,
          },
        }),
        this.revenueByServiceRows(fromDate, toDate, query.dentistId),
        this.loadCollections(fromDate, toDate, byDentistFilter),
        this.prisma.invoice.aggregate({
          where: {
            deletedAt: null,
            status: InvoiceStatus.DRAFT,
            createdAt: inRange,
            ...byDentistFilter,
          },
          _count: { _all: true },
          _sum: { total: true },
        }),
        // Voided and never counted: voided as a draft (or an old void with no date).
        this.prisma.invoice.aggregate({
          where: {
            deletedAt: null,
            status: InvoiceStatus.VOIDED,
            OR: [
              { issuedAt: null, createdAt: inRange },
              { voidedAt: null, issuedAt: inRange },
            ],
            ...byDentistFilter,
          },
          _count: { _all: true },
          _sum: { total: true },
        }),
        // Write-downs ("xóa nợ") lower revenue on their own date, like refunds.
        this.prisma.invoiceAdjustment.findMany({
          where: revenueAdjustmentWhere(fromDate, toDate, byDentistFilter),
          select: {
            amount: true,
            adjustedAt: true,
            invoice: { select: { encounter: { select: { dentistId: true } } } },
          },
        }),
      ]);
    const adjustments = (adjustmentRows ?? []).map(a => ({ ...a, signed: -Number(a.amount) }));
    const totalAdjusted = adjustments.reduce((acc, a) => acc - a.signed, 0);

    // Revenue = issued totals − refunds − voids dated in the range (commission basis).
    const revenueRefunds = collections.filter(p => p.lowersRevenue);
    const reversals = voids.map(v => ({ ...v, amount: voidReversalAmount(v) }));
    const totalVoided = reversals.reduce((acc, v) => acc - v.amount, 0);
    const totalInvoiced =
      invoices.reduce((acc, i) => acc + Number(i.total ?? 0), 0) +
      revenueRefunds.reduce((acc, p) => acc + p.signed, 0) -
      totalAdjusted -
      totalVoided;
    const totalCollected = collections.reduce((acc, p) => acc + p.signed, 0);
    const totalRefunded = collections.filter(p => p.refund).reduce((a, p) => a - p.signed, 0);
    // BR-BILL-025: discounts given on the invoices issued in the range.
    // A voided invoice gave nothing away: its revenue is taken back whole.
    const totalDiscount = invoices
      .filter(i => i.status !== InvoiceStatus.VOIDED)
      .reduce((acc, i) => acc + Number(i.subtotal ?? 0) - Number(i.total ?? 0), 0);

    // Status split of the invoices still counted (a voided one is in totalVoided).
    const statusMap = new Map<string, { count: number; total: number; outstanding: number }>();
    for (const inv of invoices) {
      if (inv.status === InvoiceStatus.VOIDED) continue;
      const cur = statusMap.get(inv.status) ?? { count: 0, total: 0, outstanding: 0 };
      cur.count += 1;
      cur.total += Number(inv.total ?? 0);
      cur.outstanding += Number(inv.outstandingAmount ?? 0);
      statusMap.set(inv.status, cur);
    }

    // Months: revenue by issue month, collected by payment month.
    const monthMap = new Map<
      string,
      { month: string; total: number; paid: number; count: number }
    >();
    const month = (key: string) => {
      const cur = monthMap.get(key) ?? { month: key, total: 0, paid: 0, count: 0 };
      monthMap.set(key, cur);
      return cur;
    };
    for (const inv of invoices) {
      const m = month(clinicMonth(inv.issuedAt as Date));
      m.total += Number(inv.total ?? 0);
      m.count += 1;
    }
    for (const p of collections) month(clinicMonth(p.paidAt)).paid += p.signed;
    for (const p of revenueRefunds) month(clinicMonth(p.paidAt)).total += p.signed;
    for (const v of reversals) month(clinicMonth(v.voidedAt as Date)).total += v.amount;
    for (const a of adjustments) month(clinicMonth(a.adjustedAt)).total += a.signed;

    // Dentists: revenue of their encounters' invoices, collected on them.
    const dentistMap = new Map<
      string,
      { dentistId: string; dentistName: string; revenue: number; paid: number; count: number }
    >();
    const dentist = (id: string, name?: string) => {
      const cur = dentistMap.get(id) ?? {
        dentistId: id,
        dentistName: name ?? 'Chưa rõ',
        revenue: 0,
        paid: 0,
        count: 0,
      };
      if (name) cur.dentistName = name;
      dentistMap.set(id, cur);
      return cur;
    };
    for (const inv of invoices) {
      const d = dentist(inv.encounter?.dentistId ?? 'unknown', inv.encounter?.dentist?.fullName);
      d.revenue += Number(inv.total ?? 0);
      d.count += 1;
    }
    for (const p of collections) {
      const d = dentist(p.invoice?.encounter?.dentistId ?? 'unknown');
      d.paid += p.signed;
      if (p.lowersRevenue) d.revenue += p.signed;
    }
    for (const v of reversals) {
      dentist(v.encounter?.dentistId ?? 'unknown', v.encounter?.dentist?.fullName).revenue +=
        v.amount;
    }
    for (const a of adjustments) {
      dentist(a.invoice?.encounter?.dentistId ?? 'unknown').revenue += a.signed;
    }
    // A dentist only paid on older invoices still needs a name.
    const nameless = [...dentistMap.values()].filter(
      d => d.dentistName === 'Chưa rõ' && d.dentistId !== 'unknown',
    );
    if (nameless.length) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: nameless.map(d => d.dentistId) } },
        select: { id: true, fullName: true },
      });
      for (const u of users) dentist(u.id, u.fullName);
    }

    // Payment methods: net of refunds, share of what was actually collected.
    const methodMap = new Map<string, { method: string; amount: number; count: number }>();
    for (const p of collections) {
      const cur = methodMap.get(p.method) ?? { method: p.method, amount: 0, count: 0 };
      cur.amount += p.signed;
      if (!p.refund) cur.count += 1;
      methodMap.set(p.method, cur);
    }

    return {
      from: query.from,
      to: query.to,
      dentistId: query.dentistId ?? null,
      basis: { revenue: 'issuedAt', collected: 'paidAt' } as const,
      totalInvoiced,
      totalCollected,
      totalRefunded,
      grossIssued: invoices.reduce((sum, i) => sum + Number(i.subtotal ?? 0), 0),
      issuedDiscount: invoices.reduce(
        (sum, i) => sum + Number(i.subtotal ?? 0) - Number(i.total ?? 0),
        0,
      ),
      revenueRefunded: revenueRefunds.reduce((sum, p) => sum - p.signed, 0),
      totalAdjusted,
      totalVoided,
      totalDiscount,
      totalOutstanding: invoices.reduce((acc, i) => acc + Number(i.outstandingAmount ?? 0), 0),
      invoiceCount: invoices.length,
      byStatus: [...statusMap.entries()].map(([status, v]) => ({ status, ...v })),
      excluded: {
        draft: { count: drafts._count._all, total: Number(drafts._sum.total ?? 0) },
        voided: { count: voided._count._all, total: Number(voided._sum.total ?? 0) },
      },
      byMonth: [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)),
      byDentist: [...dentistMap.values()]
        .map(d => ({ ...d, sharePct: pct(d.revenue, totalInvoiced) }))
        .sort((a, b) => b.revenue - a.revenue),
      byService: services,
      byPaymentMethod: [...methodMap.values()]
        .map(m => ({ ...m, sharePct: pct(m.amount, totalCollected) }))
        .sort((a, b) => b.amount - a.amount),
    };
  }

  /**
   * Report "by service" on the same movements as the Dashboard's
   * revenueByProcedure (5.4): each issue/refund/void of an invoice spread
   * over its lines by their share of the subtotal, so after the discount and
   * net of refunds. Grouped by the line's wording; count = lines issued.
   */
  private async revenueByServiceRows(from: Date, to: Date, dentistId?: string) {
    const rows = await this.prisma.$queryRaw<
      Array<{ service: string; total: number; count: bigint }>
    >`
      SELECT COALESCE(NULLIF(ii."description", ''), 'Khác') AS service,
             COALESCE(SUM(
               r.amount * ii."line_total" / NULLIF(i."subtotal", 0)
             ), 0)::float AS total,
             SUM(r.cnt) AS count
      FROM ${revenueRowsSql(from, to)} r
      JOIN "invoices" i ON i.id = r.invoice_id
      JOIN "invoice_items" ii ON ii."invoice_id" = i.id AND ii."deleted_at" IS NULL
      ${
        dentistId
          ? Prisma.sql`JOIN "encounters" e ON e.id = i."encounter_id"
              AND e."dentist_id"::text = ${dentistId}`
          : Prisma.empty
      }
      GROUP BY 1
    `;
    return rows
      .map(r => ({
        service: r.service,
        total: Math.round(Number(r.total)),
        count: Number(r.count),
      }))
      .sort((a, b) => b.total - a.total);
  }

  /**
   * BR-BILL-009 open balances with their age bucket (A6-09): every open
   * balance by default, so front desk can chase new debt while it is easy.
   */
  async outstandingAging(query: { daysOutstanding?: number }, now: Date = new Date()) {
    const minDays = query.daysOutstanding ?? 0;
    const today = clinicDateOnly(now);
    // Day N ends at the end of the clinic day N days ago.
    const cutoff = endOfClinicDay(clinicDateOnly(new Date(now.getTime() - minDays * DAY_MS)));
    const rows = await this.prisma.invoice.findMany({
      where: {
        deletedAt: null,
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIAL] },
        outstandingAmount: { gt: 0 },
        issuedAt: { not: null, lte: cutoff },
      },
      orderBy: { issuedAt: 'asc' },
      select: {
        id: true,
        code: true,
        patient: { select: { id: true, fullName: true, code: true, primaryPhone: true } },
        encounter: { select: { startedAt: true, dentist: { select: { fullName: true } } } },
        total: true,
        outstandingAmount: true,
        issuedAt: true,
      },
    });
    return rows.map(r => {
      const issuedDay = clinicDateOnly(r.issuedAt as Date);
      const daysOld = Math.round(
        (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${issuedDay}T00:00:00Z`)) / DAY_MS,
      );
      const bucket = AGING_BUCKETS.find(b => daysOld <= b.max) ?? AGING_BUCKETS[4];
      return {
        id: r.id,
        code: r.code,
        patient: {
          id: r.patient.id,
          fullName: r.patient.fullName,
          code: r.patient.code,
          phone: r.patient.primaryPhone,
        },
        visitDate: r.encounter?.startedAt ?? null,
        dentistName: r.encounter?.dentist?.fullName ?? null,
        total: Number(r.total),
        outstanding: Number(r.outstandingAmount),
        issuedAt: r.issuedAt,
        daysOld,
        bucket: bucket.key,
        bucketLabel: bucket.label,
      };
    });
  }

  // ==========================================================================
  // Dashboard
  // ==========================================================================

  /**
   * KPI cards. Appointments exclude cancellations; patients and "new" count
   * only visits the patient actually came to (A6-12). Revenue/collected use
   * the shared revenue basis.
   */
  async dashboardKpis(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const { prevFrom, prevTo } = this.previousRange(fromDate, toDate);
    const appts = (gte: Date, lte: Date) =>
      this.prisma.appointment.findMany({
        where: { startAt: { gte, lte }, deletedAt: null },
        select: { patientId: true, startAt: true, status: true },
      });

    const [current, previous, revenue, prevRevenue, collected, prevCollected, first] =
      await Promise.all([
        appts(fromDate, toDate),
        appts(prevFrom, prevTo),
        this.revenueTotal(fromDate, toDate),
        this.revenueTotal(prevFrom, prevTo),
        this.collectedTotal(fromDate, toDate),
        this.collectedTotal(prevFrom, prevTo),
        this.prisma.appointment.findFirst({
          where: { deletedAt: null },
          orderBy: { startAt: 'asc' },
          select: { startAt: true },
        }),
      ]);
    // The clinic started using the system partway through the previous period:
    // half a period against a whole one would read as +500%.
    const comparable = !first || first.startAt <= new Date(prevFrom.getTime() + 24 * 60 * 60_000);
    const change = (now: number, before: number) =>
      comparable ? this.pctChange(now, before) : null;

    const arrived = (rows: typeof current) => rows.filter(a => ARRIVED_STATUSES.includes(a.status));
    const notCancelled = (rows: typeof current) =>
      rows.filter(a => a.status !== AppointmentStatus.CANCELLED).length;

    const arrivedNow = arrived(current);
    const patientIds = new Set(arrivedNow.map(a => a.patientId));
    const prevPatientIds = new Set(arrived(previous).map(a => a.patientId));

    // New = first visit the patient ever came to falls in range (a booking
    // they cancelled or missed earlier does not make them "returning").
    const firstVisits = patientIds.size
      ? await this.prisma.appointment.groupBy({
          by: ['patientId'],
          _min: { startAt: true },
          where: {
            patientId: { in: [...patientIds] },
            deletedAt: null,
            status: { in: ARRIVED_STATUSES },
          },
        })
      : [];
    const newCount = firstVisits.filter(r => r._min.startAt && r._min.startAt >= fromDate).length;

    const perDay = new Map<string, Set<string>>();
    for (const a of arrivedNow) {
      const day = clinicDateOnly(a.startAt);
      perDay.set(day, (perDay.get(day) ?? new Set()).add(a.patientId));
    }
    const sparkline = [...perDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, ids]) => ({ date, value: ids.size }));

    const apptTotal = notCancelled(current);
    const prevApptTotal = notCancelled(previous);

    return {
      patients: {
        total: patientIds.size,
        newCount,
        returningCount: Math.max(patientIds.size - newCount, 0),
        pctChange: change(patientIds.size, prevPatientIds.size),
        sparkline,
      },
      appointments: {
        total: apptTotal,
        arrived: arrivedNow.length,
        cancelled: current.length - apptTotal,
        pctChange: change(apptTotal, prevApptTotal),
      },
      treatmentRevenue: {
        total: revenue,
        pctChange: change(revenue, prevRevenue),
      },
      collected: {
        total: collected,
        pctChange: change(collected, prevCollected),
      },
    };
  }

  /** Daily revenue by issue date. */
  async revenueByDay(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const rows = await this.prisma.$queryRaw<Array<{ d: string; total: number; count: bigint }>>`
      SELECT
        to_char(r.at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS d,
        COALESCE(SUM(r.amount), 0)::float AS total,
        SUM(r.cnt) AS count
      FROM ${revenueRowsSql(fromDate, toDate)} r
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return rows.map(r => ({
      date: r.d,
      revenue: Number(r.total ?? 0),
      invoiceCount: Number(r.count ?? 0),
    }));
  }

  /** Monthly revenue for the last 6 months (ignores range). */
  async revenueByMonth() {
    const todayIso = clinicDateOnly();
    const today = endOfClinicDay(todayIso);
    const monthStart = new Date(`${todayIso.slice(0, 7)}-01T00:00:00Z`);
    monthStart.setUTCMonth(monthStart.getUTCMonth() - 5);
    const start = startOfClinicDay(monthStart.toISOString().slice(0, 10));
    const rows = await this.prisma.$queryRaw<Array<{ m: string; total: number }>>`
      SELECT to_char(r.at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS m,
             COALESCE(SUM(r.amount), 0)::float AS total
      FROM ${revenueRowsSql(start, today)} r
      GROUP BY 1
      ORDER BY 1 ASC
    `;
    return rows.map(r => ({ month: r.m, revenue: Number(r.total ?? 0) }));
  }

  /**
   * Appointments per day, by final status. `count` leaves out cancellations.
   * A dentist limited to their own calendar sees only their own (A6-18).
   */
  async appointmentsByDay(query: { from?: string; to?: string }, actor: JwtPayload) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const rows = await this.prisma.appointment.findMany({
      where: {
        deletedAt: null,
        startAt: { gte: fromDate, lte: toDate },
        ...(isRowScoped(actor, 'appointment') ? { dentistId: actor.sub } : {}),
      },
      select: { startAt: true, status: true },
    });
    const days = new Map<
      string,
      { date: string; count: number; arrived: number; noShow: number; cancelled: number }
    >();
    for (const a of rows) {
      const date = clinicDateOnly(a.startAt);
      const d = days.get(date) ?? { date, count: 0, arrived: 0, noShow: 0, cancelled: 0 };
      if (a.status === AppointmentStatus.CANCELLED) d.cancelled += 1;
      else d.count += 1;
      if (ARRIVED_STATUSES.includes(a.status)) d.arrived += 1;
      if (a.status === AppointmentStatus.NO_SHOW) d.noShow += 1;
      days.set(date, d);
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * A6-12: appointment outcomes by final status × source × dentist —
   * came / no-show / cancelled (before or after check-in) / left before
   * being seen / walk-in / online. Undoing a no-show and checking in late
   * counts once, as "came", because only the final status is read.
   */
  async appointmentStats(
    query: { from?: string; to?: string; dentistId?: string },
    actor: JwtPayload,
  ) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const scoped = isRowScoped(actor, 'appointment');
    const dentistId = scoped ? actor.sub : query.dentistId;
    const where: Prisma.AppointmentWhereInput = {
      deletedAt: null,
      startAt: { gte: fromDate, lte: toDate },
      ...(dentistId ? { dentistId } : {}),
    };
    // Counted in the database (A6-12 review): one row per combination, not
    // one per appointment.
    const [groups, lateCancels] = await Promise.all([
      this.prisma.appointment.groupBy({
        by: ['status', 'source', 'visitKind', 'dentistId'],
        where,
        _count: { _all: true },
      }),
      this.prisma.appointment.groupBy({
        by: ['source', 'dentistId'],
        where: { ...where, status: AppointmentStatus.CANCELLED, checkedInAt: { not: null } },
        _count: { _all: true },
      }),
    ]);

    type Tally = {
      total: number;
      pending: number;
      arrived: number;
      inClinic: number;
      completed: number;
      left: number;
      noShow: number;
      cancelled: number;
      cancelledAfterCheckIn: number;
    };
    const empty = (): Tally => ({
      total: 0,
      pending: 0,
      arrived: 0,
      inClinic: 0,
      completed: 0,
      left: 0,
      noShow: 0,
      cancelled: 0,
      cancelledAfterCheckIn: 0,
    });
    const add = (t: Tally, status: AppointmentStatus, n: number) => {
      t.total += n;
      if (PENDING_STATUSES.includes(status)) t.pending += n;
      if (ARRIVED_STATUSES.includes(status)) t.arrived += n;
      if (status === AppointmentStatus.CHECKED_IN || status === AppointmentStatus.IN_PROGRESS) {
        t.inClinic += n;
      }
      if (status === AppointmentStatus.COMPLETED) t.completed += n;
      if (status === AppointmentStatus.LEFT) t.left += n;
      if (status === AppointmentStatus.NO_SHOW) t.noShow += n;
      if (status === AppointmentStatus.CANCELLED) t.cancelled += n;
    };

    const summary = { ...empty(), walkIn: 0, online: 0 };
    const sources = new Map<string, Tally>();
    const dentists = new Map<string, Tally & { dentistId: string; dentistName: string }>();
    const source = (key: string) => {
      const t = sources.get(key) ?? empty();
      sources.set(key, t);
      return t;
    };
    const dentist = (id: string) => {
      const t = dentists.get(id) ?? { ...empty(), dentistId: id, dentistName: 'Chưa rõ' };
      dentists.set(id, t);
      return t;
    };
    for (const g of groups) {
      const n = g._count._all;
      add(summary, g.status, n);
      if (g.visitKind === 'WALK_IN') summary.walkIn += n;
      if (g.source === 'ONLINE') summary.online += n;
      add(source(g.source), g.status, n);
      add(dentist(g.dentistId), g.status, n);
    }
    for (const g of lateCancels) {
      const n = g._count._all;
      summary.cancelledAfterCheckIn += n;
      source(g.source).cancelledAfterCheckIn += n;
      dentist(g.dentistId).cancelledAfterCheckIn += n;
    }
    if (dentists.size) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: [...dentists.keys()] } },
        select: { id: true, fullName: true },
      });
      for (const u of users) dentist(u.id).dentistName = u.fullName;
    }

    // Online funnel: requests sent → booked → came, by the request's close
    // reason (booking migration 044). Junk requests are left out; a patient
    // who came to the desk counts as arrived even without a linked visit;
    // the patient's own cancellations are kept apart from the clinic's.
    let onlineFunnel: OnlineFunnel | null = null;
    if (!scoped && !dentistId) {
      const sent: Prisma.BookingRequestWhereInput = {
        createdAt: { gte: fromDate, lte: toDate },
        OR: [{ closeReason: null }, { closeReason: { not: 'SPAM' } }],
      };
      const [byReason, booked, arrived] = await Promise.all([
        this.prisma.bookingRequest.groupBy({
          by: ['closeReason'],
          where: { createdAt: { gte: fromDate, lte: toDate } },
          _count: { _all: true },
        }),
        this.prisma.bookingRequest.count({
          where: { ...sent, appointment: { is: { deletedAt: null } } },
        }),
        this.prisma.bookingRequest.count({
          where: {
            AND: [
              sent,
              {
                OR: [
                  { closeReason: { in: ARRIVED_CLOSE_REASONS } },
                  { appointment: { is: { deletedAt: null, status: { in: ARRIVED_STATUSES } } } },
                ],
              },
            ],
          },
        }),
      ]);
      const n = (...reasons: string[]) =>
        byReason
          .filter(r => r.closeReason && reasons.includes(r.closeReason))
          .reduce((a, r) => a + r._count._all, 0);
      const all = byReason.reduce((a, r) => a + r._count._all, 0);
      const spam = n('SPAM');
      onlineFunnel = {
        requests: all - spam,
        booked,
        arrived,
        patientCancelled: n('PATIENT_CANCELLED_VISIT', 'WITHDRAWN_ONLINE', 'CANCELLED_BY_PHONE'),
        declined: n('DECLINED'),
        expired: n('EXPIRED'),
        spam,
      };
    }

    // Due = appointments whose outcome is known (excludes still-pending ones).
    const due = summary.arrived + summary.noShow;
    return {
      from: clinicDateOnly(fromDate),
      to: clinicDateOnly(toDate),
      dentistId: dentistId ?? null,
      scope: scoped ? ('own' as const) : ('all' as const),
      summary,
      rates: {
        arrivalPct: pct(summary.arrived, due),
        noShowPct: pct(summary.noShow, due),
        cancelPct: pct(summary.cancelled, summary.total),
        leftPct: pct(summary.left, summary.arrived),
      },
      bySource: [...sources.entries()]
        .map(([source, t]) => ({ source, sourceLabel: SOURCE_LABELS[source] ?? source, ...t }))
        .sort((a, b) => b.total - a.total),
      byDentist: [...dentists.values()].sort((a, b) => b.total - a.total),
      onlineFunnel,
    };
  }

  /** Revenue by appointment source (Invoice → Encounter → Appointment.source). */
  async revenueBySource(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const rows = await this.prisma.$queryRaw<
      Array<{ source: string; total: number; count: bigint }>
    >`
      SELECT a."source" AS source,
             COALESCE(SUM(r.amount), 0)::float AS total,
             SUM(r.cnt) AS count
      FROM ${revenueRowsSql(fromDate, toDate)} r
      JOIN "invoices" i ON i.id = r.invoice_id
      JOIN "encounters" e ON e.id = i."encounter_id"
      JOIN "appointments" a ON a.id = e."appointment_id"
      GROUP BY 1
      ORDER BY total DESC
    `;
    const grandTotal = rows.reduce((acc, r) => acc + Number(r.total), 0);
    return rows.map(r => ({
      source: r.source,
      sourceLabel: SOURCE_LABELS[r.source] ?? r.source,
      revenue: Number(r.total),
      percentage: pct(Number(r.total), grandTotal),
      count: Number(r.count),
    }));
  }

  /**
   * Top procedures by revenue AFTER the invoice discount (pro rata per line),
   * net of refunds dated in range: each issue/refund movement of an invoice
   * is spread over its lines by their share of the subtotal.
   */
  async revenueByProcedure(query: { from?: string; to?: string; limit?: number }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const limit = query.limit ?? 10;
    const rows = await this.prisma.$queryRaw<
      Array<{ procedure: string; total: number; count: bigint }>
    >`
      SELECT t."procedure" AS procedure,
             COALESCE(SUM(
               r.amount * ii."line_total" / NULLIF(i."subtotal", 0)
             ), 0)::float AS total,
             SUM(r.cnt) AS count
      FROM ${revenueRowsSql(fromDate, toDate)} r
      JOIN "invoices" i ON i.id = r.invoice_id
      JOIN "invoice_items" ii ON ii."invoice_id" = i.id AND ii."deleted_at" IS NULL
      JOIN "treatments" t ON t.id = ii."treatment_id"
      GROUP BY 1
      ORDER BY total DESC
      LIMIT ${limit}
    `;
    return rows.map(r => ({
      procedure: r.procedure,
      revenue: Math.round(Number(r.total)),
      count: Number(r.count),
    }));
  }

  /** Revenue by the encounter's dentist. */
  async revenueByDentist(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const rows = await this.prisma.$queryRaw<
      Array<{ dentist_id: string; dentist_name: string; total: number; count: bigint }>
    >`
      SELECT e."dentist_id",
             u."full_name" AS dentist_name,
             COALESCE(SUM(r.amount), 0)::float AS total,
             SUM(r.cnt) AS count
      FROM ${revenueRowsSql(fromDate, toDate)} r
      JOIN "invoices" i ON i.id = r.invoice_id
      JOIN "encounters" e ON e.id = i."encounter_id"
      JOIN "users" u ON u.id = e."dentist_id"
      GROUP BY 1, 2
      ORDER BY total DESC
    `;
    const grandTotal = rows.reduce((acc, r) => acc + Number(r.total), 0);
    return rows.map(r => ({
      dentistId: r.dentist_id,
      dentistName: r.dentist_name ?? 'Chưa rõ',
      revenue: Number(r.total),
      percentage: pct(Number(r.total), grandTotal),
      count: Number(r.count),
    }));
  }

  /**
   * A6-13: real revenue split by customer type. A patient is NEW when the
   * first visit they ever came to falls in the range; everyone else is
   * RETURNING. (Replaces the FE estimate that pro-rated by head count.)
   */
  async revenueByCustomerType(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const rows = await this.prisma.$queryRaw<Array<{ type: string; total: number; count: bigint }>>`
      WITH first_visit AS (
        SELECT a."patient_id", MIN(a."start_at") AS first_at
        FROM "appointments" a
        WHERE a."deleted_at" IS NULL
          AND a."status"::text IN (${Prisma.join(ARRIVED_STATUSES)})
        GROUP BY 1
      )
      SELECT CASE WHEN fv.first_at < ${fromDate} THEN 'RETURNING' ELSE 'NEW' END AS type,
             COALESCE(SUM(r.amount), 0)::float AS total,
             SUM(r.cnt) AS count
      FROM ${revenueRowsSql(fromDate, toDate)} r
      JOIN "invoices" i ON i.id = r.invoice_id
      LEFT JOIN first_visit fv ON fv."patient_id" = i."patient_id"
      GROUP BY 1
    `;
    const total = rows.reduce((acc, r) => acc + Number(r.total), 0);
    return (['NEW', 'RETURNING'] as const).map(type => {
      const row = rows.find(r => r.type === type);
      const revenue = Number(row?.total ?? 0);
      return { type, revenue, percentage: pct(revenue, total), count: Number(row?.count ?? 0) };
    });
  }

  /**
   * BR-EXP-001: collected (net of refunds) vs spending — approved expenses
   * plus dentist payroll paid in the range (4.4), the latter also returned
   * on its own as `payrollPaid` (expense categories cover other staff).
   */
  async financeSummary(query: { from?: string; to?: string }) {
    const { fromDate, toDate } = this.resolveRange(query.from, query.to);
    const [totalIncome, expenses, payrollPaid] = await Promise.all([
      this.collectedTotal(fromDate, toDate),
      this.expense.aggregateApproved(fromDate, toDate),
      this.payrollPaidTotal(fromDate, toDate),
    ]);
    return { totalIncome, totalExpense: expenses + payrollPaid, payrollPaid };
  }

  /**
   * Net pay of payroll periods marked paid in [from, to], by the payment
   * date (PAID, or LOCKED after being paid). An adjustment period holds
   * only the difference to its original, so it adds just that.
   */
  private async payrollPaidTotal(from: Date, to: Date): Promise<number> {
    const agg = await this.prisma.payrollLineItem.aggregate({
      _sum: { netPayVnd: true },
      where: {
        period: {
          status: { in: [PayrollPeriodStatus.PAID, PayrollPeriodStatus.LOCKED] },
          paidAt: { gte: from, lte: to },
        },
      },
    });
    return Number(agg._sum.netPayVnd ?? 0);
  }

  /** Every open balance (same set as the aging report with no threshold). */
  async outstandingSummary() {
    const agg = await this.prisma.invoice.aggregate({
      _sum: { outstandingAmount: true },
      _count: { _all: true },
      where: {
        deletedAt: null,
        status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIAL] },
        outstandingAmount: { gt: 0 },
      },
    });
    return {
      totalDebt: Number(agg._sum.outstandingAmount ?? 0),
      invoiceCount: Number(agg._count._all ?? 0),
    };
  }
}
