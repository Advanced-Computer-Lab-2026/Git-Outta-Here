// Shared helpers for the integration tests. Everything here talks to the per-file test database.
const path = require('path');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');

const SERVER = path.resolve(__dirname, '..', '..', 'server');

const ACCOUNTS = {
  admin: { email: 'albus.dumbledore@guc.edu.eg', password: 'admin123' },
  coordinator: { email: 'minerva.mcgonagall@guc.edu.eg', password: 'cordin123' },
  advisorMina: { email: 'mina.abdelmassih@guc.edu.eg', password: 'Advisor@123' },
  advisorMariam: { email: 'mariam.fahmy@guc.edu.eg', password: 'Advisor@123' },
  advisorKirollos: { email: 'kirollos.emad@guc.edu.eg', password: 'Advisor@123' },
  advisorInactive: { email: 'filius.flitwick@guc.edu.eg', password: 'Advisor@123' },
  ahmed: { email: 'ahmed.ali@student.guc.edu.eg', password: 'Password123!', studentId: '64-10001' },
  sara: { email: 'sara.hassan@student.guc.edu.eg', password: 'Password123!', studentId: '64-10002' },
  salma: { email: 'salma.elghroury@student.guc.edu.eg', password: 'Password123!', studentId: '64-10003' },
  nour: { email: 'nour.essam@student.guc.edu.eg', password: 'Password123!', studentId: '64-10004' },
  youssef: { email: 'youssef.ayman@student.guc.edu.eg', password: 'Password123!', studentId: '64-10005' },
  nadia: { email: 'nadia.hassan@student.guc.edu.eg', password: 'Password123!', studentId: '64-20001' },
  inactiveStudent: { email: 'hossam.medhat@student.guc.edu.eg', password: 'Password123!', studentId: '64-20014' },
};

const model = (name) => require(path.join(SERVER, 'models', name));
const service = (name) => require(path.join(SERVER, 'services', name));
const util = (name) => require(path.join(SERVER, 'utils', name));
const getApp = () => require(path.join(SERVER, 'server'));

async function connect() {
  // Register every model so populate() works whatever a test loads first.
  for (const file of require('fs').readdirSync(path.join(SERVER, 'models'))) {
    if (file.endsWith('.js')) require(path.join(SERVER, 'models', file));
  }
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGO_URI);
  }
  // Wait for unique indexes (duplicate checks rely on them) before any test runs.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

async function disconnect() {
  await mongoose.connection.close();
}

// Signs a token for a seeded user without going through bcrypt (same payload the login endpoint issues).
async function tokenFor(email) {
  const user = await model('User').findOne({ email });
  if (!user) throw new Error(`No seeded user ${email}`);
  return jwt.sign({ id: user._id.toString(), email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

// Thin wrappers so tests read as `api.get(path, token)`.
const api = {
  get: (url, token) => request(getApp()).get(url).set(token ? bearer(token) : {}),
  post: (url, token, body) => request(getApp()).post(url).set(token ? bearer(token) : {}).send(body || {}),
  put: (url, token, body) => request(getApp()).put(url).set(token ? bearer(token) : {}).send(body || {}),
  patch: (url, token, body) => request(getApp()).patch(url).set(token ? bearer(token) : {}).send(body || {}),
  del: (url, token, body) => request(getApp()).delete(url).set(token ? bearer(token) : {}).send(body || {}),
};

// A test that documents a real backend bug: it is expected to FAIL today and will start failing
// loudly (so it can be switched to a normal test) once the bug is fixed. See testing/BUG_REPORT.md.
const knownBug = (bugId, name, fn) => test.failing(`${name} [KNOWN BUG ${bugId}]`, fn);

const oid = () => new mongoose.Types.ObjectId();

async function studentByStudentId(studentId) {
  return model('Student').findOne({ studentId });
}

module.exports = {
  ACCOUNTS, SERVER, model, service, util, getApp, connect, disconnect, tokenFor, bearer, api, knownBug, oid, studentByStudentId, request,
};
