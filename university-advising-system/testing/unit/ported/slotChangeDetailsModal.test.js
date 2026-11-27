// Lifted from tests/student_slot_change_details_modal_test.js (standalone script). The student's old Requests page and
// its details modal were removed: slot change requests are listed on Schedule History and each opens its own details page.
describe('Student slot-change requests: where they are listed and opened', () => {
  let logSpy;
  beforeAll(() => { logSpy = jest.spyOn(console, 'log').mockImplementation(() => {}); });
  afterAll(() => logSpy.mockRestore());

  test('Slot-change request pages: all checks pass', () => {
    const assert = require('assert');
    const fs = require('fs');
    const path = require('path');
    const root = path.join(__dirname, '..', '..', '..');
    const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

    // 1. The old Requests page and its details modal are gone, and /student/requests redirects to Schedule History.
    assert(!fs.existsSync(path.join(root, 'client/src/pages/student/RequestsPage.jsx')), 'The old student RequestsPage.jsx must be removed');
    assert(!fs.existsSync(path.join(root, 'client/src/components/common/SlotChangeRequests/SlotRequestDetailsModal.jsx')), 'SlotRequestDetailsModal.jsx must be removed');
    const routes = read('client/src/routes/AppRoutes.jsx');
    assert(routes.includes('<Route path="/student/requests" element={<Navigate to="/student/schedule-history" replace />} />'), '/student/requests must redirect to Schedule History');
    assert(routes.includes('path="/student/slot-changes/:requestId"'), 'Each slot change request must have its own details page');
    console.log('✓ Test 1 Passed: the old Requests page is removed and its address redirects.\n');

    // 2. WeeklySchedule.jsx: the slot-change request is made from the slot card (the swap icon), not from a requests table
    //    (docs/file_details/client/scheduling_planning.md).
    const scheduleSource = read('client/src/components/schedule/WeeklySchedule.jsx');
    assert(scheduleSource.includes('submitSlotChange'), 'WeeklySchedule must submit slot change requests');
    assert(scheduleSource.includes('The slot change request for'), 'WeeklySchedule slot cards must show a pending slot change request');
    assert(!scheduleSource.includes("title: 'Current Group'"), 'WeeklySchedule must NOT have a Current Group column');
    assert(!scheduleSource.includes("title: 'Preference Note'"), 'WeeklySchedule must NOT have a Preference Note column');
    assert(!scheduleSource.includes("title: 'Advisor Response'"), 'WeeklySchedule must NOT have an Advisor Response column');
    assert(!scheduleSource.includes('View Details'), 'WeeklySchedule must NOT have a View Details button');
    console.log('✓ Test 2 Passed: WeeklySchedule.jsx requests slot changes from the slot card and has no details columns.\n');

    // 3. Schedule History lists the requests and each row opens its details page, which can withdraw a pending request.
    const history = read('client/src/pages/student/StudentScheduleHistoryPage.jsx');
    assert(history.includes('path: `/student/slot-changes/${r._id}`'), 'Schedule History rows must open the request details page');
    const details = read('client/src/pages/student/StudentSlotChangeDetailsPage.jsx');
    assert(details.includes('withdrawSlotRequest'), 'The details page must withdraw a pending request');
    assert(details.includes('Withdraw Request'), 'The details page must show a Withdraw Request button');
    // Students see their slot change requests only: processing and reopening history is for the Coordinator and Administrator (Req. 123).
    assert(!history.includes('activitylogService'), 'The student page must not load the schedule processing and reopening history');
    assert(routes.includes('<Route path="/student/schedule-history/:activityId" element={<Navigate to="/student/schedule-history" replace />} />'), 'A student must not open a processing or reopening entry');
    // Notifications open the same pages.
    const notifications = read('client/src/components/common/NotificationsView/NotificationsView.jsx');
    assert(notifications.includes("SLOT_CHANGE: '/student/schedule-history'"), 'Slot change notifications must open Schedule History');
    assert(notifications.includes("SWAP_REQUEST: '/student/swaps'"), 'Swap notifications must open the Swaps page');
    console.log('✓ Test 3 Passed: Schedule History, the details page and notifications lead to the requests.\n');

    // 4. Check swapController backend enrichment
    const swapSource = read('server/controllers/swapController.js');
    assert(swapSource.includes("populate('replacementSlot')"), 'swapController.getMySlotRequests must populate replacementSlot');
    assert(swapSource.includes("courseName: courseMap.get(codeKey)"), 'swapController.getMySlotRequests must enrich with courseName');
    console.log('✓ Test 4 Passed: Backend swapController enriches slot requests with course names.\n');
  });
});
