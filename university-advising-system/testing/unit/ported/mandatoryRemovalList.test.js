// Requirements: 65–69 - mandatory-course removal requests: the coordinator's list, search, filters, details and decision.
// The list, search and date rules are taken from the client page itself; details and decisions go through the API.
const { ACCOUNTS: A, api, model, connect, disconnect, tokenFor } = require('../../helpers');
const F = require('../../helpers/factories');
const { readClient, clientDeclarations } = require('../../helpers/clientSource');

const PAGE = 'pages/coordinator/MandatoryRemovalRequestsPage.jsx';

describe('Req 65-69 mandatory removal list rules', () => {
  beforeAll(connect);
  afterAll(disconnect);

  test('Req 65-69 mandatory removal list rules: all checks pass', async () => {
    const { loadAllRequests, searchText, submissionDay } = clientDeclarations(PAGE, ['PAGE_SIZE', 'loadAllRequests', 'searchText', 'submissionDay']);
    const page = readClient(PAGE);

    // Req. 65: every page of the list is loaded, pending requests first, then the newest submission.
    const pages = [
      { totalPages: 2, items: [{ id: '1', status: 'APPROVED', submittedAt: '2026-11-10T10:00:00Z' }, { id: '2', status: 'PENDING', submittedAt: '2026-11-12T10:00:00Z' }] },
      { totalPages: 2, items: [{ id: '3', status: 'EXPIRED', submittedAt: '2026-11-14T10:00:00Z' }, { _id: '4', status: 'PENDING', submittedAt: '2026-11-15T10:00:00Z' }] },
    ];
    const list = await loadAllRequests({ getMandatoryRemovalRequests: async ({ page: number = 1 }) => pages[number - 1] });
    expect(list.map((r) => r.id)).toEqual(['4', '2', '3', '1']);

    // The table has five columns; the course and the reason are on the details page.
    const columns = page.slice(page.indexOf('const columns = useMemo'));
    expect([...columns.matchAll(/title: '([^']+)'/g)].map((m) => m[1])).toEqual(['Student', 'Student ID', 'Advisor', 'Submitted At', 'Status']);

    // Req. 66: the search covers the student, the course and the advisor.
    const row = {
      student: { studentId: '58-1234', fullName: 'Sara Hassan', gucEmail: 'sara.hassan@student.guc.edu.eg' },
      course: { courseCode: 'CSEN 301', courseName: 'Data Structures' },
      advisor: { fullName: 'Dr. Tamer Mostafa', gucEmail: 'tamer.mostafa@guc.edu.eg' },
    };
    for (const query of ['58-1234', 'sara hassan', 'sara.hassan@', 'csen 301', 'data structures', 'tamer', 'tamer.mostafa@']) {
      expect(searchText(row)).toContain(query);
    }

    // Req. 67: the status filter offers every stored status; the date filter compares the viewer's local day.
    expect([...page.slice(page.indexOf('const STATUSES'), page.indexOf('function formatDate')).matchAll(/value: '([A-Z]+)'/g)].map((m) => m[1]))
      .toEqual(model('MandatoryCourseRemovalRequest').schema.path('status').enumValues);
    expect(submissionDay({ submittedAt: new Date(2026, 10, 15, 23, 30).toISOString() })).toBe('2026-11-15');
    expect(submissionDay({ createdAt: new Date(2026, 10, 16, 0, 30).toISOString() })).toBe('2026-11-16');

    // Req. 68: the details carry the student, the course, the advisor and the reason.
    const coordinator = await tokenFor(A.coordinator.email);
    const student = await F.studentDoc(A.ahmed.studentId);
    const advisor = await F.advisorOf(A.advisorMina.email);
    const course = await F.course();
    const request = await model('MandatoryCourseRemovalRequest').create({ student: student._id, advisor: advisor._id, course: course._id, reason: 'First makeup' });
    const url = `/api/mandatory-courses/requests/${request._id}`;
    const details = await api.get(url, coordinator);
    expect(details.status).toBe(200);
    expect(details.body.data).toMatchObject({
      status: 'PENDING',
      reason: 'First makeup',
      respondedAt: null,
      student: { studentId: A.ahmed.studentId },
      course: { courseCode: course.courseCode },
      advisor: { gucEmail: A.advisorMina.email },
    });

    // Req. 69: a decision is APPROVED or REJECTED, needs a note, and is made once.
    const respond = (body) => api.patch(`${url}/respond`, coordinator, body);
    for (const body of [{ status: 'REJECTED', note: '' }, { status: 'APPROVED', note: '   ' }, { status: 'EXPIRED', note: 'x' }]) {
      expect((await respond(body)).status).toBe(400);
    }
    const rejected = await respond({ status: 'rejected', note: '  Take it this term.  ' });
    expect(rejected.status).toBe(200);
    expect(await model('MandatoryCourseRemovalRequest').findById(request._id).lean()).toMatchObject({ status: 'REJECTED', responseNote: 'Take it this term.' });
    expect((await respond({ status: 'APPROVED', note: 'Changed my mind' })).status).toBe(400);
  });
});
