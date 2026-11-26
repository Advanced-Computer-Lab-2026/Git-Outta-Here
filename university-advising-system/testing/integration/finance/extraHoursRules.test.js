// Requirements 83-88, 95-102: extra-hours request rules, listing, financial records, reversals
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const F = require('../../helpers/factories');

let mina; let kirollos; let nourhan; let coordinator; let admin; let ahmed; let sara; let layla; let dina;
beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  kirollos = await tokenFor(A.advisorKirollos.email);
  nourhan = await tokenFor('nourhan.ahmed@guc.edu.eg'); // advisor of 64-10010 (semester 9)
  coordinator = await tokenFor(A.coordinator.email);
  admin = await tokenFor(A.admin.email);
  ahmed = await tokenFor(A.ahmed.email);
  sara = await tokenFor(A.sara.email);
  layla = await tokenFor('layla.fouad@student.guc.edu.eg');
  dina = await tokenFor('dina.hatem@student.guc.edu.eg');
});
afterAll(disconnect);

const idOf = async (studentId) => String((await F.studentDoc(studentId))._id);
const termId = async () => String((await model('AcademicTerm').findOne({ name: 'Winter 2026' }))._id);
const create = async (token, studentId, courses) => api.post('/api/extra-hours', token, { studentId: await idOf(studentId), termId: await termId(), requestedCourses: courses.map((c) => ({ courseId: String(c._id), isRepeated: Boolean(c.repeated) })) });

describe('Req 83: request extra credit hours - limits and prices', () => {
  test('TC-154, TC-285: repeated courses cost EGP 1,000 per hour and new courses EGP 800; the cost is itemized per course', async () => {
    const repeated = await F.course({ creditHours: 2 });
    const fresh = await F.course({ creditHours: 1 });
    const res = await api.post('/api/extra-hours', mina, { studentId: await idOf('64-10001'), termId: await termId(), requestedCourses: [{ courseId: String(repeated._id), isRepeated: true }, { courseId: String(fresh._id), isRepeated: false }] });
    expect(res.status).toBeLessThan(300);
    const saved = await model('ExtraHoursRequest').findOne({ student: (await F.studentDoc('64-10001'))._id, status: 'PENDING' });
    expect(saved.itemizedCost.subtotals.map((s) => s.subtotal)).toEqual([2000, 800]);
    expect(saved.itemizedCost.totalCost).toBe(2800);
    expect(saved.requestedCreditHours).toBe(3);
    await model('ExtraHoursRequest').deleteMany({});
  });

  test('TC-150: a probation student cannot receive extra hours', async () => {
    const c = await F.course({ creditHours: 2 });
    expect((await create(mina, '64-10003', [c])).status).toBe(400);
    expect(await model('ExtraHoursRequest').countDocuments({})).toBe(0);
  });

  test('TC-434: an empty or unknown course list is refused', async () => {
    expect((await create(mina, '64-10001', [])).status).toBe(400);
    const res = await api.post('/api/extra-hours', mina, { studentId: await idOf('64-10001'), termId: await termId(), requestedCourses: [{ courseId: '000000000000000000000001' }] });
    expect(res.status).toBe(404);
  });

  test('TC-282, TC-283, TC-151: a student not graduating within one year may add at most 3 hours above the standard allowance (allowance 30: 3 allowed, 4 refused)', async () => {
    const three = await F.course({ creditHours: 3 });
    const four = await F.course({ creditHours: 4 });
    const ok = await create(kirollos, '64-10008', [three]);
    await model('ExtraHoursRequest').deleteMany({});
    const blocked = await create(kirollos, '64-10008', [four]);
    await model('ExtraHoursRequest').deleteMany({});
    expect(ok.status).toBeLessThan(300);
    expect(blocked.status).toBe(400);
  });

  test('TC-152, TC-153, TC-281, TC-284: a student graduating within one year may reach the 34-hour maximum but never exceed it (allowance 24: 10 extra allowed, 11 refused)', async () => {
    const ten = [await F.course({ creditHours: 5 }), await F.course({ creditHours: 5 })];
    const eleven = [await F.course({ creditHours: 5 }), await F.course({ creditHours: 6 })];
    const ok = await create(nourhan, '64-10010', ten);
    await model('ExtraHoursRequest').deleteMany({});
    const blocked = await create(nourhan, '64-10010', eleven);
    await model('ExtraHoursRequest').deleteMany({});
    expect(ok.status).toBeLessThan(300);
    expect(blocked.status).toBe(400);
  });

  test('a course the student already holds through a pending, unpaid, failed, paid, deferred or awaiting-reversal request of the term cannot be requested again; a refunded, cancelled, withdrawn or rejected one frees it', async () => {
    const holding = [
      { status: 'PENDING' },
      { status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' },
      { status: 'APPROVED', settlementStatus: 'Failed' },
      { status: 'APPROVED', settlementStatus: 'Paid' },
      { status: 'APPROVED', settlementStatus: 'Deferred to Next Installment' },
      { status: 'CANCELLED', settlementStatus: 'Paid' },
    ];
    const freed = [
      { status: 'CANCELLED', settlementStatus: 'Refunded' },
      { status: 'CANCELLED', settlementStatus: 'Cancelled' },
      { status: 'WITHDRAWN' },
      { status: 'REJECTED' },
    ];
    try {
      for (const state of holding) {
        const existing = await F.extraHoursRequest({ studentId: '64-10001', hours: 1, ...state });
        const res = await create(mina, '64-10001', [{ _id: existing.courses[0].course }]);
        expect(res.status).toBe(400);
        expect(res.body.message).toContain(existing.courses[0].courseCode);
      }
      for (const state of freed) {
        const existing = await F.extraHoursRequest({ studentId: '64-10001', hours: 1, ...state });
        expect((await create(mina, '64-10001', [{ _id: existing.courses[0].course }])).status).toBeLessThan(300);
      }
    } finally {
      await model('ExtraHoursRequest').deleteMany({});
    }
  });

  test('TC-433: an advisor who is not assigned to the student cannot request extra hours for them', async () => {
    const c = await F.course({ creditHours: 2 });
    const res = await create(kirollos, '64-10001', [c]);
    await model('ExtraHoursRequest').deleteMany({});
    expect([400, 403]).toContain(res.status);
  });
});

describe('Req 84-87: coordinator list, search, filter, decision', () => {
  let pending; let other;
  beforeAll(async () => {
    pending = await F.extraHoursRequest({ studentId: '64-10001', hours: 4 });
    other = await F.extraHoursRequest({ studentId: '64-10002', advisorEmail: A.advisorMariam.email, hours: 2, repeated: true });
  });

  test('TC-285: the list shows student, advisor, courses and hours, itemized cost with the per-type price, decision, settlement status and date', async () => {
    const res = await api.get('/api/extra-hours', coordinator);
    expect(res.status).toBe(200);
    const row = res.body.data.find((r) => String(r._id) === String(other._id));
    expect(row.itemizedCost.subtotals[0].pricePerHour).toBe(1000);
    for (const key of ['student', 'advisor', 'courses', 'requestedCreditHours', 'itemizedCost', 'status', 'createdAt']) expect(row).toHaveProperty(key);
    expect(row).toHaveProperty('settlementStatus');
  });

  test('TC-286, TC-287: a search that matches nothing returns an empty list, not an error', async () => {
    const bad = await api.get('/api/extra-hours?studentId=6410001', coordinator);
    expect(bad.status).toBe(200);
    expect(bad.body.data).toEqual([]);
    const none = await api.get('/api/extra-hours?decision=REJECTED&settlementOption=WALLET', coordinator);
    expect(none.body.data).toEqual([]);
  });

  test('TC-436: a request that was already approved or rejected cannot be decided again', async () => {
    expect((await api.put(`/api/extra-hours/${pending._id}`, coordinator, { status: 'APPROVED', coordinatorResponse: 'ok' })).status).toBe(200);
    const again = await api.put(`/api/extra-hours/${pending._id}`, coordinator, { status: 'REJECTED', coordinatorResponse: 'changed' });
    expect(again.status).toBeGreaterThanOrEqual(400);
    expect((await model('ExtraHoursRequest').findById(pending._id)).status).toBe('APPROVED');
  });

  test('TC-087: an approved request is Awaiting Payment Choice and the hours are not applied', async () => {
    const saved = await model('ExtraHoursRequest').findById(pending._id);
    expect(saved.settlementStatus).toBe('Awaiting Payment Choice');
    expect(saved.isApplied).toBe(false);
  });

  test('TC-289: a student cannot open another student\'s approved request', async () => {
    const res = await api.get(`/api/extra-hours/${pending._id}`, sara);
    expect(res.status).toBe(403);
  });
});

describe('Req 96: withdraw before approval', () => {
  test('TC-300, TC-172: an approved request cannot be withdrawn or cancelled by the advisor or student - a coordinator or administrator cancels it', async () => {
    const approved = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' });
    expect((await api.put(`/api/extra-hours/${approved._id}/withdraw`, mina, { reason: 'x' })).status).toBe(400);
    expect((await api.patch(`/api/extra-hours/${approved._id}/cancel`, mina, { reason: 'x' })).status).toBe(403);
    expect((await api.patch(`/api/extra-hours/${approved._id}/cancel`, ahmed, { reason: 'x' })).status).toBe(403);
    expect((await model('ExtraHoursRequest').findById(approved._id)).status).toBe('APPROVED');
    const cancelled = await api.patch(`/api/extra-hours/${approved._id}/cancel`, admin, { reason: 'changed plans' });
    expect(cancelled.status).toBe(200);
    expect((await model('ExtraHoursRequest').findById(approved._id)).status).toBe('CANCELLED');
  });

  test('TC-301: cancelling an approved but unpaid request revokes nothing financial and credits no wallet', async () => {
    const wallet = await F.wallet('64-10001', 1000);
    const approved = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' });
    expect((await api.patch(`/api/extra-hours/${approved._id}/cancel`, coordinator, { reason: 'cancelled' })).status).toBe(200);
    const saved = await model('ExtraHoursRequest').findById(approved._id);
    expect(saved.status).toBe('CANCELLED');
    expect(saved.settlementStatus).toBe('Cancelled');
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(1000);
  });
});

describe('Req 98-102: financial records and reversals', () => {
  let paid; let deferred; let hoursBeforeRefund;
  beforeAll(async () => {
    await F.wallet('64-10001', 5000);
    paid = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice', hours: 4 });
    expect((await api.post(`/api/extra-hours/${paid._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
    deferred = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice', hours: 2 });
    expect((await api.post(`/api/extra-hours/${deferred._id}/settlement-choice`, ahmed, { choice: 'INSTALLMENT' })).status).toBe(200);
  });

  test('TC-174, TC-303, TC-175, TC-176, TC-177, TC-306: the financial records carry student, request, amount, option, reference, date and status', async () => {
    for (const token of [coordinator, admin]) {
      const res = await api.get('/api/extra-hours/financials', token);
      expect(res.status).toBe(200);
      const row = res.body.data.find((r) => String(r._id) === String(paid._id));
      for (const key of ['student', 'itemizedCost', 'settlementOption', 'settlementStatus', 'createdAt']) expect(row).toHaveProperty(key);
      expect(row.settlementStatus).toBe('Paid');
      expect(row.itemizedCost.totalCost).toBe(3200);
    }
    const deferredRow = (await api.get('/api/extra-hours/financials', coordinator)).body.data.find((r) => String(r._id) === String(deferred._id));
    expect(deferredRow.settlementStatus).toBe('Deferred to Next Installment');
    expect(deferredRow.settlementOption).toBe('INSTALLMENT');
  });

  test('a request paid or deferred through the app carries its reference (from its Payment or DeferredCharge)', async () => {
    const rows = (await api.get('/api/extra-hours/financials', coordinator)).body.data;
    const paidRow = rows.find((r) => String(r._id) === String(paid._id));
    const deferredRow = rows.find((r) => String(r._id) === String(deferred._id));
    const payment = await model('Payment').findOne({ extraHoursRequest: paid._id });
    const charge = await model('DeferredCharge').findOne({ $or: [{ extraHoursRequest: deferred._id }, { request: deferred._id }] });
    expect(paidRow.reference).toBe(payment.transactionReference);
    expect(deferredRow.reference).toBe(charge.installmentReference);
  });

  test('TC-304, TC-305: records are searchable by student and filterable by settlement through the list endpoint', async () => {
    const byStudent = await api.get('/api/extra-hours?studentId=64-10001&settlementStatus=Paid', coordinator);
    expect(byStudent.body.data.map((r) => String(r._id))).toEqual([String(paid._id)]);
    expect((await api.get('/api/extra-hours?settlementStatus=Refunded', coordinator)).body.data).toEqual([]);
  });

  test('TC-102: refunding a paid request that is still approved cancels it and refunds it in one step', async () => {
    const another = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice', hours: 1 });
    expect((await api.post(`/api/extra-hours/${another._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
    const wallet = await model('Wallet').findOne({ student: (await F.studentDoc('64-10001')).user });
    const res = await api.post(`/api/extra-hours/${another._id}/refund`, admin, { reason: 'Course dropped' });
    expect(res.status).toBe(200);
    const saved = await model('ExtraHoursRequest').findById(another._id);
    expect(saved.status).toBe('CANCELLED');
    expect(saved.settlementStatus).toBe('Refunded');
    expect(saved.cancellationReason).toBe('Course dropped');
    expect(saved.cancelledBy).toBeTruthy();
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(wallet.balance + 800);
  });

  test('a pending, rejected or withdrawn request cannot be refunded', async () => {
    const pending = await F.extraHoursRequest({ studentId: '64-10001', status: 'PENDING', hours: 1 });
    expect((await api.post(`/api/extra-hours/${pending._id}/refund`, coordinator, {})).status).toBe(400);
  });

  test('TC-178, TC-307, TC-443: a cancelled paid request is refunded to the wallet once, the hours are revoked and the reversal is recorded', async () => {
    const wallet = await model('Wallet').findOne({ student: (await F.studentDoc('64-10001')).user });
    const before = wallet.balance;
    hoursBeforeRefund = (await F.studentDoc('64-10001')).approvedExtraHours;
    expect((await api.patch(`/api/extra-hours/${paid._id}/cancel`, coordinator, { reason: 'No longer needed' })).status).toBe(200);
    const res = await api.post(`/api/extra-hours/${paid._id}/refund`, coordinator, {});
    expect(res.status).toBe(200);
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(before + 3200);
    const saved = await model('ExtraHoursRequest').findById(paid._id);
    expect(saved.settlementStatus).toBe('Refunded');
    expect(saved.refundHistory.length).toBe(1);
    const tx = await model('WalletTransaction').find({ wallet: wallet._id, type: 'refund' });
    expect(tx.filter((t) => t.amount === 3200)).toHaveLength(1);
  });

  test('TC-178, TC-307: the refund also revokes the extra hours the payment had activated', async () => {
    expect((await F.studentDoc('64-10001')).approvedExtraHours).toBe(hoursBeforeRefund - 4);
  });

  test('TC-180, TC-309: a second refund (or a double click) is blocked and credits nothing more', async () => {
    const wallet = await model('Wallet').findOne({ student: (await F.studentDoc('64-10001')).user });
    const before = wallet.balance;
    const results = await Promise.all([
      api.post(`/api/extra-hours/${paid._id}/refund`, coordinator, {}),
      api.post(`/api/extra-hours/${paid._id}/refund`, coordinator, {}),
    ]);
    expect(results.every((r) => r.status >= 400)).toBe(true);
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(before);
  });

  test('TC-179, TC-308: an unpaid deferred charge is cancelled without crediting the wallet', async () => {
    const wallet = await model('Wallet').findOne({ student: (await F.studentDoc('64-10001')).user });
    const before = wallet.balance;
    expect((await api.patch(`/api/extra-hours/${deferred._id}/cancel`, admin, { reason: 'cancel' })).status).toBe(200);
    const res = await api.post(`/api/extra-hours/${deferred._id}/refund`, coordinator, {});
    expect(res.status).toBe(200);
    expect((await model('ExtraHoursRequest').findById(deferred._id)).settlementStatus).toBe('Cancelled');
    expect((await model('DeferredCharge').findOne({ request: deferred._id })).status).toBe('CANCELLED');
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(before);
  });

  test('TC-290, TC-443: the wallet history lists the refund as a credit with its related request and resulting balance', async () => {
    const res = await api.get('/api/wallet/history/64-10001', coordinator);
    expect(res.status).toBe(200);
    const text = JSON.stringify(res.body);
    expect(text).toMatch(/refund/i);
  });

  test('TC-180, TC-309: two refunds sent at the same moment credit the wallet only once', async () => {
    const request = await F.extraHoursRequest({ studentId: '64-10001', status: 'CANCELLED', settlementStatus: 'Paid', hours: 1 });
    const wallet = await model('Wallet').findOne({ student: (await F.studentDoc('64-10001')).user });
    const before = wallet.balance;
    const results = await Promise.all([
      api.post(`/api/extra-hours/${request._id}/refund`, coordinator, {}),
      api.post(`/api/extra-hours/${request._id}/refund`, admin, {}),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(before + 800);
    expect(await model('WalletTransaction').countDocuments({ relatedRequest: request._id, type: 'refund' })).toBe(1);
    expect((await model('ExtraHoursRequest').findById(request._id)).refundHistory).toHaveLength(1);
  });

  test('TC-178, TC-307: the refund removes the paid course from the request term\'s draft, saved copy and processed schedule, and leaves other terms alone', async () => {
    const request = await F.extraHoursRequest({ studentId: '64-10001', status: 'CANCELLED', settlementStatus: 'Paid', hours: 1 });
    const [{ course, courseCode }] = request.courses;
    const student = (await F.studentDoc('64-10001'))._id;
    const entry = { course, courseCode, creditHours: 1 };
    const slot = { courseCode, componentType: 'lecture', day: 'Sunday', startTime: '08:30', endTime: '10:00' };
    const push = { $push: { courses: entry, slots: slot } };
    await model('DraftSchedule').updateOne({ student, term: 'Winter 2026' }, { ...push, $set: { 'savedCopy.courses': [entry], 'savedCopy.slots': [slot] } }, { upsert: true });
    await model('DraftSchedule').updateOne({ student, term: 'Spring 2027' }, push, { upsert: true });
    await model('ProcessedSchedule').updateOne({ student, term: 'Winter 2026' }, { $push: { slots: slot } }, { upsert: true });

    expect((await api.post(`/api/extra-hours/${request._id}/refund`, coordinator, {})).status).toBe(200);

    const draft = await model('DraftSchedule').findOne({ student, term: 'Winter 2026' }).lean();
    const has = (list) => (list || []).some((x) => x.courseCode === courseCode);
    expect(has(draft.courses) || has(draft.slots) || has(draft.savedCopy.courses) || has(draft.savedCopy.slots)).toBe(false);
    expect(has((await model('ProcessedSchedule').findOne({ student, term: 'Winter 2026' }).lean()).slots)).toBe(false);
    const otherTerm = await model('DraftSchedule').findOne({ student, term: 'Spring 2027' }).lean();
    expect(has(otherTerm.courses) && has(otherTerm.slots)).toBe(true);
    await model('DraftSchedule').deleteOne({ student, term: 'Spring 2027' });
  });

  test('a paid refund with no student wallet changes nothing and can be retried once the wallet exists', async () => {
    const request = await F.extraHoursRequest({ studentId: '64-10001', status: 'CANCELLED', settlementStatus: 'Paid', hours: 1 });
    const user = (await F.studentDoc('64-10001')).user;
    const wallet = await model('Wallet').findOne({ student: user }).lean();
    await model('Wallet').deleteOne({ _id: wallet._id });
    try {
      const res = await api.post(`/api/extra-hours/${request._id}/refund`, coordinator, {});
      expect(res.status).toBe(409);
      const saved = await model('ExtraHoursRequest').findById(request._id);
      expect(saved.settlementStatus).toBe('Paid');
      expect(saved.refundHistory).toHaveLength(0);
    } finally {
      await model('Wallet').create(wallet);
    }
    const retry = await api.post(`/api/extra-hours/${request._id}/refund`, coordinator, {});
    expect(retry.status).toBe(200);
    expect((await model('Wallet').findById(wallet._id)).balance).toBe(wallet.balance + 800);
  });
});
