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

// Winter and Spring of the active term's year, the same options as before the rebuild.
export const bachelorTermOptions = (termName) => {
  const match = String(termName || '').match(/([A-Za-z]+)\s*(\d{4})/);
  const year = match ? match[2] : String(new Date().getFullYear());
  return [`Winter ${year}`, `Spring ${year}`];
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
