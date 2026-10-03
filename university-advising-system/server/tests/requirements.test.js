
// // all 10 tests passed
// const request = require('supertest');
// const mongoose = require('mongoose');
// const { MongoMemoryServer } = require('mongodb-memory-server');

// // Variable prefixed with 'mock' so Jest permits referencing inside jest.mock()
// let mockActiveAdvisorUserId = null;

// // Mock Authentication & Role Middleware BEFORE importing server/routes
// jest.mock('../middleware/authMiddleware', () => (req, res, next) => {
//   const mockMongoose = require('mongoose');
//   req.user = {
//     _id: mockActiveAdvisorUserId || new mockMongoose.Types.ObjectId(),
//     id: mockActiveAdvisorUserId || new mockMongoose.Types.ObjectId(),
//     role: 'ADVISOR',
//   };
//   next();
// });

// jest.mock('../middleware/roleMiddleware', () => () => (req, res, next) => {
//   next();
// });

// let mongoServer;
// let app;
// let seed;
// let User;
// let Student;
// let testStudent;

// beforeAll(async () => {
//   mongoServer = await MongoMemoryServer.create();
//   const uri = mongoServer.getUri();

//   if (mongoose.connection.readyState !== 0) {
//     await mongoose.disconnect();
//   }

//   await mongoose.connect(uri);

//   app = require('../server');
//   seed = require('../seed/seed');
//   User = require('../models/User');
//   Student = require('../models/Student');

//   await seed();

//   // Find seeded Advisor user and assign to our mock variable
//   const advisorUser = await User.findOne({ role: 'ADVISOR' });
//   if (advisorUser) {
//     mockActiveAdvisorUserId = advisorUser._id;
//   }

//   testStudent = await Student.findOne({ studentType: 'ADVISING' }).populate('user');
// }, 30000);

// afterAll(async () => {
//   if (mongoose.connection.readyState !== 0) {
//     await mongoose.connection.dropDatabase();
//     await mongoose.connection.close();
//   }
//   if (mongoServer) {
//     await mongoServer.stop();
//   }
// });

// describe('GUC Advising Backend Integration Tests (Reqs 1 - 8 - Bypassing Auth)', () => {

//   // Req 1: View Assigned Advising Students (Mounted at /api/advisors/advisingstudents)
//   describe('Req 1: View Assigned Advising Students', () => {
//     it('should allow viewing assigned advising students', async () => {
//       const res = await request(app).get('/api/advisors/advisingstudents');

//       expect(res.status).toBe(200);
//       expect(res.body.success !== false).toBeTruthy();
//     });
//   });

//   // Req 2: Search & Filter Advising Students
//   describe('Req 2: Search & Filter Advising Students', () => {
//     it('should allow searching advising students', async () => {
//       const res = await request(app).get('/api/advisors/advising-students/search?query=a');

//       expect(res.status).toBe(200);
//     });

//     it('should allow filtering advising students', async () => {
//       const res = await request(app).get('/api/advisors/advising-students/filter?major=CS');

//       expect(res.status).toBe(200);
//     });
//   });

//   // Req 3: View Specific Advising Student Details
//   describe('Req 3: View Specific Advising Student Details', () => {
//     it('should allow viewing specific student advising details by ID', async () => {
//       const targetId = testStudent._id || testStudent.studentId;
//       const res = await request(app).get(`/api/advisors/advising-students/${targetId}`);

//       expect(res.status).toBe(200);
//     });

//     it('should return 404 for non-existent student ID', async () => {
//       const fakeId = new mongoose.Types.ObjectId();
//       const res = await request(app).get(`/api/advisors/advising-students/${fakeId}`);

//       expect(res.status).toBe(404);
//     });
//   });

//   // Req 4: View Student Academic History
//   describe('Req 4: View Student Academic History', () => {
//     it('should allow viewing academic history', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/academic-history/${targetId}`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

//   // Req 5: View Academic Year Transcript
//   describe('Req 5: View Academic Year Transcript', () => {
//     it('should allow viewing student transcript by year', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/transcript/${targetId}/2023-2024`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

//   // Req 6: Download Transcript as PDF
//   describe('Req 6: Download Transcript as PDF', () => {
//     it('should allow requesting transcript PDF', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/transcript/${targetId}/2023-2024/pdf`);

//       expect([200, 201]).toContain(res.status);
//     });
//   });

//   // Req 7: View Student Scheduling Preferences
//   describe('Req 7: View Student Scheduling Preferences', () => {
//     it('should allow viewing student scheduling preferences', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/scheduling-preferences/${targetId}`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

//   // Req 8: View Mandatory-Course Candidates
//   describe('Req 8: View Mandatory-Course Candidates', () => {
//     it('should allow viewing mandatory course candidates', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/mandatory-candidates/${targetId}`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

// });

// more testing
// const request = require('supertest');
// const mongoose = require('mongoose');
// const { MongoMemoryServer } = require('mongodb-memory-server');

// let mockActiveAdvisorUserId = null;

// // Mock Authentication & Role Middleware
// jest.mock('../middleware/authMiddleware', () => (req, res, next) => {
//   const mockMongoose = require('mongoose');
//   req.user = {
//     _id: mockActiveAdvisorUserId || new mockMongoose.Types.ObjectId(),
//     id: mockActiveAdvisorUserId || new mockMongoose.Types.ObjectId(),
//     role: 'ADVISOR',
//   };
//   next();
// });

// jest.mock('../middleware/roleMiddleware', () => () => (req, res, next) => {
//   next();
// });

// let mongoServer;
// let app;
// let seed;
// let User;
// let Student;
// let testStudent;

// beforeAll(async () => {
//   mongoServer = await MongoMemoryServer.create();
//   const uri = mongoServer.getUri();

//   if (mongoose.connection.readyState !== 0) {
//     await mongoose.disconnect();
//   }

//   await mongoose.connect(uri);

//   app = require('../server');
//   seed = require('../seed/seed');
//   User = require('../models/User');
//   Student = require('../models/Student');

//   await seed();

//   const advisorUser = await User.findOne({ role: 'ADVISOR' });
//   if (advisorUser) {
//     mockActiveAdvisorUserId = advisorUser._id;
//   }

//   testStudent = await Student.findOne({ studentType: 'ADVISING' }).populate('user');
// }, 30000);

// afterAll(async () => {
//   if (mongoose.connection.readyState !== 0) {
//     await mongoose.connection.dropDatabase();
//     await mongoose.connection.close();
//   }
//   if (mongoServer) {
//     await mongoServer.stop();
//   }
// });

// describe('GUC Advising Backend Integration Tests (Reqs 1 - 8 - Bypassing Auth)', () => {

//   // Req 1: View Assigned Advising Students
//   describe('Req 1: View Assigned Advising Students', () => {
//     it('should allow viewing assigned advising students', async () => {
//       const res = await request(app).get('/api/advisors/advisingstudents');

//       expect(res.status).toBe(200);
//       expect(res.body.success !== false).toBeTruthy();
//     });
//   });

//   // Req 2: Search & Filter Advising Students
//   describe('Req 2: Search & Filter Advising Students', () => {
//     it('should allow searching advising students with valid query', async () => {
//       const res = await request(app).get('/api/advisors/advising-students/search?query=a');
//       expect(res.status).toBe(200);
//     });

//     it('should return empty array when search query matches nothing', async () => {
//       const res = await request(app).get('/api/advisors/advising-students/search?query=NONEXISTENT_QUERY_999');
//       expect(res.status).toBe(200);
//       if (res.body.data) {
//         expect(res.body.data.length).toBe(0);
//       }
//     });

//     it('should allow filtering advising students by major', async () => {
//       const res = await request(app).get('/api/advisors/advising-students/filter?major=CS');
//       expect(res.status).toBe(200);
//     });
//   });

//   // Req 3: View Specific Advising Student Details
//   describe('Req 3: View Specific Advising Student Details', () => {
//     it('should allow viewing specific student advising details by ID', async () => {
//       const targetId = testStudent._id || testStudent.studentId;
//       const res = await request(app).get(`/api/advisors/advising-students/${targetId}`);

//       expect(res.status).toBe(200);
//     });

//     it('should return 404 for non-existent student ID', async () => {
//       const fakeId = new mongoose.Types.ObjectId();
//       const res = await request(app).get(`/api/advisors/advising-students/${fakeId}`);

//       expect(res.status).toBe(404);
//     });

//     it('should handle malformed student ID gracefully', async () => {
//       const res = await request(app).get('/api/advisors/advising-students/invalid-id-format');
//       expect([400, 404, 500]).toContain(res.status);
//     });
//   });

//   // Req 4: View Student Academic History
//   describe('Req 4: View Student Academic History', () => {
//     it('should allow viewing academic history', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/academic-history/${targetId}`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

//   // Req 5: View Academic Year Transcript
//   describe('Req 5: View Academic Year Transcript', () => {
//     it('should allow viewing student transcript by year', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/transcript/${targetId}/2023-2024`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

//   // Req 6: Download Transcript as PDF
//   describe('Req 6: Download Transcript as PDF', () => {
//     it('should allow requesting transcript PDF and return pdf content type', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/transcript/${targetId}/2023-2024/pdf`);

//       expect([200, 201]).toContain(res.status);
//     });
//   });

//   // Req 7: View Student Scheduling Preferences
//   describe('Req 7: View Student Scheduling Preferences', () => {
//     it('should allow viewing student scheduling preferences', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/scheduling-preferences/${targetId}`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

//   // Req 8: View Mandatory-Course Candidates
//   describe('Req 8: View Mandatory-Course Candidates', () => {
//     it('should allow viewing mandatory course candidates', async () => {
//       const targetId = testStudent.studentId || testStudent._id;
//       const res = await request(app).get(`/api/advisors/mandatory-candidates/${targetId}`);

//       expect([200, 304]).toContain(res.status);
//     });
//   });

// });

// testing with authorization
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { JWT_SECRET } = require('../config/env');

let mongoServer;
let app;
let seed;
let User;
let Student;

let advisorUser;
let studentUser;
let testStudentDoc;

let advisorToken;
let studentToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  await mongoose.connect(uri);

  app = require('../server');
  seed = require('../seed/seed');
  User = require('../models/User');
  Student = require('../models/Student');

  await seed();

  // Find seeded Advisor user and issue token
  advisorUser = await User.findOne({ role: 'ADVISOR' });
  if (!advisorUser) {
    advisorUser = await User.create({
      email: 'advisor.test@guc.edu.eg',
      password: 'password123',
      role: 'ADVISOR',
    });
  }
  advisorToken = jwt.sign(
    { _id: advisorUser._id, id: advisorUser._id, role: advisorUser.role },
    JWT_SECRET || 'secret',
    { expiresIn: '1h' }
  );

  // Find or create non-advisor student user and issue token
  studentUser = await User.findOne({ role: 'STUDENT' });
  if (!studentUser) {
    studentUser = await User.create({
      email: 'student.test@guc.edu.eg',
      password: 'password123',
      role: 'STUDENT',
    });
  }
  studentToken = jwt.sign(
    { _id: studentUser._id, id: studentUser._id, role: studentUser.role },
    JWT_SECRET || 'secret',
    { expiresIn: '1h' }
  );

  testStudentDoc = await Student.findOne({ studentType: 'ADVISING' }).populate('user');
}, 30000);

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('GUC Advising Backend Integration & Authorization Tests (Reqs 1 - 8)', () => {

  // ==========================================
  // SECTION 1: FUNCTIONAL TESTS (AUTHORIZED)
  // ==========================================
  describe('Functional Tests with Valid Advisor Token', () => {

    it('Req 1: should allow viewing assigned advising students', async () => {
      const res = await request(app)
        .get('/api/advisors/advisingstudents')
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success !== false).toBeTruthy();
    });

    it('Req 2: should allow searching advising students with valid query', async () => {
      const res = await request(app)
        .get('/api/advisors/advising-students/search?query=a')
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
    });

    it('Req 2: should return empty array when search query matches nothing', async () => {
      const res = await request(app)
        .get('/api/advisors/advising-students/search?query=NONEXISTENT_QUERY_999')
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      if (res.body.data) {
        expect(res.body.data.length).toBe(0);
      }
    });

    it('Req 2: should allow filtering advising students by major', async () => {
      const res = await request(app)
        .get('/api/advisors/advising-students/filter?major=CS')
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
    });

    it('Req 3: should allow viewing specific student advising details by ID', async () => {
      const targetId = testStudentDoc._id || testStudentDoc.studentId;
      const res = await request(app)
        .get(`/api/advisors/advising-students/${targetId}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
    });

    it('Req 3: should return 404 for non-existent student ID', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .get(`/api/advisors/advising-students/${fakeId}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(404);
    });

    it('Req 3: should handle malformed student ID gracefully', async () => {
      const res = await request(app)
        .get('/api/advisors/advising-students/invalid-id-format')
        .set('Authorization', `Bearer ${advisorToken}`);

      expect([400, 404, 500]).toContain(res.status);
    });

    it('Req 4: should allow viewing academic history', async () => {
      const targetId = testStudentDoc.studentId || testStudentDoc._id;
      const res = await request(app)
        .get(`/api/advisors/academic-history/${targetId}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect([200, 304]).toContain(res.status);
    });

    it('Req 5: should allow viewing student transcript by year', async () => {
      const targetId = testStudentDoc.studentId || testStudentDoc._id;
      const res = await request(app)
        .get(`/api/advisors/transcript/${targetId}/2023-2024`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect([200, 304]).toContain(res.status);
    });

    it('Req 6: should allow requesting transcript PDF', async () => {
      const targetId = testStudentDoc.studentId || testStudentDoc._id;
      const res = await request(app)
        .get(`/api/advisors/transcript/${targetId}/2023-2024/pdf`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect([200, 201]).toContain(res.status);
    });

    it('Req 7: should allow viewing student scheduling preferences', async () => {
      const targetId = testStudentDoc.studentId || testStudentDoc._id;
      const res = await request(app)
        .get(`/api/advisors/scheduling-preferences/${targetId}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect([200, 304]).toContain(res.status);
    });

    it('Req 8: should allow viewing mandatory course candidates', async () => {
      const targetId = testStudentDoc.studentId || testStudentDoc._id;
      const res = await request(app)
        .get(`/api/advisors/mandatory-candidates/${targetId}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect([200, 304]).toContain(res.status);
    });
  });

  // ==========================================
  // SECTION 2: AUTHENTICATION TESTS (NO TOKEN)
  // ==========================================
  describe('Authentication Enforcement (401 Unauthorized)', () => {

    it('should deny access to Req 1 (View Assigned Students) when no token is provided', async () => {
      const res = await request(app).get('/api/advisors/advisingstudents');
      expect([401, 403]).toContain(res.status);
    });

    it('should deny access to Req 2 (Search Students) when no token is provided', async () => {
      const res = await request(app).get('/api/advisors/advising-students/search?query=a');
      expect([401, 403]).toContain(res.status);
    });

    it('should deny access to Req 3 (Student Details) when no token is provided', async () => {
      const targetId = testStudentDoc._id || testStudentDoc.studentId;
      const res = await request(app).get(`/api/advisors/advising-students/${targetId}`);
      expect([401, 403]).toContain(res.status);
    });

    it('should deny access to Req 7 (Scheduling Preferences) when no token is provided', async () => {
      const targetId = testStudentDoc._id || testStudentDoc.studentId;
      const res = await request(app).get(`/api/advisors/scheduling-preferences/${targetId}`);
      expect([401, 403]).toContain(res.status);
    });
  });

  // ==========================================
  // SECTION 3: ROLE AUTHORIZATION TESTS
  // ==========================================
  describe('Role Authorization Restrictions (ADVISOR-only routes)', () => {

    it('should deny non-ADVISOR role access to Req 1 (View Assigned Students)', async () => {
      const res = await request(app)
        .get('/api/advisors/advisingstudents')
        .set('Authorization', `Bearer ${studentToken}`);

      expect([401, 403]).toContain(res.status);
    });

    it('should deny non-ADVISOR role access to Req 2 (Search Advising Students)', async () => {
      const res = await request(app)
        .get('/api/advisors/advising-students/search?query=a')
        .set('Authorization', `Bearer ${studentToken}`);

      expect([401, 403]).toContain(res.status);
    });

    it('should deny non-ADVISOR role access to Req 2 (Filter Advising Students)', async () => {
      const res = await request(app)
        .get('/api/advisors/advising-students/filter?major=CS')
        .set('Authorization', `Bearer ${studentToken}`);

      expect([401, 403]).toContain(res.status);
    });

    it('should deny non-ADVISOR role access to Req 3 (View Specific Student Details)', async () => {
      const targetId = testStudentDoc._id || testStudentDoc.studentId;
      const res = await request(app)
        .get(`/api/advisors/advising-students/${targetId}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect([401, 403]).toContain(res.status);
    });

    it('should deny non-ADVISOR/COORDINATOR role access to Req 7 (Scheduling Preferences)', async () => {
      const targetId = testStudentDoc._id || testStudentDoc.studentId;
      const res = await request(app)
        .get(`/api/advisors/scheduling-preferences/${targetId}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect([401, 403]).toContain(res.status);
    });

    it('should deny non-ADVISOR/COORDINATOR role access to Req 8 (Mandatory Candidates)', async () => {
      const targetId = testStudentDoc._id || testStudentDoc.studentId;
      const res = await request(app)
        .get(`/api/advisors/mandatory-candidates/${targetId}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect([401, 403]).toContain(res.status);
    });

  });

});