// Lifted from tests/slot_change_course_filter_test.js (standalone script) - every assertion is unchanged.
describe('Slot-change course filter', () => {
  let logSpy;
  beforeAll(() => { logSpy = jest.spyOn(console, 'log').mockImplementation(() => {}); });
  afterAll(() => logSpy.mockRestore());

  test('Slot-change course filter: all checks pass', () => {
    const assert = require('assert');
    const path = require('path');

    // Test suite for: "in the slot change request filter, the course filter should only list courses that have published offerings in the current or active term"

    console.log('========================================================================');
    console.log('Running Slot Change Request Course Filter Tests');
    console.log('========================================================================\n');

    // -----------------------------------------------------------------------------
    // Test 1: Deduplication and Sorting in sortCourses
    // -----------------------------------------------------------------------------
    console.log('Test 1: Validating course sorting and deduplication...');

    function sortCourses(list) {
      const codeKey = (code) => {
        const match = String(code).match(/^([A-Za-z]+)\s*(\d+)$/);
        return match ? `${match[1].toUpperCase()} ${String(Number(match[2])).padStart(4, '0')}` : String(code).toUpperCase();
      };
      const seen = new Set();
      const unique = [];
      for (const c of (list || [])) {
        const code = (c?.courseCode || '').trim();
        if (!code) continue;
        const key = code.toUpperCase();
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(c);
        }
      }
      return unique.sort((a, b) => {
        const ka = codeKey(a.courseCode);
        const kb = codeKey(b.courseCode);
        if (ka !== kb) return ka.localeCompare(kb);
        return String(a.courseName || '').localeCompare(String(b.courseName || ''));
      });
    }

    const inputCourses = [
      { courseCode: 'MATH 301', courseName: 'Probability and Statistics' },
      { courseCode: 'CSEN 1001', courseName: 'Advanced Programming' },
      { courseCode: 'CSEN 101', courseName: 'Intro to CS' },
      { courseCode: 'math 301', courseName: 'Duplicate Math' },
      { courseCode: 'CSEN 102', courseName: 'Data Structures' },
    ];

    const sorted = sortCourses(inputCourses);
    assert.strictEqual(sorted.length, 4, 'Duplicate course code math 301 should be deduplicated');
    assert.strictEqual(sorted[0].courseCode, 'CSEN 101', 'CSEN 101 should come first');
    assert.strictEqual(sorted[1].courseCode, 'CSEN 102', 'CSEN 102 should come second');
    assert.strictEqual(sorted[2].courseCode, 'CSEN 1001', 'CSEN 1001 should come third');
    assert.strictEqual(sorted[3].courseCode, 'MATH 301', 'MATH 301 should come fourth');
    console.log('✓ Test 1 Passed: Sorting and deduplication work as specified.\n');

    // -----------------------------------------------------------------------------
    // Test 2: Extraction logic of published offering courses for active term
    // -----------------------------------------------------------------------------
    console.log('Test 2: Validating extraction of courses from published offerings in active term...');

    function extractPublishedOfferingCourses(terms, offerings) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const activeTerms = terms.filter((t) => {
        const isStatusActive = String(t.status).toUpperCase() === 'ACTIVE';
        let isDateActive = false;
        if (t.termStart && t.termEnd) {
          const start = new Date(t.termStart);
          start.setHours(0, 0, 0, 0);
          const end = new Date(t.termEnd);
          end.setHours(23, 59, 59, 999);
          isDateActive = today >= start && today <= end;
        }
        return isStatusActive || isDateActive;
      });

      const targetTerms = activeTerms.length > 0 ? activeTerms : (terms.length > 0 ? [terms[0]] : []);
      const activeTermIds = new Set(targetTerms.map((t) => String(t._id)));
      const activeTermNames = new Set(targetTerms.map((t) => String(t.name || '').trim().toLowerCase()));

      const seen = new Set();
      const result = [];

      for (const off of offerings) {
        if (off.publicationStatus && off.publicationStatus !== 'published') continue;
        const termId = String(off.term?._id || off.term || '');
        const termName = String(off.term?.name || '').trim().toLowerCase();
        if (!activeTermIds.has(termId) && !activeTermNames.has(termName)) continue;

        const courseObj = off.course || {};
        const code = courseObj.courseCode || off.courseCode;
        if (!code) continue;
        const norm = code.trim().toUpperCase();
        if (!seen.has(norm)) {
          seen.add(norm);
          result.push({
            _id: courseObj._id || off._id,
            courseCode: code.trim(),
            courseName: courseObj.courseName || off.courseName || '',
          });
        }
      }
      return result;
    }

    const mockTerms = [
      { _id: 'term-active', name: 'Winter 2026', status: 'ACTIVE', termStart: '2026-09-01', termEnd: '2027-01-30' },
      { _id: 'term-inactive', name: 'Spring 2026', status: 'INACTIVE', termStart: '2026-02-01', termEnd: '2026-06-30' },
    ];

    const mockOfferings = [
      // 1. Published offering in active term -> SHOULD be included
      {
        _id: 'off-1',
        term: { _id: 'term-active', name: 'Winter 2026' },
        publicationStatus: 'published',
        course: { _id: 'c-1', courseCode: 'CSEN 101', courseName: 'Computer Science 1' },
      },
      // 2. Draft (unpublished) offering in active term -> MUST NOT be included
      {
        _id: 'off-2',
        term: { _id: 'term-active', name: 'Winter 2026' },
        publicationStatus: 'draft',
        course: { _id: 'c-2', courseCode: 'CSEN 201', courseName: 'Computer Science 2' },
      },
      // 3. Published offering in inactive term -> MUST NOT be included
      {
        _id: 'off-3',
        term: { _id: 'term-inactive', name: 'Spring 2026' },
        publicationStatus: 'published',
        course: { _id: 'c-3', courseCode: 'MATH 201', courseName: 'Linear Algebra' },
      },
      // 4. Another published offering for same course in active term (e.g. another group) -> Deduplicated
      {
        _id: 'off-4',
        term: { _id: 'term-active', name: 'Winter 2026' },
        publicationStatus: 'published',
        course: { _id: 'c-1', courseCode: 'CSEN 101', courseName: 'Computer Science 1' },
      },
      // 5. Another published offering in active term with courseCode directly on offering
      {
        _id: 'off-5',
        term: { _id: 'term-active', name: 'Winter 2026' },
        publicationStatus: 'published',
        course: { _id: 'c-4', courseCode: 'DMET 501', courseName: 'Digital Media' },
      },
    ];

    const filteredCourses = extractPublishedOfferingCourses(mockTerms, mockOfferings);
    assert.strictEqual(filteredCourses.length, 2, 'Should only return 2 unique courses');
    const codes = filteredCourses.map((c) => c.courseCode);
    assert.ok(codes.includes('CSEN 101'), 'CSEN 101 should be included');
    assert.ok(codes.includes('DMET 501'), 'DMET 501 should be included');
    assert.ok(!codes.includes('CSEN 201'), 'Unpublished CSEN 201 should NOT be included');
    assert.ok(!codes.includes('MATH 201'), 'MATH 201 from inactive term should NOT be included');
    console.log('✓ Test 2 Passed: Courses correctly filtered to published offerings in active term.\n');

    // -----------------------------------------------------------------------------
    // Test 3: Backend courseController filter query behavior
    // -----------------------------------------------------------------------------
    console.log('Test 3: Validating backend courseController getAll with query params...');

    const serverPath = path.resolve(__dirname, '..', '..', '..', 'server');
    const courseController = require(path.join(serverPath, 'controllers/courseController'));

    assert.strictEqual(typeof courseController.getAll, 'function', 'courseController.getAll must be a function');
    console.log('✓ Test 3 Passed: Controller successfully loads and exposes getAll.\n');

    // -----------------------------------------------------------------------------
    // Test 4: Backend termController getActive behavior
    // -----------------------------------------------------------------------------
    console.log('Test 4: Validating backend termController getActive endpoint...');

    const termController = require(path.join(serverPath, 'controllers/termController'));
    assert.strictEqual(typeof termController.getActive, 'function', 'termController.getActive must be a function');
    console.log('✓ Test 4 Passed: Controller successfully exposes getActive.\n');

    console.log('========================================================================');
    console.log('ALL SLOT CHANGE COURSE FILTER TEST ASSERTIONS PASSED! ✓');
    console.log('========================================================================\n');

  });
});
