import { UseVisitTemplate } from './UseVisitTemplate';
import { useEffect, useState, lazy, Suspense } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import {
  ArrowLeft,
  Clock,
  CheckCircle,
  FileText,
  Pill,
  ListChecks,
  CalendarPlus,
  AlertTriangle,
  XCircle,
  RotateCcw,
} from 'lucide-react';
import { medicalRecordsApi } from '@/features/medical-records/imperativeApi';
import { billingApi } from '@/features/billing/billingApi';
import { Alert, Button, Card, Modal, StatusBadge, Textarea } from '@/components/ui';
import { notify } from '@/components/ui/Toast';
import { getApiErrorCode, getApiErrorDetails, getApiErrorMessage } from '@/lib/errors';
import type { PrescriptionAllergyConflict } from '@/types/medical-records';
import { PatientHistoryCard } from './PatientHistoryCard';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/authStore';
import { useIsOwnEncounterScope } from './encounterUtils';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/locales';

/** Close failures (thiếu kho, thiếu giá…) carry a Vietnamese server message. */
function notifyCloseError(err: unknown) {
  notify.error(getApiErrorMessage(err, i18n.t('uiClinical.encounterCloseError')));
}

// Tabs are heavy (rich-text editor, dental chart canvas, etc.) — only the
// tab the user has actually opened is fetched. Switching to a new tab triggers
// its dynamic import on demand.
const ClinicalNotesTab = lazy(() =>
  import('./ClinicalNotesTab').then((m) => ({ default: m.ClinicalNotesTab })),
);
const TreatmentsTab = lazy(() =>
  import('./TreatmentsTab').then((m) => ({ default: m.TreatmentsTab })),
);
const PrescriptionsTab = lazy(() =>
  import('./PrescriptionsTab').then((m) => ({ default: m.PrescriptionsTab })),
);
const DentalChartPanel = lazy(() =>
  import('./DentalChartPanel').then((m) => ({ default: m.DentalChartPanel })),
);
const ToothDetailDrawer = lazy(() =>
  import('./ToothDetailDrawer').then((m) => ({ default: m.ToothDetailDrawer })),
);
const AppointmentFormModal = lazy(() =>
  import('@/features/appointments/AppointmentFormModal').then((m) => ({
    default: m.AppointmentFormModal,
  })),
);
const SummaryTab = lazy(() =>
  import('./SummaryTab').then((m) => ({ default: m.SummaryTab })),
);

const MIN_OVERRIDE_REASON = 10;

function TabLoading() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-center py-8 text-sm text-gray-500 dark:text-surface-400">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      <span className="ml-2">{t('uiClinical.encounterLoad')}</span>
    </div>
  );
}

const TabFallback = <TabLoading />;

export default function EncounterDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<string>('notes');
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null);
  const [initialTreatmentTooth, setInitialTreatmentTooth] = useState<number | null>(null);
  const [detailToothFdi, setDetailToothFdi] = useState<number | null>(null);
  const canCloseEncounter = useAuthStore((s) => s.hasPermission('encounter.complete'));
  const canUseTemplate = useAuthStore(s => s.hasPermission('clinical_note.write') && s.hasPermission('treatment.write'));
  const canEditChart = useAuthStore((s) => s.hasPermission('dental_chart.write'));
  const canWriteTreatment = useAuthStore((s) => s.hasPermission('treatment.write'));
  const canBook = useAuthStore((s) => s.hasPermission('appointment.create'));
  const canCancelEncounter = useAuthStore((s) => s.hasPermission('encounter.cancel'));
  const canReopenEncounter = useAuthStore((s) => s.hasPermission('encounter.reopen'));
  const [booking, setBooking] = useState(false);
  // BR-MR-024: an admin reopens a closed encounter (draft/voided invoice only).
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  // Close refused for lack of stock: kept on screen, not only in a toast (3.4).
  const [stockShortage, setStockShortage] = useState<{
    itemName: string;
    required: number;
    available: number;
    unit?: string;
  } | null>(null);
  // A3-03: an exam started by mistake (wrong patient / wrong row).
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  // 409 PRESCRIPTION_ALLERGY_CONFLICT on close: an allergy recorded after the
  // prescription was saved. Non-null keeps the dialog open.
  const [closeConflicts, setCloseConflicts] = useState<PrescriptionAllergyConflict[] | null>(null);
  const [closeSummary, setCloseSummary] = useState('');
  const [closeOverrideReason, setCloseOverrideReason] = useState('');

  const { data: encounter, isLoading } = useQuery({
    queryKey: ['encounter', id],
    queryFn: () => medicalRecordsApi.getEncounter(id!),
    enabled: !!id,
  });

  const closeMutation = useMutation({
    mutationFn: ({ summary, allergyOverrideReason }: { summary: string; allergyOverrideReason?: string }) =>
      medicalRecordsApi.closeEncounter(id!, summary, allergyOverrideReason),
    onSuccess: () => {
      setCloseConflicts(null);
      setCloseOverrideReason('');
      queryClient.invalidateQueries({ queryKey: ['encounter', id] });
    },
    onError: (err, vars) => {
      if (getApiErrorCode(err) === 'INSUFFICIENT_STOCK') {
        const details = getApiErrorDetails<{ itemName: string; required: number; available: number; unit?: string }>(err);
        if (details?.itemName) {
          setStockShortage(details);
          return;
        }
      }
      if (getApiErrorCode(err) === 'PRESCRIPTION_ALLERGY_CONFLICT') {
        const details = getApiErrorDetails<{ conflicts?: PrescriptionAllergyConflict[] }>(err);
        setCloseSummary(vars.summary);
        setCloseConflicts(details?.conflicts ?? []);
        return;
      }
      notifyCloseError(err);
    },
  });
  const cancelMutation = useMutation({
    mutationFn: (reason: string) => medicalRecordsApi.cancelEncounter(id!, reason),
    onSuccess: () => {
      setCancelOpen(false);
      setCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['encounter', id] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      notify.success(t('uiClinical.encounterCancelled'));
    },
    onError: (err) => notify.error(getApiErrorMessage(err, t('uiClinical.encounterCancelError'))),
  });
  const showReopen = encounter?.status === 'completed' && canReopenEncounter;
  const { data: encounterInvoice } = useQuery({
    queryKey: ['invoice-by-encounter', id],
    queryFn: () => billingApi.getInvoiceByEncounter(id!),
    enabled: !!id && showReopen,
  });
  // An issued invoice carries money: it is corrected in Billing, not here.
  const reopenBlocked =
    !!encounterInvoice && encounterInvoice.status !== 'DRAFT' && encounterInvoice.status !== 'VOIDED';
  const reopenMutation = useMutation({
    mutationFn: (reason: string) => medicalRecordsApi.reopenEncounter(id!, reason),
    onSuccess: () => {
      setReopenOpen(false);
      setReopenReason('');
      queryClient.invalidateQueries({ queryKey: ['encounter', id] });
      queryClient.invalidateQueries({ queryKey: ['invoice-by-encounter', id] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      notify.success(t('uiClinical.encounterReopened'));
    },
    onError: (err) => notify.error(getApiErrorMessage(err, t('uiClinical.encounterReopenError'))),
  });
  const dismissCloseConflicts = () => {
    setCloseConflicts(null);
    setCloseOverrideReason('');
  };
  // A colleague's encounter (dentist row scope) is read-only here.
  const ownScope = useIsOwnEncounterScope(encounter);

  // When navigating from the dental chart panel to add a treatment, switch tabs and pass the tooth.
  useEffect(() => {
    if (initialTreatmentTooth === null) return;
    setActiveTab('treatments');
  }, [initialTreatmentTooth]);

  /** Show a tooth on the chart, with its history next to it. */
  const selectTooth = (tooth: number) => {
    setSelectedTooth(tooth);
    setActiveTab('treatments');
    requestAnimationFrame(() =>
      document.getElementById('encounter-panel-treatments')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-10">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  if (!encounter) {
    return (
      <div className="text-center py-10">
        <p className="text-gray-500 dark:text-surface-400">{t('uiClinical.encounterNotFound')}</p>
        <Button variant="outline" className="mt-3" onClick={() => navigate(-1)}>
          {t('common.back')}
        </Button>
      </div>
    );
  }

  // Chart edits and closing the visit are the treating dentist's steps.
  const isEditable = encounter.status === 'in_progress' && canCloseEncounter && ownScope;
  const elapsedMinutes = Math.floor(
    (Date.now() - new Date(encounter.startedAt).getTime()) / 60000,
  );

  // A treatment without a tooth (scaling, a check-up) comes back as '' — not tooth 0.
  const treatmentToothNumbers = [
    ...new Set(
      (encounter.treatments ?? [])
        .map((tr) => Number(tr.toothNumber))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="ghost" aria-label={t('uiClinical.backToPatients')} onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-[14rem] flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="break-words text-2xl font-semibold text-gray-900 dark:text-surface-100">
              {t('uiClinical.encounterRecord', { name: encounter.patientName })}
            </h1>
            <StatusBadge status={encounter.status} />
          </div>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-surface-400">
            {/^BS\.?\s/i.test(encounter.dentistName) ? '' : 'BS. '}
            {encounter.dentistName} •{' '}
            {format(new Date(encounter.startedAt), 'HH:mm, dd/MM/yyyy', { locale: vi })}
            {encounter.status === 'in_progress' && (
              <span className="ml-2 flex items-center gap-1 text-amber-600">
                <Clock className="h-4 w-4" />
                {t('uiClinical.encounterMinutes', { count: elapsedMinutes })}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {encounter.status === 'in_progress' && ownScope && canUseTemplate && <UseVisitTemplate encounterId={encounter.id} />}
          {canBook && (
            <Button variant="outline" onClick={() => setBooking(true)}>
              <CalendarPlus className="h-4 w-4" />
              {t('uiClinical.bookFollowUp')}
            </Button>
          )}
          {isEditable && activeTab !== 'summary' && (
            <Button variant="outline" onClick={() => setActiveTab('summary')}>
              <CheckCircle className="h-4 w-4" />
              {t('uiClinical.closeEncounter')}
            </Button>
          )}
          {showReopen && (
            <Button
              variant="outline"
              onClick={() => setReopenOpen(true)}
              disabled={reopenBlocked}
              title={reopenBlocked ? t('uiClinical.reopenEncounterBlocked') : undefined}
            >
              <RotateCcw className="h-4 w-4" />
              {t('uiClinical.reopenEncounter')}
            </Button>
          )}
          {encounter.status === 'in_progress' && canCancelEncounter && ownScope && (
            <Button variant="ghost" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" />
              {t('uiClinical.cancelEncounterWrong')}
            </Button>
          )}
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => !cancelMutation.isPending && setCancelOpen(false)}
        title={t('uiClinical.cancelWrongEncounterTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={cancelMutation.isPending}>
              {t('uiClinical.doNotCancel')}
            </Button>
            <Button
              variant="danger"
              isLoading={cancelMutation.isPending}
              disabled={cancelReason.trim().length < 10}
              onClick={() => cancelMutation.mutate(cancelReason.trim())}
            >
              {t('uiClinical.cancelEncounter')}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-600 dark:text-surface-300">
          <p>{t('uiClinical.cancelEncounterHelp')}</p>
          <Textarea
            label={t('uiClinical.encounterCancelReasonLabel')}
            rows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder={t('uiClinical.cancelEncounterExample')}
          />
        </div>
      </Modal>

      {showReopen && reopenBlocked && (
        <Alert type="info">{t('uiClinical.reopenEncounterBlocked')}</Alert>
      )}

      <Modal
        open={reopenOpen}
        onClose={() => !reopenMutation.isPending && setReopenOpen(false)}
        title={t('uiClinical.reopenEncounterTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setReopenOpen(false)} disabled={reopenMutation.isPending}>
              {t('uiClinical.cancel')}
            </Button>
            <Button
              isLoading={reopenMutation.isPending}
              disabled={reopenReason.trim().length < 10}
              onClick={() => reopenMutation.mutate(reopenReason.trim())}
            >
              {t('uiClinical.reopenEncounter')}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-600 dark:text-surface-300">
          <p>{t('uiClinical.reopenEncounterHelp')}</p>
          <Textarea
            label={t('uiClinical.reopenEncounterReasonLabel')}
            rows={2}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder={t('uiClinical.reopenEncounterExample')}
          />
        </div>
      </Modal>

      <Modal
        open={stockShortage !== null}
        onClose={() => setStockShortage(null)}
        title={t('uiClinical.insufficientStockTitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setStockShortage(null)}>
              {t('uiClinical.cancel')}
            </Button>
            <Button
              onClick={() => {
                setStockShortage(null);
                setActiveTab('treatments');
              }}
            >
              {t('uiClinical.goToTreatments')}
            </Button>
          </>
        }
      >
        {stockShortage && (
          <div className="space-y-3 text-sm">
            <Alert type="danger">
              {t('uiClinical.insufficientStockDetail', {
                item: stockShortage.itemName,
                required: stockShortage.required,
                available: stockShortage.available,
                unit: stockShortage.unit ?? '',
              })}
            </Alert>
            <p className="text-gray-600 dark:text-surface-300">{t('uiClinical.insufficientStockHelp')}</p>
          </div>
        )}
      </Modal>

      {encounter.status === 'in_progress' && encounter.reopenedFromCancel && (
        <Alert type="warning">{t('uiClinical.reopenedEncounterWarning')}</Alert>
      )}

      {/* Patient Info */}
      <Card noPadding className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <span className="text-lg font-semibold">
                {encounter.patientName.charAt(0).toUpperCase()}
              </span>
            </div>
            <div>
              <p className="font-medium text-gray-900 dark:text-surface-100">{encounter.patientName}</p>
              <p className="text-sm text-gray-500 dark:text-surface-400">{encounter.patientCode}</p>
            </div>
          </div>
          {encounter.chiefComplaint && (
            <div className="min-w-0 break-words text-sm text-gray-600 dark:text-surface-300">
              <span className="font-medium">{t('uiClinical.reasonForVisit')}:</span> {encounter.chiefComplaint}
            </div>
          )}
        </div>
      </Card>

      <PatientHistoryCard patientId={encounter.patientId} />

      {/* Tabs */}
      <Card noPadding>
        <div className="overflow-x-auto border-b border-gray-100">
          <div className="m-4 mb-0 inline-flex h-10 min-w-max items-center gap-1 rounded-lg bg-gray-100 dark:bg-surface-800 p-1" role="tablist" aria-label={t('uiClinical.encounterContent')}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
              const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
              if (current < 0) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
                : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
              tabs[next].focus();
              tabs[next].click();
            }}>
            {[
              { id: 'notes', label: t('uiClinical.clinicalNotes'), icon: FileText },
              { id: 'treatments', label: t('uiClinical.treatmentsAndChart'), icon: ListChecks },
              { id: 'prescriptions', label: t('uiClinical.prescriptions'), icon: Pill },
              ...(isEditable ? [{ id: 'summary', label: t('uiClinical.summary'), icon: ListChecks }] : []),
            ].map(({ id: tabId, label, icon: Icon }) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  id={`encounter-tab-${tabId}`}
                  aria-controls={`encounter-panel-${tabId}`}
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setActiveTab(tabId)}
                  className={cn(
                    'inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium transition-all',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
                    active ? 'bg-white dark:bg-surface-700 text-gray-900 dark:text-surface-100 shadow-sm' : 'text-gray-600 dark:text-surface-300 hover:bg-white/50 hover:text-gray-900 dark:hover:bg-surface-700 dark:hover:text-surface-100',
                  )}
                >
                  <Icon className="mr-2 h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4">
          <div role="tabpanel" id="encounter-panel-notes" aria-labelledby="encounter-tab-notes" tabIndex={0} hidden={activeTab !== 'notes'}>
            <Suspense fallback={TabFallback}>
              <ClinicalNotesTab encounter={encounter} />
            </Suspense>
          </div>

          <div role="tabpanel" id="encounter-panel-treatments" aria-labelledby="encounter-tab-treatments" tabIndex={0} hidden={activeTab !== 'treatments'}>
            <Suspense fallback={TabFallback}>
              <DentalChartPanel
                encounter={encounter}
                isLocked={encounter.status !== 'in_progress' || !canEditChart || !ownScope}
                selectedTooth={selectedTooth}
                onSelectTooth={setSelectedTooth}
                onAddTreatment={
                  encounter.status === 'in_progress' && canWriteTreatment && ownScope
                    ? (tooth) => setInitialTreatmentTooth(tooth)
                    : undefined
                }
                onViewToothDetail={(fdi) => setDetailToothFdi(fdi)}
              />
              <div className="mt-6 border-t border-gray-100 pt-5 dark:border-surface-700">
                <h3 className="mb-3 text-base font-semibold text-gray-900 dark:text-surface-100">
                  {t('uiClinical.treatmentsThisVisit')}
                </h3>
                <TreatmentsTab
                  encounter={encounter}
                  initialToothNumber={initialTreatmentTooth}
                  onClearInitialTooth={() => setInitialTreatmentTooth(null)}
                  onViewToothDetail={selectTooth}
                />
              </div>
            </Suspense>
          </div>

          <div role="tabpanel" id="encounter-panel-prescriptions" aria-labelledby="encounter-tab-prescriptions" tabIndex={0} hidden={activeTab !== 'prescriptions'}>
            <Suspense fallback={TabFallback}>
              <PrescriptionsTab encounter={encounter} />
            </Suspense>
          </div>

          {isEditable && (
            <div role="tabpanel" id="encounter-panel-summary" aria-labelledby="encounter-tab-summary" tabIndex={0} hidden={activeTab !== 'summary'}>
              <Suspense fallback={TabFallback}>
                <SummaryTab
                  encounter={encounter}
                  onClose={(summary) => closeMutation.mutate({ summary })}
                  isClosing={closeMutation.isPending}
                />
              </Suspense>
            </div>
          )}
        </div>
      </Card>

      {/* Quick-jump from treatments list back to chart */}
      {treatmentToothNumbers.length > 0 && activeTab !== 'treatments' && (
        <Card noPadding className="p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-gray-700 dark:text-surface-200">{t('uiClinical.treatedTeeth')}</span>
            {treatmentToothNumbers.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => selectTooth(n)}
                className="rounded-full border border-brand-200 bg-brand-50 px-3 py-0.5 text-xs font-mono text-brand-700 hover:bg-brand-100"
              >
                {n}
              </button>
            ))}
            <span className="text-xs text-gray-400">{t('uiClinical.encounterJumpHint')}</span>
          </div>
        </Card>
      )}

      {booking && (
        <Suspense fallback={null}>
          <AppointmentFormModal
            open={booking}
            onClose={() => setBooking(false)}
            defaultPatientId={encounter.patientId}
            defaultDentistId={encounter.dentistId}
            defaultType="follow_up"
            followUpEncounterId={encounter.status === 'completed' ? encounter.id : undefined}
          />
        </Suspense>
      )}

      {/* Allergy conflict found at close (409 PRESCRIPTION_ALLERGY_CONFLICT) */}
      <Modal
        isOpen={closeConflicts !== null}
        onClose={dismissCloseConflicts}
        title={
          <span className="flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            {t('uiClinical.allergyAlertTitle')}
          </span>
        }
        size="md"
      >
        <div className="space-y-4">
          <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            <p className="font-medium">
              {t('uiClinical.allergyPrescriptionWarning')}
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {(closeConflicts ?? []).map((c, i) => (
                <li key={`${c.lineIndex}-${c.allergy}-${i}`}>
                  <strong>{c.drugName}</strong> — {t('uiClinical.allergyLabel')} <strong>{c.allergy}</strong>
                  {c.drugClass ? ` (${c.drugClass})` : ''}
                </li>
              ))}
            </ul>
          </div>
          <Textarea
            label={t('uiClinical.keepPrescriptionReason')}
            value={closeOverrideReason}
            onChange={(e) => setCloseOverrideReason(e.target.value)}
            placeholder={t('uiClinical.keepPrescriptionExample')}
            rows={3}
            hint={t('uiClinical.minAuditReason', { count: MIN_OVERRIDE_REASON })}
          />
          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                dismissCloseConflicts();
                setActiveTab('prescriptions');
              }}
            >
              {t('uiClinical.editPrescription')}
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                closeMutation.mutate({
                  summary: closeSummary,
                  allergyOverrideReason: closeOverrideReason.trim(),
                })
              }
              isLoading={closeMutation.isPending}
              disabled={closeOverrideReason.trim().length < MIN_OVERRIDE_REASON}
            >
              {t('uiClinical.closeAnyway')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Tooth Detail Drawer (page-level so it survives tab switches) */}
      <Suspense fallback={null}>
        <ToothDetailDrawer
          open={detailToothFdi !== null}
          onClose={() => setDetailToothFdi(null)}
          patientId={encounter.patientId}
          fdi={detailToothFdi}
          currentEncounterId={encounter.id}
          onAddTreatment={(fdi) => {
            setInitialTreatmentTooth(fdi);
            setActiveTab('treatments');
          }}
        />
      </Suspense>
    </div>
  );
}
