import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import RoleRoute from './RoleRoute';
import NotificationsView from '../components/common/NotificationsView/NotificationsView';
import ScheduleActivityDetails from '../components/common/ScheduleActivityHistory/ScheduleActivityDetails';
import ScheduleTemplate from '../components/schedule/ScheduleTemplate';
import TemplateStudents from '../components/schedule/TemplateStudents';
import WeeklySchedule from '../components/schedule/WeeklySchedule';

// Auth Pages
import LoginPage from '../pages/auth/LoginPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import SetupPasswordPage from '../pages/auth/SetupPasswordPage';

// Student Pages
import StudentDashboard from '../pages/student/StudentDashboard';
import StudentScheduleHistoryPage from '../pages/student/StudentScheduleHistoryPage';
import StudentSlotChangeDetailsPage from '../pages/student/StudentSlotChangeDetailsPage';
import ProfilePage from '../pages/student/ProfilePage';
import CoursesPage from '../pages/student/CoursesPage';
import TranscriptPage from '../pages/student/TranscriptPage';
import GraduationPage from '../pages/student/GraduationPage';
import PreferencesPage from '../pages/student/PreferencesPage';
import CalendarSyncPage from '../pages/student/CalendarSyncPage';
import StudentFinancialHub from '../pages/student/StudentFinancialHub';
import TransactionsPage from '../pages/student/wallet/TransactionsPage';
import PayOrDeferPage from '../pages/student/wallet/PayOrDeferPage';
import DeferredDetailsPage from '../pages/student/wallet/DeferredDetailsPage';
import ReceiptDetailsPage from '../pages/student/wallet/ReceiptDetailsPage';
import StudentLayout from '../components/student/StudentLayout';
import StudentSwaps from '../pages/student/StudentSwaps';
import StudentRequestSwap from '../pages/student/StudentRequestSwap';
import StudentSwapRequestSchedule from '../pages/student/StudentSwapRequestSchedule';
import StudentRegisteredCourses from '../pages/student/StudentRegisteredCourses';
import StudentRegisteredCourseSlots from '../pages/student/StudentRegisteredCourseSlots';


// Advisor Pages
import AdvisorDashboard from '../pages/advisor/AdvisorDashboard';
import AdvisorLayout from '../components/advisor/AdvisorLayout';
import AdvisorStudentsPage from '../pages/advisor/StudentsPage';
import AdvisorStudentDetailsPage from '../pages/advisor/StudentDetailsPage';
import AdvisorStudentAcademicRecordsPage from '../pages/advisor/StudentAcademicRecordsPage';
import StudentAcademicRecordsView from '../pages/advisor/StudentAcademicRecordsPage';
import ScheduleBuilderPage from '../pages/advisor/ScheduleBuilderPage';
import AdvisorRequestsPage from '../pages/advisor/RequestsPage';
import AdvisorSlotChangeRequestsPage from '../pages/advisor/SlotChangeRequestsPage';
import AdvisorSlotChangeRequestDetailsPage from '../pages/advisor/SlotChangeRequestDetailsPage';
import AdvisorGraduationPlansPage from '../pages/advisor/GraduationPlansPage';
import AdvisorGraduationPlanPage from '../pages/advisor/GraduationPlanPage';
import AdvisorProfilePage from '../pages/advisor/ProfilePage';
import AdvisorExitExamRequestsPage from '../pages/advisor/ExitExamRequestsPage';
import AdvisorExitExamRequestPage from '../pages/advisor/ExitExamRequestPage';
import AdvisorExitExamRequestDetailsPage from '../pages/advisor/ExitExamRequestDetailsPage';
import AdvisorExtraHoursRequestsPage from '../pages/advisor/ExtraHoursRequestsPage';

// Coordinator Pages
import CoordinatorDashboard from '../pages/coordinator/CoordinatorDashboard';
import CoordinatorLayout from '../components/coordinator/CoordinatorLayout';
import CoordinatorStudentsPage from '../pages/coordinator/StudentsPage';
import CoordinatorAdvisorsPage from '../pages/coordinator/AdvisorsPage';
import CoordinatorAdvisorDetailsPage from '../pages/coordinator/AdvisorDetailsPage';
import CoordinatorAdvisorAssignmentPage from '../pages/coordinator/AdvisorAssignmentPage';
import MandatoryRemovalRequestsPage from '../pages/coordinator/MandatoryRemovalRequestsPage';
import MandatoryRemovalRequestDetailsPage from '../pages/coordinator/MandatoryRemovalRequestDetailsPage';
import CoordinatorSlotChangeRequestsPage from '../pages/coordinator/SlotChangeRequestsPage';
import CoordinatorPendingWorkDashboard from '../pages/coordinator/PendingWorkDashboard';
import CoordinatorSlotChangeRequestDetailsPage from '../pages/coordinator/SlotChangeRequestDetailsPage';
import CoordinatorGraduationPlansPage from '../pages/coordinator/GraduationPlansPage';
import CoordinatorGraduationPlanDetailsPage from '../pages/coordinator/GraduationPlanDetailsPage';
import FinancialRecordsPage from '../pages/coordinator/FinancialRecordsPage';
import ActivityHistoryPage from '../pages/coordinator/ActivityHistoryPage';
import CoordinatorProfilePage from '../pages/coordinator/ProfilePage';
import CoordinatorScheduleBuilderPage from '../pages/coordinator/SchedulerBuilder';
  
import CoordinatorExtraHoursFinancial from '../pages/coordinator/ExtraHoursFinancialsPage';
import CoordinatorExitExamRequestsPage from '../pages/coordinator/ExitExamRequestsPage';
import CoordinatorExitExamRequestDetailsPage from '../pages/coordinator/ExitExamRequestDetailsPage';
import CoordinatorExtraHoursPage from '../pages/coordinator/CoordinatorExtraHoursPage';

// Administrator Pages
import AdminDashboard from '../pages/administrator/AdminDashboard';
import AdminStudentsPage from '../pages/administrator/StudentsPage';
import AdminStudentDetailsPage from '../pages/administrator/StudentDetailsPage';
import AdminStudentScheduleHistoryPage from '../pages/administrator/StudentScheduleHistoryPage';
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

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/setup-password" element={<SetupPasswordPage />} />

      {/* Protected routes */}
      <Route element={<ProtectedRoute />}>
        {/* Student Routes - Unified in StudentLayout */}
        <Route element={<RoleRoute allowedRoles={['student']} />}>
          <Route path="/student/dashboard" element={<StudentLayout><StudentDashboard /></StudentLayout>} />
          <Route path="/student/profile" element={<StudentLayout><ProfilePage /></StudentLayout>} />
          <Route path="/student/courses" element={<StudentLayout><CoursesPage /></StudentLayout>} />
          <Route path="/student/academic-records" element={<StudentLayout><StudentAcademicRecordsView studentId="me" /></StudentLayout>} />
          <Route path="/student/schedule" element={<StudentLayout><WeeklySchedule /></StudentLayout>} />
          <Route path="/student/schedule-history" element={<StudentLayout><StudentScheduleHistoryPage /></StudentLayout>} />
          {/* Processing and reopening entries are for the Coordinator and Administrator only (Req. 123). */}
          <Route path="/student/schedule-history/:activityId" element={<Navigate to="/student/schedule-history" replace />} />
          <Route path="/student/slot-changes/:requestId" element={<StudentLayout><StudentSlotChangeDetailsPage /></StudentLayout>} />
          <Route path="/student/swaps" element={<StudentLayout><StudentSwaps /></StudentLayout>} />
          <Route path="/student/swaps/request" element={<StudentLayout><StudentRequestSwap /></StudentLayout>} />
          <Route path="/student/swaps/eligible/:requestId" element={<StudentLayout><StudentSwapRequestSchedule /></StudentLayout>} />
          <Route path="/student/registered-courses" element={<StudentLayout><StudentRegisteredCourses /></StudentLayout>} />
          <Route path="/student/registered-courses/:courseCode" element={<StudentLayout><StudentRegisteredCourseSlots /></StudentLayout>} />
          <Route path="/student/registered-courses/:courseCode/slots" element={<StudentLayout><StudentRegisteredCourseSlots /></StudentLayout>} />
          <Route path="/student/transcript" element={<StudentLayout><TranscriptPage /></StudentLayout>} />
          <Route path="/student/graduation" element={<StudentLayout><GraduationPage /></StudentLayout>} />
          {/* The old Requests page was removed: slot change requests are on Schedule History, swaps on the Swaps page. */}
          <Route path="/student/requests" element={<Navigate to="/student/schedule-history" replace />} />
          <Route path="/student/preferences" element={<StudentLayout><PreferencesPage /></StudentLayout>} />
          <Route path="/student/calendar" element={<StudentLayout><CalendarSyncPage /></StudentLayout>} />
          <Route path="/student/calendar/callback" element={<StudentLayout><CalendarSyncPage /></StudentLayout>} />
          <Route path="/student/notifications" element={<StudentLayout><NotificationsView /></StudentLayout>} />
          
          {/* Financials & Extra Hours Hub */}
          {/* Reqs 89-94: Payments (/student/transactions) holds the Awaiting payment, Transactions and Receipts tabs; paying and deferring happen only on Pay or Defer, opened from Awaiting payment. */}
          <Route path="/student/awaiting-payments" element={<Navigate to="/student/transactions" replace />} />
          <Route path="/student/awaiting-payments/:id" element={<StudentLayout><PayOrDeferPage /></StudentLayout>} />
          <Route path="/student/transactions" element={<StudentLayout><TransactionsPage /></StudentLayout>} />
          {/* A row of the Deferred tab opens its details page (Reqs 92, 94). */}
          <Route path="/student/transactions/deferred/:id" element={<StudentLayout><DeferredDetailsPage /></StudentLayout>} />
          {/* A payment row of the Transactions tab opens its receipt details page (Req 94). */}
          <Route path="/student/transactions/receipts/:id" element={<StudentLayout><ReceiptDetailsPage /></StudentLayout>} />
          {/* A refund row of the Transactions tab opens its refund record details (Req 102). */}
          <Route path="/student/transactions/refunds/:id" element={<StudentLayout><ReceiptDetailsPage refund /></StudentLayout>} />
          {/* Older links: payment and refund notifications use /student/finances, so they open the Transactions tab. */}
          <Route path="/student/finances" element={<Navigate to="/student/transactions?tab=transactions" replace />} />
          <Route path="/student/wallet" element={<Navigate to="/student/transactions" replace />} />
          <Route path="/student/wallet/history" element={<Navigate to="/student/transactions?tab=transactions" replace />} />
          <Route path="/student/extra-hours" element={<StudentLayout><StudentFinancialHub mode="extra-hours" /></StudentLayout>} />
        </Route>

        {/* Advisor Routes */}
        <Route element={<RoleRoute allowedRoles={['advisor']} />}>
          <Route path="/advisor/dashboard" element={<AdvisorLayout><AdvisorDashboard /></AdvisorLayout>} />
          <Route path="/advisor/students" element={<AdvisorLayout><AdvisorStudentsPage /></AdvisorLayout>} />
          <Route path="/advisor/students/:id" element={<AdvisorLayout><AdvisorStudentDetailsPage /></AdvisorLayout>} />
          <Route path="/advisor/students/:id/academic-records" element={<AdvisorLayout><AdvisorStudentAcademicRecordsPage /></AdvisorLayout>} />
          <Route path="/advisor/schedule-builder" element={<AdvisorLayout><ScheduleBuilderPage /></AdvisorLayout>} />
          <Route path="/advisor/schedule/:studentId" element={<AdvisorLayout><WeeklySchedule /></AdvisorLayout>} />
          <Route path="/advisor/requests" element={<AdvisorLayout><AdvisorRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/slot-changes" element={<AdvisorLayout><AdvisorSlotChangeRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/slot-changes/:requestId" element={<AdvisorLayout><AdvisorSlotChangeRequestDetailsPage /></AdvisorLayout>} />
          <Route path="/advisor/graduation-plans" element={<AdvisorLayout><AdvisorGraduationPlansPage /></AdvisorLayout>} />
          <Route path="/advisor/graduation-plans/new" element={<AdvisorLayout><AdvisorGraduationPlanPage /></AdvisorLayout>} />
          <Route path="/advisor/graduation-plans/:planId" element={<AdvisorLayout><AdvisorGraduationPlanPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams" element={<AdvisorLayout><AdvisorExitExamRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams/new" element={<AdvisorLayout><AdvisorExitExamRequestPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams/:requestId" element={<AdvisorLayout><AdvisorExitExamRequestDetailsPage /></AdvisorLayout>} />
          <Route path="/advisor/requests/extra-hours" element={<AdvisorLayout><AdvisorExtraHoursRequestsPage /></AdvisorLayout>} />
          <Route path="/advisor/profile" element={<AdvisorLayout><AdvisorProfilePage /></AdvisorLayout>} />
          <Route path="/advisor/notifications" element={<AdvisorLayout><NotificationsView /></AdvisorLayout>} />
        </Route>

        {/* Coordinator Routes */}
        <Route element={<RoleRoute allowedRoles={['coordinator']} />}>
          <Route path="/coordinator/dashboard" element={<CoordinatorDashboard />} />
          <Route path="/coordinator/students" element={<CoordinatorLayout><CoordinatorStudentsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/students/:id" element={<CoordinatorLayout><CoordinatorStudentDetailsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/students/:id/advisor" element={<CoordinatorLayout><CoordinatorAdvisorAssignmentPage /></CoordinatorLayout>} />
          <Route path="/coordinator/students/:id/history" element={<CoordinatorLayout><AdminStudentScheduleHistoryPage /></CoordinatorLayout>} />
          <Route path="/coordinator/students/:id/academic-records" element={<CoordinatorLayout><AdvisorStudentAcademicRecordsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/advisors" element={<CoordinatorAdvisorsPage />} />
          <Route path="/coordinator/advisors/:id" element={<CoordinatorLayout><CoordinatorAdvisorDetailsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/pending-work" element={<CoordinatorLayout><CoordinatorPendingWorkDashboard /></CoordinatorLayout>} />
          <Route path="/coordinator/requests" element={<Navigate to="/coordinator/requests/slot-changes" replace />} />
          <Route path="/coordinator/requests/mandatory-removal" element={<CoordinatorLayout><MandatoryRemovalRequestsPage /></CoordinatorLayout>}/>
          <Route path="/coordinator/requests/mandatory-removal/:requestId" element={<CoordinatorLayout><MandatoryRemovalRequestDetailsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/requests/slot-changes" element={<CoordinatorSlotChangeRequestsPage />} />
          <Route path="/coordinator/requests/slot-changes/:requestId" element={<CoordinatorSlotChangeRequestDetailsPage />} />
          <Route path="/coordinator/graduation-plans" element={<CoordinatorLayout><CoordinatorGraduationPlansPage /></CoordinatorLayout>} />
          <Route path="/coordinator/graduation-plans/:planId" element={<CoordinatorLayout><CoordinatorGraduationPlanDetailsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/financials" element={<CoordinatorLayout><FinancialRecordsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/activity/:activityId" element={<CoordinatorLayout><ScheduleActivityDetails role="coordinator" /></CoordinatorLayout>} />
          <Route path="/coordinator/activity" element={<CoordinatorLayout><ActivityHistoryPage /></CoordinatorLayout>} />
          <Route path="/coordinator/profile" element={<CoordinatorLayout><CoordinatorProfilePage /></CoordinatorLayout>} />
          <Route path="/coordinator/notifications" element={<CoordinatorLayout><NotificationsView /></CoordinatorLayout>} />
          <Route path="/coordinator/schedule-templates" element={<CoordinatorLayout><ScheduleTemplate /></CoordinatorLayout>} />
          <Route path="/coordinator/schedule-templates/:id/students" element={<CoordinatorLayout><TemplateStudents /></CoordinatorLayout>} />
          <Route path="/coordinator/schedule/:studentId" element={<CoordinatorLayout><WeeklySchedule /></CoordinatorLayout>} />
          <Route path="/coordinator/schedule-builder" element={<CoordinatorLayout><CoordinatorScheduleBuilderPage /></CoordinatorLayout>} />
          <Route path="/coordinator/extra-hours-financials" element={<CoordinatorLayout><CoordinatorExtraHoursFinancial /></CoordinatorLayout>} />
          <Route path="/coordinator/requests/extra-hours" element={<CoordinatorExtraHoursPage />} />
          <Route path="/coordinator/requests/exit-exams" element={<CoordinatorLayout><CoordinatorExitExamRequestsPage /></CoordinatorLayout>} />
          <Route path="/coordinator/requests/exit-exams/:requestId" element={<CoordinatorLayout><CoordinatorExitExamRequestDetailsPage /></CoordinatorLayout>} />
        </Route>

        {/* Administrator Routes */}
        <Route element={<RoleRoute allowedRoles={['administrator']} />}>
          <Route path="/admin/dashboard" element={<AdminLayout><AdminDashboard /></AdminLayout>} />
          <Route path="/admin/students" element={<AdminLayout><AdminStudentsPage /></AdminLayout>} />
          <Route path="/admin/students/:id" element={<AdminLayout><AdminStudentDetailsPage /></AdminLayout>} />
          <Route path="/admin/students/:id/history" element={<AdminLayout><AdminStudentScheduleHistoryPage /></AdminLayout>} />
          <Route path="/admin/users" element={<AdminLayout><UsersPage /></AdminLayout>} />
          <Route path="/admin/user-accounts" element={<Navigate to="/admin/users" replace />} />
          <Route path="/admin/terms/new" element={<AdminLayout><TermsPage /></AdminLayout>} />
          <Route path="/admin/terms/:id/edit" element={<AdminLayout><TermsPage /></AdminLayout>} />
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
          <Route path="/admin/activity/:activityId" element={<AdminLayout><ScheduleActivityDetails role="administrator" /></AdminLayout>} />
          <Route path="/admin/activity" element={<AdminLayout><ActivityLog /></AdminLayout>} />
          <Route path="/admin/extra-hours-financials" element={<AdminLayout><AdminExtraHoursFinancial/></AdminLayout>} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
