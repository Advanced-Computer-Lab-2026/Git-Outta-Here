// Requirements: 166–183 — exam schedule slots (midterms and finals)

/**
 * The fixed exam slots of a day, each separated by a 30-minute break.
 *
 *  Midterm day: four 2-hour slots.
 *  Finals day:  08:30 second-chance midterm, 11:00 final, 14:30 final, 18:00 second-chance midterm.
 *               A final is always placed with the second-chance midterm of the same course on the same day:
 *               the 11:00 final with the 08:30 one (F2 + F1), the 14:30 final with the 18:00 one (F3 + F4).
 */
const EXAM_TYPES = Object.freeze(['MIDTERM', 'FINAL']);
const PLACEMENT_KINDS = Object.freeze(['MIDTERM', 'FINAL', 'MAKEUP']);

const MIDTERM_SLOTS = Object.freeze([
  { key: 'M1', start: '08:30', end: '10:30', kind: 'MIDTERM', hours: 2 },
  { key: 'M2', start: '11:00', end: '13:00', kind: 'MIDTERM', hours: 2 },
  { key: 'M3', start: '13:30', end: '15:30', kind: 'MIDTERM', hours: 2 },
  { key: 'M4', start: '16:00', end: '18:00', kind: 'MIDTERM', hours: 2 },
]);

const FINAL_SLOTS = Object.freeze([
  { key: 'F1', start: '08:30', end: '10:30', kind: 'MAKEUP', hours: 2, pairedWith: 'F2' },
  { key: 'F2', start: '11:00', end: '14:00', kind: 'FINAL', hours: 3, pairedWith: 'F1' },
  { key: 'F3', start: '14:30', end: '17:30', kind: 'FINAL', hours: 3, pairedWith: 'F4' },
  { key: 'F4', start: '18:00', end: '20:00', kind: 'MAKEUP', hours: 2, pairedWith: 'F3' },
]);

const slotsFor = (type) => (type === 'FINAL' ? FINAL_SLOTS : MIDTERM_SLOTS);
const slotByKey = (type, key) => slotsFor(type).find((slot) => slot.key === key) || null;
// The kind of exam a schedule is made of (a Finals schedule also holds the second-chance midterms).
const primaryKind = (type) => (type === 'FINAL' ? 'FINAL' : 'MIDTERM');

// Courses with no exam of a kind: 'ALWAYS', or the season of the term in which there is none.
// CHEMp 102 has no midterm, and its Winter final is given in another term. The Advanced Computer and Media Labs have none.
const NO_EXAM_COURSES = Object.freeze({
  CHEMP102: { MIDTERM: 'ALWAYS', FINAL: 'Winter' },
  CSEN706: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  DMET706: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  DMET602: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  CSEN704: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  CSEN903: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  CSEN1002: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  DMET904: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
  DMET1002: { MIDTERM: 'ALWAYS', FINAL: 'ALWAYS' },
});

/** Whether a course has an exam of this type in a term ("Winter 2026"). */
function hasExam(courseCode, type, termName) {
  const rule = NO_EXAM_COURSES[String(courseCode || '').replace(/\s+/g, '').toUpperCase()]?.[type];
  if (!rule) return true;
  return rule !== 'ALWAYS' && !String(termName || '').startsWith(rule);
}

module.exports = {
  NO_EXAM_COURSES,
  hasExam,
  EXAM_TYPES,
  PLACEMENT_KINDS,
  MIDTERM_SLOTS,
  FINAL_SLOTS,
  slotsFor,
  slotByKey,
  primaryKind,
};
