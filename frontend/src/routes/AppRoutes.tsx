import { lazy, Suspense, useEffect, useRef } from 'react';
import { isAdminHost } from '@/config/sites';
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Outlet, Route, Navigate, useLocation } from 'react-router-dom';
import { RouteError } from '@/components/RouteError';
import { preloadPages } from '@/lib/staleChunk';
import { useAuthStore } from '@/stores/authStore';
import { AppShell } from '@/layouts/AppShell';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { SessionBoot } from '@/features/auth/SessionBoot';
import { PageLoader } from '@/components/ui/Loading';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ForbiddenPage, NotFoundPage } from '@/features/auth/ErrorPages';

const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage'));
const PublicBookingPage = lazy(() => import('@/features/booking/PublicBookingPage'));
const PublicBookingStatusPage = lazy(() => import('@/features/booking/PublicBookingStatusPage'));
const PublicAppointmentLinkPage = lazy(() => import('@/features/appointments/PublicAppointmentLinkPage'));
const RescheduleRequestsPage = lazy(() => import('@/features/appointments/RescheduleRequestsPage'));
const PublicHistoryRequestPage = lazy(() => import('@/features/patient-history/PublicHistoryRequestPage'));
const PublicHistoryPage = lazy(() => import('@/features/patient-history/PublicHistoryPage'));
const LandingPage = lazy(() => import('@/features/landing/LandingPage'));
const BookingRequestsPage = lazy(() => import('@/features/booking/BookingRequestsPage'));
const DashboardPage = lazy(() => import('@/features/DashboardPage'));

const PatientListPage = lazy(() => import('@/features/patients/PatientListPage'));
const PatientDetailPage = lazy(() => import('@/features/patients/PatientDetailPage'));
const TreatmentPlanPage = lazy(() => import('@/features/treatment-plans/TreatmentPlanPage'));
const RecallsPage = lazy(() => import('@/features/recalls/RecallsPage'));
const BankTransactionsPage = lazy(() => import('@/features/billing/BankTransactionsPage'));
const PendingTreatmentsPage = lazy(() => import('@/features/treatment-plans/PendingTreatmentsPage'));
const RecallUnsubscribePage = lazy(() => import('@/features/recalls/RecallUnsubscribePage'));
const PatientForm = lazy(() =>
  import('@/features/patients/PatientForm').then((m) => ({ default: m.PatientForm })),
);

const AppointmentCalendarPage = lazy(
  () => import('@/features/appointments/AppointmentCalendarPage'),
);
const AppointmentsListPage = lazy(() => import('@/features/appointments/AppointmentsListPage'));

const TodayPage = lazy(() => import('@/features/medical-records/TodayPage'));
const MyQueuePage = lazy(() => import('@/features/medical-records/MyQueuePage'));
const DispatchPage = lazy(() => import('@/features/dispatch/DispatchPage'));
const WaitlistPage = lazy(() => import('@/features/appointments/WaitlistPage'));
const MyPatientsPage = lazy(() => import('@/features/medical-records/MyPatientsPage'));
const PatientEncountersPage = lazy(
  () => import('@/features/medical-records/PatientEncountersPage'),
);
const EncounterDetailPage = lazy(
  () => import('@/features/medical-records/EncounterDetailPage'),
);

const InvoiceDetailPage = lazy(() => import('@/features/billing/InvoiceDetailPage'));
const InvoiceListPage = lazy(() => import('@/features/billing/InvoiceListPage'));

const InventoryListPage = lazy(() => import('@/features/inventory/InventoryListPage'));
const InventoryItemDetailPage = lazy(
  () => import('@/features/inventory/InventoryItemDetailPage'),
);
const StockMovementsPage = lazy(() => import('@/features/inventory/StockMovementsPage'));

const ExpenseListPage = lazy(() => import('@/features/expense/ExpenseListPage'));

const PayrollDashboardPage = lazy(() => import('@/features/payroll/PayrollDashboardPage'));
const PeriodDetailPage = lazy(() => import('@/features/payroll/PeriodDetailPage'));
const PayrollConfigPage = lazy(() => import('@/features/payroll/PayrollConfigPage'));
const CompensationListPage = lazy(() =>
  import('@/features/payroll/CompensationListPage').then((m) => ({ default: m.CompensationListPage })),
);
const MyCompensationPage = lazy(() => import('@/features/payroll/MyCompensationPage'));
const MyPayslipPage = lazy(() => import('@/features/payroll/MyPayslipPage'));
const MyPayrollHistoryPage = lazy(
  () => import('@/features/payroll/MyPayrollHistoryPage'),
);

const ShiftApprovalInbox = lazy(() => import('@/features/shift/ShiftApprovalInbox'));
const MyShiftsSelfPage = lazy(() => import('@/features/shift/MyShiftsPage'));
const SchedulePage = lazy(() => import('@/features/schedule/SchedulePage'));

const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'));
const UsersPage = lazy(() => import('@/features/admin/UsersPage'));
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage'));
const EmployeesPage = lazy(() => import('@/features/staff/EmployeesPage'));
const DentistsPage = lazy(() => import('@/features/staff/DentistsPage'));
const DentistDetailPage = lazy(() => import('@/features/staff/DentistDetailPage'));
const ServicesPage = lazy(() => import('@/features/catalog/ServicesPage'));
const RolesPage = lazy(() => import('@/features/admin/RolesPage'));
const AuditLogsPage = lazy(() => import('@/features/admin/AuditLogsPage'));
const ConsentLedgerPage = lazy(() => import('@/features/admin/ConsentLedgerPage'));
const MessagesPage = lazy(() => import('@/features/messaging/MessagesPage'));
const SettingsPage = lazy(() => import('@/features/admin/SettingsPage'));
const SiteMediaPage = lazy(() => import('@/features/media/SiteMediaPage'));
const MyAccountPage = lazy(() => import('@/features/auth/MyAccountPage'));

const BrandPreviewPage = lazy(() => import('@/features/brand/BrandPreviewPage'));

/**
 * The pages of a normal visit, fetched right after sign-in: opening one is then
 * instant and does not depend on the network at that moment.
 */
const DAILY_PAGES = [
  () => import('@/features/medical-records/MyQueuePage'),
  () => import('@/features/medical-records/EncounterDetailPage'),
  () => import('@/features/appointments/AppointmentsListPage'),
  () => import('@/features/billing/InvoiceListPage'),
  () => import('@/features/billing/InvoiceDetailPage'),
  () => import('@/features/appointments/AppointmentCalendarPage'),
  () => import('@/features/patients/PatientListPage'),
  () => import('@/features/patients/PatientDetailPage'),
  () => import('@/features/medical-records/TodayPage'),
  () => import('@/features/DashboardPage'),
];

/**
 * Parent paths with no page of their own (the breadcrumb links to every
 * parent, e.g. "Hóa đơn" on /billing/invoices/:id): open the first listed
 * page the user may see. An entry without a permission always matches.
 */
const ADMIN_PAGES: Array<[string, string?]> = [
  ['/admin/users', 'user.read'],
  ['/admin/roles', 'role.upsert'],
  ['/admin/settings', 'settings.read'],
  ['/admin/audit', 'system.audit.read'],
  ['/admin/messages', 'message_log.read'],
  ['/admin/site-media', 'site_media.manage'],
  ['/admin/shifts/pending', 'shift.approve'],
  ['/'],
];

const PARENT_REDIRECTS: Array<[string, Array<[string, string?]>]> = [
  ['admin', ADMIN_PAGES],
  ['admin/shifts', [['/admin/shifts/pending']]],
  ['billing/invoices', [['/billing/list']]],
  ['encounters', [['/today']]],
  ['inventory/items', [['/inventory']]],
  ['my-payroll/payslip', [['/my-payroll']]],
  ['payroll/shifts', [['/payroll/shifts/approval']]],
  ['shifts', [['/shifts/pending', 'shift.approve'], ['/my-shifts']]],
  ['treatment-plans', [['/patients']]],
];

function FirstAllowedRedirect({ to }: { to: Array<[string, string?]> }) {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const target = to.find(([, perm]) => !perm || hasPermission(perm))?.[0] ?? '/';
  return <Navigate to={target} replace />;
}

/**
 * The staff app lives at "/", which is also the address patients type in.
 * A visitor without a session gets the public landing page there instead of
 * being bounced to /login; every other staff route still requires a login.
 * A session that ends while the app is open (expiry, sign-out elsewhere)
 * still goes to /login, so staff are not dropped onto the marketing page.
 */
function StaffLayout() {
  const signedIn = useAuthStore((s) => s.isAuthenticated && !!s.user);
  const { pathname } = useLocation();
  const hadSession = useRef(signedIn);
  if (signedIn) hadSession.current = true;
  useEffect(() => {
    // Built app only: the dev server would compile every page on each load.
    if (!signedIn || !import.meta.env.PROD) return undefined;
    const timer = window.setTimeout(() => void preloadPages(DAILY_PAGES), 1500);
    return () => window.clearTimeout(timer);
  }, [signedIn]);
  // The management host has no landing page: its root is the sign-in screen.
  if (!signedIn && !hadSession.current && pathname === '/' && !isAdminHost()) return <LandingPage />;
  return (
    <ProtectedRoute>
      <AppShell />
    </ProtectedRoute>
  );
}

function SuspenseBoundary({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

const router = createBrowserRouter(createRoutesFromElements(
  <Route errorElement={<RouteError />} element={<SessionBoot><Suspense fallback={<PageLoader />}><Outlet /></Suspense></SessionBoot>}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
            <Route path="/booking" element={<PublicBookingPage />} />
            <Route path="/booking/status" element={<PublicBookingStatusPage />} />
            <Route path="/lich-hen/:ma" element={<PublicAppointmentLinkPage />} />
            <Route path="/tra-cuu-lich-su" element={<PublicHistoryRequestPage />} />
            <Route path="/lich-su/:ma" element={<PublicHistoryPage />} />
            <Route path="/recall/unsubscribe" element={<RecallUnsubscribePage />} />

            <Route element={<StaffLayout />}>
              <Route
                index
                element={
                  <ProtectedRoute anyPermission={['appointment.read', 'encounter.read', 'invoice.read', 'report.read']}>
                    <ErrorBoundary componentName="Dashboard">
                      <DashboardPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />

              <Route
                path="patients"
                element={
                  <ProtectedRoute permission="patient.read">
                    <ErrorBoundary componentName="PatientListPage">
                      <PatientListPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="patients/new"
                element={
                  <ProtectedRoute permission="patient.create">
                    <SuspenseBoundary>
                      <ErrorBoundary componentName="PatientForm">
                        <PatientForm />
                      </ErrorBoundary>
                    </SuspenseBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="patients/:id"
                element={
                  <ProtectedRoute permission="patient.read">
                    <ErrorBoundary componentName="PatientDetailPage">
                      <PatientDetailPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="treatment-plans/new"
                element={
                  // Own key: after saving, /:id must mount a fresh page, not keep the editor state.
                  <ProtectedRoute key="plan-new" permission="treatment_plan.write">
                    <ErrorBoundary componentName="TreatmentPlanPage (new)">
                      <TreatmentPlanPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="treatment-plans/:id"
                element={
                  <ProtectedRoute key="plan-view" permission="treatment_plan.read">
                    <ErrorBoundary componentName="TreatmentPlanPage">
                      <TreatmentPlanPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="patients/:id/edit"
                element={
                  <ProtectedRoute permission="patient.update">
                    <SuspenseBoundary>
                      <ErrorBoundary componentName="PatientForm (edit)">
                        <PatientForm />
                      </ErrorBoundary>
                    </SuspenseBoundary>
                  </ProtectedRoute>
                }
              />

              <Route
                path="appointments"
                element={
                  <ProtectedRoute permission="appointment.read">
                    <ErrorBoundary componentName="AppointmentCalendarPage">
                      <AppointmentCalendarPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-appointments"
                element={
                  <ProtectedRoute permission="appointment.read">
                    <ErrorBoundary componentName="AppointmentCalendarPage">
                      {/* key: a separate page state from /appointments */}
                      <AppointmentCalendarPage key="mine" mine />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="recalls"
                element={
                  <ProtectedRoute permission="recall.read">
                    <ErrorBoundary componentName="RecallsPage">
                      <RecallsPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="pending-treatments"
                element={
                  <ProtectedRoute permission="treatment_plan.read">
                    <ErrorBoundary componentName="PendingTreatmentsPage">
                      <PendingTreatmentsPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="booking-requests"
                element={
                  <ProtectedRoute permission="booking_request.read">
                    <ErrorBoundary componentName="BookingRequestsPage">
                      <BookingRequestsPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="appointments/list"
                element={
                  <ProtectedRoute permission="appointment.read">
                    <ErrorBoundary componentName="AppointmentsListPage">
                      <AppointmentsListPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="appointment-links/reschedule-requests"
                element={
                  <ProtectedRoute permission="appointment.read.any">
                    <ErrorBoundary componentName="RescheduleRequestsPage">
                      <RescheduleRequestsPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />

              <Route
                path="today"
                element={
                  // Page derives its list from GET /appointments (see
                  // TodayPage.tsx), which the API gates on
                  // appointment.read.any/.own — not encounter.read. The old
                  // guard used encounter.read, a permission receptionist
                  // doesn't hold, blocking a role that otherwise has full
                  // access to the underlying data.
                  <ProtectedRoute permission="appointment.read">
                    <TodayPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="waitlist"
                element={<ProtectedRoute permission="appointment.read.any"><WaitlistPage /></ProtectedRoute>}
              />
              <Route
                path="dispatch"
                element={
                  <ProtectedRoute permission="queue.manage">
                    <DispatchPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-queue"
                element={
                  // Same mismatch as /today above — data comes from
                  // GET /appointments?status=checked_in, gated on
                  // appointment.read.any/.own, not encounter.read.
                  <ProtectedRoute permission="appointment.read">
                    <MyQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="medical-records"
                element={
                  // PatientEncountersPage always renders around a
                  // :patientId param (usePatientEncounters(patientId),
                  // the "Mã BN: {patientId}" header) - it has no
                  // "no patient selected" state of its own. The sidebar's
                  // "Bệnh án" nav item linked straight to this bare path
                  // (nav.ts), so every dentist/admin who clicked it landed
                  // on a confusing empty page reading "Mã BN: " with
                  // nothing after the colon. Same redirect pattern as
                  // /billing -> /billing/list below: send them to the
                  // patient list, where the real entry points into medical
                  // records (a patient's own "Lịch sử khám" tab, or
                  // /my-patients for a dentist) already work correctly.
                  <ProtectedRoute permission="medical_record.read">
                    <Navigate to="/patients" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="medical-records/:patientId"
                element={
                  <ProtectedRoute permission="medical_record.read">
                    <PatientEncountersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-patients"
                element={
                  // Page derives its list from `encounter.read.own` (own
                  // encounters' distinct patients) — patient.read let every
                  // role (incl. receptionist, who has no encounters at all)
                  // reach a page that only makes sense for a dentist/admin.
                  <ProtectedRoute permission="encounter.read.own">
                    <MyPatientsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="encounters/:id"
                element={
                  <ProtectedRoute permission="encounter.read">
                    <EncounterDetailPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="billing"
                element={
                  <ProtectedRoute permission="invoice.read">
                    <Navigate to="/billing/list" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="billing/bank-transactions"
                element={
                  <ProtectedRoute permission="invoice.payment.create">
                    <ErrorBoundary componentName="BankTransactionsPage">
                      <BankTransactionsPage />
                    </ErrorBoundary>
                  </ProtectedRoute>
                }
              />
              <Route
                path="billing/list"
                element={
                  <ProtectedRoute permission="invoice.read">
                    <InvoiceListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="billing/invoices/:id"
                element={
                  <ProtectedRoute permission="invoice.read">
                    <InvoiceDetailPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="inventory"
                element={
                  <ProtectedRoute permission="inventory.read">
                    <InventoryListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="inventory/items/:id"
                element={
                  <ProtectedRoute permission="inventory.read">
                    <InventoryItemDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="inventory/movements"
                element={
                  <ProtectedRoute permission="inventory.read">
                    <StockMovementsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="expenses"
                element={
                  <ProtectedRoute permission="expense.read">
                    <ExpenseListPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="payroll"
                element={
                  <ProtectedRoute permission="payroll.read.any">
                    <PayrollDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="payroll/periods" element={<Navigate to="/payroll" replace />} />
              <Route
                path="payroll/periods/:id"
                element={
                  <ProtectedRoute permission="payroll.read.any">
                    <PeriodDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="payroll/config"
                element={
                  <ProtectedRoute permission="payroll.config.read">
                    <PayrollConfigPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="payroll/compensations"
                element={
                  <ProtectedRoute permission="payroll.compensation.read">
                    <CompensationListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="payroll/shifts/approval"
                element={
                  <ProtectedRoute permission="shift.approve">
                    <ShiftApprovalInbox />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-payroll"
                element={
                  <ProtectedRoute permission="payroll.read_self">
                    <MyPayrollHistoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-payroll/history"
                element={
                  <ProtectedRoute permission="payroll.read_self">
                    <MyPayrollHistoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-payroll/payslip/:periodId"
                element={
                  <ProtectedRoute permission="payroll.read_self">
                    <MyPayslipPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="my-payroll/compensation"
                element={
                  <ProtectedRoute permission="payroll.read_self">
                    <MyCompensationPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="my-shifts"
                element={
                  <ProtectedRoute permission="shift.read_self">
                    <MyShiftsSelfPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="schedule"
                element={
                  <ProtectedRoute permission="schedule.read">
                    <SchedulePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="staff"
                element={
                  <ProtectedRoute permission="employee.read">
                    <EmployeesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="dentists"
                element={
                  <ProtectedRoute permission="dentist.read">
                    <DentistsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="services"
                element={
                  <ProtectedRoute permission="service.read">
                    <ServicesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="dentists/:userId"
                element={
                  <ProtectedRoute permission="dentist.read">
                    <DentistDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="shifts/pending"
                element={
                  <ProtectedRoute permission="shift.approve">
                    <ShiftApprovalInbox />
                  </ProtectedRoute>
                }
              />

              <Route
                path="reports"
                element={
                  <ProtectedRoute anyPermission={['report.revenue.read', 'report.outstanding.read', 'report.read']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />

              {PARENT_REDIRECTS.map(([path, to]) => (
                <Route key={path} path={path} element={<FirstAllowedRedirect to={to} />} />
              ))}
              <Route
                path="admin/users"
                element={
                  <ProtectedRoute permission="user.read">
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/roles"
                element={
                  <ProtectedRoute permission="role.upsert">
                    <RolesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/audit"
                element={
                  <ProtectedRoute permission="system.audit.read">
                    <AuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="admin/consents" element={<ProtectedRoute permission="consent.export"><ConsentLedgerPage /></ProtectedRoute>} />
              <Route
                path="admin/messages"
                element={
                  <ProtectedRoute permission="message_log.read">
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/site-media"
                element={
                  <ProtectedRoute permission="site_media.manage">
                    <SiteMediaPage />
                  </ProtectedRoute>
                }
              />
              <Route path="me" element={<MyAccountPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route
                path="admin/settings"
                element={
                  <ProtectedRoute permission="settings.read">
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="admin/shifts/pending"
                element={
                  <ProtectedRoute permission="shift.approve">
                    <ShiftApprovalInbox />
                  </ProtectedRoute>
                }
              />

              <Route path="/__brand-preview" element={<BrandPreviewPage />} />

              <Route path="403" element={<ForbiddenPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
  </Route>,
));



export function AppRoutes() {
  return <RouterProvider router={router} />;
}
