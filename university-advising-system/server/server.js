// Requirements: none — application entry point (starts the schedulers for Reqs 118, 121, 131–147 and 151–153)

const dns = require('dns');
const net = require('net');
if (dns.setDefaultResultOrder) dns.setDefaultResultOrder('ipv4first');
if (net.setDefaultAutoSelectFamily) net.setDefaultAutoSelectFamily(false);

const http = require('http');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const config = require('./config/env');
const errorHandler = require('./middleware/errorMiddleware');
const { initRealtime } = require('./socket');
const probationService = require('./services/probationService');
const slotChangeService = require('./services/slotChangeService');
const swapExpiryService = require('./services/swapExpiryService');
const removalRequestExpiryService = require('./services/removalRequestExpiryService');

// Route imports
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const studentRoutes = require('./routes/studentRoutes');
const advisorRoutes = require('./routes/advisorRoutes');
const termRoutes = require('./routes/termRoutes');
const courseRoutes = require('./routes/courseRoutes');
const offeringRoutes = require('./routes/offeringRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const slotChangeRoutes = require('./routes/slotChangeRoutes');
const mandatoryCourseRoutes = require('./routes/mandatoryCourseRoutes');
const extraHoursRoutes = require('./routes/extraHoursRoutes');
const walletRoutes = require('./routes/walletRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const graduationRoutes = require('./routes/graduationRoutes');
const exitExamRoutes = require('./routes/exitExamRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const activityRoutes = require('./routes/activityRoutes');
const templateRoutes = require('./routes/templateRoutes');
const profileRoutes = require('./routes/profileRoutes');
const preferenceRoutes = require('./routes/preferenceRoutes');
const deferredChargeRoutes = require('./routes/deferredChargeRoutes');
const probationRoutes = require('./routes/probationRoutes');
const summerRoutes = require('./routes/summerRoutes');
const meetingRoutes = require('./routes/meetingRoutes');
const examScheduleRoutes = require('./routes/examScheduleRoutes');
const meetingReminderService = require('./services/meetingReminderService');
const advisingReminderService = require('./services/advisingReminderService');
const summerSchedulerService = require('./services/summerSchedulerService');
const examVotingService = require('./services/examVotingService');
const advisorFeedbackRoutes = require('./routes/advisorFeedbackRoutes');
const advisorFeedbackService = require('./services/advisorFeedbackService');
const foodOrderRoutes = require('./routes/foodOrderRoutes');
const app = express();

const allowedOrigins = Array.from(
  new Set([
    config.CLIENT_URL,
    config.CHEF_URL,
  ].filter(Boolean))
);

const isAllowedOrigin = (origin, callback) => {
  // Allow non-browser / same-origin / server-to-server requests with no Origin header
  if (!origin) return callback(null, true);
  if (allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
};

// Database Connection
if (config.NODE_ENV !== 'test') {
  connectDB();
}

// Middleware
app.use(cors({
  origin: isAllowedOrigin,
  credentials: true,
  // Req. 116 - let the SPA read the .ics download filename/metadata.
  exposedHeaders: ['Content-Disposition', 'X-Calendar-Timezone', 'X-Calendar-Event-Count'],
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ status: 'UP', timestamp: new Date() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/users', userRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/advisors', advisorRoutes);
app.use('/api/terms', termRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/offerings', offeringRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/slot-changes', slotChangeRoutes);
app.use('/api/mandatory-courses', mandatoryCourseRoutes);
app.use('/api/extra-hours', extraHoursRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/graduation', graduationRoutes);
app.use('/api/exit-exams', exitExamRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/preferences', preferenceRoutes); // Req 57
app.use('/api/deferred-charges', deferredChargeRoutes);
app.use('/api/probation', probationRoutes); // Req. 118
app.use('/api/summer', summerRoutes); // Reqs. 129–148
app.use('/api/meetings', meetingRoutes); // Reqs. 149–155
app.use('/api/advisor-feedback', advisorFeedbackRoutes); // Req. 153-160
app.use('/api/exam-schedules', examScheduleRoutes); // Reqs. 156–176
// Mount template routes (Req. 28, 29)
app.use('/api/templates', templateRoutes);
// Mini Talabat — campus food ordering & Chef portal API
app.use('/api/food-orders', foodOrderRoutes);

// Error Handling Middleware
app.use(errorHandler);

if (config.NODE_ENV !== 'test') {
  // Req. 117 — Socket.IO shares the HTTP server so JWTs and CORS stay identical.
  const server = http.createServer(app);
  initRealtime(server);

  // Req. 118 — evaluate finished terms on boot and every 6 hours. The service
  // is idempotent (per-term stamp), so restarting the server cannot re-email.
  probationService.startScheduler();

  // Req. 121 — remind assigned advisors / coordinators before the advising
  // deadline for schedules that remain open (mail + in-app notification).
  advisingReminderService.startScheduler();
  slotChangeService.startExpirationScheduler();
  // Req. 6, 38 — open swap requests expire at the term's swap deadline.
  swapExpiryService.startExpirationScheduler();
  // Reqs. 16, 17 — pending mandatory-course removal requests expire at the advising deadline.
  removalRequestExpiryService.startExpirationScheduler();
  // Reqs. 131–147 — Summer notices, seat holds and waiting lists.
  summerSchedulerService.startScheduler();
  // Reqs. 151–153 — meeting reminders, expired change requests and calendar retries.
  meetingReminderService.startScheduler();
  // Reqs. 170, 172 — exam voting closes at its deadline.
  examVotingService.startScheduler();
  // Req. 160 — check every 6 hours whether flagged advisors improved after a meeting, and notify the Coordinators.
  const checkImprovements = () => advisorFeedbackService.evaluateImprovements().catch((err) => console.error('[advisor-feedback] Improvement check failed:', err.message));
  setTimeout(checkImprovements, 30 * 1000);
  setInterval(checkImprovements, 6 * 60 * 60 * 1000);

  server.listen(config.PORT, () => {
    console.log(`University Advising Server running on port ${config.PORT}`);
  });
}

module.exports = app;
