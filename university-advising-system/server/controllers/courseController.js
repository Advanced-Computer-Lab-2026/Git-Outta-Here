const fs = require('fs');
const csv = require('csv-parser');
const { successResponse, errorResponse } = require('../utils/responseUtils');
const Course = require('../models/Course');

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

    if (!courseCode || !courseName || !creditHours || !courseType)
      return errorResponse(res, 'Missing required fields: courseCode, courseName, creditHours, courseType', 400);

    const existing = await Course.findOne({ courseCode });

    if (existing)
      return errorResponse(res, 'Course code already exists', 409);

    const course = await Course.create(req.body);
    return successResponse(res, course, 'Course created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { courseCode } = req.body;

    // If courseCode is being updated, check if the new code already exists for another course
    if (courseCode) {
      const existing = await Course.findOne({ courseCode, _id: { $ne: id } });
      if (existing)
        return errorResponse(res, 'Course code already exists', 409);
    }

    const course = await Course.findByIdAndUpdate(id, req.body, { new: true, runValidators: true });

    if (!course)
      return errorResponse(res, 'Course not found', 404);

    return successResponse(res, course, 'Updated successfully');
  } catch (err) {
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