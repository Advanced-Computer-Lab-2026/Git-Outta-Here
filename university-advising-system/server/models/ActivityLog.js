const mongoose = require('mongoose');

const ScheduleSlotSnapshotSchema = new mongoose.Schema({
  courseCode: String,
  courseName: String,
  componentType: String,
  groupNumber: mongoose.Schema.Types.Mixed,
  day: String,
  startTime: String,
  endTime: String,
  room: String,
  instructor: String,
}, { _id: false });

const ScheduleSnapshotSchema = new mongoose.Schema({
  term: String,
  studyGroup: String,
  slots: { type: [ScheduleSlotSnapshotSchema], default: [] },
}, { _id: false });
/**
 * ============================================================================
 * PURPOSE:
 * ============================================================================
 * This collection stores an audit trail of schedule changes. 
 * 
 * An entry is ONLY created automatically by the backend whenever an Advisor 
 * or Coordinator does one of two things:
 *   1. Processes (finalizes) a student's advising schedule.
 *   2. Reopens a processed schedule (which requires a written reason).
 * 
 * HOW TO USE IT:
 * - The frontend NEVER creates entries here. It only reads them.
 * - We use Foreign Keys (`userId` and `studentId`) instead of copying names 
 *   into this table. When fetching the data, use `.populate()` to pull the 
 *   staff member's fullName/email/role and the student's university ID.
 * 
 * WHAT IT LOOKS LIKE POPULATED:
 * {
 *   action: "REOPENED",
 *   scheduleVersion: 2,
 *   actionDate: "2023-10-24T14:30:00.000Z",
 *   reopeningReason: "Student dropped CS101",
 *   userId: { fullName: "Jane Doe", email: "jane@guc.edu.eg", role: "COORDINATOR" },
 *   studentId: { studentId: "55-1234", user: { fullName: "John Student" } }
 * }
 * ============================================================================
 */

const ScheduleActivityLogSchema = new mongoose.Schema(
  {
    // 1. The Student (FK pointing to the Student collection)
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true,  
    },
    
    // 2. The Action
    action: {
      type: String,
      enum: ['PROCESSED', 'REOPENED'],
      required: true,
      index: true, // For Req 124: Filter by action type
    },
    
    // 3. The Version
    scheduleVersion: {
      type: Number,
      required: true,
      min: 1,
    },

    // 4. The Staff Member (FK pointing to the User collection)
    // Since Coordinators and Advisors are Users, we link to User.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // For Req 125: Search by staff name/email
    },

    // 5. Date and Time
    actionDate: {
      type: Date,
      default: Date.now,
      required: true,
      index: true, // For Req 124: Filter by date range
    },

    // 6. Reopening Reason (Req 82 / Req 123)
    reopeningReason: {
      type: String,
      default: null,
      required: function () {
        return this.action === 'REOPENED';
      },
    },
    // Keep the schedule as it was at this action, even after later edits.
    scheduleSnapshot: { type: ScheduleSnapshotSchema, default: undefined },
  },
  { timestamps: true }
);

// Composite index for filtering by action type + date range (Req 124)
ScheduleActivityLogSchema.index({ action: 1, actionDate: -1 });

module.exports = mongoose.model('ScheduleActivityLog', ScheduleActivityLogSchema);