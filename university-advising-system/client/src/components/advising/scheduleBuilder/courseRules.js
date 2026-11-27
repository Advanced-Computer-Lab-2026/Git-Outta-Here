// Requirements 60, 64: course rules shared by the builder screens

// Mirrors HUMANITIES_COURSE_CODES in server/services/advisingService.js. German courses, seminars,
// Introduction to Management and Project Management count as humanities (Req. 60).
export const HUMANITIES_COURSE_CODES = ['DE 101', 'DE 202', 'DE 303', 'DE 404', 'HUMA 1001', 'MNGT 601'];

export const BACHELOR_PROJECT_CODE = 'BACH801';

// Curriculum (Elective I and II in semester 9 and again in semester 10): a student takes exactly four electives,
// passed ones included. Mirrors REQUIRED_ELECTIVES in server/services/advisingService.js.
export const REQUIRED_ELECTIVES = 4;
export const ELECTIVE_LIMIT_MESSAGE = `A student takes exactly ${REQUIRED_ELECTIVES} electives, and this student already has them.`;

// Req. 60: with the bachelor project, at most four courses: two core and two humanities. Electives are not allowed.
export const BACHELOR_LIMITS = { core: 2, humanities: 2, total: 4, electives: 0 };
export const NO_ELECTIVES_MESSAGE = 'Electives cannot be taken with the bachelor project: only core and humanities courses can';

export const isHumanitiesCourse = (course) => {
  const code = String(course?.courseCode || '').toUpperCase();
  const name = String(course?.courseName || '').toLowerCase();
  return (
    HUMANITIES_COURSE_CODES.includes(code) ||
    name.includes('seminar') ||
    name.includes('introduction to management') ||
    name.includes('project management') ||
    name.includes('german')
  );
};

// Req. 60 counters, from the courses in the draft (the project itself is not counted). A course counts as
// core when it is mandatory (failed or unattended courses are core) or its catalogue type is core;
// humanities courses never count as core.
export const bachelorCounts = ({ draftCourses = [], mandatory = {}, eligibleCourses = [] }) => {
  const mandatoryCodes = new Set([...(mandatory.listed || []), ...(mandatory.removed || [])].map((c) => c.courseCode));
  const coreCodes = new Set(eligibleCourses.filter((c) => c.courseType === 'core').map((c) => c.courseCode));
  const inDraft = draftCourses.filter((c) => c.courseCode !== BACHELOR_PROJECT_CODE);
  const isCore = (c) => !isHumanitiesCourse(c)
    && (c.isMandatory || mandatoryCodes.has(c.courseCode) || coreCodes.has(c.courseCode));
  const electiveCodes = new Set(eligibleCourses.filter((c) => c.courseType === 'elective').map((c) => c.courseCode));
  const isElective = (c) => !isHumanitiesCourse(c) && !isCore(c)
    && (c.courseType === 'elective' || electiveCodes.has(c.courseCode));
  return {
    total: inDraft.length,
    core: inDraft.filter(isCore).length,
    humanities: inDraft.filter((c) => isHumanitiesCourse(c)).length,
    electives: inDraft.filter(isElective).length,
  };
};

// Req. 60 limits as validation issues (shown with the other issues when the draft is sent for review).
export const bachelorLimitIssues = (counts) => {
  const issues = [];
  const add = (count, limit, what) => {
    if (count > limit) {
      issues.push({ type: 'BACHELOR_LIMIT', message: `${count} ${what} with the bachelor project, ${limit} allowed` });
    }
  };
  if (counts.electives > BACHELOR_LIMITS.electives) {
    issues.push({ type: 'BACHELOR_LIMIT', message: `${NO_ELECTIVES_MESSAGE} (${counts.electives} selected)` });
  }
  add(counts.total, BACHELOR_LIMITS.total, 'courses');
  add(counts.core, BACHELOR_LIMITS.core, 'core courses');
  add(counts.humanities, BACHELOR_LIMITS.humanities, 'humanities courses');
  return issues;
};

// The term after a given one: Winter Y -> Spring Y+1, Spring Y (and Summer Y) -> Winter Y.
// Mirrors nextTermName in server/services/advisingService.js.
export const nextTermName = (termName) => {
  const match = String(termName || '').trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match) return null;
  const year = Number(match[2]);
  return match[1].toLowerCase() === 'winter' ? `Spring ${year + 1}` : `Winter ${year}`;
};

// Req. 64: the reasons the server accepts (advisingService.validateRemovalReason matches these words).
export const REMOVAL_REASONS = [
  { value: 'First makeup eligibility' },
  { value: 'Second makeup eligibility' },
  { value: 'Deferral: completed more than 157 hours' },
  { value: 'Deferral: restricted pair in the same term' },
];

// Slots a student takes per component: every 2 contact hours is one slot, rounded up (4 hours -> 2, 3 hours -> 2,
// 1 or 2 hours -> 1). A course with no hours at all is a single lecture. The same rule as the server's validation.
export const requiredSlotCounts = (course) => {
  const hours = [Number(course?.lectureHours) || 0, Number(course?.tutorialHours) || 0, Number(course?.labHours) || 0];
  if (hours.every((h) => h === 0)) return { lecture: 1, tutorial: 0, lab: 0 };
  return { lecture: Math.ceil(hours[0] / 2), tutorial: Math.ceil(hours[1] / 2), lab: Math.ceil(hours[2] / 2) };
};
