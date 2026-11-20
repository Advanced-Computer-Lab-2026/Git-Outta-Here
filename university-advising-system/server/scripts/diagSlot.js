// Requirements: 43–46 — diagnostic script

/* Diagnostic: does the data satisfy the advising-requests query pipeline? */
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));
// Resolve modules from the server's node_modules.
module.paths.push(path.join(process.cwd(), 'node_modules'));
try { require('dotenv').config(); } catch { /* dotenv optional */ }

const mongoose = require('mongoose');

(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/university-advising');
  const SlotChangeRequest = require('../models/SlotChangeRequest');
  const Student = require('../models/Student');

  const requests = await SlotChangeRequest.find({}).lean();
  console.log('Total SlotChangeRequest docs:', requests.length);

  for (const r of requests.slice(0, 5)) {
    const student = await Student.findById(r.student)
      .populate('advisor', 'user')
      .populate('user', 'fullName')
      .lean();
    console.log(JSON.stringify({
      requestId: r._id,
      status: r.status,
      studentFound: Boolean(student),
      studentType: student?.studentType,
      studentId: student?.studentId,
      hasAdvisorRef: Boolean(student?.advisor),
      advisorPopulated: Boolean(student?.advisor?.user),
      createdAt: r.createdAt,
    }));
  }

  console.log('ADVISING students:', await Student.countDocuments({ studentType: 'ADVISING' }));
  console.log('ADVISING with advisor:', await Student.countDocuments({ studentType: 'ADVISING', advisor: { $ne: null } }));

  await mongoose.disconnect();
})().catch((e) => { console.error('DIAG ERROR:', e.message); process.exit(1); });
