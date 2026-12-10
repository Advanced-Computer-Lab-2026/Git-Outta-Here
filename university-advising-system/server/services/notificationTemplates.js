// Requirements: 117–121, 131, 134, 140–148, 150–154 — notification message builders

/**
 * Reqs 117 / 119 / 120 / 121 — notification copy.
 *
 * Every builder is a pure function returning
 *   { type, title, message, metadata: { event, ... } }
 * so the wording can be unit-tested without a database, and senders never
 * hand-roll strings (which is how notifications drift apart).
 *
 * Privacy rule: messages may mention groups, course codes and amounts, but
 * never another student's name or student id.
 */

const { TYPE, EVENT } = require('../utils/notificationEvents');

const money = (amount) => `EGP ${Number(amount || 0).toLocaleString('en-US')}`;

const pluralHours = (hours) => `${hours} extra credit ${Number(hours) === 1 ? 'hour' : 'hours'}`;

const formatGroups = (groups = []) => {
  const list = (Array.isArray(groups) ? groups : [groups]).filter(Boolean);
  if (!list.length) return 'another group';
  if (list.length === 1) return `group ${list[0]}`;
  return `groups ${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}`;
};

const ORDINALS = Object.freeze([
  '', 'first', 'second', 'third', 'fourth', 'fifth',
  'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
]);
const ordinalWord = (n) => ORDINALS[n] || `${n}th`;

function build(type, event, title, message, metadata = {}) {
  return { type, event, title, message, metadata: { ...metadata, event } };
}

// ── Group-based schedule swaps (normal students) ──────────────────────────────

const swapRequestOpened = ({ requesterGroup, desiredGroups, term }) =>
  build(
    TYPE.SWAP_REQUEST,
    EVENT.OPEN,
    'Your group swap request is open',
    `Your request to move from group ${requesterGroup} to ${formatGroups(desiredGroups)} in ${term} is now visible to students with a matching schedule.`,
    { requesterGroup, desiredGroups, term }
  );

const swapRequestAvailable = ({ requesterGroup, desiredGroups, term }) =>
  build(
    TYPE.SWAP_REQUEST,
    EVENT.OPEN,
    'A group swap matches your open request',
    `A student in group ${requesterGroup} is looking to move to ${formatGroups(desiredGroups)} in ${term}, which matches your open swap request.`,
    { requesterGroup, desiredGroups, term }
  );

const swapCompleted = ({ newGroup, previousGroup, term }) =>
  build(
    TYPE.SWAP_REQUEST,
    EVENT.COMPLETED,
    'Your schedule swap is complete',
    `Your whole-group swap for ${term} is complete. You moved from group ${previousGroup} to group ${newGroup}.`,
    { newGroup, previousGroup, term }
  );

// ── Advising schedule lifecycle (advising students) ──────────────────────────

const scheduleReadyForReview = ({ term }) =>
  build(
    TYPE.SCHEDULE,
    EVENT.READY_FOR_REVIEW,
    'Your advising schedule is ready for review',
    `Your ${term} schedule has been marked Ready for Student Review. Review it and submit any slot-change requests before it is processed.`,
    { term }
  );

const scheduleProcessed = ({ term }) =>
  build(
    TYPE.SCHEDULE,
    EVENT.PROCESSED,
    'Your advising schedule has been processed',
    `Your ${term} schedule is finalized and your registration is complete. Open your schedule to see the final timetable.`,
    { term }
  );

const scheduleReopened = ({ term, reason }) =>
  build(
    TYPE.SCHEDULE,
    EVENT.REOPENED,
    'Your advising schedule was reopened',
    `Your ${term} schedule was reopened for adjustments. Reason: ${reason}. It will be hidden until it is validated and marked ready for review again.`,
    { term, reason }
  );

// ── Slot-change decisions (advising students) ────────────────────────────────

const slotChangeApproved = ({ courseCode, componentType, slot }) => {
  const when = slot
    ? ` New slot: ${slot.day} ${slot.startTime}-${slot.endTime}${slot.room ? `, room ${slot.room}` : ''}.`
    : '';
  return build(
    TYPE.SLOT_CHANGE,
    EVENT.APPROVED,
    'Slot-change request approved',
    `Your ${String(componentType).toLowerCase()} slot change for ${courseCode} was approved.${when}`,
    { courseCode, componentType }
  );
};

const slotChangeRejected = ({ courseCode, componentType, note }) =>
  build(
    TYPE.SLOT_CHANGE,
    EVENT.REJECTED,
    'Slot-change request rejected',
    `Your ${String(componentType).toLowerCase()} slot change for ${courseCode} was rejected.${note ? ` Note: ${note}` : ''}`,
    { courseCode, componentType }
  );

// ── Advisor-facing events (Req. 119) ─────────────────────────────────────────

const advisorAssignedStudent = ({ studentId }) =>
  build(
    TYPE.ADVISOR_ASSIGNED,
    EVENT.ASSIGNED,
    'New advising student assigned',
    `Student ${studentId || 'unknown'} has been assigned to you as an advising student.`,
    { studentId: studentId || null }
  );

const advisorSlotChangeSubmitted = ({ studentId, courseCode, componentType, currentGroup }) =>
  build(
    TYPE.SLOT_CHANGE,
    EVENT.SUBMITTED,
    'New slot-change request from your advisee',
    `Student ${studentId || 'unknown'} submitted a ${String(componentType).toLowerCase()} slot-change request for ${courseCode} (current group ${currentGroup}).`,
    { studentId: studentId || null, courseCode, componentType, currentGroup }
  );

const advisorSlotChangeWithdrawn = ({ studentId, courseCode, componentType, currentGroup }) =>
  build(
    TYPE.SLOT_CHANGE,
    EVENT.WITHDRAWN,
    'Slot-change request withdrawn by your advisee',
    `Student ${studentId || 'unknown'} withdrew the ${String(componentType).toLowerCase()} slot-change request for ${courseCode} (current group ${currentGroup}).`,
    { studentId: studentId || null, courseCode, componentType, currentGroup }
  );

// The student paid for (or deferred) extra hours, so their courses were added to the draft. A processed
// schedule is locked: the advisor reopens it to pick the slots.
const advisorPaidCoursesAdded = ({ studentId, courseCodes = [], term, processed }) => {
  const added = `${courseCodes.join(', ')} ${courseCodes.length === 1 ? 'was' : 'were'} added to the ${term ? `${term} ` : ''}draft`;
  return build(
    TYPE.EXTRA_HOURS,
    EVENT.PAID,
    processed ? 'Reopen a processed schedule for paid extra hours' : 'Paid extra-hours courses added to a draft',
    processed
      ? `Student ${studentId || 'unknown'} paid for extra hours. ${added}, but the schedule is processed. Reopen it to pick the slots.`
      : `Student ${studentId || 'unknown'} paid for extra hours. ${added}. Pick the slots in the schedule builder.`,
    { studentId: studentId || null, courseCodes, term: term || null, processed: Boolean(processed) }
  );
};

// ── Coordinator-facing action requests (Req. 120) ────────────────────────────

const coordinatorGraduationPlanSubmitted = ({ studentId, advisorName, termCount }) =>
  build(
    TYPE.GRADUATION_PLAN,
    EVENT.SUBMITTED,
    'Graduation plan awaiting review',
    `Student ${studentId || 'unknown'} submitted a graduation plan` +
      (termCount ? ` covering ${termCount} ${Number(termCount) === 1 ? 'term' : 'terms'}` : '') +
      (advisorName ? ` prepared by advisor ${advisorName}` : '') +
      '. Review it and accept or reject the plan.',
    { studentId: studentId || null, advisorName: advisorName || null, termCount: termCount || null }
  );

const coordinatorExitExamSubmitted = ({ studentId, advisorName, courseCode }) =>
  build(
    TYPE.EXIT_EXAM,
    EVENT.SUBMITTED,
    'Exit-exam request awaiting review',
    `Student ${studentId || 'unknown'} requested an exit exam for ${courseCode}` +
      (advisorName ? ` through advisor ${advisorName}` : '') +
      '. Review the reason and approve or reject it.',
    { studentId: studentId || null, advisorName: advisorName || null, courseCode }
  );

const coordinatorMandatoryRemovalSubmitted = ({ studentId, advisorName, courseCode }) =>
  build(
    TYPE.MANDATORY_REMOVAL,
    EVENT.SUBMITTED,
    'Mandatory-course removal awaiting review',
    `Student ${studentId || 'unknown'} requested removal of mandatory course ${courseCode}` +
      (advisorName ? ` through advisor ${advisorName}` : '') +
      '. Review the request and approve or reject it.',
    { studentId: studentId || null, advisorName: advisorName || null, courseCode }
  );

const coordinatorExtraHoursSubmitted = ({ studentId, advisorName, hours }) =>
  build(
    TYPE.EXTRA_HOURS,
    EVENT.SUBMITTED,
    'Extra-hours request awaiting review',
    `Student ${studentId || 'unknown'} requested ${pluralHours(hours)}` +
      (advisorName ? ` through advisor ${advisorName}` : '') +
      '. Review the eligibility checks and itemized cost, then approve or reject it.',
    { studentId: studentId || null, advisorName: advisorName || null, hours }
  );

const coordinatorRefundReversalRequested = ({ studentId, amount, settlementStatus }) => {
  const deferred = String(settlementStatus).toUpperCase().startsWith('DEFERRED');
  return build(
    TYPE.REFUND,
    EVENT.REVERSAL_REQUESTED,
    'Financial reversal requires action',
    `Student ${studentId || 'unknown'} cancelled a settled extra-hours request of ${money(amount)}. ` +
      (deferred
        ? 'Cancel the unpaid deferred charge from the extra-hours financial records.'
        : 'Refund the paid amount to the student wallet from the extra-hours financial records.'),
    { studentId: studentId || null, amount, settlementStatus }
  );
};

// ── Advisor / coordinator deadline reminders (Req. 121) ──────────────────────

/**
 * Req. 121 — reminder for an assigned advising schedule that remains open before
 * the term's advising deadline. Sent to the assigned advisor (or, when the
 * advising student has no advisor, fanned out to the active coordinators) as a
 * mail + in-app notification pair.
 */
const advisorDeadlineReminder = ({ studentId, term, advisorName, daysBefore }) =>
  build(
    TYPE.ADVISOR_DEADLINE_REMINDER,
    EVENT.REMINDER,
    'Advising deadline approaching',
    `Student ${studentId || 'unknown'} still has an open advising schedule for ${term || 'the current term'}. ` +
      `The advising deadline is approaching${daysBefore ? ` in ${daysBefore} day(s)` : ''} — please review and finalize the schedule before it passes.`,
    { studentId: studentId || null, term: term || null, advisorName: advisorName || null, daysBefore: daysBefore || null }
  );

// ── Extra hours (advising students) ──────────────────────────────────────────

const extraHoursApproved = ({ hours }) =>
  build(
    TYPE.EXTRA_HOURS,
    EVENT.APPROVED,
    'Extra-hours request approved',
    `Your request for ${pluralHours(hours)} was approved. Choose a settlement option to activate the hours.`,
    { hours }
  );

const extraHoursRejected = ({ hours, note }) =>
  build(
    TYPE.EXTRA_HOURS,
    EVENT.REJECTED,
    'Extra-hours request rejected',
    `Your request for ${pluralHours(hours)} was rejected.${note ? ` Note: ${note}` : ''}`,
    { hours }
  );

// ── Money (either student type) ──────────────────────────────────────────────

const paymentCompleted = ({ amount, method, last4 }) => {
  const via = String(method).toUpperCase() === 'WALLET'
    ? 'your wallet'
    // The card's last four digits appear only on the receipt PDF.
    : 'your card';
  return build(
    TYPE.PAYMENT,
    EVENT.PAID,
    'Payment received',
    `Your extra-hours payment of ${money(amount)} was successful via ${via}. Your approved hours are now active.`,
    { amount, method, last4: last4 || null }
  );
};

const deferredChargeCreated = ({ amount, reference }) =>
  build(
    TYPE.DEFERRED_CHARGE,
    EVENT.DEFERRED,
    'Extra-hours fee deferred',
    `Your extra-hours fee of ${money(amount)} has been deferred to your next university installment${reference ? ` (reference ${reference})` : ''}. Your approved hours are now active.`,
    { amount, reference: reference || null }
  );

const refundProcessed = ({ amount, mode }) => {
  const cancelled = String(mode).toUpperCase() === 'DEFERRED_CANCEL';
  return build(
    TYPE.REFUND,
    cancelled ? EVENT.CANCELLED : EVENT.REFUNDED,
    cancelled ? 'Deferred charge cancelled' : 'Refund processed',
    cancelled
      ? `Your deferred extra-hours charge of ${money(amount)} was cancelled and the related courses were removed from your schedule.`
      : `A refund of ${money(amount)} was credited to your wallet and the related courses were removed from your schedule.`,
    { amount, mode }
  );
};

// ── Graduation plans and exit exams (advising students) ──────────────────────

const graduationPlanAccepted = ({ note }) =>
  build(
    TYPE.GRADUATION_PLAN,
    EVENT.ACCEPTED,
    'Graduation plan accepted',
    `Your graduation plan was accepted by the coordinator.${note ? ` Note: ${note}` : ''}`,
    { note: note || null }
  );

const graduationPlanRejected = ({ note }) =>
  build(
    TYPE.GRADUATION_PLAN,
    EVENT.REJECTED,
    'Graduation plan rejected',
    `Your graduation plan was rejected.${note ? ` Reason: ${note}` : ' Contact your advisor to revise it.'}`,
    { note: note || null }
  );

const exitExamApproved = ({ courseCode }) =>
  build(
    TYPE.EXIT_EXAM,
    EVENT.APPROVED,
    'Exit-exam request approved',
    `Your exit-exam request for ${courseCode} was approved.`,
    { courseCode }
  );

const exitExamRejected = ({ courseCode, note }) =>
  build(
    TYPE.EXIT_EXAM,
    EVENT.REJECTED,
    'Exit-exam request rejected',
    `Your exit-exam request for ${courseCode} was rejected.${note ? ` Note: ${note}` : ''}`,
    { courseCode }
  );

// ── Academic probation (advising students, Req. 118) ─────────────────────────

/**
 * Req. 118 (interpretation B): fires on the 2nd consecutive probation term
 * and on every consecutive probation term after that, until the student
 * returns to good standing. `streak` is the length of the current streak
 * (defaults to 2 so existing callers keep working).
 */
const probationWarning = ({ term, nextTerm, gpa, advisorName, streak = 2 }) =>
  build(
    TYPE.PROBATION_WARNING,
    EVENT.WARNING,
    `You have been on academic probation for ${streak} consecutive semesters`,
    `You remained on academic probation in ${term}, your ${ordinalWord(streak)} consecutive semester on probation. ` +
      `If you do not return to good academic standing during ${nextTerm}, you may be exposed to ` +
      `termination from the university.` +
      (advisorName
        ? ` Contact your advisor ${advisorName} to plan how to recover.`
        : ' Contact your advisor to plan how to recover.'),
    { term, nextTerm, gpa, streak, advisorName: advisorName || null }
  );

/**
 * Dispatcher used by the graduation-plan decision endpoint.
 * Kept as one entry point so the endpoint owner only wires a single call.
 */
const graduationPlanDecision = ({ status, note }) =>
  String(status).toUpperCase() === 'ACCEPTED'
    ? graduationPlanAccepted({ note })
    : graduationPlanRejected({ note });

// ── Summer term (Reqs. 131, 134, 140–148) ───────────────────────────────────

const dateTime = (value) => new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
}).format(new Date(value));

const summerVotingOpened = ({ term, deadline }) =>
  build(TYPE.SUMMER_VOTING, EVENT.OPEN, `${term} voting is open`,
    `Voting for ${term} courses is open until ${dateTime(deadline)}. Open Summer Voting to choose the courses you would like to take.`,
    { term });

const summerVotingReminder = ({ term, deadline }) =>
  build(TYPE.SUMMER_VOTING, EVENT.REMINDER, `${term} voting closes soon`,
    `Voting for ${term} courses closes on ${dateTime(deadline)}. You can cast or change your vote until then.`,
    { term });

const summerVotingEndedAdmin = ({ term }) =>
  build(TYPE.SUMMER_VOTING, EVENT.COMPLETED, `${term} voting has ended`,
    `Review the ${term} vote totals in Course Offerings and publish the qualified courses to open registration.`,
    { term });

const summerVotingEndedCoordinator = ({ term }) =>
  build(TYPE.SUMMER_VOTING, EVENT.COMPLETED, `${term} voting has ended`,
    `The ${term} vote totals are available in Summer Courses.`,
    { term });

const summerRegistrationOpened = ({ term, deadline }) =>
  build(TYPE.SUMMER_REGISTRATION, EVENT.OPEN, `${term} registration is open`,
    `${term} courses are published. Register and pay before ${dateTime(deadline)} in Summer Courses.`,
    { term });

const summerRegistrationReminder = ({ term, deadline }) =>
  build(TYPE.SUMMER_REGISTRATION, EVENT.REMINDER, `${term} registration closes soon`,
    `Registration for ${term} closes on ${dateTime(deadline)}. Unpaid seats are released at that time.`,
    { term });

const summerRegistrationEnded = ({ term }) =>
  build(TYPE.SUMMER_REGISTRATION, EVENT.COMPLETED, `${term} registration has closed`,
    `Review ${term} enrolment and finalize the offerings in Summer Courses.`,
    { term });

const summerSeatWarning = ({ courseCode, deadline, amount }) =>
  build(TYPE.SUMMER_PAYMENT, EVENT.WARNING, `Pay for ${courseCode} before your seat is released`,
    `Your ${courseCode} seat is held until ${dateTime(deadline)}. Pay ${money(amount)} on the Payments page to keep it.`,
    { courseCode, amount });

const summerSeatReleased = ({ courseCode }) =>
  build(TYPE.SUMMER_REGISTRATION, EVENT.CANCELLED, `Your ${courseCode} seat was released`,
    `The ${courseCode} seat was not paid in time and has been released. You can register again while seats remain.`,
    { courseCode });

const summerSeatOffered = ({ courseCode, deadline }) =>
  build(TYPE.SUMMER_PAYMENT, EVENT.OPEN, `A seat in ${courseCode} is yours to pay`,
    `A seat opened in ${courseCode} and is held for you from the waiting list. Pay for it before ${dateTime(deadline)}.`,
    { courseCode });

const summerPaymentReceived = ({ courseCode, amount, method }) =>
  build(TYPE.SUMMER_PAYMENT, EVENT.PAID, `Payment received for ${courseCode}`,
    `Your ${money(amount)} ${method === 'WALLET' ? 'wallet' : 'card'} payment for ${courseCode} was received.`,
    { courseCode, amount });

const summerLatePaymentCredited = ({ courseCode, amount }) =>
  build(TYPE.SUMMER_PAYMENT, EVENT.REFUNDED, `${courseCode} payment returned to your wallet`,
    `Your card payment for ${courseCode} arrived after the seat was no longer held, so ${money(amount)} was added to your wallet.`,
    { courseCode, amount });

const summerCourseCancelled = ({ courseCode, term, refunded }) =>
  build(TYPE.SUMMER_REGISTRATION, EVENT.CANCELLED, `${courseCode} was cancelled for ${term}`,
    `${courseCode} did not reach its minimum enrolment and was cancelled.${refunded ? ` ${money(refunded)} was refunded to your wallet.` : ' Nothing was charged.'}`,
    { courseCode, term, refunded: refunded || 0 });

const summerScheduleFinalized = ({ term }) =>
  build(TYPE.SUMMER_REGISTRATION, EVENT.PROCESSED, `Your ${term} schedule is finalized`,
    `Your ${term} schedule is finalized. It appears in Weekly Schedule while ${term} is the active term; Summer Courses lists it at any time.`,
    { term });

const summerRequestSubmitted = ({ studentId, courseCode }) =>
  build(TYPE.EXTRA_HOURS, EVENT.SUBMITTED, 'New add summer course request',
    `Student ${studentId} asked to take ${courseCode} above the Summer credit-hour limit. Forward or decline it in Extra Hours Requests.`,
    { studentId, courseCode });

const summerRequestForwarded = ({ studentId, courseCode }) =>
  build(TYPE.EXTRA_HOURS, EVENT.SUBMITTED, 'Add summer course request awaiting review',
    `Student ${studentId}'s request to take ${courseCode} above the Summer credit-hour limit was forwarded by the advisor.`,
    { studentId, courseCode });

const summerRequestDecided = ({ courseCode, approved, note }) =>
  build(TYPE.SUMMER_REGISTRATION, approved ? EVENT.APPROVED : EVENT.REJECTED,
    `Add summer course request ${approved ? 'approved' : 'rejected'}`,
    approved
      ? `You may now register for ${courseCode} above the Summer credit-hour limit in Summer Courses.`
      : `Your request to take ${courseCode} above the Summer credit-hour limit was rejected.${note ? ` Note: ${note}` : ''}`,
    { courseCode });

// ── Office hours and coordinator meetings (Reqs. 150–154) ────────────────────

// `where` is the sentence that says how to attend: the office, or the Google Meet link.
const meetingBooked = ({ name, when, mode, reason, where }) =>
  build(TYPE.MEETING, EVENT.BOOKED, 'Meeting booked', `${name} booked an ${mode} meeting on ${when}. Reason: ${reason}. ${where}`);

const meetingBookingConfirmed = ({ name, when, mode, where }) =>
  build(TYPE.MEETING, EVENT.BOOKED, 'Your meeting is booked', `Your ${mode} meeting with ${name} on ${when} is booked. ${where}`);

const meetingCancelled = ({ name, when, reason }) =>
  build(TYPE.MEETING, EVENT.CANCELLED, 'Meeting cancelled',
    `The meeting with ${name} on ${when} was cancelled.${reason ? ` Reason: ${reason}` : ''}`);

const meetingRescheduled = ({ name, previous, when, mode, where }) =>
  build(TYPE.MEETING, EVENT.RESCHEDULED, 'Meeting rescheduled',
    `${name} moved your meeting of ${previous}. It is now ${mode} on ${when}. ${where}`);

const meetingModeSwitched = ({ name, when, mode, where }) =>
  build(TYPE.MEETING, EVENT.SWITCHED, 'Meeting mode switched', `${name} switched your meeting on ${when} to ${mode}. ${where}`);

const meetingChangeClosed = ({ name, when }) =>
  build(TYPE.MEETING, EVENT.WITHDRAWN, 'Meeting change closed',
    `Changes no longer wait for approval, so your pending request about your meeting with ${name} on ${when} was closed. The meeting stays as it was.`);

const meetingReminder = ({ name, when, mode, where }) =>
  build(TYPE.MEETING, EVENT.REMINDER, 'Meeting reminder', `Reminder: your ${mode} meeting with ${name} is on ${when}. ${where}`);

const meetingFollowUps = ({ name, when, count }) =>
  build(TYPE.MEETING, EVENT.FOLLOW_UP, 'New follow-up actions',
    `${name} added ${count} follow-up ${count === 1 ? 'action' : 'actions'} from your meeting on ${when}.`);

const followUpSubmitted = ({ name, text }) =>
  build(TYPE.MEETING, EVENT.FOLLOW_UP_SUBMITTED, 'Follow-up submitted for review', `${name} submitted "${text}".`);


// Req. 190 — the wording depends on whose turn it is.
const FOLLOW_UP_REMINDERS = {
  Open: (name, text, due) => `Reminder: "${text}" from ${name} is due on ${due}.`,
  'Needs Meeting': (name, text, due) => `Reminder: "${text}" is due on ${due}. Book a meeting with ${name} to discuss it.`,
  'Under Review': (name, text, due) => `Reminder: ${name} submitted "${text}", due on ${due}. It is waiting for your review.`,
};
const followUpReminder = ({ name, text, due, status }) =>
  build(TYPE.MEETING, EVENT.REMINDER, 'Follow-up reminder', FOLLOW_UP_REMINDERS[status](name, text, due));

const REVIEWS = {
  accept: ['Follow-up completed', (name, text) => `${name} accepted "${text}".`],
  reject: ['Follow-up rejected', (name, text, next) => `${name} rejected "${text}" and asked instead: "${next}".`],
  meeting: ['Follow-up needs a meeting', (name, text) => `${name} wants to discuss "${text}". Book one of their open times.`],
};

const followUpReviewed = ({ name, text, decision, next, feedback }) => {
  const [title, message] = REVIEWS[decision];
  return build(TYPE.MEETING, EVENT.FOLLOW_UP_REVIEWED, title, `${message(name, text, next)}${feedback ? ` Feedback: ${feedback}` : ''}`);
};

// ── Exam schedules (Reqs. 179, 180, 183) ──────────────────────────────────────

const examTypeName = (examType) => (examType === 'FINAL' ? 'Finals' : 'Midterms');

const examVotingOpened = ({ examType, term, closesAt }) =>
  build(TYPE.EXAM_SCHEDULE, EVENT.OPEN, `${examTypeName(examType)} exam voting has started`,
    `Voting on the ${examTypeName(examType)} exam schedule of ${term} is open${closesAt ? ` until ${dateTime(closesAt)} (Cairo time)` : ''}. Students can open Exams to choose the exams they want to swap.`,
    { examType, term });

const examVotingClosed = ({ examType, term }) =>
  build(TYPE.EXAM_SCHEDULE, EVENT.CLOSED, `${examTypeName(examType)} exam voting has ended`,
    `Voting on the ${examTypeName(examType)} exam schedule of ${term} is closed. The Coordinator now decides which exams to change, then publishes the final schedule.`,
    { examType, term });

const examFinalPublished = ({ examType, term }) =>
  build(TYPE.EXAM_SCHEDULE, EVENT.PUBLISHED, `The final ${examTypeName(examType)} exam schedule is published`,
    `The final ${examTypeName(examType)} exam schedule of ${term} is published. Open Exams to see your exams.`,
    { examType, term });

// ── Food ordering (chef + customer) ──────────────────────────────────────────

const chefNewFoodOrder = ({
  orderNumber,
  customerName,
  itemCount,
  totalAmount,
  fulfillmentType,
  deliveryLocation,
}) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.NEW_ORDER,
    'New food order received',
    `${customerName || 'A customer'} placed order ${orderNumber} · ` +
      `${itemCount} item${itemCount === 1 ? '' : 's'} · ${money(totalAmount)} · ` +
      `${String(fulfillmentType).toUpperCase() === 'DELIVERY' ? 'Delivery' : 'Pickup'}` +
      `${deliveryLocation ? ` to ${deliveryLocation}` : ''}. ` +
      `Open Live Orders to accept it.`,
    {
      orderNumber,
      customerName: customerName || null,
      itemCount,
      totalAmount,
      fulfillmentType,
      deliveryLocation: deliveryLocation || null,
    }
  );

const chefFoodOrderCancelled = ({ orderNumber, customerName, reason }) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.CANCELLED,
    'Food order cancelled by the customer',
    `Order ${orderNumber}${customerName ? ` placed by ${customerName}` : ''} ` +
      `was cancelled before you accepted it.` +
      `${reason ? ` Reason: ${reason}` : ''}`,
    { orderNumber, customerName: customerName || null, reason: reason || null }
  );

const customerFoodOrderAccepted = ({ orderNumber, outletName }) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.ACCEPTED,
    'Your food order was accepted',
    `${outletName || 'The outlet'} accepted order ${orderNumber}. ` +
      `You will be notified when it starts preparing with an estimated ready time.`,
    { orderNumber, outletName: outletName || null }
  );

const customerFoodOrderPreparing = ({
  orderNumber,
  outletName,
  estimatedMinutes,
  estimatedReadyAt,
}) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.PREPARING,
    'Your food order is being prepared',
    `${outletName || 'The outlet'} started preparing order ${orderNumber}. ` +
      `Estimated ready time: ${estimatedMinutes} minute${estimatedMinutes === 1 ? '' : 's'}` +
      `${
        estimatedReadyAt
          ? ` (around ${new Date(estimatedReadyAt).toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
            })})`
          : ''
      }.`,
    {
      orderNumber,
      outletName: outletName || null,
      estimatedMinutes,
      estimatedReadyAt: estimatedReadyAt || null,
    }
  );

const customerFoodOrderReadyForPickup = ({ orderNumber, outletName, deliveryLocation }) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.READY_FOR_PICKUP,
    'Your food order is ready for pickup',
    `Order ${orderNumber} at ${outletName || 'the outlet'} is ready for pickup` +
      `${deliveryLocation ? ` at ${deliveryLocation}` : ''}.`,
    { orderNumber, outletName: outletName || null, deliveryLocation: deliveryLocation || null }
  );

const customerFoodOrderOutForDelivery = ({ orderNumber, outletName, deliveryLocation }) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.OUT_FOR_DELIVERY,
    'Your food order is out for delivery',
    `Order ${orderNumber} from ${outletName || 'the outlet'} is on its way` +
      `${deliveryLocation ? ` to ${deliveryLocation}` : ''}.`,
    { orderNumber, outletName: outletName || null, deliveryLocation: deliveryLocation || null }
  );

const customerFoodOrderCompleted = ({ orderNumber, outletName }) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.COMPLETED,
    'Your food order is complete',
    `Order ${orderNumber} at ${outletName || 'the outlet'} was completed. Thank you.`,
    { orderNumber, outletName: outletName || null }
  );

const customerFoodOrderRejected = ({ orderNumber, outletName, reason, refunded }) =>
  build(
    TYPE.FOOD_ORDER,
    EVENT.REJECTED,
    'Your food order was rejected',
    `${outletName || 'The outlet'} could not fulfil order ${orderNumber}.` +
      `${reason ? ` Reason: ${reason}.` : ''}` +
      `${refunded ? ' The payment was refunded to your original payment method.' : ''}`,
    { orderNumber, outletName: outletName || null, reason: reason || null, refunded: Boolean(refunded) }
  );

module.exports = {
  examVotingOpened,
  examVotingClosed,
  examFinalPublished,
  meetingBooked,
  meetingBookingConfirmed,
  meetingCancelled,
  meetingRescheduled,
  meetingModeSwitched,
  meetingChangeClosed,
  meetingReminder,
  followUpReminder,
  meetingFollowUps,
  followUpSubmitted,
  followUpReviewed,
  summerVotingOpened,
  summerVotingReminder,
  summerVotingEndedAdmin,
  summerVotingEndedCoordinator,
  summerRegistrationOpened,
  summerRegistrationReminder,
  summerRegistrationEnded,
  summerSeatWarning,
  summerSeatReleased,
  summerSeatOffered,
  summerPaymentReceived,
  summerLatePaymentCredited,
  summerCourseCancelled,
  summerScheduleFinalized,
  summerRequestSubmitted,
  summerRequestForwarded,
  summerRequestDecided,
  swapRequestOpened,
  swapRequestAvailable,
  swapCompleted,
  scheduleReadyForReview,
  scheduleProcessed,
  scheduleReopened,
  slotChangeApproved,
  slotChangeRejected,
  advisorAssignedStudent,
  advisorSlotChangeSubmitted,
  advisorSlotChangeWithdrawn,
  advisorPaidCoursesAdded,
  coordinatorGraduationPlanSubmitted,
  coordinatorExitExamSubmitted,
  coordinatorMandatoryRemovalSubmitted,
  coordinatorExtraHoursSubmitted,
  coordinatorRefundReversalRequested,
  advisorDeadlineReminder,
  extraHoursApproved,
  extraHoursRejected,
  paymentCompleted,
  deferredChargeCreated,
  refundProcessed,
  graduationPlanAccepted,
  graduationPlanRejected,
  graduationPlanDecision,
  exitExamApproved,
  exitExamRejected,
  probationWarning,
  chefNewFoodOrder,
  chefFoodOrderCancelled,
  customerFoodOrderAccepted,
  customerFoodOrderPreparing,
  customerFoodOrderReadyForPickup,
  customerFoodOrderOutForDelivery,
  customerFoodOrderCompleted,
  customerFoodOrderRejected,
};