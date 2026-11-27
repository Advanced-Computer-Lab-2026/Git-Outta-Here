// Requirement 60: bachelor-project term choice, the project as the allowance, the courses taken with it as
// extra hours (requested by the advisor, or automatically when a coordinator adds them) and the course limits
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let coordinator; let advisor;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  advisor = await tokenFor('nourhan.ahmed@guc.edu.eg'); // 58-10010's assigned advisor
});
afterAll(disconnect);

const STUDENT = '58-10010'; // eligible for the project, semester 9, has an advisor
const TERM = 'Winter 2026';

const decide = (body) => api.put(`/api/advisors/students/${STUDENT}/draft/bachelor-decision`, coordinator, { term: TERM, ...body });
const credit = () => api.get(`/api/advisors/students/${STUDENT}/credit-hours?term=${encodeURIComponent(TERM)}`, coordinator);
const saveCourses = (courses, token = coordinator) => api.post(`/api/advisors/students/${STUDENT}/draft/save`, token, { term: TERM, draftData: { courses } });
const byCode = (codes) => Promise.all(codes.map((code) => model('Course').findOne({ courseCode: code }).lean()));

const studentDoc = () => model('Student').findOne({ studentId: STUDENT });
const bachelorRequests = async (status) => {
  const student = await studentDoc();
  return model('ExtraHoursRequest').find({ student: student._id, bachelorCourses: true, ...(status ? { status } : {}) }).lean();
};
const entry = (course) => ({ course: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: course.creditHours, isMandatory: false });

const eligibleUrl = `/api/advisors/students/${STUDENT}/eligible-courses?term=${encodeURIComponent(TERM)}`;
// The student's mandatory courses would exceed the bachelor limits, so they are resolved with approved
// removals; eligible courses can then be added.
const resolveMandatory = async () => {
  const student = await studentDoc();
  const unresolved = (await api.get(eligibleUrl, coordinator)).body.data.unresolvedMandatoryCourses || [];
  const courses = await model('Course').find({ courseCode: { $in: unresolved.map((c) => c.courseCode) } }).lean();
  await Promise.all(courses.map((c) => model('MandatoryCourseRemovalRequest').create({
    student: student._id, course: c._id, advisor: student.advisor, reason: 'Deferral: completed more than 157 hours', status: 'APPROVED',
  })));
};

beforeEach(async () => {
  const student = await studentDoc();
  await model('DraftSchedule').deleteMany({ student: student._id });
  await model('ExtraHoursRequest').deleteMany({ student: student._id });
  await model('MandatoryCourseRemovalRequest').deleteMany({ student: student._id });
  await model('DraftSchedule').create({ student: student._id, term: TERM, courses: [], slots: [], status: 'Draft' });
});

describe('Req 60: the bachelor project term', () => {
  test('TC-483: the active term or the next one can be chosen; other terms are refused', async () => {
    const now = await decide({ takeProject: true, projectTerm: 'Winter 2026' });
    expect(now.status).toBe(200);
    const next = await decide({ takeProject: true, projectTerm: 'Spring 2027' });
    expect(next.status).toBe(200);
    expect(next.body.data.projectTerm).toBe('Spring 2027');
    expect((await decide({ takeProject: true, projectTerm: 'Spring 2026' })).status).toBe(400);
    expect((await decide({ takeProject: true, projectTerm: 'Winter 2027' })).status).toBe(400);
  });
});

describe('Req 60: the project is the allowance and is not billed', () => {
  test('TC-484: the allowance is the project\'s 8 hours only when it is planned for this term', async () => {
    const normal = (await credit()).body.data;
    expect(normal.bachelorPlanned).toBe(false);
    expect(normal.allowedCreditHours).toBeGreaterThan(8);

    await decide({ takeProject: true, projectTerm: 'Spring 2027' });
    expect((await credit()).body.data.allowedCreditHours).toBe(normal.allowedCreditHours);

    await decide({ takeProject: true, projectTerm: TERM });
    const planned = (await credit()).body.data;
    expect(planned.bachelorPlanned).toBe(true);
    expect(planned.allowedCreditHours).toBe(8);
    // The switch put BACH801 (8 hours) in the draft, and its hours are counted once.
    expect(planned.selectedCreditHours).toBe(8);
    expect(planned.remainingCreditHours).toBe(0);
    expect(planned.plannedProjectHours).toBe(0);
    const student = await studentDoc();
    const draft = await model('DraftSchedule').findOne({ student: student._id, term: TERM }).lean();
    expect(draft.courses.find((c) => c.courseCode === 'BACH801').creditHours).toBe(8);
    expect((await api.post(`/api/advisors/students/${STUDENT}/add-bachelor-project`, coordinator, { term: TERM })).status).toBe(400);
    expect(await model('ExtraHoursRequest').exists({ student: student._id, 'courses.courseCode': 'BACH801' })).toBeNull();
  });
});

describe('Req 60: the courses taken with the project are extra hours', () => {
  test('TC-485: one pending request follows the draft\'s courses and is withdrawn when the project is dropped', async () => {
    const [first, second] = await model('Course').find({ courseType: 'core', creditHours: { $gt: 0 }, courseCode: { $ne: 'BACH801' } }).limit(2).lean();
    await decide({ takeProject: true, projectTerm: TERM });

    expect((await saveCourses([entry(first)])).status).toBe(200);
    let pending = await bachelorRequests('PENDING');
    expect(pending).toHaveLength(1);
    expect(pending[0].courses.map((c) => c.courseCode)).toEqual([first.courseCode]);
    expect(pending[0].requestedCreditHours).toBe(first.creditHours);
    expect(pending[0].itemizedCost.subtotals[0].pricePerHour).toBe(800);
    expect((await studentDoc()).workflowStatus).toBe('Pending Approval');

    await saveCourses([entry(first), entry(second)]);
    pending = await bachelorRequests('PENDING');
    expect(pending).toHaveLength(1);
    expect(pending[0].courses.map((c) => c.courseCode).sort()).toEqual([first.courseCode, second.courseCode].sort());
    expect(pending[0].requestedCreditHours).toBe(first.creditHours + second.creditHours);

    await saveCourses([entry(second)]);
    pending = await bachelorRequests('PENDING');
    expect(pending[0].courses.map((c) => c.courseCode)).toEqual([second.courseCode]);

    await decide({ takeProject: false });
    expect(await bachelorRequests('PENDING')).toHaveLength(0);
    expect(await bachelorRequests('WITHDRAWN')).toHaveLength(1);
    expect((await studentDoc()).workflowStatus).not.toBe('Pending Approval');
  });

  test('TC-486: courses already covered by an approved request are not asked for again; the allowance does not cap adding', async () => {
    const [first, second] = await model('Course').find({ courseType: 'core', creditHours: { $gt: 0 }, courseCode: { $ne: 'BACH801' } }).limit(2).lean();
    await decide({ takeProject: true, projectTerm: TERM });
    await saveCourses([entry(first)]);
    await model('ExtraHoursRequest').updateOne({ bachelorCourses: true, status: 'PENDING' }, { $set: { status: 'APPROVED' } });

    await saveCourses([entry(first), entry(second)]);
    const pending = await bachelorRequests('PENDING');
    expect(pending).toHaveLength(1);
    expect(pending[0].courses.map((c) => c.courseCode)).toEqual([second.courseCode]);

    // A coordinator's course is not refused by the 8-hour allowance while the project is planned.
    await resolveMandatory();
    const eligible = (await api.get(eligibleUrl, coordinator)).body.data;
    const taken = new Set([first.courseCode, second.courseCode]);
    const extra = (eligible.eligibleCourses || []).find((c) => !taken.has(c.courseCode) && c.creditHours > 0 && c.courseType === 'huma');
    expect(eligible.canAddNonMandatory).toBe(true);
    expect(extra).toBeTruthy();
    const res = await api.post(`/api/advisors/students/${STUDENT}/draft/courses`, coordinator, { term: TERM, courseCode: extra.courseCode });
    expect(res.status).toBe(201);
    const summary = res.body.data.creditHoursSummary;
    expect(summary.allowedCreditHours).toBe(8);
    expect(summary.selectedCreditHours).toBeGreaterThan(summary.allowedCreditHours);
  });
});

describe('Req 60: an advisor requests the extra hours; the limits hold on the server', () => {
  test('TC-487: an advisor change raises no request, and a course above the 8-hour allowance is refused', async () => {
    const [first, second] = await model('Course').find({ courseType: 'core', creditHours: { $gt: 0 }, courseCode: { $ne: 'BACH801' } }).limit(2).lean();
    expect((await decide({ takeProject: true, projectTerm: TERM })).status).toBe(200);
    expect(await bachelorRequests()).toHaveLength(0);

    expect((await saveCourses([entry(first)], advisor)).status).toBe(200);
    expect(await bachelorRequests()).toHaveLength(0);

    // Two core courses (above the 8-hour allowance already), then one more course by the advisor.
    expect((await saveCourses([entry(first), entry(second)], advisor)).status).toBe(200);
    expect(await bachelorRequests()).toHaveLength(0);
    await resolveMandatory();
    const eligible = (await api.get(eligibleUrl, advisor)).body.data;
    const taken = new Set([first.courseCode, second.courseCode]);
    const extra = (eligible.eligibleCourses || []).find((c) => !taken.has(c.courseCode) && c.creditHours > 0 && c.courseType === 'huma');
    expect(extra).toBeTruthy();
    const res = await api.post(`/api/advisors/students/${STUDENT}/draft/courses`, advisor, { term: TERM, courseCode: extra.courseCode });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Credit hour limit exceeded/);
  });

  test('TC-488: a third core or humanities course or a fifth course is refused; removing is still allowed', async () => {
    const core = await model('Course').find({ courseType: 'core', creditHours: { $gt: 0 }, courseCode: { $ne: 'BACH801' } }).limit(3).lean();
    // Humanities with no prerequisite (a course whose prerequisite is not completed is refused first, see docs/api/advisors.md).
    const huma = await byCode(['DE 101', 'HUMA 1001', 'MNGT 601']);
    const elective = await model('Course').findOne({ courseType: 'elective', creditHours: { $gt: 0 } }).lean();
    await decide({ takeProject: true, projectTerm: TERM });

    const thirdCore = await saveCourses(core.map(entry));
    expect(thirdCore.status).toBe(400);
    expect(thirdCore.body.message).toMatch(/two core/);
    expect((await saveCourses(huma.map(entry))).body.message).toMatch(/two humanities/);
    expect((await saveCourses([...core.slice(0, 2), ...huma.slice(0, 2)].map(entry))).status).toBe(200);
    // A fifth course that is neither core nor a counted humanities course (English) breaks the total.
    const [english] = await byCode(['AS 102']);
    const fifth = await saveCourses([...core.slice(0, 2), ...huma.slice(0, 2), english].map(entry));
    expect(fifth.status).toBe(400);
    expect(fifth.body.message).toMatch(/four courses/);
    // Electives cannot be taken with the project at all.
    const withElective = await saveCourses([entry(elective)]);
    expect(withElective.status).toBe(400);
    expect(withElective.body.message).toMatch(/Electives cannot be taken/);

    // A draft already above a limit (the project was planned afterwards) can still lose courses.
    const student = await studentDoc();
    await model('DraftSchedule').updateOne({ student: student._id, term: TERM }, { $set: { courses: core.map(entry) } });
    expect((await saveCourses(core.slice(0, 2).map(entry))).status).toBe(200);
  });

  test('TC-489: an advisor extra-hours request with the project skips the 3-hour cap but keeps the course limits', async () => {
    const student = await studentDoc();
    const term = await model('AcademicTerm').findOne({ name: TERM }).lean();
    const core = await model('Course').find({ courseType: 'core', creditHours: { $gt: 0 }, courseCode: { $ne: 'BACH801' } }).limit(3).lean();
    await decide({ takeProject: true, projectTerm: TERM });
    const send = (courses) => api.post('/api/extra-hours', advisor, {
      studentId: String(student._id),
      termId: String(term._id),
      requestedCourses: courses.map((c) => ({ courseId: String(c._id), isRepeated: false })),
    });

    const tooMany = await send(core);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.message).toMatch(/two core/);

    const ok = await send(core.slice(0, 2));
    expect([200, 201]).toContain(ok.status);
    const saved = await model('ExtraHoursRequest').findOne({ student: student._id, status: 'PENDING' }).lean();
    expect(saved.requestedCreditHours).toBe(core[0].creditHours + core[1].creditHours);
    expect(saved.requestedCreditHours).toBeGreaterThan(3);
    expect(saved.bachelorCourses).toBe(false);
  });
});

describe('Req 60: the switch adds and removes the project', () => {
  test('TC-490: BACH801 follows the switch and the chosen term', async () => {
    const student = await studentDoc();
    const projectIn = async () => {
      const draft = await model('DraftSchedule').findOne({ student: student._id, term: TERM }).lean();
      return {
        course: (draft.courses || []).some((c) => c.courseCode === 'BACH801'),
        slot: (draft.slots || []).some((x) => x.courseCode === 'BACH801'),
      };
    };

    expect((await decide({ takeProject: true, projectTerm: TERM })).status).toBe(200);
    expect(await projectIn()).toEqual({ course: true, slot: true });

    // Moved to the next term: it leaves this term's draft; the allowance is the normal one again.
    expect((await decide({ takeProject: true, projectTerm: 'Spring 2027' })).status).toBe(200);
    expect(await projectIn()).toEqual({ course: false, slot: false });
    expect((await credit()).body.data.bachelorPlanned).toBe(false);

    await decide({ takeProject: true, projectTerm: TERM });
    expect((await decide({ takeProject: false })).status).toBe(200);
    expect(await projectIn()).toEqual({ course: false, slot: false });
  });
});
