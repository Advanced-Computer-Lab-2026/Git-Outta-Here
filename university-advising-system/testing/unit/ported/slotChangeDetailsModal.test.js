// Lifted from tests/student_slot_change_details_modal_test.js (standalone script) - every assertion is unchanged.
describe('Slot-change details modal and table columns', () => {
  let logSpy;
  beforeAll(() => { logSpy = jest.spyOn(console, 'log').mockImplementation(() => {}); });
  afterAll(() => logSpy.mockRestore());

  test('Slot-change details modal and table columns: all checks pass', () => {
    const assert = require('assert');
    const fs = require('fs');
    const path = require('path');

    console.log('========================================================================');
    console.log('Testing Student Slot Change Request Table Columns & Details Modal');
    console.log('========================================================================\n');

    // 1. Check SlotRequestDetailsModal component file exists
    const modalPath = path.join(__dirname, '..', '..', '..', 'client/src/components/common/SlotChangeRequests/SlotRequestDetailsModal.jsx');
    assert(fs.existsSync(modalPath), 'SlotRequestDetailsModal.jsx must exist');
    const modalSource = fs.readFileSync(modalPath, 'utf8');
    assert(modalSource.includes('export default function SlotRequestDetailsModal'), 'Must export SlotRequestDetailsModal component');
    assert(modalSource.includes('Your Preference Note'), 'Modal must display student preference note');
    assert(modalSource.includes('Advisor Decision & Feedback'), 'Modal must display advisor feedback/response');
    assert(modalSource.includes('Withdraw Request'), 'Modal must allow withdrawing a pending request');
    console.log('✓ Test 1 Passed: SlotRequestDetailsModal exists with all expected detail sections.\n');

    // 2. Check WeeklySchedule.jsx columns
    const schedulePath = path.join(__dirname, '..', '..', '..', 'client/src/components/schedule/WeeklySchedule.jsx');
    const scheduleSource = fs.readFileSync(schedulePath, 'utf8');
    assert(scheduleSource.includes("title: 'Course Name'"), 'WeeklySchedule must have Course Name column');
    assert(scheduleSource.includes("title: 'Component'"), 'WeeklySchedule must have Component column');
    assert(scheduleSource.includes("title: 'Status'"), 'WeeklySchedule must have Status column');
    assert(scheduleSource.includes("title: 'Date'"), 'WeeklySchedule must have Date column');
    assert(scheduleSource.includes("title: 'Action'"), 'WeeklySchedule must have Action column');
    assert(!scheduleSource.includes("title: 'Current Group'"), 'WeeklySchedule table must NOT have Current Group column');
    assert(!scheduleSource.includes("title: 'Preference Note'"), 'WeeklySchedule table must NOT have Preference Note column');
    assert(!scheduleSource.includes("title: 'Advisor Response'"), 'WeeklySchedule table must NOT have Advisor Response column');
    assert(!scheduleSource.includes('View Details'), 'WeeklySchedule table must NOT have View Details button');
    assert(scheduleSource.includes('coordinator-advisor__action--remove'), 'WeeklySchedule must use coordinator-advisor__action--remove class (matching manage advisors remove button)');
    assert(scheduleSource.includes('SlotRequestDetailsModal'), 'WeeklySchedule must render SlotRequestDetailsModal');
    assert(scheduleSource.includes('onRowClick='), 'WeeklySchedule table must have onRowClick for opening details modal');
    console.log('✓ Test 2 Passed: WeeklySchedule.jsx table columns match requirements and omit details.\n');

    // 3. Check RequestsPage.jsx columns
    const requestsPath = path.join(__dirname, '..', '..', '..', 'client/src/pages/student/RequestsPage.jsx');
    const requestsSource = fs.readFileSync(requestsPath, 'utf8');
    assert(requestsSource.includes("title: 'Course Name'"), 'RequestsPage must have Course Name column');
    assert(requestsSource.includes("title: 'Component'"), 'RequestsPage must have Component column');
    assert(requestsSource.includes("title: 'Status'"), 'RequestsPage must have Status column');
    assert(requestsSource.includes("title: 'Date'"), 'RequestsPage must have Date column');
    assert(requestsSource.includes("title: 'Action'"), 'RequestsPage must have Action column');
    assert(!requestsSource.includes("title: 'Current Group'"), 'RequestsPage table must NOT have Current Group column');
    assert(!requestsSource.includes("title: 'Preference Note'"), 'RequestsPage table must NOT have Preference Note column');
    assert(!requestsSource.includes("title: 'Advisor Response'"), 'RequestsPage table must NOT have Advisor Response column');
    assert(!requestsSource.includes('View Details'), 'RequestsPage table must NOT have View Details button');
    assert(requestsSource.includes('coordinator-advisor__action--remove'), 'RequestsPage must use coordinator-advisor__action--remove class (matching manage advisors remove button)');
    assert(requestsSource.includes('SlotRequestDetailsModal'), 'RequestsPage must render SlotRequestDetailsModal');
    assert(requestsSource.includes('onRowClick='), 'RequestsPage table must have onRowClick for opening details modal');
    console.log('✓ Test 3 Passed: RequestsPage.jsx table columns match requirements and omit details.\n');

    // 4. Check swapController backend enrichment
    const swapControllerPath = path.join(__dirname, '..', '..', '..', 'server/controllers/swapController.js');
    const swapSource = fs.readFileSync(swapControllerPath, 'utf8');
    assert(swapSource.includes("populate('replacementSlot')"), 'swapController.getMySlotRequests must populate replacementSlot');
    assert(swapSource.includes("courseName: courseMap.get(codeKey)"), 'swapController.getMySlotRequests must enrich with courseName');
    console.log('✓ Test 4 Passed: Backend swapController enriches slot requests with course names.\n');

    console.log('========================================================================');
    console.log('ALL TESTS PASSED SUCCESSFULLY! ✓');
    console.log('========================================================================');

  });
});
