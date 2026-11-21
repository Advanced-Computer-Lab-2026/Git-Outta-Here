// Requirements 59-82: top bar Back inside the advising schedule builder.
// The builder keeps its page in the URL: ?studentId=<id> (mandatory courses), &page=eligible, &page=slots.
// Back walks that order backwards: Slots -> Eligible courses -> Mandatory courses -> the advisee list.
// Returns the path to open, or null when the URL is not a builder student page.
export function scheduleBuilderBackTarget(basePath, pathname, search) {
  if (pathname !== basePath) return null;
  const params = new URLSearchParams(search || '');
  const studentId = params.get('studentId');
  if (!studentId) return null;
  const page = params.get('page');
  const student = `${basePath}?studentId=${encodeURIComponent(studentId)}`;
  if (page === 'slots') return `${student}&page=eligible`;
  if (page === 'eligible') return student;
  return basePath;
}
