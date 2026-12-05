const mongoose = require('mongoose');

const VotingRound = require('../models/VotingRound');
const SummerRegistration = require('../models/SummerRegistration');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');
const AcademicTerm = require('../models/AcademicTerm');
const Course = require('../models/Course');
const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const notificationService = require('../services/notificationService');
const { successResponse, errorResponse } = require('../utils/response');
const Notification = require('../models/Notification');

const getCairoDate = (dateValue, endOfDay = false) => {
    if (
        typeof dateValue !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)
    ) {
        return new Date(NaN);
    }

    const [year, month, day] = dateValue.split('-').map(Number);

    const hour = endOfDay ? 23 : 0;
    const minute = endOfDay ? 59 : 0;
    const second = endOfDay ? 59 : 0;
    const millisecond = endOfDay ? 999 : 0;

    let utcTime = Date.UTC(
        year,
        month - 1,
        day,
        hour,
        minute,
        second
    );

    const formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    });

    const desiredTime = Date.UTC(
        year,
        month - 1,
        day,
        hour,
        minute,
        second
    );

    for (let i = 0; i < 2; i++) {
        const parts = formatter.formatToParts(new Date(utcTime));
        const values = {};

        parts.forEach(part => {
            values[part.type] = Number(part.value);
        });

        const cairoTimeAsUTC = Date.UTC(
            values.year,
            values.month - 1,
            values.day,
            values.hour,
            values.minute,
            values.second
        );

        utcTime += desiredTime - cairoTimeAsUTC;
    }

    return new Date(utcTime + millisecond);
};
// Find a term using either its MongoDB ID or its name.
const findAcademicTerm = async (value) => {
    if (!value) return null;

    if (mongoose.Types.ObjectId.isValid(value)) {
        const byId = await AcademicTerm.findById(value);
        if (byId) return byId;
    }

    return AcademicTerm.findOne({ name: value });
};

const getRecommendedSemesters = (course) => {
    const semesters = [
        ...(Array.isArray(course.recommendedSemesters)
            ? course.recommendedSemesters
            : []),
        ...(Array.isArray(course.recommendedSemester)
            ? course.recommendedSemester
            : course.recommendedSemester !== undefined &&
                course.recommendedSemester !== null
                ? [course.recommendedSemester]
                : []),
    ];

    return [...new Set(
        semesters
            .map(Number)
            .filter((semester) =>
                Number.isInteger(semester) && semester >= 1 && semester <= 10
            )
    )];
};

const findAdvisingStudent = async (userId) => {
    const student = await Student.findOne({ user: userId });
    if (!student) {
        console.log("No student profile found for User ID:", userId);
        return null;
    }
    if (student.studentType !== 'ADVISING') {
        console.log("Student found, but type is:", student.studentType);
        return null;
    }
    return student;
};
// Send a Coordinator notification once for each Summer event.
const notifyCoordinatorsOnce = async ({
    type,
    title,
    message,
    relatedEntity,
    metadata = {},
}) => {
    try {
        const existingNotification = await Notification.exists({
            type,
            'relatedEntity.kind': relatedEntity.kind,
            'relatedEntity.id': relatedEntity.id,
        });

        if (existingNotification) {
            return;
        }

        await notificationService.notifyCoordinators({
            type,
            title,
            message,
            relatedEntity,
            metadata,
        });
    } catch (error) {
        console.error(`[Summer Notification] ${type} failed:`, error.message);
    }
};
// ============================================
// Summer room and instructor conflict helpers
// ============================================

const summerTimeToMinutes = (time) => {
    const [hours, minutes] = String(time).split(':').map(Number);
    return hours * 60 + minutes;
};

const summerSlotsOverlap = (first, second) => {
    return (
        summerTimeToMinutes(first.startTime) <
            summerTimeToMinutes(second.endTime) &&
        summerTimeToMinutes(second.startTime) <
            summerTimeToMinutes(first.endTime)
    );
};

const getSummerSlotInstructors = (slot, fallbackInstructors = []) => {
    const instructors = slot.instructor
        ? [slot.instructor]
        : fallbackInstructors;

    return instructors
        .map((name) => String(name || '').trim().toLowerCase())
        .filter(Boolean);
};

const findSummerSlotConflict = async ({
    termId,
    slots,
    offeringInstructors = [],
    excludeOfferingId = null,
}) => {
    const days = [...new Set(slots.map((slot) => slot.day))];

    const query = {
        term: termId,
        day: { $in: days },
    };

    if (excludeOfferingId) {
        query.offering = { $ne: excludeOfferingId };
    }

    const existingSlots = await CourseSlot.find(query)
        .populate({
            path: 'offering',
            select: 'instructors publicationStatus',
        });

    const activeExistingSlots = existingSlots.filter(
        (slot) =>
            !slot.offering ||
            slot.offering.publicationStatus !== 'cancelled'
    );

    // Check the submitted slots against each other.
    for (let i = 0; i < slots.length; i += 1) {
        for (let j = i + 1; j < slots.length; j += 1) {
            const first = slots[i];
            const second = slots[j];

            if (
                first.day !== second.day ||
                !summerSlotsOverlap(first, second)
            ) {
                continue;
            }

            const firstRoom = String(first.room || '')
                .trim()
                .toUpperCase();

            const secondRoom = String(second.room || '')
                .trim()
                .toUpperCase();

            if (firstRoom && firstRoom === secondRoom) {
                return `Slots ${i + 1} and ${j + 1} overlap in room ${first.room}`;
            }

            const firstInstructors = getSummerSlotInstructors(
                first,
                offeringInstructors
            );

            const secondInstructors = getSummerSlotInstructors(
                second,
                offeringInstructors
            );

            if (
                firstInstructors.some((name) =>
                    secondInstructors.includes(name)
                )
            ) {
                return `Slots ${i + 1} and ${j + 1} have an instructor schedule conflict`;
            }
        }
    }

    // Check submitted slots against existing offerings.
    for (let i = 0; i < slots.length; i += 1) {
        const newSlot = slots[i];

        const newRoom = String(newSlot.room || '')
            .trim()
            .toUpperCase();

        const newInstructors = getSummerSlotInstructors(
            newSlot,
            offeringInstructors
        );

        for (const existingSlot of activeExistingSlots) {
            if (
                existingSlot.day !== newSlot.day ||
                !summerSlotsOverlap(existingSlot, newSlot)
            ) {
                continue;
            }

            const existingRoom = String(existingSlot.room || '')
                .trim()
                .toUpperCase();

            if (newRoom && newRoom === existingRoom) {
                return `Room ${newSlot.room} is already reserved during this time`;
            }

            const existingInstructors = getSummerSlotInstructors(
                existingSlot,
                existingSlot.offering?.instructors || []
            );

            if (
                newInstructors.some((name) =>
                    existingInstructors.includes(name)
                )
            ) {
                return 'An instructor is already assigned to another slot during this time';
            }
        }
    }

    return null;
};

exports.closeExpiredVotingRounds = async () => {
    const now = new Date();

    const openRounds = await VotingRound.find({ status: 'Open' })
        .select('_id term endDate')
        .lean();

    const expiredRounds = openRounds.filter((round) => {
        const end = new Date(round.endDate);
        return !Number.isNaN(end.getTime()) && end <= now;
    });

    for (const round of expiredRounds) {
        await notifyCoordinatorsOnce({
            type: 'SUMMER_VOTING_ENDED',
            title: 'Summer Voting Round Ended',
            message:
                `The Summer voting round for ${round.term} has reached its deadline. ` +
                'Review the voting results and proceed with Summer offering preparation.',
            relatedEntity: {
                kind: 'VotingRound',
                id: round._id,
            },
            metadata: {
                term: round.term,
                endDate: round.endDate,
            },
        });

        await VotingRound.updateOne(
            {
                _id: round._id,
                status: 'Open',
            },
            {
                $set: { status: 'Closed' },
            }
        );
    }
};
// ============================================
// REQ 130 — Launch Voting Round
// ============================================

exports.launchVotingRound = async (req, res, next) => {
    try {
        await exports.closeExpiredVotingRounds();

        const {
            term,
            startDate,
            endDate,
            candidateCourses,
            minVotes,
        } = req.body;

       if (
    !term ||
    !startDate ||
    !endDate ||
    !Array.isArray(candidateCourses) ||
    candidateCourses.length === 0
) {
    return errorResponse(
        res,
        'term, startDate, endDate and candidateCourses are required',
        400
    );
}

        const academicTerm = await findAcademicTerm(term);

        if (!academicTerm || academicTerm.termType !== 'SUMMER') {
            return errorResponse(res, 'A configured Summer term is required', 400);
        }

   const start = getCairoDate(startDate);
const end = getCairoDate(endDate, true);
        if (
            Number.isNaN(start.getTime()) ||
            Number.isNaN(end.getTime()) ||
            start >= end
        ) {
            return errorResponse(res, 'Invalid voting dates', 400);
        }

        if (
            minVotes !== undefined &&
            (!Number.isInteger(Number(minVotes)) || Number(minVotes) < 1)
        ) {
            return errorResponse(
                res,
                'Minimum votes must be a positive whole number',
                400
            );
        }

        const existing = await VotingRound.findOne({
            term: academicTerm.name,
            status: 'Open',
        });

        if (existing) {
            return errorResponse(
                res,
                'An open voting round already exists for this term',
                409
            );
        }

        const uniqueCourses = [...new Set(candidateCourses.map(String))];

        const validCourses = await Course.countDocuments({
            _id: { $in: uniqueCourses },
        });

        if (validCourses !== uniqueCourses.length) {
            return errorResponse(
                res,
                'One or more candidate courses are invalid',
                400
            );
        }

        const round = await VotingRound.create({
            term: academicTerm.name,
            startDate: start,
            endDate: end,
            candidateCourses: uniqueCourses,
            minVotes: minVotes === undefined ? 10 : Number(minVotes),
            status: 'Open',
        });
        await notifyCoordinatorsOnce({
    type: 'SUMMER_VOTING_CREATED',
    title: 'New Summer Voting Round Created',
    message:
        `The Administrator created a Summer voting round for ${academicTerm.name}. ` +
        `Voting starts ${start.toLocaleDateString()} and ends ${end.toLocaleDateString()}.`,
    relatedEntity: {
        kind: 'VotingRound',
        id: round._id,
    },
    metadata: {
        term: academicTerm.name,
        startDate: start,
        endDate: end,
    },
});

        try {
            await notificationService.notifyAdvisingStudents({
                type: 'SUMMER_VOTING_OPEN',
                title: 'Summer Voting is Open',
                message: `Vote for your preferred Summer courses before ${end.toLocaleDateString()}.`,
                relatedId: round._id,
            });
        } catch (notifyErr) {
            console.error(
                'Summer voting notification failed:',
                notifyErr.message
            );
        }

        return successResponse(res, round, 'Voting round launched', 201);
    } catch (e) {
        next(e);
    }
};

// ============================================
// GET Upcoming or Active Summer Voting Round
// ============================================

exports.getActiveVotingRound = async (req, res, next) => {
    try {
        const student = await findAdvisingStudent(req.user.id);

        if (!student) {
            return errorResponse(
                res,
                'Only advising students can access summer voting',
                403
            );
        }

             await exports.closeExpiredVotingRounds();

       const now = new Date();

const round = await VotingRound.findOne({
    status: 'Open',
    endDate: { $gt: now },
})
    .sort({ startDate: 1, createdAt: -1 })
    .populate('candidateCourses', 'courseCode courseName creditHours')
    .populate('votes.student', '_id')
    .lean();

        if (!round) {
            return successResponse(
                res,
                null,
                'No upcoming or active voting round'
            );
        }

        return successResponse(
            res,
            {
                ...round,
                currentStudentId: student._id,
            },
            'Summer voting round fetched'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// GET All Summer Voting Rounds
// ============================================

exports.getVotingRounds = async (req, res, next) => {
    try {
        const rounds = await VotingRound.find()
            .populate('candidateCourses', 'courseCode courseName creditHours')
            .sort({ createdAt: -1 })
            .lean();

        return successResponse(
            res,
            rounds,
            'Summer voting rounds fetched'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// REQ 131 — Analyze Vote Results
// ============================================

exports.getVotingResults = async (req, res, next) => {
    try {
        const round = await VotingRound.findById(req.params.roundId)
            .populate(
                'candidateCourses',
                'courseCode courseName creditHours major recommendedSemester recommendedSemesters'
            )
            .lean();

        if (!round) {
            return errorResponse(res, 'Voting round not found', 404);
        }

        if (new Date() < new Date(round.endDate)) {
            return errorResponse(
                res,
                'Voting results are available after the voting deadline',
                400
            );
        }

        const counts = {};

        (round.votes || []).forEach((vote) => {
            (vote.votedCourses || []).forEach((courseId) => {
                const key = courseId.toString();
                counts[key] = (counts[key] || 0) + 1;
            });
        });

        const results = round.candidateCourses
            .filter(Boolean)
            .map((course) => {
                const votes = counts[course._id.toString()] || 0;

                return {
                    courseId: course._id,
                    courseCode: course.courseCode,
                    courseName: course.courseName,
                    creditHours: course.creditHours,
                    major: course.major,
                    recommendedSemester: course.recommendedSemester,
                    recommendedSemesters: course.recommendedSemesters,
                    votes,
                    isEligible: votes >= round.minVotes,
                };
            })
            .sort((a, b) => b.votes - a.votes);

        await exports.closeExpiredVotingRounds();

        return successResponse(
            res,
            {
                roundId: round._id,
                term: round.term,
                minVotes: round.minVotes,
                totalVoters: (round.votes || []).length,
                results,
            },
            'Vote results fetched'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// GET Summer Offerings for Advising Students
// ============================================

exports.getPublishedSummerOfferings = async (req, res, next) => {
    try {
        const student = await findAdvisingStudent(req.user.id);

        if (!student) {
            return errorResponse(
                res,
                'Only advising students can view summer offerings',
                403
            );
        }

        const summerTerms = await AcademicTerm.find({
            termType: 'SUMMER',
        }).select('_id name maxSummerCreditHours');

        const termIds = summerTerms.map((term) => term._id);

                   // A round counts as "closed" if its status is Closed OR its endDate has passed.
        // This makes the check independent of the cron job and of the DB type of endDate.
        const now = new Date();
        // Get the LATEST round per term (the current one).
const rounds = await VotingRound.find({
    term: { $in: summerTerms.map(t => t.name) },
}).sort({ createdAt: -1 }).select('_id status endDate term').lean();

// Only keep the most recent round per term name
const latestRoundsByTerm = {};
for (const r of rounds) {
    if (!latestRoundsByTerm[r.term]) {
        latestRoundsByTerm[r.term] = r;
    }
}

// Only include rounds that have actually closed
const closedRoundIds = Object.values(latestRoundsByTerm)
    .filter(r => r.status === 'Closed' || new Date(r.endDate) <= now)
    .map(r => r._id);

const offerings = await CourseOffering.find({
    term: { $in: termIds },
    votingRound: { $in: closedRoundIds },
    publicationStatus: 'published',
    registrationDeadline: { $gt: now },
})
            .populate('course', 'courseCode courseName creditHours prerequisites')
            .populate('term', 'name termType maxSummerCreditHours')
            .sort({ createdAt: -1 })
            .lean();

        const offeringIds = offerings.map((offering) => offering._id);

        const slots = await CourseSlot.find({
            offering: { $in: offeringIds },
        }).lean();

        console.log(
            '[Summer Slot Availability]',
            slots.map((slot) => ({
                offering: slot.offering,
                groupNumber: slot.groupNumber,
                type: slot.type,
                maxCapacity: slot.maxCapacity,
                assignedCount: slot.assignedCount,
                remaining: slot.maxCapacity - slot.assignedCount,
            }))
        );

        const registrations = await SummerRegistration.find({
            slotId: { $in: slots.map((slot) => slot._id) },
        }).select('_id student courseOffering slotId status paymentDeadline');

        console.log(
            '[Summer Slot Registrations]',
            registrations.map((registration) => ({
                registrationId: registration._id,
                student: registration.student,
                slotId: registration.slotId,
                status: registration.status,
                paymentDeadline: registration.paymentDeadline,
            }))
        );

        const allRegistrations = await SummerRegistration.find({
            courseOffering: { $in: offeringIds },
        })
            .select('_id student courseOffering slotId status paymentDeadline')
            .lean();

        console.log(
            '[ALL SUMMER REGISTRATIONS]',
            allRegistrations.map((registration) => ({
                registrationId: registration._id,
                student: registration.student,
                courseOffering: registration.courseOffering,
                slotId: registration.slotId,
                status: registration.status,
                paymentDeadline: registration.paymentDeadline,
            }))
        );

        const offeringsWithSlots = offerings.map((offering) => ({
            ...offering,
            slots: slots.filter(
                (slot) => slot.offering.toString() === offering._id.toString()
            ),
        }));

        return successResponse(
            res,
            offeringsWithSlots,
            'Summer offerings fetched successfully'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// GET Summer Offerings for Coordinator Finalization
// ============================================

exports.getSummerOfferingsForCoordinator = async (req, res, next) => {
    try {
        const academicTerm = await findAcademicTerm(req.params.term);

        if (!academicTerm || academicTerm.termType !== 'SUMMER') {
            return errorResponse(res, 'A valid Summer term is required', 400);
        }

       // ADD THE QUERY LOGIC HERE
        const query = { term: academicTerm._id };
        if (req.query.roundId) {
            query.votingRound = req.query.roundId;
        }

        const offerings = await CourseOffering.find(query)
            .populate('course', 'courseCode courseName creditHours')
            .populate('term', 'name termType')
            .sort({ createdAt: -1 })
            .lean();

        const offeringIds = offerings.map((offering) => offering._id);

        const slots = await CourseSlot.find({
            offering: { $in: offeringIds },
        }).lean();

        const offeringsWithSlots = offerings.map((offering) => ({
            ...offering,
            slots: slots.filter(
                (slot) => slot.offering.toString() === offering._id.toString()
            ),
        }));

        return successResponse(
            res,
            offeringsWithSlots,
            'Summer offerings for finalization fetched successfully'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// REQ 132 — Create Summer Offering
// ============================================

exports.publishOffering = async (req, res, next) => {
    let reservedOfferingId = null;

    try {
        const {
            roundId,
            courseId,
            term,
            minEnrollment,
            price,
            registrationDeadline,
            instructors,
            eligibleGroups,
            slots,
        } = req.body;

        if (
            !roundId ||
            !mongoose.Types.ObjectId.isValid(roundId) ||
            !courseId ||
            !mongoose.Types.ObjectId.isValid(courseId) ||
            !term ||
            minEnrollment === undefined ||
            !Array.isArray(slots) ||
            slots.length === 0
        ) {
            return errorResponse(
                res,
                'Voting round, course, term, minimum enrollment and slots are required',
                400
            );
        }

        if (
            !Number.isInteger(Number(minEnrollment)) ||
            Number(minEnrollment) < 1
        ) {
            return errorResponse(
                res,
                'Minimum enrollment must be a positive whole number',
                400
            );
        }

        if (
            price !== undefined &&
            (!Number.isFinite(Number(price)) || Number(price) < 0)
        ) {
            return errorResponse(
                res,
                'Price must be a valid non-negative amount',
                400
            );
        }

        const academicTerm = await findAcademicTerm(term);

        if (!academicTerm || academicTerm.termType !== 'SUMMER') {
            return errorResponse(res, 'A configured Summer term is required', 400);
        }

        // Verify that this course qualified in the selected voting round.
        const round = await VotingRound.findById(roundId);

        if (!round) {
            return errorResponse(res, 'Voting round not found', 404);
        }

        if (round.term !== academicTerm.name) {
            return errorResponse(
                res,
                'The selected voting round does not belong to this Summer term',
                400
            );
        }

        if (new Date() < new Date(round.endDate)) {
            return errorResponse(
                res,
                'Offerings cannot be created before voting ends',
                400
            );
        }

        const isCandidate = round.candidateCourses.some(
            (id) => id.toString() === courseId.toString()
        );

        if (!isCandidate) {
            return errorResponse(
                res,
                'This course was not included in the selected voting round',
                400
            );
        }

        const voteCount = (round.votes || []).reduce((total, vote) => {
            const voted = (vote.votedCourses || []).some(
                (id) => id.toString() === courseId.toString()
            );

            return total + (voted ? 1 : 0);
        }, 0);

        if (voteCount < round.minVotes) {
            return errorResponse(
                res,
                'This course did not reach the minimum required votes',
                400
            );
        }

        const course = await Course.findById(courseId);

        if (!course) {
            return errorResponse(res, 'Course not found', 404);
        }

        // Validate eligible major/semester groups.
        if (!Array.isArray(eligibleGroups) || eligibleGroups.length === 0) {
            return errorResponse(
                res,
                'At least one eligible major/semester group is required',
                400
            );
        }

        const allowedMajors =
            course.major === 'BOTH'
                ? ['CS', 'DMET']
                : course.major === 'CS' || course.major === 'DMET'
                    ? [course.major]
                    : [];

        if (!allowedMajors.length) {
            return errorResponse(
                res,
                'The course does not have a valid eligible major',
                400
            );
        }

        const recommendedSemesters = getRecommendedSemesters(course);

        const validGroups = eligibleGroups.every((group) => {
            const major = String(group.major || '').toUpperCase();
            const semester = Number(group.semester);

            return (
                allowedMajors.includes(major) &&
                Number.isInteger(semester) &&
                semester >= 1 &&
                semester <= 10 &&
                (
                    recommendedSemesters.length === 0 ||
                    recommendedSemesters.includes(semester)
                )
            );
        });

        if (!validGroups) {
            return errorResponse(
                res,
                'One or more eligible major/semester groups do not match the course requirements',
                400
            );
        }

        // Validate instructors.
        const slotInstructors = slots
            .map((slot) => String(slot.instructor || '').trim())
            .filter(Boolean);

        const offeringInstructors = [
            ...new Set([
                ...(Array.isArray(instructors) ? instructors : []),
                ...slotInstructors,
            ].map((name) => String(name).trim()).filter(Boolean)),
        ];

        if (!offeringInstructors.length) {
            return errorResponse(
                res,
                'At least one instructor is required',
                400
            );
        }

        // Validate every schedule slot before creating anything.
        const timePattern = CourseSlot.TIME_REGEX;
        let totalCapacity = 0;

        for (let index = 0; index < slots.length; index += 1) {
            const slot = slots[index];
            const groupNumber = Number(slot.groupNumber);
            const maxCapacity = Number(slot.maxCapacity);

            if (
                !CourseSlot.SLOT_TYPES.includes(slot.type) ||
                !CourseSlot.DAYS.includes(slot.day) ||
                !timePattern.test(String(slot.startTime || '')) ||
                !timePattern.test(String(slot.endTime || '')) ||
                slot.startTime >= slot.endTime ||
                !Number.isInteger(groupNumber) ||
                groupNumber < 1 ||
                !Number.isInteger(maxCapacity) ||
                maxCapacity < 1 ||
                !String(slot.room || '').trim()
            ) {
                return errorResponse(
                    res,
                    `Slot ${index + 1} has invalid details`,
                    400
                );
            }

            totalCapacity += maxCapacity;
        }

        if (Number(minEnrollment) > totalCapacity) {
            return errorResponse(
                res,
                'Minimum enrollment cannot exceed the combined capacity of all slots',
                400
            );
        }

        // Check room and instructor conflicts before creating the offering.
        const slotConflict = await findSummerSlotConflict({
            termId: academicTerm._id,
            slots,
            offeringInstructors,
        });

        if (slotConflict) {
            return errorResponse(res, slotConflict, 409);
        }

        const existingOffering = await CourseOffering.findOne({
            course: courseId,
            term: academicTerm._id,
        });

        if (existingOffering) {
            return errorResponse(
                res,
                'An offering for this course already exists in this term',
                409
            );
        }

        const deadline = registrationDeadline
            ? new Date(registrationDeadline)
            : new Date(academicTerm.termStart);

        if (Number.isNaN(deadline.getTime())) {
            return errorResponse(res, 'Invalid registration deadline', 400);
        }

        const offering = await CourseOffering.create({
            course: courseId,
            term: academicTerm._id,
            votingRound: roundId, // ADD THIS LINE
            instructors: offeringInstructors,
            eligibleGroups: eligibleGroups.map((group) => ({
                major: String(group.major).toUpperCase(),
                semester: Number(group.semester),
            })),
            minEnrollment: Number(minEnrollment),
            price: price === undefined ? 0 : Number(price),
            registrationDeadline: deadline,
            publicationStatus: 'draft',
            createdBy: req.user._id,
        });

        reservedOfferingId = offering._id;

        const createdSlots = [];

        for (const slotData of slots) {
            const slot = await CourseSlot.create({
                offering: offering._id,
                term: academicTerm._id,
                type: slotData.type,
                groupNumber: Number(slotData.groupNumber),
                day: slotData.day,
                startTime: slotData.startTime,
                endTime: slotData.endTime,
                room: slotData.room,
                instructor: String(slotData.instructor || '').trim(),
                maxCapacity: Number(slotData.maxCapacity),
                assignedCount: 0,
            });

            createdSlots.push(slot);
        }

        reservedOfferingId = null;

        return successResponse(
            res,
            {
                offering,
                slots: createdSlots,
            },
            'Summer offering created as a draft',
            201
        );
    } catch (e) {
        // Remove the offering and any slots if creation fails.
        if (reservedOfferingId) {
            await CourseSlot.deleteMany({ offering: reservedOfferingId });
            await CourseOffering.findByIdAndDelete(reservedOfferingId);
        }

        next(e);
    }
};

// ============================================
// UPDATE — Edit an existing Summer draft offering
// ============================================

exports.updateSummerOffering = async (req, res, next) => {
    try {
        const { offeringId } = req.params;

        const {
            minEnrollment,
            price,
            registrationDeadline,
            instructors,
            eligibleGroups,
            slots,
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(offeringId)) {
            return errorResponse(res, 'Invalid offering ID', 400);
        }

        const offering = await CourseOffering.findById(offeringId);

        if (!offering) {
            return errorResponse(res, 'Summer offering not found', 404);
        }

        if (offering.publicationStatus !== 'draft') {
            return errorResponse(res, 'Only draft offerings can be edited', 400);
        }

        // Do not replace slots that may already be linked to registrations.
        const activeRegistrations = await SummerRegistration.countDocuments({
            courseOffering: offering._id,
            status: { $in: ['Paid', 'Pending_Payment'] },
        });

        if (activeRegistrations > 0) {
            return errorResponse(
                res,
                'This draft cannot be edited because students already have active registrations for it.',
                409
            );
        }

        const academicTerm = await AcademicTerm.findById(offering.term);

        if (!academicTerm || academicTerm.termType !== 'SUMMER') {
            return errorResponse(res, 'A valid Summer term is required', 400);
        }

        const course = await Course.findById(offering.course);

        if (!course) {
            return errorResponse(res, 'Offering course not found', 404);
        }

        if (
            !Number.isInteger(Number(minEnrollment)) ||
            Number(minEnrollment) < 1
        ) {
            return errorResponse(
                res,
                'Minimum enrollment must be a positive whole number',
                400
            );
        }

        if (
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0
        ) {
            return errorResponse(
                res,
                'Price must be a valid non-negative amount',
                400
            );
        }

        if (!Array.isArray(eligibleGroups) || eligibleGroups.length === 0) {
            return errorResponse(
                res,
                'At least one eligible major/semester group is required',
                400
            );
        }

        const allowedMajors =
            course.major === 'BOTH'
                ? ['CS', 'DMET']
                : course.major === 'CS' || course.major === 'DMET'
                    ? [course.major]
                    : [];

        const recommendedSemesters = getRecommendedSemesters(course);

        const validGroups = eligibleGroups.every((group) => {
            const major = String(group.major || '').toUpperCase();
            const semester = Number(group.semester);

            return (
                allowedMajors.includes(major) &&
                Number.isInteger(semester) &&
                semester >= 1 &&
                semester <= 10 &&
                (
                    recommendedSemesters.length === 0 ||
                    recommendedSemesters.includes(semester)
                )
            );
        });

        if (!validGroups) {
            return errorResponse(
                res,
                'One or more eligible major/semester groups do not match the course requirements',
                400
            );
        }

        const instructorNames = [
            ...new Set(
                (Array.isArray(instructors) ? instructors : [])
                    .map((name) => String(name || '').trim())
                    .filter(Boolean)
            ),
        ];

        if (!instructorNames.length) {
            return errorResponse(
                res,
                'At least one instructor is required',
                400
            );
        }

        if (!Array.isArray(slots) || slots.length === 0) {
            return errorResponse(res, 'Add at least one course slot', 400);
        }

        const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
        let totalCapacity = 0;

        for (let index = 0; index < slots.length; index += 1) {
            const slot = slots[index];
            const groupNumber = Number(slot.groupNumber);
            const maxCapacity = Number(slot.maxCapacity);

            if (
                !CourseSlot.SLOT_TYPES.includes(slot.type) ||
                !CourseSlot.DAYS.includes(slot.day) ||
                !timePattern.test(String(slot.startTime || '')) ||
                !timePattern.test(String(slot.endTime || '')) ||
                slot.startTime >= slot.endTime ||
                !Number.isInteger(groupNumber) ||
                groupNumber < 1 ||
                !Number.isInteger(maxCapacity) ||
                maxCapacity < 1 ||
                !String(slot.room || '').trim()
            ) {
                return errorResponse(
                    res,
                    `Slot ${index + 1} has invalid details`,
                    400
                );
            }

            totalCapacity += maxCapacity;
        }

        if (Number(minEnrollment) > totalCapacity) {
            return errorResponse(
                res,
                'Minimum enrollment cannot exceed the combined capacity of all slots',
                400
            );
        }

        // Check room and instructor conflicts, excluding this offering's old slots.
        const slotConflict = await findSummerSlotConflict({
            termId: academicTerm._id,
            slots,
            offeringInstructors: instructorNames,
            excludeOfferingId: offering._id,
        });

        if (slotConflict) {
            return errorResponse(res, slotConflict, 409);
        }

        const deadline = registrationDeadline
            ? new Date(registrationDeadline)
            : academicTerm.termStart;

        if (!deadline || Number.isNaN(new Date(deadline).getTime())) {
            return errorResponse(res, 'Invalid registration deadline', 400);
        }

        // Update the existing offering. Its course and term remain unchanged.
        offering.instructors = instructorNames;
        offering.eligibleGroups = eligibleGroups.map((group) => ({
            major: String(group.major).toUpperCase(),
            semester: Number(group.semester),
        }));
        offering.minEnrollment = Number(minEnrollment);
        offering.price = Number(price);
        offering.registrationDeadline = deadline;

        await offering.save();

        // Safe because active registrations were checked above.
        await CourseSlot.deleteMany({ offering: offering._id });

        const updatedSlots = await CourseSlot.insertMany(
            slots.map((slot) => ({
                offering: offering._id,
                term: academicTerm._id,
                type: slot.type,
                groupNumber: Number(slot.groupNumber),
                day: slot.day,
                startTime: slot.startTime,
                endTime: slot.endTime,
                room: String(slot.room).trim(),
                instructor: String(slot.instructor || instructorNames[0]).trim(),
                maxCapacity: Number(slot.maxCapacity),
                assignedCount: 0,
            }))
        );

        return successResponse(
            res,
            {
                offering,
                slots: updatedSlots,
            },
            'Summer draft offering updated successfully'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// REQ 133 — Finalize Summer Offerings
// ============================================


// ============================================
// REQ 133 — Finalize Summer Offerings
// ============================================

exports.finalizeOfferings = async (req, res, next) => {
    try {
        const academicTerm = await findAcademicTerm(req.body.term);

        if (!academicTerm || academicTerm.termType !== 'SUMMER') {
            return errorResponse(res, 'A valid Summer term is required', 400);
        }

        const now = new Date();

        // Only published offerings whose registration deadline has passed
        // and which have not already been evaluated.
        const offerings = await CourseOffering.find({
            term: academicTerm._id,
            publicationStatus: 'published',
            registrationDeadline: { $lte: now },
            evaluationStatus: { $ne: 'completed' },
        }).populate('course');

        const summary = {
            published: [],
            cancelled: [],
            totalRefunds: 0,
            notYetDue: 0,
        };

        for (const offering of offerings) {
            const paidCount = await SummerRegistration.countDocuments({
                courseOffering: offering._id,
                status: 'Paid',
            });

            // CASE 1: Minimum enrollment was reached.
            // Keep the offering published and mark it as evaluated.
            if (paidCount >= Number(offering.minEnrollment)) {
                const completedOffering =
                    await CourseOffering.findOneAndUpdate(
                        {
                            _id: offering._id,
                            publicationStatus: 'published',
                            registrationDeadline: { $lte: now },
                            evaluationStatus: { $ne: 'completed' },
                        },
                        {
                            $set: { evaluationStatus: 'completed' },
                        },
                        { new: true }
                    );

                if (completedOffering) {
                    summary.published.push({
                        courseCode: offering.course?.courseCode,
                        paidCount,
                        minRequired: offering.minEnrollment,
                    });

                     try {
                        const allStudents = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' }).populate('user', 'email fullName');
                        for (const s of allStudents) {
                            if (!s.user) continue;
                            await notificationService.notifyStudent(s._id, {
                                type: 'SUMMER_REGISTRATION_OPEN',
                                title: 'Summer Registration is Open',
                                message: `Registration is now open for ${offering.course?.courseCode}.`,
                                relatedEntity: { kind: 'CourseOffering', id: offering._id }
                            });
                            if (s.user.email) {
                                await emailService.execute({
                                    template: 'GENERIC_NOTIFICATION',
                                    email: s.user.email,
                                    name: s.user.fullName,
                                    extra: { message: `Summer registration is now open for ${offering.course?.courseCode}!` }
                                });
                            }
                        }
                    } catch (e) {
                        console.error('Registration open email failed:', e.message);
                    }
                }

                continue;
            }

            // CASE 2: Minimum enrollment was NOT reached.
            // Cancel the offering, refund paid registrations,
            // cancel pending registrations, and release their seats.

            const session = await mongoose.startSession();

            let refundCount = 0;
            let wasCancelled = false;
            let affectedStudentIds = [];

            try {
                await session.withTransaction(async () => {
                    // Reset values if MongoDB retries this transaction.
                    refundCount = 0;
                    wasCancelled = false;
                    affectedStudentIds = [];

                    const currentOffering = await CourseOffering.findOne({
                        _id: offering._id,
                        publicationStatus: 'published',
                        registrationDeadline: { $lte: now },
                        evaluationStatus: { $ne: 'completed' },
                    }).session(session);

                    if (!currentOffering) {
                        return;
                    }

                    const paidRegistrations = await SummerRegistration.find({
                        courseOffering: currentOffering._id,
                        status: 'Paid',
                    }).session(session);

                    // Recheck the minimum inside the transaction.
                    // This prevents cancellation if the offering has
                    // reached its minimum since the initial count.
                    if (
                        paidRegistrations.length >=
                        Number(currentOffering.minEnrollment)
                    ) {
                        currentOffering.evaluationStatus = 'completed';
                        await currentOffering.save({ session });

                        return;
                    }

                    for (const registration of paidRegistrations) {
                        const student = await Student.findById(
                            registration.student
                        )
                            .select('user')
                            .session(session);

                        if (!student?.user) {
                            throw new Error(
                                `Cannot refund registration ${registration._id}: student account not found`
                            );
                        }

                        const wallet = await Wallet.findOne({
                            student: student.user,
                            status: 'ACTIVE',
                        }).session(session);

                        if (!wallet) {
                            throw new Error(
                                `Cannot refund registration ${registration._id}: active wallet not found`
                            );
                        }

                        const refundAmount = Number(currentOffering.price || 0);

                        const updatedWallet = await Wallet.findOneAndUpdate(
                            {
                                _id: wallet._id,
                                status: 'ACTIVE',
                            },
                            {
                                $inc: { balance: refundAmount },
                            },
                            {
                                new: true,
                                session,
                            }
                        );

                        if (!updatedWallet) {
                            throw new Error(
                                `Could not update wallet for registration ${registration._id}`
                            );
                        }

                        await WalletTransaction.create(
                            [{
                                wallet: updatedWallet._id,
                                type: 'refund',
                                amount: refundAmount,
                                resultingBalance: updatedWallet.balance,
                                metadata: {
                                    reason: `Refund: ${offering.course?.courseCode || 'Summer course'} cancelled due to low enrollment`,
                                    relatedOffering: currentOffering._id,
                                },
                            }],
                            { session }
                        );

                        const refundedRegistration =
                            await SummerRegistration.findOneAndUpdate(
                                {
                                    _id: registration._id,
                                    status: 'Paid',
                                },
                                {
                                    $set: {
                                        status: 'Refunded',
                                        refundedAt: new Date(),
                                    },
                                },
                                {
                                    new: true,
                                    session,
                                }
                            );

                        if (!refundedRegistration) {
                            throw new Error(
                                `Could not update registration ${registration._id}`
                            );
                        }

                        // Release the seat occupied by this paid registration.
                        if (refundedRegistration.slotId) {
                            await CourseSlot.updateOne(
                                {
                                    _id: refundedRegistration.slotId,
                                    assignedCount: { $gt: 0 },
                                },
                                {
                                    $inc: { assignedCount: -1 },
                                },
                                { session }
                            );
                        }

                        affectedStudentIds.push(
                            registration.student.toString()
                        );

                        refundCount += 1;
                    }

                    // Cancel pending registrations and release their seats.
                    const pendingRegistrations = await SummerRegistration.find({
                        courseOffering: currentOffering._id,
                        status: 'Pending_Payment',
                    }).session(session);

                    for (const registration of pendingRegistrations) {
                        const cancelledRegistration =
                            await SummerRegistration.findOneAndUpdate(
                                {
                                    _id: registration._id,
                                    status: 'Pending_Payment',
                                },
                                {
                                    $set: { status: 'Cancelled' },
                                },
                                {
                                    new: true,
                                    session,
                                }
                            );

                        if (cancelledRegistration) {
                            affectedStudentIds.push(
                                registration.student.toString()
                            );
                        }

                        if (cancelledRegistration?.slotId) {
                            await CourseSlot.updateOne(
                                {
                                    _id: cancelledRegistration.slotId,
                                    assignedCount: { $gt: 0 },
                                },
                                {
                                    $inc: { assignedCount: -1 },
                                },
                                { session }
                            );
                        }
                    }

                    currentOffering.publicationStatus = 'cancelled';
                    currentOffering.evaluationStatus = 'completed';

                    await currentOffering.save({ session });

                    wasCancelled = true;
                });
            } finally {
                await session.endSession();
            }

            if (!wasCancelled) {
                continue;
            }

            summary.totalRefunds += refundCount;

            summary.cancelled.push({
                courseCode: offering.course?.courseCode,
                paidCount,
                minRequired: offering.minEnrollment,
                refundedCount: refundCount,
            });
 
            // Notify only students affected by this cancellation.
            const uniqueStudentIds = [...new Set(affectedStudentIds)];
            const affectedStudents = await Student.find({ _id: { $in: uniqueStudentIds } }).populate('user', 'email fullName');

            for (const student of affectedStudents) {
                if (!student.user) continue;
                try {
                    // 1. In-app
                    await notificationService.notifyStudent(student._id, {
                        type: 'SUMMER_COURSE_CANCELLED',
                        title: 'Summer Course Cancelled',
                        message:
                            `${offering.course?.courseCode || 'Your Summer course'} was cancelled. ` +
                            `Any paid tuition was refunded to your wallet.`,
                        relatedId: offering._id,
                    });

                    // 2. Email
                    if (student.user.email) {
                        await emailService.execute({
                            template: 'GENERIC_NOTIFICATION',
                            email: student.user.email,
                            name: student.user.fullName,
                            extra: { 
                                message: `Your Summer course (${offering.course?.courseCode || ''}) was cancelled due to low enrollment. Any paid tuition has been refunded to your wallet.` 
                            }
                        });
                    }
                } catch (notifyErr) {
                    console.error(
                        'Summer cancellation notification failed:',
                        notifyErr.message
                    );
                }
            }
        }

        // Count offerings still waiting for their registration deadlines.
        summary.notYetDue = await CourseOffering.countDocuments({
            term: academicTerm._id,
            publicationStatus: 'published',
            evaluationStatus: { $ne: 'completed' },
            registrationDeadline: { $gt: now },
        });

        return successResponse(
            res,
            summary,
            'Summer offerings finalized'
        );
    } catch (e) {
        next(e);
    }
};


// ============================================
// REQ 134 — Cast / Update / Withdraw Vote
// ============================================

exports.castVote = async (req, res, next) => {
    try {
        const student = await findAdvisingStudent(req.user.id);

        if (!student) {
            return errorResponse(res, 'Only advising students can vote', 403);
        }

        const round = await VotingRound.findById(req.params.roundId);

        if (!round) {
            return errorResponse(res, 'Voting round not found', 404);
        }

        const now = new Date();

        if (now < round.startDate) {
            return errorResponse(res, 'Voting has not started', 400);
        }

        if (now >= round.endDate || round.status !== 'Open') {
            return errorResponse(res, 'Voting has closed', 400);
        }

        const { courseIds } = req.body;

        if (!Array.isArray(courseIds)) {
            return errorResponse(res, 'courseIds must be an array', 400);
        }

        const valid = courseIds.every((id) =>
            round.candidateCourses.some(
                (candidateId) => candidateId.toString() === id.toString()
            )
        );

        if (!valid) {
            return errorResponse(res, 'Invalid course selection', 400);
        }

        const existingIndex = round.votes.findIndex(
            (vote) => vote.student.toString() === student._id.toString()
        );

        if (courseIds.length === 0) {
            if (existingIndex >= 0) {
                round.votes.splice(existingIndex, 1);
            }
        } else if (existingIndex >= 0) {
            round.votes[existingIndex].votedCourses = courseIds;
            round.votes[existingIndex].votedAt = new Date();
        } else {
            round.votes.push({
                student: student._id,
                votedCourses: courseIds,
                votedAt: new Date(),
            });
        }

        await round.save();

        return successResponse(
            res,
            { votedCourses: courseIds },
            'Vote recorded'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// REQ 135 — Register for Summer
// ============================================

exports.registerForSummer = async (req, res, next) => {
    let reservedSlotId = null;

    try {
        const { offeringId } = req.body;

        if (!offeringId || !mongoose.Types.ObjectId.isValid(offeringId)) {
            return errorResponse(res, 'A valid offeringId is required', 400);
        }

        const student = await findAdvisingStudent(req.user.id);
        if (!student) {
            return errorResponse(res, 'Only advising students can register', 403);
        }

        const offering = await CourseOffering.findById(offeringId)
            .populate('course')
            .populate('term');

        if (!offering || !offering.term || offering.term.termType !== 'SUMMER') {
            return errorResponse(res, 'Summer offering not found', 404);
        }

if (offering.publicationStatus !== 'published') {
    return errorResponse(
        res,
        'Offering is not open for registration',
        400
    );
}

        if (offering.registrationDeadline && new Date() >= new Date(offering.registrationDeadline)) {
            return errorResponse(res, 'The registration deadline has passed', 400);
        }

        const term = offering.term;
        if (!Number.isFinite(term.maxSummerCreditHours) || term.maxSummerCreditHours <= 0) {
            return errorResponse(res, 'The Summer term credit-hour limit has not been configured', 400);
        }

        await exports.releaseExpiredSeats();

        // Check if already registered
        const existingRegistration = await SummerRegistration.findOne({
            student: student._id,
            courseOffering: offering._id,
        });

        if (existingRegistration?.status === 'Paid') {
            return errorResponse(res, 'Already registered for this offering', 400);
        }

    if (existingRegistration?.status === 'Pending_Payment') {
    if (existingRegistration.paymentDeadline > new Date()) {
        const populatedRegistration = await SummerRegistration.findById(
            existingRegistration._id
        )
            .populate({
                path: 'courseOffering',
                populate: {
                    path: 'course',
                    select: 'courseCode courseName creditHours',
                },
            })
            .populate('slotId')
            .lean();

        return successResponse(
            res,
            populatedRegistration,
            'You already have a registration awaiting payment'
        );
    }

    const expiredRegistration = await SummerRegistration.findOneAndUpdate(
        {
            _id: existingRegistration._id,
            status: 'Pending_Payment',
            paymentDeadline: { $lte: new Date() },
        },
        {
            $set: { status: 'Cancelled' },
        },
        { new: true }
    );

    if (expiredRegistration?.slotId) {
        await CourseSlot.updateOne(
            {
                _id: expiredRegistration.slotId,
                assignedCount: { $gt: 0 },
            },
            {
                $inc: { assignedCount: -1 },
            }
        );
    }
}

        // ==========================================
        // GUARD 1: Prerequisite check
        // ==========================================
        for (const prerequisite of offering.course.prerequisites || []) {
            if (!prerequisite || prerequisite === 'X') continue;

            const prerequisiteCourse = await Course.findOne({ courseCode: prerequisite }).select('_id');
            if (!prerequisiteCourse) {
                return errorResponse(res, `Prerequisite course ${prerequisite} was not found in catalogue`, 400);
            }

            // Check if passed (grade is not F, W, or null)
          const passed = await AcademicRecord.findOne({
    student: student._id,
    course: prerequisiteCourse._id,
    status: 'COMPLETED',
    grade: { $nin: [null, '', 'F', 'W'] },
});

            if (!passed) {
                return errorResponse(res, `Missing completed prerequisite: ${prerequisite}`, 400);
            }
        }

        // ==========================================
        // GUARD 2 & 4: Fetch all current Summer registrations
        // ==========================================
        const termOfferings = await CourseOffering.find({ term: term._id }).select('_id');
        const termOfferingIds = termOfferings.map(o => o._id);

        const currentRegistrations = await SummerRegistration.find({
            student: student._id,
            courseOffering: { $in: termOfferingIds },
            status: { $in: ['Paid', 'Pending_Payment'] },
        }).populate({ path: 'courseOffering', populate: { path: 'course', select: 'creditHours' } });

        // ==========================================
        // GUARD 3: Credit Hour limit check
        // ==========================================
        const currentHours = currentRegistrations.reduce(
            (total, reg) => total + (Number(reg.courseOffering?.course?.creditHours) || 0), 0
        );
        const newHours = Number(offering.course.creditHours) || 0;

        if (currentHours + newHours > term.maxSummerCreditHours) {
            return errorResponse(
                res,
                `Exceeds Summer limit of ${term.maxSummerCreditHours} CH (you have ${currentHours}, this course is ${newHours}).`,
                400
            );
        }

        // ==========================================
        // GUARD 4: Timetable clash check & Slot reservation
        // ==========================================
        const existingSlotIds = currentRegistrations.map(reg => reg.slotId).filter(Boolean);
        const existingSlots = await CourseSlot.find({ _id: { $in: existingSlotIds } });

        const candidateSlots = await CourseSlot.find({
            offering: offering._id,
            term: term._id,
            $expr: { $lt: ['$assignedCount', '$maxCapacity'] },
        });

        if (!candidateSlots.length) {
            return errorResponse(res, 'Course is full or has no available slots', 400);
        }

        // Filter out slots that clash with the student's existing slots
        const availableWithoutClash = candidateSlots.filter((newSlot) => {
            return !existingSlots.some((existingSlot) => {
                // Check if they are on the same day and their times overlap
                return (
                    existingSlot.day === newSlot.day &&
                    !(existingSlot.endTime <= newSlot.startTime || existingSlot.startTime >= newSlot.endTime)
                );
            });
        });

        if (!availableWithoutClash.length) {
            return errorResponse(res, 'Timetable clash with your existing Summer courses', 400);
        }

        // Atomically reserve the first available non-clashing slot
        let reservedSlot = null;
        for (const candidate of availableWithoutClash) {
            reservedSlot = await CourseSlot.findOneAndUpdate(
                {
                    _id: candidate._id,
                    $expr: { $lt: ['$assignedCount', '$maxCapacity'] },
                },
                { $inc: { assignedCount: 1 } },
                { new: true }
            );
            if (reservedSlot) break;
        }

        if (!reservedSlot) {
            return errorResponse(res, 'Course is full', 400);
        }

        reservedSlotId = reservedSlot._id;

        // ==========================================
        // CREATE REGISTRATION
        // ==========================================
const paymentDeadline = new Date(
    Math.min(
        Date.now() + 15 * 60 * 1000,
        new Date(offering.registrationDeadline).getTime()
    )
);

        let registration;
        if (existingRegistration) {
            existingRegistration.slotId = reservedSlot._id;
            existingRegistration.status = 'Pending_Payment';
            existingRegistration.paymentDeadline = paymentDeadline;
            existingRegistration.paidAt = undefined;
            existingRegistration.refundedAt = undefined;
            existingRegistration.paymentMethod = null;
            registration = await existingRegistration.save();
        } else {
            registration = await SummerRegistration.create({
                student: student._id,
                courseOffering: offering._id,
                slotId: reservedSlot._id,
                status: 'Pending_Payment',
                paymentDeadline,
            });
        }

        const populatedRegistration = await SummerRegistration.findById(registration._id)
            .populate({ path: 'courseOffering', populate: { path: 'course', select: 'courseCode courseName creditHours' } })
            .populate('slotId')
            .lean();

        reservedSlotId = null;

        return successResponse(res, populatedRegistration, 'Registration pending payment', 201);
    } catch (e) {
        if (reservedSlotId) {
            await CourseSlot.updateOne(
                { _id: reservedSlotId, assignedCount: { $gt: 0 } },
                { $inc: { assignedCount: -1 } }
            );
        }
        if (e.code === 11000) {
            return errorResponse(res, 'Already registered for this offering', 409);
        }
        next(e);
    }
};
// ============================================
// REQ 136 — Pay Summer Tuition
// ============================================

exports.paySummerTuition = async (req, res, next) => {
    const session = await mongoose.startSession();

    try {
        const { registrationId, method } = req.body;

        if (
            !registrationId ||
            !mongoose.Types.ObjectId.isValid(registrationId)
        ) {
            return errorResponse(
                res,
                'A valid registrationId is required',
                400
            );
        }

        if (method !== 'wallet') {
            return errorResponse(
                res,
                'Summer tuition must be paid using the wallet',
                400
            );
        }

        const student = await findAdvisingStudent(req.user.id);

        if (!student) {
            return errorResponse(
                res,
                'Only advising students can pay for summer courses',
                403
            );
        }

        await session.startTransaction();

        const registration = await SummerRegistration.findById(registrationId)
            .populate({
                path: 'courseOffering',
                populate: {
                    path: 'course',
                    select: 'courseCode courseName',
                },
            })
            .session(session);

        if (!registration || registration.status !== 'Pending_Payment') {
            throw Object.assign(
                new Error('Registration not in payment state'),
                { statusCode: 400 }
            );
        }

        if (registration.student.toString() !== student._id.toString()) {
            throw Object.assign(
                new Error('You cannot pay for another student registration'),
                { statusCode: 403 }
            );
        }

        if (new Date() >= registration.paymentDeadline) {
            throw Object.assign(
                new Error('Payment deadline expired'),
                { statusCode: 400 }
            );
        }

        const offering = registration.courseOffering;

        if (!offering || offering.publicationStatus === 'cancelled') {
            throw Object.assign(
                new Error('This summer offering is no longer available'),
                { statusCode: 400 }
            );
        }

        const price = Number(offering.price || 0);

        if (!Number.isFinite(price) || price < 0) {
            throw Object.assign(
                new Error('Invalid summer tuition amount'),
                { statusCode: 400 }
            );
        }

        const wallet = await Wallet.findOne({
            student: req.user.id,
            status: 'ACTIVE',
        }).session(session);

        if (!wallet) {
            throw Object.assign(
                new Error('Active wallet not found'),
                { statusCode: 404 }
            );
        }

        // Deduct only if the wallet still has enough money.
        const updatedWallet = await Wallet.findOneAndUpdate(
            {
                _id: wallet._id,
                balance: { $gte: price },
            },
            {
                $inc: { balance: -price },
            },
            {
                new: true,
                session,
            }
        );

        if (!updatedWallet) {
            throw Object.assign(
                new Error(
                    `Insufficient wallet balance. Required: EGP ${price}. Available: EGP ${wallet.balance}.`
                ),
                { statusCode: 400 }
            );
        }

        await WalletTransaction.create(
            [{
                wallet: updatedWallet._id,
                type: 'debit',
                amount: price,
                resultingBalance: updatedWallet.balance,
                metadata: {
                    reason: `Summer tuition: ${offering.course?.courseCode || 'Course'}`,
                    relatedOffering: offering._id,
                },
            }],
            { session }
        );

        // Change status only if this registration is still awaiting payment.
        const paidRegistration = await SummerRegistration.findOneAndUpdate(
            {
                _id: registration._id,
                student: student._id,
                status: 'Pending_Payment',
                paymentDeadline: { $gt: new Date() },
            },
            {
                $set: {
                    status: 'Paid',
                    paidAt: new Date(),
                    paymentMethod: 'wallet',
                },
            },
            {
                new: true,
                session,
            }
        );

        if (!paidRegistration) {
            throw Object.assign(
                new Error('Registration is no longer awaiting payment'),
                { statusCode: 400 }
            );
        }

        await session.commitTransaction();

        return successResponse(
            res,
            paidRegistration,
            'Payment successful'
        );
    } catch (e) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }

        if (e.statusCode) {
            return errorResponse(res, e.message, e.statusCode);
        }

        next(e);
    } finally {
        await session.endSession();
    }
};
// ============================================
// CRON — Notify Coordinators of Summer Registration Deadlines
// Requirement 133-a
// ============================================

exports.processDueSummerOfferings = async () => {
    const now = new Date();

    const summerTerms = await AcademicTerm.find({
        termType: 'SUMMER',
    }).select('_id');

    if (!summerTerms.length) {
        return;
    }

    const summerTermIds = summerTerms.map((term) => term._id);

    const dueOfferings = await CourseOffering.find({
        term: { $in: summerTermIds },
        publicationStatus: 'published',
        registrationDeadline: { $lte: now },
        evaluationStatus: { $ne: 'completed' },
    })
        .populate('course', 'courseCode courseName')
        .populate('term', 'name')
        .lean();

    for (const offering of dueOfferings) {
        const paidCount = await SummerRegistration.countDocuments({
            courseOffering: offering._id,
            status: 'Paid',
        });

        const courseCode = offering.course?.courseCode || 'Summer course';
        const courseName = offering.course?.courseName || '';
        const minEnrollment = offering.minEnrollment || 0;

        await notifyCoordinatorsOnce({
            type: 'SUMMER_REGISTRATION_DEADLINE',
            title: 'Summer Registration Deadline Reached',
            message:
                `Registration for ${courseCode}${courseName ? ` - ${courseName}` : ''} ` +
                `has ended. There are ${paidCount} paid registrations, and the minimum required ` +
                `enrollment is ${minEnrollment}. Review the offering and proceed with finalization.`,
            relatedEntity: {
                kind: 'CourseOffering',
                id: offering._id,
            },
            metadata: {
                courseCode,
                term: offering.term?.name,
                paidCount,
                minEnrollment,
                registrationDeadline: offering.registrationDeadline,
            },
        });
    }
};
// ============================================
// CRON — Release Expired Seats
// ============================================

exports.releaseExpiredSeats = async () => {
    try {
        const now = new Date();

        const expired = await SummerRegistration.find({
            status: 'Pending_Payment',
            paymentDeadline: { $lte: now },
        }).select('_id');

        let releasedCount = 0;

        for (const registration of expired) {
            const session = await mongoose.startSession();

            try {
                const wasCancelled = await session.withTransaction(async () => {
                    const cancelledRegistration =
                        await SummerRegistration.findOneAndUpdate(
                            {
                                _id: registration._id,
                                status: 'Pending_Payment',
                                paymentDeadline: { $lte: now },
                            },
                            {
                                $set: { status: 'Cancelled' },
                            },
                            {
                                new: true,
                                session,
                            }
                        );

                    if (!cancelledRegistration) return false;

                    if (cancelledRegistration.slotId) {
                        await CourseSlot.updateOne(
                            {
                                _id: cancelledRegistration.slotId,
                                assignedCount: { $gt: 0 },
                            },
                            {
                                $inc: { assignedCount: -1 },
                            },
                            { session }
                        );
                    }

                    return true;
                });

                if (wasCancelled) {
                    releasedCount++;
                }
            } finally {
                await session.endSession();
            }
        }

        if (releasedCount > 0) {
            console.log(
                `[Summer Cron] Released ${releasedCount} expired seats`
            );
        }
    } catch (e) {
        console.error('[Summer Cron Error]', e.message);
    }
};

// ============================================
// UPDATE Voting Round
// ============================================

exports.updateVotingRound = async (req, res, next) => {
    try {
        const { startDate, endDate, minVotes } = req.body;

        const round = await VotingRound.findById(req.params.roundId);

        if (!round) {
            return errorResponse(res, 'Voting round not found', 404);
        }

        // Only scheduled or currently open rounds can be edited.
        if (round.status !== 'Open' || new Date() >= round.endDate) {
            return errorResponse(
                res,
                'Only scheduled or active voting rounds can be edited',
                400
            );
        }

     const updatedStart = startDate
    ? getCairoDate(startDate)
    : round.startDate;

const updatedEnd = endDate
    ? getCairoDate(endDate, true)
    : round.endDate;
        if (
            Number.isNaN(updatedStart.getTime()) ||
            Number.isNaN(updatedEnd.getTime()) ||
            updatedStart >= updatedEnd
        ) {
            return errorResponse(res, 'Invalid voting dates', 400);
        }

        if (updatedEnd <= new Date()) {
            return errorResponse(
                res,
                'The voting deadline must be in the future',
                400
            );
        }

        if (
            minVotes !== undefined &&
            (!Number.isInteger(Number(minVotes)) || Number(minVotes) < 1)
        ) {
            return errorResponse(
                res,
                'Minimum votes must be a positive whole number',
                400
            );
        }

        round.startDate = updatedStart;
        round.endDate = updatedEnd;

        if (minVotes !== undefined) {
            round.minVotes = Number(minVotes);
        }

        await round.save();

        return successResponse(
            res,
            round,
            'Voting round updated successfully'
        );
    } catch (e) {
        next(e);
    }
};

// ============================================
// DELETE Voting Round
// ============================================

exports.deleteVotingRound = async (req, res, next) => {
    try {
        const round = await VotingRound.findById(req.params.roundId);

        if (!round) {
            return errorResponse(res, 'Voting round not found', 404);
        }

        // 1. Delete any Draft offerings tied to this specific round
        const drafts = await CourseOffering.find({ 
            votingRound: req.params.roundId, 
            publicationStatus: 'draft' 
        });
        
        for (const draft of drafts) {
            await CourseSlot.deleteMany({ offering: draft._id }); // Delete slots
            await CourseOffering.findByIdAndDelete(draft._id);   // Delete offering
        }

        // 2. Delete the round itself
        await VotingRound.findByIdAndDelete(req.params.roundId);

        return successResponse(res, null, 'Voting round and associated drafts deleted successfully');
    } catch (e) {
        next(e);
    }
};
// ============================================
// Student — fetch Summer registrations awaiting payment
// ============================================

exports.getMyPendingSummerRegistrations = async (req, res, next) => {
    try {
        const student = await findAdvisingStudent(req.user.id);

        if (!student) {
            return errorResponse(res, 'Student profile not found', 404);
        }

        await exports.releaseExpiredSeats();

        const registrations = await SummerRegistration.find({
            student: student._id,
            status: 'Pending_Payment',
            paymentDeadline: { $gt: new Date() },
        })
            .populate({
                path: 'courseOffering',
                populate: [
                    { path: 'course' },
                    { path: 'term' },
                ],
            })
            .populate('slotId')
            .sort({ createdAt: -1 })
            .lean();

        return successResponse(
            res,
            registrations,
            'Pending Summer registrations fetched successfully'
        );
    } catch (err) {
        next(err);
    }
};
exports.getMySummerRegistrations = async (req, res, next) => {
    try {
        const student = await findAdvisingStudent(req.user.id);
        if (!student) {
            return errorResponse(res, 'Student profile not found', 404);
        }

        const registrations = await SummerRegistration.find({
            student: student._id,
        })
            .populate({ path: 'courseOffering', populate: { path: 'course' } })
            .populate('slotId')
            .sort({ createdAt: -1 })
            .lean();

        return successResponse(res, registrations, 'Registrations fetched');
    } catch (err) {
        next(err);
    }
};
exports.publishSummerOffering = async (req, res, next) => {
    try {
        const { offeringId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(offeringId)) {
            return errorResponse(res, 'Invalid offering ID', 400);
        }

        const offering = await CourseOffering.findById(offeringId);

        if (!offering) {
            return errorResponse(res, 'Summer offering not found', 404);
        }

        if (offering.publicationStatus !== 'draft') {
            return errorResponse(
                res,
                'Only draft offerings can be published',
                400
            );
        }

        const term = await AcademicTerm.findById(offering.term);

        if (!term || term.termType !== 'SUMMER') {
            return errorResponse(res, 'A valid Summer term is required', 400);
        }

        const round = await VotingRound.findById(offering.votingRound);

        if (
            !round ||
            round.term !== term.name ||
            new Date() < new Date(round.endDate)
        ) {
            return errorResponse(
                res,
                'The associated voting round must be completed first',
                400
            );
        }

        if (
            !offering.registrationDeadline ||
            new Date(offering.registrationDeadline) <= new Date()
        ) {
            return errorResponse(
                res,
                'The registration deadline must be in the future',
                400
            );
        }

        const slots = await CourseSlot.find({
            offering: offering._id,
        });

        if (!slots.length) {
            return errorResponse(
                res,
                'The offering must have at least one course slot',
                400
            );
        }

        offering.publicationStatus = 'published';
        await offering.save();

        return successResponse(
            res,
            offering,
            'Summer offering published successfully'
        );
    } catch (e) {
        next(e);
    }
};
// ============================================
// REQ 133 — Manually Cancel a Summer Offering
// ============================================

exports.cancelSummerOffering = async (req, res, next) => {
    const session = await mongoose.startSession();

    try {
        const { offeringId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(offeringId)) {
            return errorResponse(res, 'Invalid offering ID', 400);
        }

        let refundCount = 0;
        let courseCode = 'Summer course';
        let refundAmount = 0;
        let affectedStudentIds = [];

        await session.withTransaction(async () => {
            // Reset values if MongoDB retries this transaction.
            refundCount = 0;
            courseCode = 'Summer course';
            refundAmount = 0;
            affectedStudentIds = [];

            const offering = await CourseOffering.findById(offeringId)
                .populate('course', 'courseCode')
                .session(session);

            if (!offering) {
                throw Object.assign(
                    new Error('Summer offering not found'),
                    { statusCode: 404 }
                );
            }

            if (offering.publicationStatus === 'cancelled') {
                throw Object.assign(
                    new Error('This offering has already been cancelled'),
                    { statusCode: 400 }
                );
            }

            const term = await AcademicTerm.findById(offering.term)
                .session(session);

            if (!term || term.termType !== 'SUMMER') {
                throw Object.assign(
                    new Error('This is not a valid Summer offering'),
                    { statusCode: 400 }
                );
            }
            if (offering.publicationStatus !== 'published') {
    throw Object.assign(
        new Error('Only published Summer offerings can be cancelled this way'),
        { statusCode: 400 }
    );
}

if (
    !offering.registrationDeadline ||
    new Date(offering.registrationDeadline) > new Date()
) {
    throw Object.assign(
        new Error('The registration deadline has not passed'),
        { statusCode: 400 }
    );
}

const paidCount = await SummerRegistration.countDocuments({
    courseOffering: offering._id,
    status: 'Paid',
}).session(session);

if (paidCount >= offering.minEnrollment) {
    throw Object.assign(
        new Error('The offering has already reached its minimum enrollment'),
        { statusCode: 400 }
    );
}

            courseCode = offering.course?.courseCode || courseCode;
            refundAmount = Number(offering.price || 0);

            const paidRegistrations = await SummerRegistration.find({
                courseOffering: offering._id,
                status: 'Paid',
            }).session(session);

            for (const registration of paidRegistrations) {
                const student = await Student.findById(registration.student)
                    .select('user')
                    .session(session);

                if (!student?.user) {
                    throw new Error(
                        `Cannot refund registration ${registration._id}: student account not found`
                    );
                }

                const wallet = await Wallet.findOne({
                    student: student.user,
                    status: 'ACTIVE',
                }).session(session);

                if (!wallet) {
                    throw new Error(
                        `Cannot refund registration ${registration._id}: active wallet not found`
                    );
                }

                const updatedWallet = await Wallet.findOneAndUpdate(
                    {
                        _id: wallet._id,
                        status: 'ACTIVE',
                    },
                    {
                        $inc: { balance: refundAmount },
                    },
                    {
                        new: true,
                        session,
                    }
                );

                if (!updatedWallet) {
                    throw new Error(
                        `Could not update wallet for registration ${registration._id}`
                    );
                }

                await WalletTransaction.create(
                    [{
                        wallet: updatedWallet._id,
                        type: 'refund',
                        amount: refundAmount,
                        resultingBalance: updatedWallet.balance,
                        metadata: {
                            reason: `Refund: ${courseCode} cancelled by coordinator`,
                            relatedOffering: offering._id,
                        },
                    }],
                    { session }
                );

                const refunded = await SummerRegistration.findOneAndUpdate(
                    {
                        _id: registration._id,
                        status: 'Paid',
                    },
                    {
                        $set: {
                            status: 'Refunded',
                            refundedAt: new Date(),
                        },
                    },
                    {
                        new: true,
                        session,
                    }
                );

                if (!refunded) {
                    throw new Error(
                        `Could not update registration ${registration._id}`
                    );
                }

                // Release the seat occupied by this paid registration.
                if (refunded.slotId) {
                    await CourseSlot.updateOne(
                        {
                            _id: refunded.slotId,
                            assignedCount: { $gt: 0 },
                        },
                        {
                            $inc: { assignedCount: -1 },
                        },
                        { session }
                    );
                }

                affectedStudentIds.push(registration.student.toString());

                refundCount += 1;
            }

            const pendingRegistrations = await SummerRegistration.find({
                courseOffering: offering._id,
                status: 'Pending_Payment',
            }).session(session);

            for (const registration of pendingRegistrations) {
                const cancelled = await SummerRegistration.findOneAndUpdate(
                    {
                        _id: registration._id,
                        status: 'Pending_Payment',
                    },
                    {
                        $set: { status: 'Cancelled' },
                    },
                    {
                        new: true,
                        session,
                    }
                );

                if (cancelled) {
                    affectedStudentIds.push(
                        registration.student.toString()
                    );
                }

                if (cancelled?.slotId) {
                    await CourseSlot.updateOne(
                        {
                            _id: cancelled.slotId,
                            assignedCount: { $gt: 0 },
                        },
                        {
                            $inc: { assignedCount: -1 },
                        },
                        { session }
                    );
                }
            }

          offering.publicationStatus = 'cancelled';
offering.evaluationStatus = 'completed';
await offering.save({ session });
        });

                    // Notify only students affected by this cancellation.
            const uniqueStudentIds = [...new Set(affectedStudentIds)];
            const affectedStudents = await Student.find({ _id: { $in: uniqueStudentIds } }).populate('user', 'email fullName');

            for (const student of affectedStudents) {
                if (!student.user) continue;
                try {
                    // 1. In-app
                    await notificationService.notifyStudent(student._id, {
                        type: 'SUMMER_COURSE_CANCELLED',
                        title: 'Summer Course Cancelled',
                        message:
                            `${offering.course?.courseCode || 'Your Summer course'} was cancelled. ` +
                            `Any paid tuition was refunded to your wallet.`,
                        relatedId: offering._id,
                    });

                    // 2. Email
                    if (student.user.email) {
                        await emailService.execute({
                            template: 'GENERIC_NOTIFICATION',
                            email: student.user.email,
                            name: student.user.fullName,
                            extra: { 
                                message: `Your Summer course (${offering.course?.courseCode || ''}) was cancelled due to low enrollment. Any paid tuition has been refunded to your wallet.` 
                            }
                        });
                    }
                } catch (notifyErr) {
                console.error(
                    'Summer cancellation notification failed:',
                    notifyErr.message
                );
            }
        }

        return successResponse(
            res,
            {
                offeringId,
                courseCode,
                refundedRegistrations: refundCount,
            },
            'Summer offering cancelled and refunds processed'
        );
    } catch (e) {
        if (e.statusCode) {
            return errorResponse(res, e.message, e.statusCode);
        }

        next(e);
    } finally {
        await session.endSession();
    }
};