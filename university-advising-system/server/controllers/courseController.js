const fs = require('fs');
const csv = require('csv-parser');
const { successResponse, errorResponse } = require('../utils/responseUtils');
const Course = require('../models/Course');

const allowedSeasons = ['Winter', 'Spring', 'Summer'];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function exactCaseInsensitive(value) {
  return { $regex: `^${escapeRegex(value.trim())}$`, $options: 'i' };
}

function validateCourseConstraints(course) {
  const creditHours = Number(course.creditHours);
  if (!Number.isInteger(creditHours) || creditHours < 1 || creditHours > 8) {
    return 'Credit hours must be a whole number from 1 to 8.';
  }

  const contactHours = ['lectureHours', 'tutorialHours', 'labHours'].map((field) =>
    Number(course[field] ?? 0)
  );
  if (contactHours.some((hours) => !Number.isFinite(hours) || hours < 0)) {
    return 'Lecture, tutorial, and lab hours cannot be negative.';
  }
  if (contactHours.reduce((total, hours) => total + hours, 0) > creditHours) {
    return 'The total of lecture, tutorial, and lab hours cannot exceed credit hours.';
  }

  if (!Array.isArray(course.offeringSeason)
    || course.offeringSeason.length === 0
    || course.offeringSeason.some((season) => !allowedSeasons.includes(season))) {
    return 'Select at least one valid offering season: Winter, Spring, or Summer.';
  }

  if (!Array.isArray(course.recommendedSemester)
    || course.recommendedSemester.some((semester) =>
      !Number.isInteger(semester) || semester < 1 || semester > 10
    )) {
    return 'Recommended semesters must be whole numbers between 1 and 10.';
  }

  const allowedSemesterParity = course.offeringSeason.includes('Winter')
    && !course.offeringSeason.includes('Spring')
    ? 1
    : course.offeringSeason.includes('Spring')
      && !course.offeringSeason.includes('Winter')
      ? 0
      : null;
  if (course.recommendedSemester.some((semester) =>
    allowedSemesterParity !== null && semester % 2 !== allowedSemesterParity
  )) {
    return 'Winter courses can only use odd semesters, and Spring courses can only use even semesters.';
  }
  if (course.offeringSeason.length === 1
    && course.offeringSeason[0] === 'Summer'
    && course.recommendedSemester.length > 0) {
    return 'Summer courses do not require a semester number.';
  }
  if (!Array.isArray(course.prerequisites)
    || course.prerequisites.length > 3
    || course.prerequisites.some((code) => typeof code !== 'string' || !code.trim())) {
    return 'Select no more than three prerequisite courses.';
  }
  return '';
}

async function hasDuplicateCourse(courseCode, courseName, excludedId, existingCourse = null) {
  const duplicateConditions = [];
  if (!existingCourse || existingCourse.courseCode.trim().toLowerCase() !== courseCode.trim().toLowerCase()) {
    duplicateConditions.push({ courseCode: exactCaseInsensitive(courseCode) });
  }
  if (!existingCourse || existingCourse.courseName.trim().toLowerCase() !== courseName.trim().toLowerCase()) {
    duplicateConditions.push({ courseName: exactCaseInsensitive(courseName) });
  }
  if (duplicateConditions.length === 0) return false;
  const duplicateQuery = { $or: duplicateConditions };
  if (excludedId) duplicateQuery._id = { $ne: excludedId };
  return Course.exists(duplicateQuery);
}

async function hasMissingPrerequisite(prerequisites, courseCode) {
  if (!prerequisites.length) return false;
  const prerequisiteCodes = prerequisites.map((code) => code.trim().toLowerCase());
  if (prerequisiteCodes.includes(courseCode.trim().toLowerCase())) return true;
  const existingCourses = await Course.find({
    courseCode: { $in: prerequisites },
  }).select('courseCode');
  return existingCourses.length !== new Set(prerequisiteCodes).size;
}

// Controller: Course catalog management and CSV import
exports.getAll = async (req, res, next) => {
  try {
    const filter = req.query.includeInactive === 'true' ? {} : { status: 'ACTIVE' };
    const courses = await Course.find(filter);
    return successResponse(res, courses, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) 
      return errorResponse(res, 'Course not found', 404);
    
    return successResponse(res, course, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { courseCode, courseName, creditHours, courseType } = req.body;

    if (typeof courseCode !== 'string' || !courseCode.trim()
      || typeof courseName !== 'string' || !courseName.trim()
      || creditHours === undefined || !courseType) {
      return errorResponse(res, 'Missing required fields: courseCode, courseName, creditHours, courseType', 400);
    }

    const payload = { ...req.body, prerequisites: req.body.prerequisites || [], faculty: 'MET' };
    const validationError = validateCourseConstraints(payload);
    if (validationError) return errorResponse(res, validationError, 400);
    if (await hasDuplicateCourse(courseCode, courseName)) {
      return errorResponse(res, 'A course with this course code or name already exists.', 409);
    }
    if (await hasMissingPrerequisite(payload.prerequisites, courseCode)) {
      return errorResponse(res, 'Prerequisites must be existing courses other than this course.', 400);
    }

    const course = await Course.create(payload);
    return successResponse(res, course, 'Course created successfully', 201);
  } catch (err) {
    if (err.code === 11000) {
      return errorResponse(res, 'A course with this course code or name already exists.', 409);
    }
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const course = await Course.findById(id);
    if (!course) return errorResponse(res, 'Course not found', 404);

    const payload = {
      ...course.toObject(),
      ...req.body,
      prerequisites: req.body.prerequisites ?? course.prerequisites ?? [],
      faculty: 'MET',
    };
    if (typeof payload.courseCode !== 'string' || !payload.courseCode.trim()
      || typeof payload.courseName !== 'string' || !payload.courseName.trim()) {
      return errorResponse(res, 'Enter both a course code and course name.', 400);
    }
    const validationError = validateCourseConstraints(payload);
    if (validationError) return errorResponse(res, validationError, 400);
    if (await hasDuplicateCourse(payload.courseCode, payload.courseName, id, course)) {
      return errorResponse(res, 'A course with this course code or name already exists.', 409);
    }
    if (await hasMissingPrerequisite(payload.prerequisites, payload.courseCode)) {
      return errorResponse(res, 'Prerequisites must be existing courses other than this course.', 400);
    }

    course.set(payload);
    await course.save();
    return successResponse(res, course, 'Updated successfully');
  } catch (err) {
    if (err.code === 11000) {
      return errorResponse(res, 'A course with this course code or name already exists.', 409);
    }
    next(err);
  } 
};

exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params;
    const course = await Course.findByIdAndDelete(id);
    if (!course) 
      return errorResponse(res, "Course not found", 404);
    return successResponse(res, course, "Removed successfully");
  } catch (err) {
    next(err);
  }
};

// Req 128: Import multiple courses from CSV
exports.importCSV = async (req, res, next) => {
  if (!req.file) {
    return errorResponse(res, 'No CSV file uploaded', 400);
  }

  const results = [];
  const errors = [];
  let rowIndex = 1;

  fs.createReadStream(req.file.path)
    .pipe(csv())
    .on('data', (data) => {
      rowIndex++;
      let rowErrors = [];

      // Validate required fields
      if (!data.courseCode || !data.courseCode.trim()) rowErrors.push('Missing courseCode');
      if (!data.courseName || !data.courseName.trim()) rowErrors.push('Missing courseName');
      
      if (!data.creditHours || isNaN(data.creditHours)) {
        rowErrors.push('creditHours must be a valid number');
      }

      if (!data.courseType || !['core', 'elective', 'huma'].includes(data.courseType.toLowerCase())) {
        rowErrors.push('courseType must be core, elective, or huma');
      }

      // Validate recommendedSemesters (e.g., "5,6" or "5")
      let parsedSemesters = [];
      if (data.recommendedSemesters) {
        const sems = data.recommendedSemesters.split(',').map(s => parseInt(s.trim()));
        if (sems.some(s => isNaN(s) || s < 1 || s > 10)) {
          rowErrors.push('recommendedSemesters must be numbers between 1 and 10');
        } else {
          parsedSemesters = sems;
        }
      } else {
         rowErrors.push('Missing recommendedSemesters');
      }

      // Validate offeringSeason (STRICT)
      let parsedSeasons = [];
      if (!data.offeringSeason || !data.offeringSeason.trim()) {
         rowErrors.push('Missing offeringSeason');
      } else {
         const seasons = data.offeringSeason.split(',').map(s => s.trim());
         const validSeasons = ['Winter', 'Spring', 'Summer'];
         if (seasons.some(s => !validSeasons.includes(s))) {
            rowErrors.push('offeringSeason must be Winter, Spring, or Summer');
         } else {
            parsedSeasons = seasons;
         }
      }

      // Validate faculty (STRICT)
      if (!data.faculty || !data.faculty.trim()) {
         rowErrors.push('Missing faculty');
      }

      // Validate major (STRICT)
      let parsedMajor = 'BOTH';
      if (!data.major || !data.major.trim()) {
         rowErrors.push('Missing major');
      } else {
         parsedMajor = data.major.trim().toUpperCase();
         if (!['CS', 'DMET', 'BOTH'].includes(parsedMajor)) {
            rowErrors.push('major must be CS, DMET, or BOTH');
         }
      }

      // Process prerequisites (can be empty string if no prerequisites, but column must exist)
      let parsedPrereqs = [];
      if (data.prerequisites !== undefined) {
         parsedPrereqs = data.prerequisites.split(',').map(s => s.trim()).filter(Boolean);
      } else {
         rowErrors.push('Missing prerequisites column');
      }

      if (rowErrors.length > 0) {
        errors.push(`Row ${rowIndex}: ${rowErrors.join(', ')}`);
      } else {
        results.push({
          courseCode: data.courseCode.trim(),
          courseName: data.courseName.trim(),
          creditHours: Number(data.creditHours),
          courseType: data.courseType.toLowerCase(),
          faculty: data.faculty.trim(),
          major: parsedMajor,
          recommendedSemesters: parsedSemesters,
          offeringSeason: parsedSeasons,
          prerequisites: parsedPrereqs,
          lectureHours: data.lectureHours ? Number(data.lectureHours) : 0,
          tutorialHours: data.tutorialHours ? Number(data.tutorialHours) : 0,
          labHours: data.labHours ? Number(data.labHours) : 0
        });
      }
    })
    .on('end', async () => {
      // Clean up uploaded file
      fs.unlinkSync(req.file.path);

      if (errors.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'CSV validation failed. No courses were imported.',
          errors: errors
        });
      }

      try {
         const bulkOps = results.map(course => ({
            updateOne: {
               filter: { courseCode: course.courseCode },
               update: { $set: course },
               upsert: true
            }
         }));

         if (bulkOps.length === 0) {
            return successResponse(res, null, 'CSV file was empty.');
         }

         const bulkResult = await Course.bulkWrite(bulkOps);
         return successResponse(res, {
            matched: bulkResult.matchedCount,
            inserted: bulkResult.upsertedCount,
            modified: bulkResult.modifiedCount
         }, `Successfully imported ${results.length} courses!`, 201);

      } catch (err) {
         next(err);
      }
    })
    .on('error', (err) => {
       if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
       next(err);
    });
};