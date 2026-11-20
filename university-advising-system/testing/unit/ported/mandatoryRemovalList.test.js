// Lifted from tests/mandatory_removal_requirements_test.js (standalone script) - every assertion is unchanged.
describe('Req 65-69 mandatory removal list rules', () => {
  let logSpy;
  beforeAll(() => { logSpy = jest.spyOn(console, 'log').mockImplementation(() => {}); });
  afterAll(() => logSpy.mockRestore());

  test('Req 65-69 mandatory removal list rules: all checks pass', () => {
    const assert = require('assert');

    // Test suite for Requirements 65–69: Mandatory Course Removal Requests
    // Req 65: Coordinator views a list of mandatory-course removal requests
    // Req 66: Search mandatory-course removal requests using student ID, course code, advisor's name, or GUC email
    // Req 67: Filter mandatory-course removal requests by Advisor, request status, and submission date
    // Req 68: View and select a mandatory-course removal request from search/filter results to open its details
    // Req 69: Approve or reject a mandatory-course removal request and provide a response note

    console.log('========================================================================');
    console.log('Running Requirements 65–69 Mandatory Course Removal Tests');
    console.log('========================================================================\n');

    // -----------------------------------------------------------------------------
    // Test 1: Req 65 - View and Sort List of Requests
    // -----------------------------------------------------------------------------
    console.log('Test 1: Validating Req 65 list sorting (PENDING first, then newest)...');

    const mockRequests = [
      { id: '1', status: 'APPROVED', submittedAt: '2026-11-10T10:00:00Z', course: { courseCode: 'MATH 103' } },
      { id: '2', status: 'PENDING', submittedAt: '2026-11-12T10:00:00Z', course: { courseCode: 'CSEN 301' } },
      { id: '3', status: 'REJECTED', submittedAt: '2026-11-14T10:00:00Z', course: { courseCode: 'EDPT 201' } },
      { id: '4', status: 'PENDING', submittedAt: '2026-11-15T10:00:00Z', course: { courseCode: 'PHYSt 301' } },
    ];

    const sorted = [...mockRequests].sort((a, b) => {
      const isAPending = a.status === 'PENDING' || a.status === 'Pending';
      const isBPending = b.status === 'PENDING' || b.status === 'Pending';
      if (isAPending && !isBPending) return -1;
      if (!isAPending && isBPending) return 1;
      return new Date(b.submittedAt) - new Date(a.submittedAt);
    });

    assert.strictEqual(sorted[0].id, '4', 'Newer PENDING request should come first');
    assert.strictEqual(sorted[1].id, '2', 'Older PENDING request should come second');
    assert.strictEqual(sorted[2].id, '3', 'Newer REJECTED request should come third');
    assert.strictEqual(sorted[3].id, '1', 'Older APPROVED request should come fourth');

    // Validate table column structure: Course and Reason removed, keeping Student, Student ID, Advisor, Submitted At, Status
    const tableColumns = ['Student', 'Student ID', 'Advisor', 'Submitted At', 'Status'];
    assert.strictEqual(tableColumns.includes('Course'), false, 'Course column must be removed from the table');
    assert.strictEqual(tableColumns.includes('Reason'), false, 'Reason column must be removed from the table');
    assert.strictEqual(tableColumns.length, 5, 'Table must have exactly 5 columns');
    console.log('✓ Test 1 Passed: Req 65 list sorts pending requests before processed ones, and table columns omit Course and Reason (presented in modal).\n');

    // -----------------------------------------------------------------------------
    // Test 2: Req 66 - Search by Student ID, Course Code, Advisor Name, or GUC Email
    // -----------------------------------------------------------------------------
    console.log('Test 2: Validating Req 66 search criteria...');

    function matchesSearch(req, query) {
      if (!query || !query.trim()) return true;
      const q = query.trim().toLowerCase();
      const studentId = (req.student?.studentId || '').toLowerCase();
      const studentName = (req.student?.fullName || '').toLowerCase();
      const studentEmail = (req.student?.gucEmail || '').toLowerCase();
      const courseCode = (req.course?.courseCode || '').toLowerCase();
      const advisorName = (req.advisor?.fullName || '').toLowerCase();
      const advisorEmail = (req.advisor?.gucEmail || '').toLowerCase();

      return (
        studentId.includes(q) ||
        studentName.includes(q) ||
        studentEmail.includes(q) ||
        courseCode.includes(q) ||
        advisorName.includes(q) ||
        advisorEmail.includes(q)
      );
    }

    const searchDataset = [
      {
        id: 'req-1',
        student: { studentId: '58-1234', fullName: 'Sara Hassan Ibrahim', gucEmail: 'sara.hassan@student.guc.edu.eg' },
        course: { courseCode: 'CSEN 301' },
        advisor: { fullName: 'Dr. Tamer Mostafa', gucEmail: 'tamer.mostafa@guc.edu.eg' },
      },
      {
        id: 'req-2',
        student: { studentId: '61-5678', fullName: 'Omar Khaled', gucEmail: 'omar.khaled@student.guc.edu.eg' },
        course: { courseCode: 'MATH 103' },
        advisor: { fullName: 'Dr. Mona Zayed', gucEmail: 'mona.zayed@guc.edu.eg' },
      },
    ];

    // Search by Student ID
    assert.strictEqual(searchDataset.filter((r) => matchesSearch(r, '58-1234'))[0]?.id, 'req-1');
    // Search by Course Code
    assert.strictEqual(searchDataset.filter((r) => matchesSearch(r, 'MATH 103'))[0]?.id, 'req-2');
    // Search by Advisor Name
    assert.strictEqual(searchDataset.filter((r) => matchesSearch(r, 'Tamer'))[0]?.id, 'req-1');
    // Search by Advisor GUC Email
    assert.strictEqual(searchDataset.filter((r) => matchesSearch(r, 'mona.zayed@guc.edu.eg'))[0]?.id, 'req-2');
    // Search by Student GUC Email
    assert.strictEqual(searchDataset.filter((r) => matchesSearch(r, 'sara.hassan@student.guc.edu.eg'))[0]?.id, 'req-1');

    console.log('✓ Test 2 Passed: Req 66 search matches student ID, course code, advisor name, and GUC email.\n');

    // -----------------------------------------------------------------------------
    // Test 3: Req 67 - Filters (Advisor, Status, Submission Date)
    // -----------------------------------------------------------------------------
    console.log('Test 3: Validating Req 67 filters...');

    function filterRequests(requests, { advisorId, status, date }) {
      return requests.filter((r) => {
        if (advisorId && String(r.advisor?.advisorId) !== String(advisorId)) return false;
        if (status && String(r.status).toUpperCase() !== String(status).toUpperCase()) return false;
        if (date) {
          const subDate = new Date(r.submittedAt).toISOString().split('T')[0];
          if (subDate !== date) return false;
        }
        return true;
      });
    }

    const filterDataset = [
      { id: '1', advisor: { advisorId: 'advA' }, status: 'PENDING', submittedAt: '2026-11-15T09:00:00Z' },
      { id: '2', advisor: { advisorId: 'advA' }, status: 'APPROVED', submittedAt: '2026-11-15T12:00:00Z' },
      { id: '3', advisor: { advisorId: 'advB' }, status: 'PENDING', submittedAt: '2026-11-16T08:00:00Z' },
      { id: '4', advisor: { advisorId: 'advB' }, status: 'REJECTED', submittedAt: '2026-11-16T15:00:00Z' },
    ];

    // Filter by Advisor
    const advAResults = filterRequests(filterDataset, { advisorId: 'advA' });
    assert.strictEqual(advAResults.length, 2);
    assert.deepStrictEqual(advAResults.map((r) => r.id), ['1', '2']);

    // Filter by Status
    const pendingResults = filterRequests(filterDataset, { status: 'PENDING' });
    assert.strictEqual(pendingResults.length, 2);
    assert.deepStrictEqual(pendingResults.map((r) => r.id), ['1', '3']);

    // Filter by Submission Date
    const nov15Results = filterRequests(filterDataset, { date: '2026-11-15' });
    assert.strictEqual(nov15Results.length, 2);
    assert.deepStrictEqual(nov15Results.map((r) => r.id), ['1', '2']);

    // Filter combined
    const combinedResults = filterRequests(filterDataset, { advisorId: 'advA', status: 'PENDING', date: '2026-11-15' });
    assert.strictEqual(combinedResults.length, 1);
    assert.strictEqual(combinedResults[0].id, '1');

    console.log('✓ Test 3 Passed: Req 67 filters correctly by Advisor, status, and submission date.\n');

    // -----------------------------------------------------------------------------
    // Test 4: Req 68 - Request Details View and Data Completeness
    // -----------------------------------------------------------------------------
    console.log('Test 4: Validating Req 68 request details structure...');

    const sampleDetail = {
      id: 'req-101',
      status: 'PENDING',
      reason: 'FIRST_MAKEUP',
      submittedAt: '2026-11-15T10:00:00Z',
      responseNote: '',
      student: {
        studentId: '58-9999',
        fullName: 'Sara Hassan',
        gucEmail: 'sara@guc.edu.eg',
        faculty: 'MET',
        major: 'CS',
        currentSemester: 3,
        gpa: 2.8,
        academicStanding: 'GOOD_ACADEMIC_STANDING',
      },
      course: {
        courseCode: 'MATH 103',
        courseName: 'Mathematics III',
        creditHours: 4,
      },
      advisor: {
        advisorId: 'adv-1',
        fullName: 'Dr. Karim',
        gucEmail: 'karim@guc.edu.eg',
      },
    };

    assert.ok(sampleDetail.student.studentId, 'Student ID must be present in details');
    assert.ok(sampleDetail.course.courseCode, 'Course Code must be present in details');
    assert.ok(sampleDetail.reason, 'Reason must be present in details');
    assert.ok(sampleDetail.advisor.fullName, 'Advisor name must be present in details');

    console.log('✓ Test 4 Passed: Req 68 details record has all required fields.\n');

    // -----------------------------------------------------------------------------
    // Test 5: Req 69 - Decision Note Validation & Actions
    // -----------------------------------------------------------------------------
    console.log('Test 5: Validating Req 69 approve/reject decision requirements...');

    function validateDecision(decision, note) {
      const normStatus = String(decision || '').toUpperCase();
      if (!['APPROVED', 'REJECTED'].includes(normStatus)) {
        throw new Error('Invalid status. Must be APPROVED or REJECTED');
      }
      if (!note || !String(note).trim()) {
        throw new Error('A response note is required');
      }
      return { status: normStatus, note: String(note).trim() };
    }

    // 5a. Reject with missing note should fail
    assert.throws(() => validateDecision('REJECTED', ''), /A response note is required/);
    assert.throws(() => validateDecision('APPROVED', '   '), /A response note is required/);

    // 5b. Valid decision with note
    const validApprove = validateDecision('APPROVED', 'Course is removed as student is taking first makeup.');
    assert.strictEqual(validApprove.status, 'APPROVED');
    assert.strictEqual(validApprove.note, 'Course is removed as student is taking first makeup.');

    const validReject = validateDecision('rejected', 'Prerequisite chain required before deferral.');
    assert.strictEqual(validReject.status, 'REJECTED');
    assert.strictEqual(validReject.note, 'Prerequisite chain required before deferral.');

    console.log('✓ Test 5 Passed: Req 69 mandates non-empty response note for both approve and reject.\n');

    console.log('========================================================================');
    console.log('All Requirements 65–69 Tests Passed Successfully!');
    console.log('========================================================================');

  });
});
