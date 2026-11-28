import { useEffect, useState } from 'react';
import { auditActionLabel, auditTargetLabel } from '@/lib/auditLabels';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { Button, Card, SearchInput, Spinner } from '@/components/ui';
import { AUDIT_EXPORT_MAX, fetchAllAuditLogs, useAuditLogs } from './adminApi';
import type { AuditLog } from '@/types/admin';
import { exportCsv } from '@/lib/csv';
import { notify } from '@/components/ui/Toast';
import { clinicToday } from '@/lib/clinicTime';

const PAGE_SIZE = 20;

/** "Name (email)" for exports, falling back to whichever is known. */
const actorLabel = (log: AuditLog) =>
  log.actorName && log.actorEmailAtTime ? `${log.actorName} (${log.actorEmailAtTime})` : (log.actorName ?? log.actorEmailAtTime);

// Keyed by the codes the server writes (audit_logs.action / target_type);
// the filters send these same values, so they must match exactly.
const ACTION_LABEL_KEYS: Record<string, string> = {
  INVOICE_ISSUED: 'auditInvoiceIssued', INVOICE_VOIDED: 'auditInvoiceVoid',
  INVOICE_PAYMENT_RECORDED: 'auditPaymentCreated', PAYMENT_SELF_VOIDED: 'auditPaymentReversed',
  USER_CREATED: 'auditUserCreated', USER_UPDATED: 'auditUserUpdated',
  USER_DEACTIVATED: 'auditUserDeactivated', USER_PASSWORD_RESET_BY_ADMIN: 'auditPasswordReset',
  USER_ROLE_CHANGED: 'auditUserRoleChanged', ROLE_PERMISSIONS_CHANGED: 'auditRolePermissionsChanged',
  ENCOUNTER_CLOSED: 'auditEncounterClosed', INVENTORY_ADJUSTMENT: 'auditInventoryAdjusted',
  LOGIN_FAILED: 'auditLoginFailed',
  'proxy.medical_records.read': 'auditMedicalRecordRead',
  LOGIN_SUCCESS: 'auditLoginSuccess',
  APPOINTMENT_AUTO_NO_SHOW: 'auditAppointmentAutoNoShow',
  APPOINTMENT_CREATED: 'auditAppointmentCreated',
  APPOINTMENT_COMPLETED: 'auditAppointmentCompleted',
  APPOINTMENT_EXAM_STARTED: 'auditExamStarted',
  APPOINTMENT_CHECKIN_OVERRIDDEN: 'auditCheckinOverridden',
  APPOINTMENT_LEFT: 'auditAppointmentLeft',
  SHIFT_REGISTERED: 'auditShiftRegistered',
  BOOKING_REQUEST_SUBMITTED: 'auditBookingSubmitted',
  AI_ASSISTANT_CHAT: 'auditAiChat',
  PATIENT_HISTORY_VIEWED: 'auditHistoryViewed',
  PATIENT_HISTORY_LINK_ISSUED: 'auditHistoryLinkIssued',
  CLINICAL_NOTE_UPSERTED: 'auditClinicalNoteSaved',
  PRESCRIPTION_CREATED: 'auditPrescriptionCreated',
  TREATMENT_CREATED: 'auditTreatmentCreated',
  PERIOD_CREATED: 'auditPeriodCreated',
  PERIOD_COMPUTED: 'auditPeriodComputed',
  PERIOD_LOCKED: 'auditPeriodLocked',
  CONSENT_WITHDRAWN: 'auditConsentWithdrawn',
  BANK_TRANSFER_RECORDED: 'auditBankTransferRecorded',
  BANK_TRANSFER_FLAGGED: 'auditBankTransferFlagged',
  REFRESH_REUSE_DETECTED: 'auditRefreshReuse',
  LOGOUT_ALL: 'auditLogoutAll',
  PRESCRIPTION_ALLERGY_OVERRIDE: 'auditAllergyOverride',
};
const ACTION_FILTERS = [
  'INVOICE_ISSUED', 'INVOICE_PAYMENT_RECORDED', 'INVOICE_VOIDED', 'USER_CREATED',
  'USER_DEACTIVATED', 'USER_ROLE_CHANGED', 'ROLE_PERMISSIONS_CHANGED', 'ENCOUNTER_CLOSED',
  'INVENTORY_ADJUSTMENT', 'LOGIN_FAILED', 'LOGOUT_ALL',
];
const TARGET_TYPE_LABEL_KEYS: Record<string, string> = {
  user: 'auditEntityUser', appointment: 'auditEntityAppointment', patient: 'auditEntityPatient',
  encounter: 'auditEntityEncounter', invoice: 'auditEntityInvoice',
  inventory_item: 'auditEntityInventory', role: 'auditEntityRole',
  booking_request: 'auditEntityBookingRequest', SHIFT_REGISTRATION: 'auditEntityShift',
  PAYROLL_PERIOD: 'auditEntityPayrollPeriod', ai_assistant: 'auditEntityAi', ConsentRecord: 'auditEntityConsent',
  bank_transaction: 'auditEntityBankTransaction',
};

export default function AuditLogsPage() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulatedLogs, setAccumulatedLogs] = useState<AuditLog[]>([]);

  const { data, isLoading, isFetching } = useAuditLogs({
    limit: PAGE_SIZE,
    ...(actionFilter ? { action: actionFilter } : {}),
    ...(entityFilter ? { targetType: entityFilter } : {}),
    ...(dateFrom ? { from: dateFrom } : {}),
    ...(dateTo ? { to: dateTo } : {}),
    cursor,
  });

  // Backend pagination is cursor-based (no total page count), so "load more"
  // appends onto what's already shown rather than a numbered page picker.
  // Reset the accumulator whenever a non-cursor filter changes (fresh query).
  useEffect(() => {
    setCursor(undefined);
    setAccumulatedLogs([]);
  }, [actionFilter, entityFilter, dateFrom, dateTo]);

  useEffect(() => {
    if (!data) return;
    setAccumulatedLogs((prev) => (cursor ? [...prev, ...data.data] : data.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const logs = accumulatedLogs;
  const pagination = data?.pagination;

  const handleLoadMore = () => {
    if (pagination?.nextCursor) setCursor(pagination.nextCursor);
  };

  const matchesSearch = (log: AuditLog) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (log.actorEmailAtTime?.toLowerCase() ?? '').includes(q) ||
      (log.actorName?.toLowerCase() ?? '').includes(q) ||
      (log.action.toLowerCase()).includes(q) ||
      (log.targetType?.toLowerCase() ?? '').includes(q) ||
      (log.targetId?.toLowerCase() ?? '').includes(q)
    );
  };

  // Exports every log matching the filters (not only the pages loaded so
  // far), via the shared exporter: BOM + formula neutralizing (A6-15/27).
  const [exporting, setExporting] = useState(false);
  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const { rows, truncated } = await fetchAllAuditLogs({
        ...(actionFilter ? { action: actionFilter } : {}),
        ...(entityFilter ? { targetType: entityFilter } : {}),
        ...(dateFrom ? { from: dateFrom } : {}),
        ...(dateTo ? { to: dateTo } : {}),
      });
      exportCsv(`nhat-ky-${clinicToday()}`, rows.filter(matchesSearch), [
        { header: t('uiWorkforce.auditTime'), accessor: (log) => new Date(log.occurredAt).toLocaleString(i18n.language === 'vi' ? 'vi-VN' : 'en-US', { timeZone: 'Asia/Ho_Chi_Minh' }) },
        { header: t('uiWorkforce.auditAction'), accessor: (log) => ACTION_LABEL_KEYS[log.action] ? t(`uiWorkforce.${ACTION_LABEL_KEYS[log.action]}`) : auditActionLabel(log.action, t) },
        { header: t('uiWorkforce.auditActor'), accessor: (log) => actorLabel(log) ?? t('uiWorkforce.auditSystem') },
        { header: t('uiWorkforce.auditTarget'), accessor: (log) => TARGET_TYPE_LABEL_KEYS[log.targetType ?? ''] ? t(`uiWorkforce.${TARGET_TYPE_LABEL_KEYS[log.targetType ?? '']}`) : auditTargetLabel(log.targetType, t) },
        { header: t('uiWorkforce.auditEntityId'), accessor: (log) => log.targetId ?? '' },
        { header: t('uiWorkforce.auditIp'), accessor: (log) => log.ipAddress ?? '' },
      ]);
      if (truncated) {
        notify.info(t('uiWorkforce.auditExportLimit', { count: AUDIT_EXPORT_MAX }));
      }
    } catch {
      notify.error(t('uiWorkforce.auditExportError'));
    } finally {
      setExporting(false);
    }
  };

  const filteredLogs = search ? logs.filter(matchesSearch) : logs;

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-surface-100">{t('uiWorkforce.auditTitle')}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {t('uiWorkforce.auditDescription')}
          </p>
        </div>
        <Button variant="outline" onClick={handleExportCsv} disabled={filteredLogs.length === 0 || exporting}>
          <Download className="h-4 w-4" />
          {exporting ? t('uiWorkforce.auditExporting') : t('uiWorkforce.auditExport')}
        </Button>
      </div>

      <Card noPadding>
        <div className="p-4">
          <div className="flex flex-wrap gap-4">
            <div className="flex-1 min-w-[200px]">
              <SearchInput
                placeholder={t('uiWorkforce.auditSearch')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch('')}
              />
            </div>
            <select
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-surface-600 dark:bg-surface-800 dark:text-surface-100"
              aria-label={t('uiWorkforce.auditFilterAction')}
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="">{t('uiWorkforce.auditAllActions')}</option>
              {ACTION_FILTERS.map((code) => (
                <option key={code} value={code}>
                  {t(`uiWorkforce.${ACTION_LABEL_KEYS[code]}`)}
                </option>
              ))}
            </select>
            <select
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-surface-600 dark:bg-surface-800 dark:text-surface-100"
              aria-label={t('uiWorkforce.auditFilterTarget')}
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
            >
              <option value="">{t('uiWorkforce.auditAllTargets')}</option>
              {Object.entries(TARGET_TYPE_LABEL_KEYS).map(([type, key]) => (
                <option key={type} value={type}>
                  {t(`uiWorkforce.${key}`)}
                </option>
              ))}
            </select>
            <input
              type="date"
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-surface-600 dark:bg-surface-800 dark:text-surface-100"
              aria-label={t('uiWorkforce.auditDateFrom')}
              max={dateTo || undefined}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <span className="self-center text-gray-400">—</span>
            <input
              type="date"
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-surface-600 dark:bg-surface-800 dark:text-surface-100"
              aria-label={t('uiWorkforce.auditDateTo')}
              min={dateFrom || undefined}
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center p-8">
            <Spinner />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 dark:border-surface-800 dark:bg-surface-800">
                  <th className="px-4 py-3 font-medium text-gray-600 dark:text-surface-300">{t('uiWorkforce.auditTime')}</th>
                  <th className="px-4 py-3 font-medium text-gray-600 dark:text-surface-300">{t('uiWorkforce.auditAction')}</th>
                  <th className="px-4 py-3 font-medium text-gray-600 dark:text-surface-300">{t('uiWorkforce.auditActor')}</th>
                  <th className="px-4 py-3 font-medium text-gray-600 dark:text-surface-300">{t('uiWorkforce.auditTarget')}</th>
                  <th className="px-4 py-3 font-medium text-gray-600 dark:text-surface-300">{t('uiWorkforce.auditIp')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="border-b border-gray-50 hover:bg-gray-50 dark:border-surface-800 dark:hover:bg-surface-800/60">
                    <td className="px-4 py-3 text-gray-600 dark:text-surface-300">
                      {new Date(log.occurredAt).toLocaleString(i18n.language === 'vi' ? 'vi-VN' : 'en-US', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-mono dark:bg-surface-700 dark:text-surface-200">
                        {(ACTION_LABEL_KEYS[log.action] ? t(`uiWorkforce.${ACTION_LABEL_KEYS[log.action]}`) : auditActionLabel(log.action, t))}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-gray-900 dark:text-surface-100">
                          {log.actorName ?? log.actorEmailAtTime ?? t('uiWorkforce.auditSystem')}
                        </p>
                        {log.actorName && log.actorEmailAtTime && (
                          <p className="text-xs text-gray-500 dark:text-surface-400">{log.actorEmailAtTime}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-brand-50 px-2 py-0.5 text-xs font-mono text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
                        {(TARGET_TYPE_LABEL_KEYS[log.targetType ?? ''] ? t(`uiWorkforce.${TARGET_TYPE_LABEL_KEYS[log.targetType ?? '']}`) : auditTargetLabel(log.targetType, t) || '—')}
                      </span>
                      {log.targetId && (
                        <span className="ml-1 text-xs text-gray-500 dark:text-surface-400">{log.targetId}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500 font-mono text-xs dark:text-surface-400">
                      {log.ipAddress ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredLogs.length === 0 && !isLoading && (
          <div className="p-6 text-center text-gray-500 dark:text-surface-400">{t('uiWorkforce.auditNoLogs')}</div>
        )}

        {pagination?.hasMore && (
          <div className="flex justify-center border-t border-gray-100 px-4 py-3">
            <Button variant="outline" size="sm" onClick={handleLoadMore} isLoading={isFetching}>
              {t('uiWorkforce.auditLoadMore')}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
