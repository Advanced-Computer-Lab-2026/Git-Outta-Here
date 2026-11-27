// Requirements 61, 63: humanities courses are treated like core courses for the mandatory list
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let coordinator;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
});
afterAll(disconnect);

const listed = (data) => [...data.mandatoryCandidates.failedCourses, ...data.mandatoryCandidates.unattendedCourses];

describe('Req 61: an unattended humanities course is a mandatory candidate', () => {
  test('TC-477: unattended humanities courses up to the student\'s semester are mandatory, and not offered as eligible', async () => {
    const student = await model('Student').findOne({ studentId: '64-10002' });
    const term = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
    const huma = await model('Course').create({
      courseCode: 'HUMT 101', courseName: 'Humanities test course', creditHours: 2, courseType: 'huma',
      faculty: student.faculty, major: 'BOTH', recommendedSemester: [1], offeringSeason: ['Winter', 'Spring'],
      prerequisites: [], lectureHours: 2, tutorialHours: 0, labHours: 0, status: 'ACTIVE',
    });
    await model('CourseOffering').collection.insertOne({
      course: huma._id, term: term._id, major: student.major, semester: 1, instructors: ['Test'],
      eligibleGroups: [{ major: student.major, semester: 1 }], publicationStatus: 'published',
    });

    const res = await api.get('/api/advisors/mandatory-candidates/64-10002', coordinator);
    expect(res.status).toBe(200);
    const course = listed(res.body.data).find((c) => c.courseCode === 'HUMT 101');
    expect(course).toBeTruthy();
    expect(res.body.data.mandatoryCandidates.unattendedCourses.map((c) => c.courseCode)).toContain('HUMT 101');

    const eligible = await api.get(`/api/advisors/students/64-10002/eligible-courses?term=${encodeURIComponent(term.name)}`, coordinator);
    expect(eligible.body.data.eligibleCourses.map((c) => c.courseCode)).not.toContain('HUMT 101');
  });
});
