const Student = require("../models/Student");
const { successResponse, errorResponse } = require("../utils/responseUtils");

// Controller: Student academic profiles and records
exports.getAll = async (req, res, next) => {
  try {
    const students = await Student.aggregate([
      // 1. Join with User collection to get fullName and gucEmail
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'userData'
        }
      },
      { $unwind: { path: '$userData', preserveNullAndEmptyArrays: true }  },

      // 2. Join with Advisor collection to get Advisor's name
      {
        $lookup: {
          from: 'advisors',
          localField: 'advisor',
          foreignField: '_id',
          as: 'advisorData'
        }
      },
      { $unwind: { path: '$advisorData', preserveNullAndEmptyArrays: true } },
      //connect advisor to user to get advisor name
      {
        $lookup: {
          from: 'users',
          localField: 'advisorData.user',
          foreignField: '_id',
          as: 'advisorUserData'
        }
      },
      { $unwind: { path: '$advisorUserData', preserveNullAndEmptyArrays: true } },


      // 3. Project the final fields required by Req 9
      {
        $project: {
          _id: 0,
          fullName: '$userData.fullName',
          gucEmail: '$userData.email',
          studentId: 1,
          studentType: 1,
          major: 1,
          currentSemester: 1,
          advisor:  { $ifNull: ['$advisorUserData.fullName', 'Not Assigned'] },
          workflowStatus:  { $ifNull: ['$scheduleStatus', 'Not Assigned'] },
          blockingStep: { $literal: 'None' },
          lastUpdate: '$updatedAt'
        }
      }
    ]);

    return successResponse(res, students, 'Student workflow list fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.search = async (req, res, next) => {
  try {
    const { query } = req.query;

    if (!query) {
      return errorResponse(res, 'Search query is required', 'Bad Request', 400);
    }

    const students = await Student.aggregate([
      // 1. Join with User collection to get fullName and gucEmail
      {
        $lookup: {
          from: 'users', // Name of the User collection in MongoDB
          localField: 'user',
          foreignField: '_id',
          as: 'userData'
        }
      },
      { $unwind: '$userData' }, // Convert userData array to a single object

      // 2. Search across StudentId, User Full Name, or User Email
      {
        $match: {
          $or: [
            { studentId: query },
            { 'userData.fullName': { $regex: query, $options: 'i' } },
            { 'userData.email': query }
          ]
        }
      },

      // 3. Join with Advisor collection to get Advisor's name
      {
        $lookup: {
          from: 'advisors', // Name of the Advisor collection
          localField: 'advisor',
          foreignField: '_id',
          as: 'advisorData'
        }
      },
      { $unwind: { path: '$advisorData', preserveNullAndEmptyArrays: true } },

      //connect advisor to user to get advisor name
      {
        $lookup: {
          from: 'users',
          localField: 'advisorData.user',
          foreignField: '_id',
          as: 'advisorUserData'
        }
      },
      { $unwind: { path: '$advisorUserData', preserveNullAndEmptyArrays: true } },

      // 4. Project only the fields required by Req 10
      {
        $project: {
          _id: 0,
          fullName: '$userData.fullName',
          gucEmail: '$userData.email',
          studentId: 1,
          studentType: 1,
          major: 1,
          currentSemester: 1,
         advisor:  { $ifNull: ['$advisorUserData.fullName', 'Not Assigned'] },
          workflowStatus:  { $ifNull: ['$scheduleStatus', 'Not Assigned'] },
          updatedAt: 1
        }
      }
    ]);

    return successResponse(res, students, `Found ${students.length} student(s)`);
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, "Fetched record");
  } catch (err) {
    next(err);
  }
};

exports.filter = async (req, res, next) => {
  try {
    const query = req.query;
    let filters = {};

    if (query.studentType) {
      filters.studentType = query.studentType;
    }

    if (query.assignedAdvisor) {
      filters.advisor = query.assignedAdvisor;
    }

    if (query.major) {
      filters.major = query.major;
    }

    if (query.currentSemester) {
      filters.currentSemester = parseInt(query.currentSemester, 10);
    }

    if (query.academicStanding) {
      filters.academicStanding = query.academicStanding;
    }

    if (query.workflowStatus) {
      filters.scheduleStatus = query.workflowStatus;
    }

    if (query.blockingStep) {
      filters.blockingStep = query.blockingStep;
    }

    if (query.accountStatus) {
       filters['userData.status'] = query.accountStatus;
    }

    const students = await Student.aggregate([
      {
       
        $lookup: {
          from: "advisors", // The collection to join with
          localField: "advisor", // Field from the Student collection
          foreignField: "_id", // Field from the Advisor collection
          as: "advisorData", // Alias for the joined data
        },
      },
      {
        $unwind:{path: "$advisorData", preserveNullAndEmptyArrays: true}  // Unwind the advisorData array to get a single object
      },{
       $lookup: {
          from: "users", // The collection to join with
          localField: "user", // Field from the Student collection
          foreignField: "_id", // Field from the Advisor collection
          as: "userData", // Alias for the joined data
        },
      },
      {
        $unwind:{path: "$userData", preserveNullAndEmptyArrays: true}, // Unwind the userData array to get a single object
      },{
       $lookup: {
          from: "users", // The collection to join with
          localField: "advisorData.user", // Field from the Student collection
          foreignField: "_id", // Field from the Advisor collection
          as: "advisorUserData", // Alias for the joined data
        },
      },
      {
        $unwind:{path: "$advisorUserData", preserveNullAndEmptyArrays: true}, // Unwind the advisorUserData array to get a single object
      },
      {
        $match: filters, 
      },
      {
        $project: {
          _id: 0,
          fullName: '$userData.fullName',
          gucEmail: '$userData.email',
          studentId: 1,
          studentType: 1,
          major: 1,
          currentSemester: 1,
         advisor:  { $ifNull: ['$advisorUserData.fullName', 'Not Assigned'] },
          workflowStatus:  { $ifNull: ['$scheduleStatus', 'Not Assigned'] },
          updatedAt: '$updatedAt',
        },
      },
    ]);
    return successResponse(
      res,
      students,
      `Found ${students.length} students matching the filters`,
    );
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    return successResponse(res, req.body, "Created successfully", 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    return successResponse(res, req.body, "Updated successfully");
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, "Removed successfully");
  } catch (err) {
    next(err);
  }
};
