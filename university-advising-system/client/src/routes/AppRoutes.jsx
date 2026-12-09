import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import RoleRoute from './RoleRoute';
import CalendarCallback from './CalendarCallback';
import OfficeHoursView from '../components/meetings/OfficeHoursView';
import MeetingDetails from '../components/meetings/MeetingDetails';
import RescheduleView from '../components/meetings/RescheduleView';
import NotificationsView from '../components/common/NotificationsView/NotificationsView';
import StudentAdvisorFeedbackPage from '../pages/student/AdvisorFeedbackPage';
import MyCoordinatorMeetingsPage from '../pages/shared/MyCoordinatorMeetingsPage';
import AdvisorRatingsDashboardPage from '../pages/coordinator/AdvisorRatingsDashboardPage';
import AdvisorFeedbackListPage from '../pages/coordinator/AdvisorFeedbackListPage';
import AdvisorFeedbackDetailsPage from '../pages/coordinator/AdvisorFeedbackDetailsPage';
import CoordinatorMeetingsPage from '../pages/coordinator/CoordinatorMeetingsPage';
import AdvisorFeedbackHistoryPage from '../pages/coordinator/AdvisorFeedbackHistoryPage';
import AdvisorMeetingDetailsPage from '../pages/coordinator/AdvisorMeetingDetailsPage';
import ScheduleActivityDetails from '../components/common/ScheduleActivityHistory/ScheduleActivityDetails';
import ScheduleTemplate from '../components/schedule/ScheduleTemplate';
import TemplateStudents from '../components/schedule/TemplateStudents';
import WeeklySchedule from '../components/schedule/WeeklySchedule';
import RouteLoadingGate from '../components/common/LoadingScreen/RouteLoadingGate';
import MiniGamePage from '../components/common/MiniGame/MiniGamePage';
import ExamSchedulesList from '../components/exams/ExamSchedulesList';
import ExamScheduleDetails from '../components/exams/ExamScheduleDetails';
import PublishedExams from '../components/exams/PublishedExams';
import AdvisorExams from '../components/exams/AdvisorExams';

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
import StudentSummerVoting from '../pages/student/StudentSummerVoting';
import StudentSummerRegistration from '../pages/student/StudentSummerRegistration';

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
import AdvisorSummerSchedulesPage from '../pages/advisor/AdvisorSummerSchedulesPage';

import AdvisorOrdersPage from '../pages/advisor/OrdersPage';
import AdvisorOrderDetailsPage from '../pages/advisor/OrderDetailsPage';
import AdvisorFoodOrdersPage from '../pages/advisor/FoodOrdersPage';
import AdvisorOutletMenuPage from '../pages/advisor/OutletMenuPage';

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
import SummerFinalizePage from '../pages/coordinator/SummerFinalizePage';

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
// import SummerVotingPage from '../pages/administrator/SummerVotingPage';
import FoodOutletsPage from '../pages/administrator/FoodOutletsPage';


const gate = (element, wrapperClass = 'admin-users') => (
  <RouteLoadingGate wrapperClass={wrapperClass}>{element}</RouteLoadingGate>
);

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/setup-password" element={<SetupPasswordPage />} />

      {/* Protected routes */}
      <Route element={<ProtectedRoute />}>
        {/* Reqs. 116, 153 - Google's one return address; forwards to the Calendar Sync page of the role. */}
        <Route path="/student/calendar/callback" element={<CalendarCallback />} />

        {/* Student Routes - Unified in StudentLayout */}
        <Route element={<RoleRoute allowedRoles={['student']} />}>
          <Route path="/student/dashboard" element={<StudentLayout>{gate(<StudentDashboard />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/profile" element={<StudentLayout>{gate(<ProfilePage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/courses" element={<StudentLayout>{gate(<CoursesPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/academic-records" element={<StudentLayout>{gate(<StudentAcademicRecordsView studentId="me" />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/schedule" element={<StudentLayout>{gate(<WeeklySchedule />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/schedule-history" element={<StudentLayout>{gate(<StudentScheduleHistoryPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/schedule-history/:activityId" element={<Navigate to="/student/schedule-history" replace />} />
          <Route path="/student/slot-changes/:requestId" element={<StudentLayout>{gate(<StudentSlotChangeDetailsPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/swaps" element={<StudentLayout>{gate(<StudentSwaps />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/swaps/request" element={<StudentLayout>{gate(<StudentRequestSwap />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/swaps/eligible/:requestId" element={<StudentLayout>{gate(<StudentSwapRequestSchedule />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/registered-courses" element={<StudentLayout>{gate(<StudentRegisteredCourses />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/registered-courses/:courseCode" element={<StudentLayout>{gate(<StudentRegisteredCourseSlots />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/registered-courses/:courseCode/slots" element={<StudentLayout>{gate(<StudentRegisteredCourseSlots />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/transcript" element={<StudentLayout>{gate(<TranscriptPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/graduation" element={<StudentLayout>{gate(<GraduationPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/exams" element={<StudentLayout>{gate(<PublishedExams />, 'acct-page')}</StudentLayout>} />
          {/* The old Requests page was removed: slot change requests are on Schedule History, swaps on the Swaps page. */}
          <Route path="/student/requests" element={<Navigate to="/student/schedule-history" replace />} />
          <Route path="/student/preferences" element={<StudentLayout>{gate(<PreferencesPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/calendar" element={<StudentLayout>{gate(<CalendarSyncPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/office-hours" element={<StudentLayout>{gate(<OfficeHoursView role="student" />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/office-hours/:meetingId" element={<StudentLayout>{gate(<MeetingDetails role="student" />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/office-hours/:meetingId/reschedule" element={<StudentLayout>{gate(<RescheduleView role="student" />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/advisor-feedback" element={<StudentLayout>{gate(<StudentAdvisorFeedbackPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/meetings" element={<StudentLayout>{gate(<MyCoordinatorMeetingsPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/notifications" element={<StudentLayout>{gate(<NotificationsView />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/mini-game" element={<StudentLayout><MiniGamePage wrapperClass="acct-page" /></StudentLayout>} />
          {/* Financials & Extra Hours Hub */}
          <Route path="/student/awaiting-payments" element={<Navigate to="/student/transactions" replace />} />
          <Route path="/student/awaiting-payments/:id" element={<StudentLayout>{gate(<PayOrDeferPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/transactions" element={<StudentLayout>{gate(<TransactionsPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/transactions/deferred/:id" element={<StudentLayout>{gate(<DeferredDetailsPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/transactions/receipts/:id" element={<StudentLayout>{gate(<ReceiptDetailsPage />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/transactions/refunds/:id" element={<StudentLayout>{gate(<ReceiptDetailsPage refund />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/finances" element={<Navigate to="/student/transactions?tab=transactions" replace />} />
          <Route path="/student/wallet" element={<Navigate to="/student/transactions" replace />} />
          <Route path="/student/wallet/history" element={<Navigate to="/student/transactions?tab=transactions" replace />} />
          <Route path="/student/extra-hours" element={<StudentLayout>{gate(<StudentFinancialHub mode="extra-hours" />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/summer-voting" element={<StudentLayout>{gate(<StudentSummerVoting />, 'acct-page')}</StudentLayout>} />
          <Route path="/student/summer-courses" element={<StudentLayout>{gate(<StudentSummerRegistration />, 'acct-page')}</StudentLayout>} />
        </Route>

        {/* Advisor Routes */}
        <Route element={<RoleRoute allowedRoles={['advisor']} />}>
          <Route path="/advisor/dashboard" element={<AdvisorLayout>{gate(<AdvisorDashboard />)}</AdvisorLayout>} />
          <Route path="/advisor/students" element={<AdvisorLayout>{gate(<AdvisorStudentsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/students/:id" element={<AdvisorLayout>{gate(<AdvisorStudentDetailsPage />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/students/:id/academic-records" element={<AdvisorLayout>{gate(<AdvisorStudentAcademicRecordsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/schedule-builder" element={<AdvisorLayout>{gate(<ScheduleBuilderPage />)}</AdvisorLayout>} />
          <Route path="/advisor/schedule/:studentId" element={<AdvisorLayout>{gate(<WeeklySchedule />)}</AdvisorLayout>} />
          <Route path="/advisor/requests" element={<AdvisorLayout>{gate(<AdvisorRequestsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/requests/slot-changes" element={<AdvisorLayout>{gate(<AdvisorSlotChangeRequestsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/requests/slot-changes/:requestId" element={<AdvisorLayout>{gate(<AdvisorSlotChangeRequestDetailsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/graduation-plans" element={<AdvisorLayout>{gate(<AdvisorGraduationPlansPage />)}</AdvisorLayout>} />
          <Route path="/advisor/exams" element={<AdvisorLayout>{gate(<AdvisorExams />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/graduation-plans/new" element={<AdvisorLayout>{gate(<AdvisorGraduationPlanPage />)}</AdvisorLayout>} />
          <Route path="/advisor/graduation-plans/:planId" element={<AdvisorLayout>{gate(<AdvisorGraduationPlanPage />)}</AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams" element={<AdvisorLayout>{gate(<AdvisorExitExamRequestsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams/new" element={<AdvisorLayout>{gate(<AdvisorExitExamRequestPage />)}</AdvisorLayout>} />
          <Route path="/advisor/requests/exit-exams/:requestId" element={<AdvisorLayout>{gate(<AdvisorExitExamRequestDetailsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/orders" element={<AdvisorLayout>{gate(<AdvisorOrdersPage />)}</AdvisorLayout>} />
          <Route path="/advisor/orders/:id" element={<AdvisorLayout>{gate(<AdvisorOrderDetailsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/requests/extra-hours" element={<AdvisorLayout>{gate(<AdvisorExtraHoursRequestsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/office-hours" element={<AdvisorLayout>{gate(<OfficeHoursView role="advisor" />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/office-hours/:meetingId" element={<AdvisorLayout>{gate(<MeetingDetails role="advisor" />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/office-hours/:meetingId/reschedule" element={<AdvisorLayout>{gate(<RescheduleView role="advisor" />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/calendar" element={<AdvisorLayout>{gate(<CalendarSyncPage />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/profile" element={<AdvisorLayout>{gate(<AdvisorProfilePage />, 'acct-page')}</AdvisorLayout>} />
          <Route path="/advisor/meetings" element={<AdvisorLayout>{gate(<MyCoordinatorMeetingsPage />)}</AdvisorLayout>} />
          <Route path="/advisor/notifications" element={<AdvisorLayout>{gate(<NotificationsView />)}</AdvisorLayout>} />
          <Route path="/advisor/mini-game" element={<AdvisorLayout><MiniGamePage /></AdvisorLayout>} />
          <Route path="/advisor/summer-schedules" element={<AdvisorLayout>{gate(<AdvisorSummerSchedulesPage />)}</AdvisorLayout>} />
          <Route path="/advisor/food-orders" element={<AdvisorLayout>{gate(<AdvisorFoodOrdersPage />)}</AdvisorLayout>} />
          <Route path="/advisor/food-orders/outlets/:outletId/menu" element={<AdvisorLayout>{gate(<AdvisorOutletMenuPage />)}</AdvisorLayout>} />
        </Route>

        {/* Coordinator Routes */}
        <Route element={<RoleRoute allowedRoles={['coordinator']} />}>
          <Route path="/coordinator/dashboard" element={<CoordinatorDashboard />} />
          <Route path="/coordinator/students" element={<CoordinatorLayout>{gate(<CoordinatorStudentsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/students/:id" element={<CoordinatorLayout>{gate(<CoordinatorStudentDetailsPage />, 'acct-page')}</CoordinatorLayout>} />
          <Route path="/coordinator/students/:id/advisor" element={<CoordinatorLayout>{gate(<CoordinatorAdvisorAssignmentPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/students/:id/history" element={<CoordinatorLayout>{gate(<AdminStudentScheduleHistoryPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/students/:id/academic-records" element={<CoordinatorLayout>{gate(<AdvisorStudentAcademicRecordsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisors" element={<CoordinatorAdvisorsPage />} />
          <Route path="/coordinator/advisors/:id" element={<CoordinatorLayout>{gate(<CoordinatorAdvisorDetailsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/pending-work" element={<CoordinatorLayout>{gate(<CoordinatorPendingWorkDashboard />)}</CoordinatorLayout>} />
          <Route path="/coordinator/requests" element={<Navigate to="/coordinator/requests/slot-changes" replace />} />
          <Route path="/coordinator/requests/mandatory-removal" element={<CoordinatorLayout>{gate(<MandatoryRemovalRequestsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/requests/mandatory-removal/:requestId" element={<CoordinatorLayout>{gate(<MandatoryRemovalRequestDetailsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/requests/slot-changes" element={<CoordinatorSlotChangeRequestsPage />} />
          <Route path="/coordinator/requests/slot-changes/:requestId" element={<CoordinatorSlotChangeRequestDetailsPage />} />
          <Route path="/coordinator/graduation-plans" element={<CoordinatorLayout>{gate(<CoordinatorGraduationPlansPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/graduation-plans/:planId" element={<CoordinatorLayout>{gate(<CoordinatorGraduationPlanDetailsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/financials" element={<CoordinatorLayout>{gate(<FinancialRecordsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/activity/:activityId" element={<CoordinatorLayout>{gate(<ScheduleActivityDetails role="coordinator" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/activity" element={<CoordinatorLayout>{gate(<ActivityHistoryPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/office-hours" element={<CoordinatorLayout>{gate(<OfficeHoursView role="coordinator" />, 'acct-page')}</CoordinatorLayout>} />
          <Route path="/coordinator/office-hours/:meetingId" element={<CoordinatorLayout>{gate(<MeetingDetails role="coordinator" />, 'acct-page')}</CoordinatorLayout>} />
          <Route path="/coordinator/office-hours/:meetingId/reschedule" element={<CoordinatorLayout>{gate(<RescheduleView role="coordinator" />, 'acct-page')}</CoordinatorLayout>} />
          <Route path="/coordinator/calendar" element={<CoordinatorLayout>{gate(<CalendarSyncPage />, 'acct-page')}</CoordinatorLayout>} />
          <Route path="/coordinator/profile" element={<CoordinatorLayout>{gate(<CoordinatorProfilePage />, 'acct-page')}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings" element={<CoordinatorLayout>{gate(<AdvisorRatingsDashboardPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings/by-advisor" element={<CoordinatorLayout>{gate(<AdvisorRatingsDashboardPage mode="ratings" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings/workload" element={<CoordinatorLayout>{gate(<AdvisorRatingsDashboardPage mode="workload" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings/comments" element={<CoordinatorLayout>{gate(<AdvisorRatingsDashboardPage mode="comments" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings/history" element={<CoordinatorLayout>{gate(<AdvisorRatingsDashboardPage mode="history" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings/:advisorId/meetings/:meetingId" element={<CoordinatorLayout>{gate(<AdvisorMeetingDetailsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-ratings/:advisorId" element={<CoordinatorLayout>{gate(<AdvisorFeedbackHistoryPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-feedback" element={<CoordinatorLayout>{gate(<AdvisorFeedbackListPage kind="POSITIVE" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-reports" element={<CoordinatorLayout>{gate(<AdvisorFeedbackListPage kind="PROBLEM" />)}</CoordinatorLayout>} />
          <Route path="/coordinator/advisor-feedback/:feedbackId" element={<CoordinatorLayout>{gate(<AdvisorFeedbackDetailsPage />)}</CoordinatorLayout>} />
          {/* Same meeting page reached from the Meetings list, so the Meetings menu item stays highlighted. */}
          <Route path="/coordinator/meetings/:advisorId/:meetingId" element={<CoordinatorLayout>{gate(<AdvisorMeetingDetailsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/meetings" element={<CoordinatorLayout>{gate(<CoordinatorMeetingsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/notifications" element={<CoordinatorLayout>{gate(<NotificationsView />)}</CoordinatorLayout>} />
          <Route path="/coordinator/schedule-templates" element={<CoordinatorLayout>{gate(<ScheduleTemplate />)}</CoordinatorLayout>} />
          <Route path="/coordinator/schedule-templates/:id/students" element={<CoordinatorLayout>{gate(<TemplateStudents />)}</CoordinatorLayout>} />
          <Route path="/coordinator/schedule/:studentId" element={<CoordinatorLayout>{gate(<WeeklySchedule />)}</CoordinatorLayout>} />
          <Route path="/coordinator/schedule-builder" element={<CoordinatorLayout>{gate(<CoordinatorScheduleBuilderPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/extra-hours-financials" element={<CoordinatorLayout>{gate(<CoordinatorExtraHoursFinancial />)}</CoordinatorLayout>} />
          <Route path="/coordinator/requests/extra-hours" element={<CoordinatorExtraHoursPage />} />
          <Route path="/coordinator/requests/exit-exams" element={<CoordinatorLayout>{gate(<CoordinatorExitExamRequestsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/requests/exit-exams/:requestId" element={<CoordinatorLayout>{gate(<CoordinatorExitExamRequestDetailsPage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/mini-game" element={<CoordinatorLayout><MiniGamePage /></CoordinatorLayout>} />
          <Route path="/coordinator/summer-finalize" element={<CoordinatorLayout>{gate(<SummerFinalizePage />)}</CoordinatorLayout>} />
          <Route path="/coordinator/exam-schedules" element={<CoordinatorLayout>{gate(<ExamSchedulesList basePath="/coordinator/exam-schedules" canCreate />)}</CoordinatorLayout>} />
          <Route path="/coordinator/exam-schedules/:id" element={<CoordinatorLayout>{gate(<ExamScheduleDetails canEdit />, 'acct-page')}</CoordinatorLayout>} />
        </Route>

        {/* Administrator Routes */}
        <Route element={<RoleRoute allowedRoles={['administrator']} />}>
          <Route path="/admin/dashboard" element={<AdminLayout>{gate(<AdminDashboard />)}</AdminLayout>} />
          <Route path="/admin/students" element={<AdminLayout>{gate(<AdminStudentsPage />)}</AdminLayout>} />
          <Route path="/admin/students/:id" element={<AdminLayout>{gate(<AdminStudentDetailsPage />, 'acct-page')}</AdminLayout>} />
          <Route path="/admin/students/:id/history" element={<AdminLayout>{gate(<AdminStudentScheduleHistoryPage />)}</AdminLayout>} />
          <Route path="/admin/users" element={<AdminLayout>{gate(<UsersPage />)}</AdminLayout>} />
          <Route path="/admin/user-accounts" element={<Navigate to="/admin/users" replace />} />
          <Route path="/admin/terms/new" element={<AdminLayout>{gate(<TermsPage />)}</AdminLayout>} />
          <Route path="/admin/terms/:id/edit" element={<AdminLayout>{gate(<TermsPage />)}</AdminLayout>} />
          <Route path="/admin/terms" element={<AdminLayout>{gate(<TermsPage />)}</AdminLayout>} />
          <Route path="/admin/exam-schedules" element={<AdminLayout>{gate(<ExamSchedulesList basePath="/admin/exam-schedules" />)}</AdminLayout>} />
          <Route path="/admin/exam-schedules/:id" element={<AdminLayout>{gate(<ExamScheduleDetails />, 'acct-page')}</AdminLayout>} />
          <Route path="/admin/academic-terms" element={<Navigate to="/admin/terms" replace />} />
          <Route path="/admin/courses/new" element={<AdminLayout>{gate(<AdminCoursesPage />)}</AdminLayout>} />
          <Route path="/admin/courses/:id/edit" element={<AdminLayout>{gate(<AdminCoursesPage />)}</AdminLayout>} />
          <Route path="/admin/courses" element={<AdminLayout>{gate(<AdminCoursesPage />)}</AdminLayout>} />
          <Route path="/admin/offerings/new" element={<AdminLayout>{gate(<OfferingsPage />)}</AdminLayout>} />
          <Route path="/admin/offerings/:id/edit" element={<AdminLayout>{gate(<OfferingsPage />)}</AdminLayout>} />
          <Route path="/admin/offerings" element={<AdminLayout>{gate(<OfferingsPage />)}</AdminLayout>} />
          <Route path="/admin/offerings/:id" element={<AdminLayout>{gate(<OfferingDetailsPage />)}</AdminLayout>} />
          <Route path="/offerings/:id" element={<AdminLayout>{gate(<OfferingDetailsPage />)}</AdminLayout>} />
          <Route path="/admin/import" element={<AdminLayout>{gate(<ImportCoursesPage />)}</AdminLayout>} />
          <Route path="/admin/profile" element={<AdminLayout>{gate(<AdminProfilePage />, 'acct-page')}</AdminLayout>} />
          <Route path="/admin/notifications" element={<AdminLayout>{gate(<NotificationsView />)}</AdminLayout>} />
          <Route path="/admin/schedule/:studentId" element={<AdminLayout>{gate(<WeeklySchedule adminView />)}</AdminLayout>} />
          <Route path="/admin/activity/:activityId" element={<AdminLayout>{gate(<ScheduleActivityDetails role="administrator" />)}</AdminLayout>} />
          <Route path="/admin/activity" element={<AdminLayout>{gate(<ActivityLog />)}</AdminLayout>} />
          <Route path="/admin/extra-hours-financials" element={<AdminLayout>{gate(<AdminExtraHoursFinancial />)}</AdminLayout>} />
          <Route path="/admin/mini-game" element={<AdminLayout><MiniGamePage /></AdminLayout>} />
          {/* <Route path="/admin/summer-voting" element={<AdminLayout>{gate(<SummerVotingPage />)}</AdminLayout>} /> */}
          <Route path="/admin/outlets" element={<AdminLayout>{gate(<FoodOutletsPage/>)}</AdminLayout>} />
          <Route path="/admin/outlets/new" element={<AdminLayout>{gate(<FoodOutletsPage />)}</AdminLayout>} />
          <Route path="/admin/outlets/:id/edit" element={<AdminLayout>{gate(<FoodOutletsPage />)}</AdminLayout>} />
          <Route path="/admin/outlets" element={<AdminLayout>{gate(<FoodOutletsPage />)}</AdminLayout>} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}