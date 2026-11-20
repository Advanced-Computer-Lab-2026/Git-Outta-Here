// Requirements: 18–21, 128 — course catalogue and CSV import

const fs = require('fs');
const csv = require('csv-parser');
const { successResponse, errorResponse } = require('../utils/response');
const Course = require('../models/Course');

const allowedSeasons = ['Winter', 'Spring', 'Summer'];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function exactCaseInsensitive(value) {
  return { $regex: `^${escapeRegex(value.trim())}$`, $options: 'i' };
}

function getContactHourSplit(creditHours) {
  const ch = Number(creditHours);
  switch (ch) {
    case 6:
      return { lectureHours: 2, tutorialHours: 2, labHours: 2 };
    case 4:
      return { lectureHours: 2, tutorialHours: 2, labHours: 0 };
    case 8:
      return { lectureHours: 4, tutorialHours: 4, labHours: 0 };
    case 5:
      return { lectureHours: 3, tutorialHours: 2, labHours: 0 };
    case 3:
      return { lectureHours: 1, tutorialHours: 2, labHours: 0 };
    case 2:
      return { lectureHours: 2, tutorialHours: 0, labHours: 0 };
    case 7:
      return { lectureHours: 3, tutorialHours: 2, labHours: 2 };
    case 1:
      return { lectureHours: 1, tutorialHours: 0, labHours: 0 };
    default: {
      const lectureHours = Math.ceil(ch / 2);
      return {
        lectureHours,
        tutorialHours: Math.max(0, ch - lectureHours),
        labHours: 0,
      };
    }
  }
}

function getRecommendedSemesters(courseCode, offeringSeasons = []) {
  if (Array.isArray(offeringSeasons) && offeringSeasons.length === 1 && offeringSeasons[0] === 'Summer') {
    return [];
  }
  const match = (courseCode || '').match(/\d+/);
  if (!match) return [1];
  const num = parseInt(match[0], 10);
  let baseSemester = 1;
  if (num >= 100 && num <= 1099) {
    baseSemester = Math.floor(num / 100);
  } else if (num >= 1 && num <= 10) {
    baseSemester = num;
  }
  baseSemester = Math.max(1, Math.min(10, baseSemester));

  const seasons = Array.isArray(offeringSeasons) ? offeringSeasons : [];
  const hasWinter = seasons.includes('Winter');
  const hasSpring = seasons.includes('Spring');

  if (hasWinter && !hasSpring) {
    return [baseSemester % 2 === 1 ? baseSemester : Math.max(1, baseSemester - 1)];
  }
  if (hasSpring && !hasWinter) {
    return [baseSemester % 2 === 0 ? baseSemester : Math.min(10, baseSemester + 1)];
  }
  return [baseSemester];
}

function validateCourseConstraints(course) {
  const creditHours = Number(course.creditHours);
  if (!Number.isInteger(creditHours) || creditHours < 1 || creditHours > 8) {
    return `Credit Hours must be a whole number between 1 and 8 (received: "${course.creditHours ?? ''}").`;
  }

  const lectureHours = Number(course.lectureHours ?? 0);
  const tutorialHours = Number(course.tutorialHours ?? 0);
  const labHours = Number(course.labHours ?? 0);
  const contactHours = [lectureHours, tutorialHours, labHours];

  if (contactHours.some((hours) => !Number.isFinite(hours) || hours < 0)) {
    return 'Lecture, Tutorial, and Lab contact hours must be non-negative numbers.';
  }
  const totalContactHours = lectureHours + tutorialHours + labHours;
  if (totalContactHours > creditHours) {
    return `Total contact hours (Lecture ${lectureHours}h + Tutorial ${tutorialHours}h + Lab ${labHours}h = ${totalContactHours}h) cannot exceed Credit Hours (${creditHours}h).`;
  }

  if (!Array.isArray(course.offeringSeason)
    || course.offeringSeason.length === 0
    || course.offeringSeason.some((season) => !allowedSeasons.includes(season))) {
    return 'Offering Season is required: select at least one valid season (Winter, Spring, or Summer).';
  }

  if (!Array.isArray(course.recommendedSemester)
    || course.recommendedSemester.some((semester) =>
      !Number.isInteger(semester) || semester < 1 || semester > 10
    )) {
    return 'Recommended Semester(s) must be whole numbers between 1 and 10.';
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
    return allowedSemesterParity === 1
      ? `Winter-only courses can only use odd semesters (1, 3, 5, 7, 9), but Semester(s) ${course.recommendedSemester.join(', ')} were provided.`
      : `Spring-only courses can only use even semesters (2, 4, 6, 8, 10), but Semester(s) ${course.recommendedSemester.join(', ')} were provided.`;
  }
  if (course.offeringSeason.length === 1
    && course.offeringSeason[0] === 'Summer'
    && course.recommendedSemester.length > 0) {
    return 'Summer-only courses cannot have a numbered recommended semester.';
  }
  if (!Array.isArray(course.prerequisites)
    || course.prerequisites.length > 3
    || course.prerequisites.some((code) => typeof code !== 'string' || !code.trim())) {
    return `Too many prerequisites selected (${Array.isArray(course.prerequisites) ? course.prerequisites.length : 'invalid'}): a course can have at most 3 prerequisites.`;
  }
  return '';
}

async function getDuplicateCourseMessage(courseCode, courseName, excludedId, existingCourse = null) {
  const baseFilter = excludedId ? { _id: { $ne: excludedId } } : {};

  if (!existingCourse || existingCourse.courseCode.trim().toLowerCase() !== courseCode.trim().toLowerCase()) {
    const codeDup = await Course.findOne({ ...baseFilter, courseCode: exactCaseInsensitive(courseCode) })
      .select('courseCode courseName')
      .lean();
    if (codeDup) {
      return `Course Code "${courseCode.trim()}" already exists (${codeDup.courseCode} — ${codeDup.courseName}).`;
    }
  }

  if (!existingCourse || existingCourse.courseName.trim().toLowerCase() !== courseName.trim().toLowerCase()) {
    const nameDup = await Course.findOne({ ...baseFilter, courseName: exactCaseInsensitive(courseName) })
      .select('courseCode courseName')
      .lean();
    if (nameDup) {
      return `Course Name "${courseName.trim()}" is already used by course ${nameDup.courseCode}.`;
    }
  }

  return '';
}

async function hasDuplicateCourse(courseCode, courseName, excludedId, existingCourse = null) {
  const msg = await getDuplicateCourseMessage(courseCode, courseName, excludedId, existingCourse);
  return Boolean(msg);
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
// Req. 19
exports.getAll = async (req, res, next) => {
  try {
    const filter = {};

    if (req.query.publishedInActiveTerm === 'true' || req.query.activeTermOnly === 'true') {
      const AcademicTerm = require('../models/AcademicTerm');
      const CourseOffering = require('../models/CourseOffering');

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const terms = await AcademicTerm.find().lean();
      const activeTerms = terms.filter((t) => {
        const isStatusActive = String(t.status).toUpperCase() === 'ACTIVE';
        let isDateActive = false;
        if (t.termStart && t.termEnd) {
          const start = new Date(t.termStart);
          start.setHours(0, 0, 0, 0);
          const end = new Date(t.termEnd);
          end.setHours(23, 59, 59, 999);
          isDateActive = today >= start && today <= end;
        }
        return isStatusActive || isDateActive;
      });

      const targetTermIds = activeTerms.length > 0
        ? activeTerms.map((t) => t._id)
        : (terms.length > 0 ? [terms[0]._id] : []);

      const offerings = await CourseOffering.find({
        term: { $in: targetTermIds },
        publicationStatus: 'published',
      }).select('course').lean();

      const courseIds = offerings.map((o) => o.course).filter(Boolean);
      filter._id = { $in: courseIds };
    }

    const rawCourses = await Course.find(filter).lean();
    const courses = rawCourses.map((course) => {
      const rawSem = course.recommendedSemester || course.recommendedSemesters || [];
      const sems = Array.isArray(rawSem)
        ? rawSem.map(Number).filter((s) => Number.isInteger(s) && s >= 1 && s <= 10)
        : [Number(rawSem)].filter((s) => Number.isInteger(s) && s >= 1 && s <= 10);
      const ch = Number(course.creditHours || 0);
      const hasHours = [course.lectureHours, course.tutorialHours, course.labHours]
        .some((h) => h !== undefined && h !== null && Number(h) > 0);
      const split = !hasHours && ch > 0 ? getContactHourSplit(ch) : null;
      return {
        ...course,
        recommendedSemester: sems.length > 0 ? sems : getRecommendedSemesters(course.courseCode, course.offeringSeason),
        recommendedSemesters: sems.length > 0 ? sems : getRecommendedSemesters(course.courseCode, course.offeringSeason),
        lectureHours: hasHours ? Number(course.lectureHours || 0) : (split?.lectureHours ?? 0),
        tutorialHours: hasHours ? Number(course.tutorialHours || 0) : (split?.tutorialHours ?? 0),
        labHours: hasHours ? Number(course.labHours || 0) : (split?.labHours ?? 0),
      };
    });
    return successResponse(res, courses, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 19
exports.getById = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id).lean();
    if (!course) 
      return errorResponse(res, 'Course not found', 404);
    
    const rawSem = course.recommendedSemester || course.recommendedSemesters || [];
    const sems = Array.isArray(rawSem)
      ? rawSem.map(Number).filter((s) => Number.isInteger(s) && s >= 1 && s <= 10)
      : [Number(rawSem)].filter((s) => Number.isInteger(s) && s >= 1 && s <= 10);
    const ch = Number(course.creditHours || 0);
    const hasHours = [course.lectureHours, course.tutorialHours, course.labHours]
      .some((h) => h !== undefined && h !== null && Number(h) > 0);
    const split = !hasHours && ch > 0 ? getContactHourSplit(ch) : null;

    const normalized = {
      ...course,
      recommendedSemester: sems.length > 0 ? sems : getRecommendedSemesters(course.courseCode, course.offeringSeason),
      recommendedSemesters: sems.length > 0 ? sems : getRecommendedSemesters(course.courseCode, course.offeringSeason),
      lectureHours: hasHours ? Number(course.lectureHours || 0) : (split?.lectureHours ?? 0),
      tutorialHours: hasHours ? Number(course.tutorialHours || 0) : (split?.tutorialHours ?? 0),
      labHours: hasHours ? Number(course.labHours || 0) : (split?.labHours ?? 0),
    };
    return successResponse(res, normalized, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

// Req. 18
exports.create = async (req, res, next) => {
  try {
    const { courseCode, courseName, creditHours, courseType } = req.body;

    const missingFields = [];
    if (typeof courseCode !== 'string' || !courseCode.trim()) missingFields.push('Course Code (e.g., CSEN 401)');
    if (typeof courseName !== 'string' || !courseName.trim()) missingFields.push('Course Name');
    if (creditHours === undefined || creditHours === '') missingFields.push('Credit Hours');
    if (!courseType) missingFields.push('Course Type');
    if (missingFields.length > 0) {
      return errorResponse(res, `Missing required course fields: ${missingFields.join(', ')}.`, 400);
    }

    const payload = { ...req.body, prerequisites: req.body.prerequisites || [], faculty: 'MET' };
    if (payload.lectureHours === undefined && payload.tutorialHours === undefined && payload.labHours === undefined) {
      const split = getContactHourSplit(payload.creditHours);
      payload.lectureHours = split.lectureHours;
      payload.tutorialHours = split.tutorialHours;
      payload.labHours = split.labHours;
    }
    if ((!payload.recommendedSemester || payload.recommendedSemester.length === 0) && payload.courseCode) {
      payload.recommendedSemester = getRecommendedSemesters(payload.courseCode, payload.offeringSeason);
    }
    const validationError = validateCourseConstraints(payload);
    if (validationError) return errorResponse(res, validationError, 400);
    const duplicateMessage = await getDuplicateCourseMessage(courseCode, courseName);
    if (duplicateMessage) {
      return errorResponse(res, duplicateMessage, 409);
    }
    if (await hasMissingPrerequisite(payload.prerequisites, courseCode)) {
      return errorResponse(res, 'All selected prerequisites must exist in the course catalog and cannot include the course itself.', 400);
    }

    const course = await Course.create(payload);
    return successResponse(res, course, 'Course created successfully', 201);
  } catch (err) {
    if (err.code === 11000) {
      return errorResponse(res, 'A course with this Course Code or Course Name already exists in the catalog.', 409);
    }
    next(err);
  }
};

// Req. 20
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
    const missingFields = [];
    if (typeof payload.courseCode !== 'string' || !payload.courseCode.trim()) missingFields.push('Course Code');
    if (typeof payload.courseName !== 'string' || !payload.courseName.trim()) missingFields.push('Course Name');
    if (missingFields.length > 0) {
      return errorResponse(res, `Missing required course fields: ${missingFields.join(', ')}.`, 400);
    }
    const validationError = validateCourseConstraints(payload);
    if (validationError) return errorResponse(res, validationError, 400);
    const duplicateMessage = await getDuplicateCourseMessage(payload.courseCode, payload.courseName, id, course);
    if (duplicateMessage) {
      return errorResponse(res, duplicateMessage, 409);
    }
    if (await hasMissingPrerequisite(payload.prerequisites, payload.courseCode)) {
      return errorResponse(res, 'All selected prerequisites must exist in the course catalog and cannot include the course itself.', 400);
    }

    course.set(payload);
    await course.save();
    return successResponse(res, course, 'Updated successfully');
  } catch (err) {
    if (err.code === 11000) {
      return errorResponse(res, 'A course with this Course Code or Course Name already exists in the catalog.', 409);
    }
    next(err);
  } 
};

// Req. 21
exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params;
    // Req. 21 — a course that already has offerings cannot be deleted.
    const CourseOffering = require('../models/CourseOffering');
    if (await CourseOffering.exists({ course: id })) {
      return errorResponse(res, 'This course has offerings and cannot be deleted. Remove its offerings first.', 409);
    }
    const course = await Course.findByIdAndDelete(id);
    if (!course) 
      return errorResponse(res, "Course not found", 404);
    return successResponse(res, course, "Removed successfully");
  } catch (err) {
    next(err);
  }
};

// Req 128: Import multiple courses from CSV
// Every message says what is wrong and how to fix it. Row errors come back as
// { row, courseCode, problems: [...] } so the client can group them per row.
const REQUIRED_CSV_COLUMNS = ['courseCode', 'courseName', 'creditHours', 'courseType', 'offeringSeason'];
const VALID_SEASONS = ['Winter', 'Spring', 'Summer'];

const removeUploadedFile = (file) => {
  if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
};

const quote = (value) => `"${String(value).trim()}"`;

// Req. 128
exports.importCSV = async (req, res, next) => {
  if (!req.file) {
    return errorResponse(res, 'No file selected. Choose a .csv file, then click Upload.', 400);
  }

  // An Excel workbook (.xlsx) is a zip file and starts with "PK".
  try {
    const fd = fs.openSync(req.file.path, 'r');
    const head = Buffer.alloc(4);
    fs.readSync(fd, head, 0, 4, 0);
    fs.closeSync(fd);
    if (head[0] === 0x50 && head[1] === 0x4b) {
      removeUploadedFile(req.file);
      return errorResponse(
        res,
        'This looks like an Excel file, not a CSV. In Excel, choose File > Save As > CSV (Comma delimited), then upload the new file.',
        400
      );
    }
  } catch (err) {
    removeUploadedFile(req.file);
    return next(err);
  }

  const results = [];
  const errors = [];
  const seenCodes = new Set();
  let rowIndex = 1;
  let responded = false;

  const stream = fs.createReadStream(req.file.path);
  const parser = csv({
    // Excel adds an invisible BOM before the first header; drop it and stray spaces.
    mapHeaders: ({ header }) => header.replace(/^﻿/, '').trim(),
  });

  parser.on('headers', (headers) => {
    const missing = REQUIRED_CSV_COLUMNS.filter((column) => !headers.includes(column));
    if (missing.length === 0) return;
    responded = true;
    stream.destroy();
    parser.destroy();
    removeUploadedFile(req.file);
    const plural = missing.length > 1;
    errorResponse(
      res,
      `Missing column${plural ? 's' : ''}: ${missing.join(', ')}. The first row must be the header. Add ${plural ? 'these columns' : 'this column'} or check the spelling (it is case-sensitive).`,
      400
    );
  });

  stream
    .pipe(parser)
    .on('data', (data) => {
      if (responded) return;
      rowIndex++;
      const rowErrors = [];
      const courseCode = (data.courseCode || '').trim();

      // Validate required fields
      if (!courseCode) rowErrors.push('Course code is empty. Add a code such as CSEN 401.');
      else if (seenCodes.has(courseCode.toLowerCase())) rowErrors.push(`Course code ${quote(courseCode)} appears more than once in this file. Keep one row per course.`);
      else seenCodes.add(courseCode.toLowerCase());
      if (!data.courseName || !data.courseName.trim()) rowErrors.push("Course name is empty. Add the course's full name.");

      const rawCreditHours = (data.creditHours || '').trim();
      const parsedCreditHours = Number(rawCreditHours);
      if (!rawCreditHours) {
        rowErrors.push('Credit hours is empty. Use a whole number from 1 to 8.');
      } else if (!Number.isInteger(parsedCreditHours) || parsedCreditHours < 1 || parsedCreditHours > 8) {
        rowErrors.push(`Credit hours is ${quote(rawCreditHours)}. Use a whole number from 1 to 8.`);
      }

      const rawCourseType = (data.courseType || '').trim();
      if (!rawCourseType) {
        rowErrors.push('Course type is empty. Use core, elective or huma.');
      } else if (!['core', 'elective', 'huma'].includes(rawCourseType.toLowerCase())) {
        rowErrors.push(`Course type is ${quote(rawCourseType)}. Use core, elective or huma.`);
      }

      // Validate offeringSeason (any capitalization, stored as Winter / Spring / Summer)
      let parsedSeasons = [];
      if (!data.offeringSeason || !data.offeringSeason.trim()) {
        rowErrors.push('Offering season is empty. Use Winter, Spring or Summer. Separate several with commas, e.g. "Winter, Spring".');
      } else {
        const seasons = data.offeringSeason.split(',').map((s) => s.trim()).filter(Boolean);
        const normalized = seasons.map((s) => VALID_SEASONS.find((v) => v.toLowerCase() === s.toLowerCase()));
        const invalid = seasons.filter((_, i) => !normalized[i]);
        if (invalid.length > 0) {
          rowErrors.push(`Offering season ${invalid.map(quote).join(', ')} isn't valid. Use Winter, Spring or Summer.`);
        } else {
          parsedSeasons = [...new Set(normalized)];
        }
      }

      // Validate or auto-calculate recommendedSemesters (e.g., "5,6" or "5")
      let parsedSemesters = [];
      const rawSemesters = data.recommendedSemesters
        || data.recommendedSemester
        || data.recommended_semesters
        || data.recommended_semester
        || data.semesters
        || data.semester;

      if (rawSemesters !== undefined && String(rawSemesters).trim() !== '') {
        const parts = String(rawSemesters).split(',').map((s) => s.trim()).filter(Boolean);
        const invalid = parts.filter((s) => !/^\d+$/.test(s) || Number(s) < 1 || Number(s) > 10);
        if (invalid.length > 0) {
          rowErrors.push(`Recommended semester ${invalid.map(quote).join(', ')} isn't valid. Use numbers from 1 to 10, e.g. "5" or "5, 7". Or leave it empty to fill it in automatically.`);
        } else {
          parsedSemesters = parts.map(Number);
        }
      } else if (courseCode) {
        parsedSemesters = getRecommendedSemesters(courseCode, parsedSeasons);
      } else {
        parsedSemesters = [1];
      }

      if (parsedSeasons.length > 0 && parsedSemesters.length > 0) {
        const isWinterOnly = parsedSeasons.includes('Winter') && !parsedSeasons.includes('Spring');
        const isSpringOnly = parsedSeasons.includes('Spring') && !parsedSeasons.includes('Winter');
        const evenSemesters = parsedSemesters.filter((s) => s % 2 === 0);
        const oddSemesters = parsedSemesters.filter((s) => s % 2 === 1);
        if (isWinterOnly && evenSemesters.length > 0) {
          rowErrors.push(`Winter courses run in odd semesters (1, 3, 5…), but this row has ${evenSemesters.join(', ')}. Change the semester or add Spring to the season.`);
        } else if (isSpringOnly && oddSemesters.length > 0) {
          rowErrors.push(`Spring courses run in even semesters (2, 4, 6…), but this row has ${oddSemesters.join(', ')}. Change the semester or add Winter to the season.`);
        }
      }

      // Validate faculty (default to MET if missing)
      const parsedFaculty = (data.faculty && data.faculty.trim()) || 'MET';

      // Validate major (empty means BOTH)
      let parsedMajor = 'BOTH';
      if (data.major && data.major.trim()) {
        parsedMajor = data.major.trim().toUpperCase();
        if (!['CS', 'DMET', 'BOTH'].includes(parsedMajor)) {
          rowErrors.push(`Major is ${quote(data.major)}. Use CS, DMET or BOTH. Or leave it empty for both.`);
        }
      }

      // Process prerequisites
      let parsedPrereqs = [];
      if (data.prerequisites !== undefined) {
        parsedPrereqs = data.prerequisites.split(',').map((s) => s.trim()).filter(Boolean);
      }

      // Contact hours: auto-calculate from creditHours if not supplied or all 0
      const contactColumns = [
        ['lectureHours', 'Lecture hours'],
        ['tutorialHours', 'Tutorial hours'],
        ['labHours', 'Lab hours'],
      ];
      const contact = {};
      contactColumns.forEach(([key, label]) => {
        const raw = data[key] !== undefined ? String(data[key]).trim() : '';
        if (raw === '') {
          contact[key] = null;
        } else if (!/^\d+$/.test(raw)) {
          rowErrors.push(`${label} is ${quote(raw)}. Use a whole number, or leave it empty.`);
          contact[key] = null;
        } else {
          contact[key] = Number(raw);
        }
      });

      let lectureHours = contact.lectureHours ?? 0;
      let tutorialHours = contact.tutorialHours ?? 0;
      let labHours = contact.labHours ?? 0;

      const hasExplicitContactHours = lectureHours > 0 || tutorialHours > 0 || labHours > 0;
      const totalContactHours = lectureHours + tutorialHours + labHours;

      if (!hasExplicitContactHours && Number.isInteger(parsedCreditHours) && parsedCreditHours > 0) {
        const split = getContactHourSplit(parsedCreditHours);
        lectureHours = split.lectureHours;
        tutorialHours = split.tutorialHours;
        labHours = split.labHours;
      } else if (hasExplicitContactHours && totalContactHours > parsedCreditHours) {
        rowErrors.push(`Contact hours (${lectureHours} + ${tutorialHours} + ${labHours} = ${totalContactHours}) are more than the ${rawCreditHours} credit hours. Lower them, or leave all three empty to fill them in automatically.`);
      }

      if (rowErrors.length > 0) {
        errors.push({ row: rowIndex, courseCode, problems: rowErrors });
      } else {
        results.push({
          courseCode,
          courseName: data.courseName.trim(),
          creditHours: parsedCreditHours,
          courseType: rawCourseType.toLowerCase(),
          faculty: parsedFaculty,
          major: parsedMajor,
          recommendedSemester: parsedSemesters,
          recommendedSemesters: parsedSemesters,
          offeringSeason: parsedSeasons,
          prerequisites: parsedPrereqs,
          lectureHours,
          tutorialHours,
          labHours,
          status: 'ACTIVE',
        });
      }
    })
    .on('end', async () => {
      if (responded) return;
      responded = true;
      removeUploadedFile(req.file);

      if (errors.length > 0) {
        return errorResponse(res, 'Nothing was imported.', 400, errors);
      }

      if (results.length === 0) {
        return errorResponse(res, 'The file has no courses. Add at least one row under the header row.', 400);
      }

      try {
        const bulkOps = results.map((course) => ({
          updateOne: {
            filter: { courseCode: course.courseCode },
            update: { $set: course },
            upsert: true,
          },
        }));

        const bulkResult = await Course.bulkWrite(bulkOps);
        return successResponse(res, {
          matched: bulkResult.matchedCount,
          inserted: bulkResult.upsertedCount,
          modified: bulkResult.modifiedCount,
        }, `Successfully imported ${results.length} courses!`, 201);
      } catch (err) {
        next(err);
      }
    })
    .on('error', (err) => {
      if (responded) return;
      responded = true;
      removeUploadedFile(req.file);
      next(err);
    });
};
