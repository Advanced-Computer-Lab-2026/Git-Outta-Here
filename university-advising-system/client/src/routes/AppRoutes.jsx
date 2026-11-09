import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from '../components/common/Navbar/Navbar';
import Sidebar from '../components/common/Sidebar/Sidebar';
import ProtectedRoute from './ProtectedRoute';
import RoleRoute from './RoleRoute';
import NotificationsView from '../components/common/NotificationsView/NotificationsView';
import ScheduleTemplate from '../components/schedule/ScheduleTemplate'; //natalie
import ScheduleGroup from '../components/schedule/ScheduleGroup'; //natalie
import WeeklySchedule from '../components/schedule/WeeklySchedule'; //natalie
// Auth Pages
import LoginPage from '../pages/auth/LoginPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import SetupPasswordPage from '../pages/auth/SetupPasswordPage';

// Student Pages
import StudentDashboard from '../pages/student/StudentDashboard';
import ProfilePage from '../pages/student/ProfilePage';
import CoursesPage from '../pages/student/CoursesPage';
//import SchedulePage from '../pages/student/SchedulePage';
import TranscriptPage from '../pages/student/TranscriptPage';
import GraduationPage from '../pages/student/GraduationPage';
import StudentRequestsPage from '../pages/student/RequestsPage';
import PreferencesPage from '../pages/student/PreferencesPage';
import CalendarSyncPage from '../pages/student/CalendarSyncPage';
import WalletPage from '../pages/student/WalletPage';
import StudentFinancialHub from '../pages/student/StudentFinancialHub';
import NotificationsPage from '../pages/student/NotificationsPage';
import StudentLayout from '../components/student/StudentLayout';
import StudentExtraHoursRequestsPage from '../pages/student/StudentExtraHoursPage';

// Advisor Pages
import AdvisorDashboard from '../pages/advisor/AdvisorDashboard';
import AdvisorLayout from '../components/advisor/AdvisorLayout';
import AdvisorStudentsPage from '../pages/advisor/StudentsPage';
import AdvisorStudentDetailsPage from '../pages/advisor/StudentDetailsPage';
import ScheduleBuilderPage from '../pages/advisor/ScheduleBuilderPage';
import AdvisorRequestsPage from '../pages/advisor/RequestsPage';
import AdvisorSlotChangeRequestsPage from '../pages/advisor/SlotChangeRequestsPage';
import AdvisorSlotChangeRequestDetailsPage from '../pages/advisor/SlotChangeRequestDetailsPage';
import AdvisorGraduationPlansPage from '../pages/advisor/GraduationPlansPage';
import AdvisorProfilePage from '../pages/advisor/ProfilePage';
import AdvisorExitExamRequestsPage from '../pages/advisor/ExitExamRequestsPage';
import AdvisorExtraHoursRequestsPage from '../pages/advisor/ExtraHoursRequestsPage';

// Coordinator Pages
import CoordinatorDashboard from '../pages/coordinator/CoordinatorDashboard';
import CoordinatorLayout from '../components/coordinator/CoordinatorLayout';
import CoordinatorStudentsPage from '../pages/coordinator/StudentsPage';
import CoordinatorAdvisorsPage from '../pages/coordinator/AdvisorsPage';
import CoordinatorRequestsPage from '../pages/coordinator/RequestsPage';
import MandatoryRemovalRequestsPage from '../pages/coordinator/MandatoryRemovalRequestsPage';
import CoordinatorSlotChangeRequestsPage from '../pages/coordinator/SlotChangeRequestsPage';
import CoordinatorSlotChangeRequestDetailsPage from '../pages/coordinator/SlotChangeRequestDetailsPage';
import CoordinatorGraduationPlansPage from '../pages/coordinator/GraduationPlansPage';
import FinancialRecordsPage from '../pages/coordinator/FinancialRecordsPage';
import ActivityHistoryPage from '../pages/coordinator/ActivityHistoryPage';
import CoordinatorProfilePage from '../pages/coordinator/ProfilePage';
import CoordinatorScheduleBuilderPage from '../pages/coordinator/SchedulerBuilder';
import CoordinatorPendingWorkDashboard from '../pages/coordinator/PendingWorkDashboard';  
import CoordinatorExtraHoursFinancial from '../pages/coordinator/ExtraHoursFinancialsPage';
import CoordinatorExitExamRequestsPage from '../pages/coordinator/ExitExamRequestsPage';

import CoordinatorExtraHoursPage from '../pages/coordinator/CoordinatorExtraHoursPage';

// Administrator Pages
import AdminDashboard from '../pages/administrator/AdminDashboard';
import AdminStudentsPage from '../pages/administrator/StudentsPage';
import AdminStudentDetailsPage from '../pages/administrator/StudentDetailsPage';
import CoordinatorStudentDetailsPage from '../pages/coordinator/StudentDetailsPage';
import UsersPage from '../pages/administrator/UsersPage';
import TermsPage from '../pages/administrator/TermsPage';
import AdminCoursesPage from '../pages/administrator/CoursesPage';
import OfferingDetailsPage from '../pages/administrator/OfferingDetailsPage';
import OfferingsPage from '../pages/administrator/OfferingsPage';
import ImportCoursesPage from '../pages/administrator/ImportCoursesPage';
import AdminProfilePage from '../pages/administrator/ProfilePage';
import AdminLayout from '../components/administrator/AdminLayout';
import ActivityLog from '../pages/administrator/activityLog';
import AdminExtraHoursFinancial from '../pages/administrator/ExtraHoursFinancialsPage';

const pageBackground = {
  background: `
    radial-gradient(ellipse at 10% 100%, rgba(244, 231, 161, 0.34), transparent 42%),
    #f7f7f4
  `,
  fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  color: '#171717',
};

function DashboardLayout({ children }) {
  return (
    <div style={{ ...pageBackground, minHeight: '100vh', padding: 24, display: 'flex', gap: 24, alignItems: 'flex-start' }}>
      <Sidebar />
      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {children}
      </main>
    </div>
  );
}

/**
 * The coordinator dashboard ships its own sidebar and page background to match
 * the Figma spec, so it opts out of the shared Navbar + Sidebar chrome.
 */
function FullBleedLayout({ children }) {
  return <main>{children}</main>;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/setup-password" element={<SetupPasswordPage />} />

      {/* Protected routes */}
      <Route element={<ProtectedRoute />}>
        {/* Student Routes */}
        <Route element={<RoleRoute allowedRoles={['student']} />}>
          <Route path="/student/dashboard" element={<DashboardLayout><StudentDashboard /></DashboardLayout>} />
          <Route path="/student/profile" element={<DashboardLayout><ProfilePage /></DashboardLayout>} />
          <Route path="/student/courses" element={<DashboardLayout><CoursesPage /></DashboardLayout>} />
        { /* <Route path="/student/schedule" element={<DashboardLayout><SchedulePage /></DashboardLayout>} />*/}
        <Route path="/student/schedule" element={<DashboardLayout><WeeklySchedule /></DashboardLayout>} />
          <Route path="/student/transcript" element={<DashboardLayout><TranscriptPage /></DashboardLayout>} />
          <Route path="/student/graduation" element={<DashboardLayout><GraduationPage /></DashboardLayout>} />
          <Route path="/student/requests" element={<DashboardLayout><StudentRequestsPage /></DashboardLayout>} />
          <Route path="/student/preferences" element={<DashboardLayout><PreferencesPage /></DashboardLayout>} />
          <Route path="/student/calendar" element={<DashboardLayout><CalendarSyncPage /></DashboardLayout>} />
          {/* Req. 116 - Google redirects here with ?code= & ?state= */}
          <Route path="/student/calendar/callback" element={<StudentLayout><CalendarSyncPage /></StudentLayout>} />
          <Route path="/student/notifications" element={<StudentLayout><NotificationsView /></StudentLayout>} />
          <Route path="/student/wallet" element={<StudentLayout><WalletPage /></StudentLayout>} />
          <Route path="/student/extra-hours" element={<StudentLayout><StudentExtraHoursRequestsPage /></StudentLayout>} />
        </Route>

        {/* Advisor Routes */}
        <Route element={<RoleRoute allowedRoles={['advisor']} />}>
          <Route path="/advisor/dashboard" element={<AdvisorLayout><AdvisorDashboard /></AdvisorLayout>} />
          <Route path="/advisor/students" element={<AdvisorLayout><AdvisorStudentsPage /></AdvisorLayout>} />
          <Route path="/advisor/students/:id" element={<AdvisorLayout><AdvisorStudentDetailsPage /></AdvisorLayout>} />
          {/* <Route path="/advisor/students/:id/academic-view" element={<AdvisorLayout><StudentAcademicViewPage /></AdvisorLayout>} /> */}
{/* <Route path="/advisor/students/:id/preferences" element={<AdvisorLayout><StudentAdvisingActionsPage /></AdvisorLayout>} /> */}
{/* <Route path="/advisor/students/:id/mandatory-candidates" element={<AdvisorLayout><StudentAdvisingActionsPage /></AdvisorLayout>} /> */}
          <Route path="/advisor/schedule-builder" element={<AdvisorLayout><ScheduleBuilderPage /></AdvisorLayout>} />
          <Route path="/advisor/schedule/:studentId" element={<AdvisorLayout><WeeklySchedule /></AdvisorLayout>} />
          <Route path="/advisor/requests" element={<AdvisorLayout><AdvisorRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/slot-changes" element={<AdvisorLayout><AdvisorSlotChangeRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/slot-changes/:requestId" element={<AdvisorLayout><AdvisorSlotChangeRequestDetailsPage /></AdvisorLayout>} />
          {/* <Route path="/advisor/graduation-plans" element={<AdvisorLayout><AdvisorGraduationPlansPage /></AdvisorLayout>} /> */}
          <Route path="/advisor/graduation-plans" element={<AdvisorLayout><AdvisorGraduationPlansPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams" element={<AdvisorLayout><AdvisorExitExamRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/extra-hours" element={<AdvisorLayout><AdvisorExtraHoursRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/profile" element={<AdvisorLayout><AdvisorProfilePage /></AdvisorLayout>} />
          <Route path="/advisor/notifications" element={<AdvisorLayout><NotificationsView /></AdvisorLayout>} />
        </Route>

        {/* Coordinator Routes */}
        <Route element={<RoleRoute allowedRoles={['coordinator']} />}>
          <Route path="/coordinator/dashboard" element={<CoordinatorDashboard />} />
          <Route path="/coordinator/students" element={<CoordinatorLayout><CoordinatorStudentsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/students/:id" element={<CoordinatorLayout><CoordinatorStudentDetailsPage /></CoordinatorLayout>} />

          <Route path="/coordinator/advisors" element={<CoordinatorAdvisorsPage />} />
          <Route path="/coordinator/requests" element={<CoordinatorLayout><CoordinatorRequestsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/requests/mandatory-removal" element={<CoordinatorLayout><MandatoryRemovalRequestsPage /></CoordinatorLayout>}/>
          <Route path="/coordinator/requests/slot-changes" element={<CoordinatorSlotChangeRequestsPage />} />
          <Route path="/coordinator/requests/slot-changes/:requestId" element={<CoordinatorSlotChangeRequestDetailsPage />} />
          <Route path="/coordinator/graduation-plans" element={<CoordinatorLayout><CoordinatorGraduationPlansPage /></CoordinatorLayout>} />
          <Route path="/coordinator/financials" element={<CoordinatorLayout><FinancialRecordsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/activity" element={<CoordinatorLayout><ActivityHistoryPage /></CoordinatorLayout>} />
          <Route path="/coordinator/profile" element={<CoordinatorLayout><CoordinatorProfilePage /></CoordinatorLayout>} />
          <Route path="/coordinator/notifications" element={<CoordinatorLayout><NotificationsView /></CoordinatorLayout>} />
          <Route path="/coordinator/schedule-templates" element={<CoordinatorLayout><ScheduleTemplate /></CoordinatorLayout>} /> 
          <Route path="/coordinator/schedule/:studentId" element={<CoordinatorLayout><WeeklySchedule /></CoordinatorLayout>} />
          <Route path="/coordinator/assign-groups" element={<CoordinatorLayout><ScheduleGroup /></CoordinatorLayout>} />
          <Route path="/coordinator/schedule-builder" element={<CoordinatorLayout><CoordinatorScheduleBuilderPage /></CoordinatorLayout>} />
<Route path="/coordinator/pending-work" element={<CoordinatorLayout><CoordinatorPendingWorkDashboard /></CoordinatorLayout>} />          <Route path="/coordinator/extra-hours-financials" element={<CoordinatorLayout><CoordinatorExtraHoursFinancial /></CoordinatorLayout>} />
          <Route path="/coordinator/requests/extra-hours" element={<CoordinatorExtraHoursPage />} />
          <Route path="/coordinator/requests/exit-exams" element={<CoordinatorLayout><CoordinatorExitExamRequestsPage /></CoordinatorLayout>} />

        </Route>

        {/* Administrator Routes */}
        <Route element={<RoleRoute allowedRoles={['administrator']} />}>
          <Route path="/admin/dashboard" element={<AdminLayout><AdminDashboard /></AdminLayout>} />
          <Route path="/admin/students" element={<AdminLayout><AdminStudentsPage /></AdminLayout>} />
          <Route path="/admin/students/:id" element={<AdminLayout><AdminStudentDetailsPage /></AdminLayout>} />
          <Route path="/admin/users" element={<AdminLayout><UsersPage /></AdminLayout>} />
          <Route path="/admin/user-accounts" element={<Navigate to="/admin/users" replace />} />
          <Route path="/admin/terms" element={<AdminLayout><TermsPage /></AdminLayout>} />
          <Route path="/admin/academic-terms" element={<Navigate to="/admin/terms" replace />} />
          <Route path="/admin/courses/new" element={<AdminLayout><AdminCoursesPage /></AdminLayout>} />
          <Route path="/admin/courses/:id/edit" element={<AdminLayout><AdminCoursesPage /></AdminLayout>} />
          <Route path="/admin/courses" element={<AdminLayout><AdminCoursesPage /></AdminLayout>} />
          <Route path="/admin/offerings/new" element={<AdminLayout><OfferingsPage /></AdminLayout>} />
          <Route path="/admin/offerings/:id/edit" element={<AdminLayout><OfferingsPage /></AdminLayout>} />
          <Route path="/admin/offerings" element={<AdminLayout><OfferingsPage /></AdminLayout>} />
          <Route path="/admin/offerings/:id" element={<AdminLayout><OfferingDetailsPage /></AdminLayout>} />
          <Route path="/offerings/:id" element={<AdminLayout><OfferingDetailsPage /></AdminLayout>} />
          <Route path="/admin/import" element={<AdminLayout><ImportCoursesPage /></AdminLayout>} />
          <Route path="/admin/profile" element={<AdminLayout><AdminProfilePage /></AdminLayout>} />
          <Route path="/admin/notifications" element={<AdminLayout><NotificationsView /></AdminLayout>} />
          <Route path="/admin/schedule/:studentId" element={<AdminLayout><WeeklySchedule adminView /></AdminLayout>} />
          <Route path="/admin/activity" element={<AdminLayout><ActivityLog /></AdminLayout>} />
          <Route path="/admin/extra-hours-financials" element={<AdminLayout><AdminExtraHoursFinancial/></AdminLayout>} />
       
        </Route>
      </Route>

      {/* Temporary unprotected route for testing Requirement 89 */}
      <Route path="/student/wallet" element={<DashboardLayout><StudentFinancialHub defaultTab="wallet" /></DashboardLayout>} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
