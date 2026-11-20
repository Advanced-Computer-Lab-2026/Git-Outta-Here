// Requirements: 28, 29, 30 — seed helper

const mongoose = require('mongoose');
const ScheduleTemplate = require('../../models/ScheduleTemplate');
const ProcessedSchedule = require('../../models/ProcessedSchedule');
const config = require('../../config/env');
const { buildSlotIndex, linkSlots } = require('../../utils/slotLinking');

/**
 * One-off fix for databases seeded before slots were linked.
 *
 * Seeded schedule templates and processed schedules held display copies of their slots with no
 * `slotId`, so seats couldn't be counted ("No seat limit"), and a template whose slots pointed at
 * deleted CourseSlots always looked full. This links every slot that is missing a `slotId`, or
 * points at a slot that no longer exists, to its CourseSlot by term + course code + type + group.
 *
 * Seat counters (CourseSlot.assignedCount) are NOT changed: the seed's counts already include the
 * seeded students, and other features (advising) hold seats too.
 *
 * Safe to run more than once: already-linked slots are left as they are.
 *
 * Usage:
 *   node seed/scripts/linkTemplateSlots.js            # apply
 *   node seed/scripts/linkTemplateSlots.js --dry-run  # report only
 */

const dryRun = process.argv.includes('--dry-run');

async function linkCollection(Model, label, index) {
  const docs = await Model.find().select('term slots').lean();
  let docsChanged = 0;
  let slotsLinked = 0;
  let slotsUnmatched = 0;
  const writes = [];

  for (const doc of docs) {
    const { slots, linked, unmatched } = linkSlots(doc.slots, doc.term, index);
    slotsUnmatched += unmatched;
    if (!linked) continue;
    docsChanged += 1;
    slotsLinked += linked;
    writes.push({ updateOne: { filter: { _id: doc._id }, update: { $set: { slots } } } });
  }

  if (writes.length && !dryRun) await Model.bulkWrite(writes);
  console.log(
    `${label}: ${docs.length} checked, ${docsChanged} ${dryRun ? 'would change' : 'updated'}, ` +
    `${slotsLinked} slots linked, ${slotsUnmatched} slots with no matching course slot`
  );
}

async function main() {
  await mongoose.connect(config.MONGO_URI);
  try {
    const terms = [
      ...new Set([
        ...(await ScheduleTemplate.distinct('term')),
        ...(await ProcessedSchedule.distinct('term')),
      ]),
    ].filter(Boolean);
    const index = await buildSlotIndex(terms);
    console.log(`${dryRun ? '[dry run] ' : ''}Terms: ${terms.join(', ')} · ${index.ids.size} course slots indexed`);

    await linkCollection(ScheduleTemplate, 'Schedule templates', index);
    await linkCollection(ProcessedSchedule, 'Processed schedules', index);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
