// Requirements: 44 - the course filter of the slot-change requests only lists courses with published offerings
// in the current or active term. Sorting and the client fallback are taken from the client code itself.
const { ACCOUNTS: A, api, model, oid, connect, disconnect, tokenFor } = require('../../helpers');
const F = require('../../helpers/factories');
const { clientDeclarations, clientService } = require('../../helpers/clientSource');

describe('Slot-change course filter', () => {
  beforeAll(connect);
  afterAll(disconnect);

  test('Slot-change course filter: all checks pass', async () => {
    // The options are unique by course code and ordered by prefix, then by the number.
    const { sortCourses } = clientDeclarations('components/common/SlotChangeRequests/SlotChangeRequestsPage.jsx', ['sortCourses']);
    const sorted = sortCourses([
      { courseCode: 'MATH 301' }, { courseCode: 'CSEN 1001' }, { courseCode: 'CSEN 101' },
      { courseCode: 'math 301' }, { courseCode: 'CSEN 102' }, { courseCode: ' ' },
    ]);
    expect(sorted.map((c) => c.courseCode)).toEqual(['CSEN 101', 'CSEN 102', 'CSEN 1001', 'MATH 301']);

    // When the course list cannot be fetched, both portals derive it from the published offerings of the active term.
    const terms = [{ _id: 'active', name: 'Winter 2026', status: 'ACTIVE' }, { _id: 'old', name: 'Spring 2026', status: 'COMPLETED' }];
    const offering = (id, term, publicationStatus, courseCode) => ({ _id: id, term, publicationStatus, course: { _id: `c-${courseCode}`, courseCode } });
    const offerings = [
      offering('1', terms[0], 'published', 'CSEN 101'),
      offering('2', terms[0], 'draft', 'CSEN 201'),
      offering('3', terms[1], 'published', 'MATH 201'),
      offering('4', terms[0], 'published', 'CSEN 101'),
      offering('5', terms[0], 'published', 'DMET 501'),
    ];
    const offline = { get: async (url) => ({ data: { data: url === '/terms' ? terms : offerings } }) };
    for (const [file, name] of [['services/advisorService.js', 'advisorService'], ['services/coordinatorService.js', 'coordinatorService']]) {
      const derived = await clientService(file, name, offline).getPublishedOfferingCourses();
      expect(derived.map((c) => c.courseCode)).toEqual(['CSEN 101', 'DMET 501']);
    }

    // The API applies the same rule.
    const active = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
    const published = await F.course();
    const draft = await F.course();
    for (const [course, publicationStatus] of [[published, 'published'], [draft, 'draft']]) {
      await model('CourseOffering').create({
        course: course._id, term: active._id, publicationStatus, instructors: ['Dr. Test'], eligibleGroups: [{ major: 'CS', semester: 3 }], createdBy: oid(),
      });
    }
    for (const account of [A.coordinator, A.advisorMina]) {
      const res = await api.get('/api/courses?publishedInActiveTerm=true', await tokenFor(account.email));
      expect(res.status).toBe(200);
      const codes = res.body.data.map((c) => c.courseCode);
      expect(codes).toContain(published.courseCode);
      expect(codes).not.toContain(draft.courseCode);
    }
  });
});
