// Requirements: 6, 38, 41, 95 — one-off migration of stored statuses to the values in requirements.xlsx
// Usage: node scripts/migrateStatuses.js [--dry-run]

const mongoose = require('mongoose');
const config = require('../config/env');
const Student = require('../models/Student');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const DraftSchedule = require('../models/DraftSchedule');
const { refreshWorkflowStatus } = require('../services/advisingService');

const DRY_RUN = process.argv.includes('--dry-run');

const SETTLEMENT_VALUES = {
  AWAITING_PAYMENT: 'Awaiting Payment Choice',
  PAID: 'Paid',
  DEFERRED: 'Deferred to Next Installment',
  REFUNDED: 'Refunded',
  CANCELLED: 'Cancelled',
};

const DRAFT_VALUES = {
  ACTIVE: 'Draft',
  READY_FOR_REVIEW: 'Ready for Student Review',
  FINALIZED: 'Processed',
};

async function run(label, model, filter, update) {
  const count = await model.collection.countDocuments(filter);
  if (!DRY_RUN && count > 0) await model.collection.updateMany(filter, update);
  console.log(`${label}: ${count} document(s)${DRY_RUN ? ' (dry run)' : ''}`);
}

async function migrate() {
  await mongoose.connect(config.MONGO_URI);

  await run('Student "Not Assigned" -> null', Student, { workflowStatus: 'Not Assigned' }, { $set: { workflowStatus: null } });
  await run('Student "Not Opened" -> "Not Started"', Student, { workflowStatus: 'Not Opened' }, { $set: { workflowStatus: 'Not Started' } });

  await run(
    'SlotChangeRequest "Expired" -> "Rejected"',
    SlotChangeRequest,
    { status: 'Expired' },
    { $set: { status: 'Rejected', advisorResponse: 'Expired: advising deadline passed' } }
  );

  for (const [from, to] of Object.entries(SETTLEMENT_VALUES)) {
    await run(`ExtraHoursRequest settlementStatus ${from} -> "${to}"`, ExtraHoursRequest, { settlementStatus: from }, { $set: { settlementStatus: to } });
  }
  await run('ExtraHoursRequest UNSETTLED (approved) -> "Awaiting Payment Choice"', ExtraHoursRequest, { settlementStatus: 'UNSETTLED', status: 'APPROVED' }, { $set: { settlementStatus: 'Awaiting Payment Choice' } });
  await run('ExtraHoursRequest UNSETTLED (other) -> null', ExtraHoursRequest, { settlementStatus: 'UNSETTLED' }, { $set: { settlementStatus: null } });

  for (const [from, to] of Object.entries(DRAFT_VALUES)) {
    await run(`DraftSchedule status ${from} -> "${to}"`, DraftSchedule, { status: from }, { $set: { status: to } });
  }

  if (!DRY_RUN) {
    const advisingStudents = await Student.find({ studentType: 'ADVISING' });
    for (const student of advisingStudents) await refreshWorkflowStatus(student);
    console.log(`Recalculated workflow status for ${advisingStudents.length} advising student(s)`);
  }

  await mongoose.disconnect();
}

migrate().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
