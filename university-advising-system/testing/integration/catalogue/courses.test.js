// Requirements 18-21 and 128: course catalogue and CSV import
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, knownBug, getApp, request, bearer } = require('../../helpers');

let admin;
beforeAll(async () => {
  await connect();
  admin = await tokenFor(A.admin.email);
});
afterAll(disconnect);

const course = (over = {}) => ({
  courseCode: 'TEST 101', courseName: 'Testing Fundamentals', creditHours: 6, courseType: 'core', faculty: 'MET', major: 'CS',
  recommendedSemester: [3], offeringSeason: ['Winter'], prerequisites: [], lectureHours: 2, tutorialHours: 2, labHours: 2, ...over,
});

describe('Req 18: create a course', () => {
  test('TC-039: a course with every field is saved', async () => {
    const res = await api.post('/api/courses', admin, course());
    expect(res.status).toBe(201);
    const saved = await model('Course').findOne({ courseCode: 'TEST 101' });
    expect(saved).toMatchObject({ courseName: 'Testing Fundamentals', creditHours: 6, courseType: 'core', faculty: 'MET', major: 'CS' });
    expect(saved.offeringSeason).toEqual(['Winter']);
  });

  test('TC-040: a duplicate course code is rejected', async () => {
    const res = await api.post('/api/courses', admin, course({ courseName: 'Other name' }));
    expect([400, 409]).toContain(res.status);
    expect(await model('Course').countDocuments({ courseCode: 'TEST 101' })).toBe(1);
  });

  test('TC-367: a course type other than core, elective or huma is rejected', async () => {
    const res = await api.post('/api/courses', admin, course({ courseCode: 'TEST 102', courseName: 'Other course name', courseType: 'optional' }));
    expect([400, 422, 500]).toContain(res.status);
    expect(await model('Course').countDocuments({ courseCode: 'TEST 102' })).toBe(0);
  });

  test('TC-368: missing or non-positive credit hours are rejected', async () => {
    for (const creditHours of [undefined, 0, -2]) {
      const body = course({ courseCode: 'TEST 103', courseName: 'Third course name', creditHours });
      if (creditHours === undefined) delete body.creditHours;
      const res = await api.post('/api/courses', admin, body);
      expect(res.status).not.toBe(201);
    }
    expect(await model('Course').countDocuments({ courseCode: 'TEST 103' })).toBe(0);
  });
});

describe('Req 19 / 20 / 21: view, update and delete', () => {
  test('TC-041: the catalogue lists courses and a course shows every field', async () => {
    const all = await api.get('/api/courses', admin);
    expect(all.status).toBe(200);
    expect(all.body.data.length).toBe(await model('Course').countDocuments({}));
    const one = await model('Course').findOne({ courseCode: 'CSEN 102' });
    const res = await api.get(`/api/courses/${one._id}`, admin);
    for (const key of ['courseCode', 'courseName', 'creditHours', 'courseType', 'faculty', 'major', 'recommendedSemester', 'offeringSeason', 'prerequisites']) {
      expect(res.body.data).toHaveProperty(key);
    }
  });

  test('TC-042: updated fields are saved and visible afterwards', async () => {
    const c = await model('Course').findOne({ courseCode: 'TEST 101' });
    const res = await api.put(`/api/courses/${c._id}`, admin, { courseName: 'Testing Fundamentals II', creditHours: 8 });
    expect(res.status).toBe(200);
    const again = await api.get(`/api/courses/${c._id}`, admin);
    expect(again.body.data.courseName).toBe('Testing Fundamentals II');
    expect(again.body.data.creditHours).toBe(8);
  });

  test('TC-043: an unused course is deleted', async () => {
    const c = await model('Course').findOne({ courseCode: 'TEST 101' });
    expect((await api.del(`/api/courses/${c._id}`, admin)).status).toBe(200);
    expect(await model('Course').findById(c._id)).toBeNull();
  });

  knownBug('BUG-007', 'TC-044: a course that has an offering cannot be deleted', async () => {
    const offering = await model('CourseOffering').findOne({});
    const res = await api.del(`/api/courses/${offering.course}`, admin);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await model('Course').findById(offering.course)).toBeTruthy();
  });
});

describe('Req 128: import courses from CSV', () => {
  const HEADER = 'courseCode,courseName,creditHours,courseType,faculty,major,recommendedSemesters,offeringSeason,prerequisites';
  const csv = (rows) => [HEADER, ...rows].join('\n');
  const upload = (content, token = admin, name = 'courses.csv') => {
    const file = path.join(os.tmpdir(), `${Date.now()}-${Math.random()}-${name}`);
    fs.writeFileSync(file, content);
    return request(getApp()).post('/api/courses/import-csv').set(bearer(token)).attach('file', file);
  };

  test('TC-216, TC-344, TC-346: valid rows create new courses and update existing codes without duplicating', async () => {
    const before = await model('Course').countDocuments({});
    const res = await upload(csv([
      'CSV 101,CSV One,6,core,MET,CS,3,Winter,',
      'CSV 102,CSV Two,4,elective,MET,CS,4,Spring,',
      'CSEN 102,Renamed Intro,6,core,MET,CS,1,Winter,',
    ]));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ inserted: 2, modified: 1 });
    expect(await model('Course').countDocuments({})).toBe(before + 2);
    expect((await model('Course').findOne({ courseCode: 'CSEN 102' })).courseName).toBe('Renamed Intro');
    expect(await model('Course').countDocuments({ courseCode: 'CSEN 102' })).toBe(1);
  });

  test('TC-217, TC-347, TC-465, TC-467: any invalid row means nothing is imported and every bad row is reported', async () => {
    const before = await model('Course').countDocuments({});
    const res = await upload(csv([
      'CSV 201,Good,6,core,MET,CS,3,Winter,',
      'CSV 202,Bad type,6,weird,MET,CS,3,Winter,',
      'CSV 203,Bad hours,abc,core,MET,CS,3,Winter,',
      'CSV 204,Bad semester,6,core,MET,CS,99,Winter,',
    ]));
    expect(res.status).toBe(400);
    expect(await model('Course').countDocuments({})).toBe(before);
    const text = JSON.stringify(res.body);
    expect(text).toMatch(/202/);
    expect(text).toMatch(/203/);
  });

  test('TC-218: a CSV missing a required column is blocked with a column error', async () => {
    const res = await upload('courseCode,courseName\nCSV 301,No other columns');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/column|missing|required/i);
    expect(await model('Course').countDocuments({ courseCode: 'CSV 301' })).toBe(0);
  });

  knownBug('BUG-008', 'TC-345: duplicate course codes inside the file are rejected and nothing is imported', async () => {
    const res = await upload(csv(['CSV 401,One,6,core,MET,CS,3,Winter,', 'CSV 401,Two,6,core,MET,CS,3,Winter,']));
    expect(res.status).toBe(400);
    expect(await model('Course').countDocuments({ courseCode: 'CSV 401' })).toBe(0);
  });

  test('TC-466: an empty file is rejected with a clear message', async () => {
    const res = await upload('');
    expect(res.status).toBe(400);
    expect(res.body.message).toBeTruthy();
  });

  knownBug('BUG-002', 'TC-468: only an administrator may import', async () => {
    const res = await upload(csv(['CSV 501,Student attempt,6,core,MET,CS,3,Winter,']), await tokenFor(A.nadia.email));
    expect([401, 403]).toContain(res.status);
  });

  test('the repository sample files behave as named (valid imports, invalid is refused)', async () => {
    const dir = path.resolve(__dirname, '..', '..', '..');
    const valid = await upload(fs.readFileSync(path.join(dir, 'valid_test_courses.csv'), 'utf8'));
    expect(valid.status).toBe(201);
    const invalid = await upload(fs.readFileSync(path.join(dir, 'invalid_test_courses.csv'), 'utf8'));
    expect(invalid.status).toBe(400);
  });
});
