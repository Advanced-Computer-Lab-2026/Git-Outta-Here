// Course codes in catalogue order: by the letters of the code first (alphabetically), then by its number
// ("CSEN 301" before "CSEN 1001"; "DE 101" before "MATH 101"). A code that does not look like "LETTERS NUMBER" is
// compared as plain text and goes after the others.
const parse = (code) => {
  const match = String(code || '').trim().match(/^([A-Za-z]+)\s*(\d+)/);
  return match ? { letters: match[1].toUpperCase(), number: Number(match[2]) } : null;
};

export function compareCourseCodes(a, b) {
  const x = parse(a);
  const y = parse(b);
  if (x && y) {
    if (x.letters !== y.letters) return x.letters < y.letters ? -1 : 1;
    if (x.number !== y.number) return x.number - y.number;
    return String(a).localeCompare(String(b));
  }
  if (x) return -1;
  if (y) return 1;
  return String(a || '').localeCompare(String(b || ''));
}

// A copy of the list sorted by course code; `getCode` says where the code is in an item.
export const sortByCourseCode = (list, getCode = (item) => item?.courseCode) =>
  [...list].sort((a, b) => compareCourseCodes(getCode(a), getCode(b)));
