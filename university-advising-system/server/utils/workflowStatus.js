// Requirements: 6, 59, 122 — the only place that writes Student.workflowStatus

const {
  NORMAL_WORKFLOW_STATUSES,
  ADVISING_WORKFLOW_STATUSES,
  ALL_WORKFLOW_STATUSES,
} = require('../constants/statuses');

const setWorkflowStatus = (student, status) => {
  let allowed = ALL_WORKFLOW_STATUSES;
  if (student.studentType === 'NORMAL') allowed = NORMAL_WORKFLOW_STATUSES;
  if (student.studentType === 'ADVISING') allowed = ADVISING_WORKFLOW_STATUSES;

  if (status === null && student.studentType !== 'ADVISING') {
    student.workflowStatus = null;
    return student;
  }
  if (!allowed.includes(status)) {
    throw new Error(`Invalid workflow status "${status}" for a ${student.studentType} student`);
  }
  student.workflowStatus = status;
  return student;
};

module.exports = { setWorkflowStatus };
