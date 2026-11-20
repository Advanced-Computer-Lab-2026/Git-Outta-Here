// Data builders for states the seed does not contain (pending requests, approved requests, courses with given hours...).
const { model, oid } = require('./index');

async function course(over = {}) {
  const n = Math.floor(Math.random() * 1e6);
  const creditHours = over.creditHours || 3;
  return model('Course').create({
    courseCode: `FAC ${n}`, courseName: `Factory course ${n}`, creditHours, courseType: 'elective', faculty: 'MET', major: 'CS',
    recommendedSemester: [3], offeringSeason: ['Winter'], prerequisites: [], lectureHours: creditHours, tutorialHours: 0, labHours: 0, ...over,
  });
}

async function studentDoc(studentId) {
  return model('Student').findOne({ studentId });
}

async function advisorOf(email) {
  const user = await model('User').findOne({ email });
  return model('Advisor').findOne({ user: user._id });
}

// An extra-hours request in any state. `courses` is [{ course, creditHours, isRepeated }].
async function extraHoursRequest({ studentId, advisorEmail = 'mina.abdelmassih@guc.edu.eg', status = 'PENDING', settlementStatus = null, hours = 4, repeated = false, ...rest }) {
  const student = await studentDoc(studentId);
  const advisor = await advisorOf(advisorEmail);
  const term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
  const c = await course({ creditHours: hours });
  const price = repeated ? 1000 : 800;
  return model('ExtraHoursRequest').create({
    student: student._id, advisor: advisor._id, term: term._id, status, settlementStatus,
    courses: [{ course: c._id, courseCode: c.courseCode, courseName: c.courseName, creditHours: hours, isRepeated: repeated }],
    requestedCreditHours: hours,
    itemizedCost: { totalHours: hours, subtotals: [{ courseCode: c.courseCode, creditHours: hours, pricePerHour: price, subtotal: hours * price }], totalCost: hours * price },
    ...rest,
  });
}

async function wallet(studentId, balance) {
  const student = await studentDoc(studentId);
  return model('Wallet').findOneAndUpdate({ student: student.user }, { balance, status: 'ACTIVE' }, { upsert: true, new: true });
}

module.exports = { course, studentDoc, advisorOf, extraHoursRequest, wallet, oid };
