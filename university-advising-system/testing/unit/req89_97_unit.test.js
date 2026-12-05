/**
 * Requirements 89-97 (wallet and extra-hours settlement): unit tests.
 * No database and no server: pure logic, model validation and PDF content.
 *
 *   npx jest tests/req89_97_unit.test.js --prefix server   (or: cd server && npx jest tests/req89_97_unit.test.js)
 */

// ---------------------------------------------------------------------------
// A recording stand-in for PDFKit, so we can assert exactly which text a PDF contains.
// ---------------------------------------------------------------------------
const mockTexts = [];
jest.mock('pdfkit', () => {
  return class FakePDFDocument {
    constructor() {
      this.y = 0;
      this.page = { width: 595, margins: { right: 48, bottom: 48 } };
    }
    pipe() { return this; }
    end() { return this; }
    font() { return this; }
    fontSize() { return this; }
    fillColor() { return this; }
    strokeColor() { return this; }
    lineWidth() { return this; }
    moveTo() { return this; }
    lineTo() { return this; }
    stroke() { return this; }
    rect() { return this; }
    roundedRect() { return this; }
    image() { return this; }
    fill() { return this; }
    heightOfString() { return 14; }
    text(value) {
      if (typeof value === 'string') mockTexts.push(value);
      this.y += 12;
      return this;
    }
  };
});

const { createReceiptPDF, createDeferredConfirmationPDF, createRefundRecordPDF } = require('../../server/utils/receiptPdf');
const extraHoursController = require('../../server/controllers/extraHoursController');
const Payment = require('../../server/models/Payment');
const WalletTransaction = require('../../server/models/WalletTransaction');
const Wallet = require('../../server/models/Wallet');
const DeferredCharge = require('../../server/models/DeferredCharge');
const ExtraHoursRequest = require('../../server/models/ExtraHoursRequest');

const mongoose = require('mongoose');
const oid = () => new mongoose.Types.ObjectId();

const student = { studentName: 'Ahmed Mohamed Ali', studentId: '67-10001', major: 'CS' };

function singleCourseData(extra = {}) {
  return {
    student,
    term: 'Winter 2026',
    requestedCreditHours: 4,
    courses: [{ courseCode: 'DMET 501', courseName: 'Introduction to Media Engineering', creditHours: 4, isRepeated: false }],
    itemizedCost: {
      totalHours: 4,
      totalCost: 3200,
      subtotals: [{ courseCode: 'DMET 501', creditHours: 4, pricePerHour: 800, subtotal: 3200 }]
    },
    ...extra
  };
}

function multiCourseData(extra = {}) {
  return {
    student,
    term: 'Winter 2026',
    requestedCreditHours: 7,
    courses: [
      { courseCode: 'CSEN 102', courseName: 'Introduction to Computer Science', creditHours: 4, isRepeated: false },
      { courseCode: 'MATH 301', courseName: 'Mathematics III', creditHours: 3, isRepeated: true }
    ],
    itemizedCost: {
      totalHours: 7,
      totalCost: 6200,
      subtotals: [
        { courseCode: 'CSEN 102', creditHours: 4, pricePerHour: 800, subtotal: 3200 },
        { courseCode: 'MATH 301', creditHours: 3, pricePerHour: 1000, subtotal: 3000 }
      ]
    },
    ...extra
  };
}

const sink = { write() {}, end() {}, on() {}, once() {}, emit() {} };
const count = (needle) => mockTexts.filter((t) => t.includes(needle)).length;
const allText = () => mockTexts.join(' | ');

beforeEach(() => {
  mockTexts.length = 0;
});

// ===========================================================================
// Req. 94: payment receipt and deferred-payment confirmation PDFs
// ===========================================================================
describe('Req. 94: receipt and deferred-confirmation PDF content', () => {
  const paidData = (extra = {}) => singleCourseData({
    payment: {
      transactionReference: 'PAY-WALLET-67-10001-0311',
      paymentMethod: 'WALLET',
      amount: 3200,
      paidAt: '2026-11-12T10:00:00Z'
    },
    ...extra
  });

  const deferredData = (extra = {}) => singleCourseData({
    deferredCharge: {
      installmentReference: 'DEF-INST-67-10001-00312',
      amount: 3200,
      confirmedAt: '2026-11-13T10:00:00Z',
      relatedInstallment: 'Next University Installment'
    },
    ...extra
  });

  test('TC-168: a paid receipt states the payment method and the transaction reference', () => {
    createReceiptPDF(paidData(), sink);
    const text = allText();
    expect(text).toContain('Payment Receipt');
    expect(text).toContain('PAY-WALLET-67-10001-0311');
    expect(text).toContain('Wallet');
    expect(text).not.toContain('Student Digital Wallet');
    expect(text).toContain('EGP 3,200');
    // Same formal layout as the deferred confirmation: labelled fields, an Amount paid total row and a plain note.
    expect(text).toContain('PAYMENT METHOD');
    expect(text).toContain('Amount paid');
    expect(text).toMatch(/November 12, 2026/);
    expect(text).toContain('Paid in full.');
    expect(text).toContain('Computer Science');
  });

  test('the receipt opens with the university, then the document title', () => {
    createReceiptPDF(paidData(), sink);
    expect(mockTexts.slice(0, 2)).toEqual(['German University in Cairo', 'Payment Receipt']);
  });

  test('Req. 102: a refund record has the same formal layout, the amount refunded once and where it went', () => {
    createRefundRecordPDF(singleCourseData({
      refund: { reference: 'PAY-WALLET-67-10001-0311', amount: 3200, refundedTo: 'Wallet', refundedAt: '2026-11-15T10:00:00Z' }
    }), sink);
    const text = allText();
    expect(mockTexts.slice(0, 2)).toEqual(['German University in Cairo', 'Refund Record']);
    expect(text).toContain('REFUNDED TO');
    expect(text).toContain('Amount refunded');
    expect(text).toMatch(/November 15, 2026/);
    expect(text).toContain('Refunded to your wallet.');
    expect(count('PAY-WALLET-67-10001-0311')).toBe(1);
    expect(count('EGP 3,200')).toBe(2); // the line total and the amount refunded
    expect(count('Winter 2026')).toBe(1);
    expect(text).not.toMatch(/receipt/i);
  });

  test('a card receipt says Card and only the last four digits of the card', () => {
    createReceiptPDF(paidData({
      payment: {
        transactionReference: 'PAY-GW-SANDBOX-1',
        paymentMethod: 'GATEWAY',
        cardBrand: 'Visa (Stripe Test)',
        cardLast4: '4242',
        amount: 3200
      }
    }), sink);
    const text = allText();
    expect(text).toContain('•••• 4242'); // masked: four dots, then the last four digits
    expect(text).not.toContain('Payment Gateway');
    expect(text).not.toContain('Visa');
    expect(text).not.toMatch(/\b\d{12,19}\b/); // never a full card number
  });

  test('TC-169: a deferred confirmation shows installment reference, amount due, related installment and confirmation date', () => {
    createDeferredConfirmationPDF(deferredData(), sink);
    const text = allText();
    expect(text).toContain('DEF-INST-67-10001-00312');
    expect(text).toContain('Amount due');
    expect(text).toContain('EGP 3,200');
    // The installment is named from the term: a Winter 2026 fee is due with the Spring 2027 installment.
    expect(text).toContain('Payment is due with the Spring 2027 installment');
    // Labels are printed in capitals; the date in full.
    expect(text).toContain('CONFIRMATION DATE');
    expect(text).toMatch(/November 1[23], 2026/);
    // The student block: name, ID and the full major name, with no dot separators.
    expect(text).toContain('STUDENT ID');
    expect(text).toContain('Computer Science');
    expect(text).not.toContain(' · Computer Science');
  });

  test('the deferred confirmation opens with the university, then the document title', () => {
    createDeferredConfirmationPDF(deferredData(), sink);
    expect(mockTexts.slice(0, 2)).toEqual(['German University in Cairo', 'Deferred Payment Confirmation']);
  });

  test('TC-298: a deferred confirmation is never labelled a receipt, and says so exactly once', () => {
    createDeferredConfirmationPDF(deferredData(), sink);
    expect(mockTexts).toContain('Deferred Payment Confirmation');
    expect(mockTexts).not.toContain('Payment receipt');
    // the only place the word "receipt" may appear is the "not a paid receipt" sentence of the Payment due panel
    const receiptMentions = mockTexts.filter((t) => /receipt/i.test(t));
    expect(receiptMentions).toHaveLength(1);
    expect(receiptMentions[0]).toMatch(/is not a paid receipt\.$/);
  });

  test('a paid receipt never carries the deferral wording', () => {
    createReceiptPDF(paidData(), sink);
    expect(allText()).not.toMatch(/not a paid receipt/i);
    expect(allText()).not.toMatch(/deferr/i);
  });

  test('no fact is repeated: the reference, the amount and the term each appear once (single course)', () => {
    createReceiptPDF(paidData(), sink);
    expect(count('PAY-WALLET-67-10001-0311')).toBe(1);
    expect(count('EGP 3,200')).toBe(2); // the invoice table's line total and the amount paid
    expect(count('Winter 2026')).toBe(1);

    mockTexts.length = 0;
    createDeferredConfirmationPDF(deferredData(), sink);
    expect(count('DEF-INST-67-10001-00312')).toBe(1);
    expect(count('EGP 3,200')).toBe(2); // the line total and the amount due
    expect(count('Winter 2026')).toBe(1);
  });

  test('several courses show each course with hours, price per hour and a subtotal, and the amount once', () => {
    createReceiptPDF(multiCourseData({
      payment: { transactionReference: 'PAY-GW-1', paymentMethod: 'WALLET', amount: 6200 }
    }), sink);
    const text = allText();
    expect(text).toContain('CSEN 102');
    expect(text).toContain('MATH 301');
    expect(text).toContain('EGP 800');
    expect(text).toContain('EGP 1,000');
    expect(text).toContain('TOTAL'); // the invoice table's Total column
    expect(text).toContain('EGP 3,200');
    expect(text).toContain('EGP 3,000');
    expect(count('EGP 6,200')).toBe(1);
  });

  test('student identity is included on both documents', () => {
    createReceiptPDF(paidData(), sink);
    expect(allText()).toContain('Ahmed Mohamed Ali');
    expect(allText()).toContain('67-10001');

    mockTexts.length = 0;
    createDeferredConfirmationPDF(deferredData(), sink);
    expect(allText()).toContain('Ahmed Mohamed Ali');
    expect(allText()).toContain('67-10001');
  });

  test('falls back to the courses list when no itemized subtotals exist', () => {
    const data = paidData({ itemizedCost: { totalHours: 4, totalCost: 3200, subtotals: [] } });
    createReceiptPDF(data, sink);
    expect(allText()).toContain('DMET 501');
    expect(allText()).toContain('Introduction to Media Engineering');
  });
});

// ===========================================================================
// Req. 95: status and decision history timeline
// ===========================================================================
describe('Req. 95: decision history and status', () => {
  const build = extraHoursController.buildDecisionTimeline;
  const base = (over = {}) => ({
    _id: oid(),
    status: 'APPROVED',
    settlementStatus: 'Awaiting Payment Choice',
    requestedCreditHours: 4,
    courses: [{ courseCode: 'CSEN 102', courseName: 'Intro', creditHours: 4 }],
    itemizedCost: { totalCost: 3200, totalHours: 4 },
    createdAt: new Date('2026-11-14T10:00:00Z'),
    updatedAt: new Date('2026-11-14T11:00:00Z'),
    refundHistory: [],
    ...over
  });

  test.each([
    ['a pending petition', { status: 'PENDING', settlementStatus: null }, 'Pending Review'],
    ['an approved request with no settlement choice', {}, 'Awaiting Payment Choice'],
    ['a rejected request', { status: 'REJECTED', settlementStatus: null }, 'Rejected'],
    ['a cancelled request', { status: 'CANCELLED', settlementStatus: 'Cancelled' }, 'Cancelled'],
    ['a withdrawn petition', { status: 'WITHDRAWN', settlementStatus: null }, 'Cancelled']
  ])('%s is reported as "%s"', (_label, over, expected) => {
    expect(build(base(over), null, null).currentStatus).toBe(expected);
  });

  test('TC-170: a paid request is reported as Paid', () => {
    const { currentStatus } = build(base({ settlementStatus: 'Paid', appliedAt: new Date('2026-11-14T12:00:00Z') }),
      { status: 'COMPLETED', paidAt: new Date('2026-11-14T12:00:00Z') }, null);
    expect(currentStatus).toBe('Paid');
  });

  test('a deferred request is reported as Deferred to Next Installment', () => {
    const { currentStatus } = build(base({ settlementStatus: 'Deferred to Next Installment', appliedAt: new Date('2026-11-14T12:00:00Z') }),
      null, { confirmedAt: new Date('2026-11-14T12:00:00Z') });
    expect(currentStatus).toBe('Deferred to Next Installment');
  });

  test('TC-170: a refunded request is reported as Refunded', () => {
    const { currentStatus } = build(base({
      status: 'CANCELLED',
      settlementStatus: 'Refunded',
      refundHistory: [{ type: 'WALLET_REFUND', refundedAt: new Date('2026-11-14T13:00:00Z') }]
    }), { status: 'COMPLETED', paidAt: new Date('2026-11-14T12:00:00Z') }, null);
    expect(currentStatus).toBe('Refunded');
  });

  test('the Coordinator decision is exposed with the response note', () => {
    const { coordinatorDecision } = build(base({ coordinatorResponse: 'Approved for graduation.' }), null, null);
    expect(coordinatorDecision.decision).toBe('APPROVED');
    expect(coordinatorDecision.responseNote).toBe('Approved for graduation.');

    const rejected = build(base({ status: 'REJECTED', settlementStatus: null, coordinatorResponse: 'Over the limit.' }), null, null);
    expect(rejected.coordinatorDecision.decision).toBe('REJECTED');
    expect(rejected.coordinatorDecision.responseNote).toBe('Over the limit.');
  });

  test('the timeline is strictly chronological', () => {
    const paidAt = new Date('2026-11-14T12:00:00Z');
    const { timeline } = build(base({ settlementStatus: 'Paid', appliedAt: paidAt }),
      { status: 'COMPLETED', paidAt, paymentMethod: 'WALLET', transactionReference: 'PAY-WALLET-1' }, null);
    const times = timeline.map((e) => new Date(e.timestamp).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(timeline.length).toBeGreaterThanOrEqual(3);
  });

  test('the timeline never repeats an event title', () => {
    const paidAt = new Date('2026-11-14T12:00:00Z');
    const { timeline } = build(base({ settlementStatus: 'Paid', appliedAt: paidAt }),
      { status: 'COMPLETED', paidAt, paymentMethod: 'WALLET', transactionReference: 'PAY-WALLET-1' }, null);
    const titles = timeline.map((e) => e.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  test('every event names who did it and what happened', () => {
    const { timeline } = build(base({ coordinatorResponse: 'Approved.' }), null, null);
    timeline.forEach((e) => {
      expect(e.title).toBeTruthy();
      expect(e.actor && e.actor.name).toBeTruthy();
      expect(e.note).toBeTruthy();
      expect(e.timestamp).toBeTruthy();
    });
  });

  test('the settlement event of a paid request records the method and reference', () => {
    const paidAt = new Date('2026-11-14T12:00:00Z');
    const { timeline } = build(base({ settlementStatus: 'Paid', appliedAt: paidAt }),
      { status: 'COMPLETED', paidAt, paymentMethod: 'WALLET', transactionReference: 'PAY-WALLET-777' }, null);
    const text = JSON.stringify(timeline);
    expect(text).toMatch(/PAY-WALLET-777|wallet/i);
  });

  test('the settlement event of a deferral records the deferral reference', () => {
    const at = new Date('2026-11-14T12:00:00Z');
    const { timeline } = build(base({ settlementStatus: 'Deferred to Next Installment', appliedAt: at }),
      null, { confirmedAt: at, installmentReference: 'DEF-INST-67-10001-0001' });
    expect(JSON.stringify(timeline)).toMatch(/DEF-INST-67-10001-0001|installment/i);
  });
});

// ===========================================================================
// Req. 89 / 91 / 92: data rules enforced by the models
// ===========================================================================
describe('Req. 89: wallet ledger model', () => {
  test('a ledger entry needs a wallet, an amount, a type and the resulting balance', () => {
    const err = new WalletTransaction({}).validateSync();
    expect(Object.keys(err.errors).sort()).toEqual(['amount', 'resultingBalance', 'type', 'wallet']);
  });

  test('refund credits and payment debits are both valid ledger types, and nothing else is', () => {
    const ok = (type) => new WalletTransaction({ wallet: oid(), amount: 10, type, resultingBalance: 10 }).validateSync();
    expect(ok('refund')).toBeUndefined();
    expect(ok('debit')).toBeUndefined();
    expect(ok('payment')).toBeUndefined();
    expect(ok('bonus').errors.type).toBeDefined();
  });

  test('a ledger entry keeps the related request and the date it was recorded', () => {
    expect(WalletTransaction.schema.paths.relatedRequest).toBeDefined();
    expect(WalletTransaction.schema.options.timestamps).toBe(true);
  });

  test('a wallet belongs to exactly one user and starts at zero', () => {
    expect(Wallet.schema.paths.student.options.unique).toBe(true);
    expect(new Wallet({ student: oid() }).balance).toBe(0);
  });
});

describe('Req. 91: payment records never hold card data', () => {
  test('the payment schema has no field for a card number, CVV or password', () => {
    const paths = Object.keys(Payment.schema.paths).join(' ').toLowerCase();
    ['cardnumber', 'pan', 'cvv', 'cvc', 'password', 'securitycode'].forEach((forbidden) => {
      expect(paths).not.toContain(forbidden);
    });
    expect(Payment.schema.paths['gatewayMetadata.cardLast4']).toBeDefined();
  });

  test('only a wallet or the gateway can be a payment method', () => {
    const base = { student: oid(), extraHoursRequest: oid(), amount: 100, transactionReference: 'X' };
    expect(new Payment({ ...base, paymentMethod: 'WALLET' }).validateSync()).toBeUndefined();
    expect(new Payment({ ...base, paymentMethod: 'GATEWAY' }).validateSync()).toBeUndefined();
    expect(new Payment({ ...base, paymentMethod: 'BITCOIN' }).validateSync().errors.paymentMethod).toBeDefined();
  });

  test('a payment needs a unique transaction reference and a non-negative amount', () => {
    expect(Payment.schema.paths.transactionReference.options.unique).toBe(true);
    const err = new Payment({ student: oid(), extraHoursRequest: oid(), paymentMethod: 'WALLET', amount: -5, transactionReference: 'X' }).validateSync();
    expect(err.errors.amount).toBeDefined();
  });

  test('gateway payments default to sandbox mode', () => {
    expect(new Payment({}).gatewayMetadata.sandbox).toBe(true);
  });
});

describe('Req. 90 / 92: settlement and deferred-charge rules', () => {
  test('a request can only settle through wallet, gateway or installment, and starts with no settlement status', () => {
    const r = new ExtraHoursRequest({});
    expect(r.settlementOption).toBe('PENDING');
    expect(r.settlementStatus).toBeNull();
    expect(ExtraHoursRequest.schema.paths.settlementOption.enumValues).toEqual(['WALLET', 'GATEWAY', 'INSTALLMENT', 'PENDING']);
  });

  test('a deferred charge starts outstanding and is linked to one installment reference', () => {
    const d = new DeferredCharge({ student: oid(), extraHoursRequest: oid(), amount: 3200 });
    expect(d.status).toBe('OUTSTANDING');
    expect(DeferredCharge.schema.paths.installmentReference.options.unique).toBe(true);
  });

  test('a request can only be deferred once (one deferred charge per request)', () => {
    expect(DeferredCharge.schema.paths.request.options.unique).toBe(true);
  });

  test('a deferred charge can be outstanding, paid or cancelled', () => {
    expect(DeferredCharge.schema.paths.status.enumValues).toEqual(['OUTSTANDING', 'PAID', 'CANCELLED']);
  });
});

describe('Req. 96 / 97: request lifecycle values', () => {
  test('a request can be pending, approved, rejected, withdrawn or cancelled, or wait for the advisor (Req. 138)', () => {
    expect(ExtraHoursRequest.schema.paths.status.enumValues).toEqual(['AWAITING_ADVISOR', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'CANCELLED']);
  });

  test('settlement status covers every state the student history shows', () => {
    const values = ExtraHoursRequest.schema.paths.settlementStatus.enumValues;
    ['Awaiting Payment Choice', 'Paid', 'Deferred to Next Installment', 'Failed', 'Cancelled', 'Refunded'].forEach((v) => expect(values).toContain(v));
    expect(values).not.toContain('UNSETTLED');
  });

  test('a withdrawal is recorded in the decision history', () => {
    expect(ExtraHoursRequest.schema.paths.decisionHistory).toBeDefined();
    const actions = ExtraHoursRequest.schema.path('decisionHistory').schema.paths.action.enumValues;
    expect(actions).toContain('WITHDRAWN');
  });
});
