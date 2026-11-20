// Requirements: 118 — probation evaluation

const mongoose = require('mongoose');
const AcademicTerm = require('../models/AcademicTerm');
const Student = require('../models/Student');
const probationService = require('../services/probationService');
const { successResponse, errorResponse } = require('../utils/response');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolve the target term from, in order: `termId`, `term` (name), or the
 * currently ACTIVE term. Keeping this in one place means the endpoint and the
 * scheduler always evaluate the same document shape.
 */
async function resolveTerm({ termId, termName } = {}) {
  if (termId) {
    if (!mongoose.isValidObjectId(termId)) {
      return { badRequest: 'termId is not a valid id' };
    }
    const term = await AcademicTerm.findById(termId);
    return term ? { term } : { notFound: true };
  }

  if (termName) {
    const exact = escapeRegex(String(termName).trim()).replace(/\s+/g, '\\s+');
    const term = await AcademicTerm.findOne({
      name: { $regex: `^${exact}$`, $options: 'i' },
    });
    return term ? { term } : { notFound: true };
  }

  const term = await AcademicTerm.findOne({ status: 'ACTIVE' }).sort({ termStart: -1 });
  return term ? { term } : { notFound: true };
}

/**
 * POST /api/probation/evaluate
 *
 * Body (all optional):
 *   { "termId": "<id>" }          evaluate a specific term by id
 *   { "term": "Winter 2026" }     evaluate a specific term by name
 *   { "dryRun": true }            compute only — no writes, no email, no bell
 *
 * With no term selector, the currently ACTIVE term is used.
 */
// Req. 118
exports.evaluate = async (req, res, next) => {
  try {
    const body = req.body || {};
    const dryRun = body.dryRun === true || body.dryRun === 'true';

    const resolved = await resolveTerm({ termId: body.termId, termName: body.term });
    if (resolved.badRequest) return errorResponse(res, resolved.badRequest, 400);
    if (!resolved.term) {
      return errorResponse(
        res,
        'Academic term not found. Create it first or pass a valid term/termId.',
        404
      );
    }

    const summary = await probationService.evaluateTerm({
      term: resolved.term,
      dryRun,
    });

    return successResponse(
      res,
      summary,
      dryRun ? 'Probation evaluation dry-run completed' : 'Probation evaluation completed'
    );
  } catch (err) {
    if (err.statusCode) return errorResponse(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * GET /api/probation/status
 *
 * Observability for coordinators/administrators: which terms have been
 * evaluated, which finished terms are still pending, and the current
 * probation streak of every active advising student.
 */
// Req. 118
exports.getStatus = async (req, res, next) => {
  try {
    const now = new Date();

    const [terms, students] = await Promise.all([
      AcademicTerm.find().sort({ termStart: -1 }).lean(),
      Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' })
        .populate({ path: 'user', select: 'fullName email' })
        .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } })
        .lean(),
    ]);

    const probationStudents = students
      .filter((s) => s.academicStanding === 'PROBATION')
      .map((s) => {
        const history = s.academicStandingHistory || [];
        const latestOrdinal = history.reduce(
          (max, entry) => Math.max(max, Number(entry?.termOrdinal) || 0),
          0
        );

        const { streak, streakStartOrdinal } = latestOrdinal
          ? probationService.computeProbationStreak(history, latestOrdinal)
          : { streak: 0, streakStartOrdinal: null };

        return {
          studentId: s.studentId,
          fullName: s.user?.fullName || null,
          email: s.user?.email || null,
          advisor: s.advisor?.user?.fullName || null,
          gpa: Number.isFinite(Number(s.gpa)) ? Number(s.gpa) : null,
          streak,
          streakStartOrdinal,
          lastEvaluatedTerm: latestOrdinal
            ? probationService.termNameFromOrdinal(latestOrdinal)
            : null,
          // Per-channel delivery stamps, so ops can spot "email ok, bell missing".
          warningEmailSentAt: s.probationWarning?.email?.lastSentAt || null,
          warningEmailTerm: s.probationWarning?.email?.lastTermName || null,
          warningNotificationSentAt: s.probationWarning?.notification?.lastSentAt || null,
        };
      });

    return successResponse(
      res,
      {
        now,
        terms: terms.map((t) => ({
          id: String(t._id),
          name: t.name,
          status: t.status,
          termEnd: t.termEnd,
          probationEvaluatedAt: t.probationEvaluatedAt || null,
          probationEvaluatedCount: t.probationEvaluatedCount || 0,
        })),
        pendingTerms: terms
          .filter((t) => t.termEnd && t.termEnd <= now && !t.probationEvaluatedAt)
          .map((t) => t.name),
        probationStudents,
      },
      'Probation status fetched'
    );
  } catch (err) {
    next(err);
  }
};