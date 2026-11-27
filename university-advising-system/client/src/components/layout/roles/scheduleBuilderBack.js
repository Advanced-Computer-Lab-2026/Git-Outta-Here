// Requirements 59-82: top bar Back inside the advising schedule builder.
// The builder keeps its page in the URL: ?studentId=<id> (mandatory courses), &page=eligible, &page=slots,
// and &page=processed for a processed schedule.
// Back walks the draft order backwards: Slots -> Eligible courses -> Mandatory courses -> the advisee list.
// A processed schedule is not a draft step, so Back from it goes straight to the advisee list.
// Returns the path to open, or null when the URL is not a builder student page.
export function scheduleBuilderBackTarget(basePath, pathname, search) {
  if (pathname !== basePath) return null;
  const params = new URLSearchParams(search || '');
  const studentId = params.get('studentId');
  if (!studentId) return null;
  const page = params.get('page');
  const student = `${basePath}?studentId=${encodeURIComponent(studentId)}`;
  if (page === 'processed') return basePath;
  if (page === 'slots') return `${student}&page=eligible`;
  if (page === 'eligible') return student;
  return basePath;
}
