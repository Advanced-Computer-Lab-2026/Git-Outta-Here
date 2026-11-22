// Requirements 60, 64: course rules shared by the builder screens

// Mirrors HUMANITIES_COURSE_CODES in server/services/advisingService.js. German courses, seminars,
// Introduction to Management and Project Management count as humanities (Req. 60).
export const HUMANITIES_COURSE_CODES = ['DE 101', 'DE 202', 'DE 303', 'DE 404', 'HUMA 1001', 'MNGT 601'];

export const BACHELOR_PROJECT_CODE = 'BACH801';

// Req. 60: with the bachelor project, at most four courses: two core and two humanities.
export const BACHELOR_LIMITS = { core: 2, humanities: 2, total: 4 };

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
  return {
    total: inDraft.length,
    core: inDraft.filter(isCore).length,
    humanities: inDraft.filter((c) => isHumanitiesCourse(c)).length,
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
  {
    value: 'First makeup eligibility',
    hint: 'Wrongly marked mandatory: the student can sit the first makeup.',
  },
  {
    value: 'Second makeup eligibility',
    hint: 'Only when the student has one or two failed courses.',
  },
  {
    value: 'Deferral: completed more than 157 hours',
    hint: 'The student has completed more than 157 credit hours.',
  },
  {
    value: 'Deferral: restricted pair in the same term',
    hint: 'Would put a restricted pair of CS, Math or Physics courses in the same term.',
  },
];
