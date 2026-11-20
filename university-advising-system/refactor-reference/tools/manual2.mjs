import fs from 'fs';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src/';
const eolOf = (t) => (t.includes('\r\n') ? '\r\n' : '\n');
function edit(rel, pairs) {
  const raw = fs.readFileSync(SRC + rel, 'utf8');
  const eol = eolOf(raw);
  let t = raw.split('\r\n').join('\n');
  for (const [a, b] of pairs) {
    if (!t.includes(a)) throw new Error(`${rel}: text not found: ${a.slice(0, 70)}`);
    t = t.replace(a, b);
  }
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
}
function appendCss(rel, css) {
  const p = SRC + rel;
  const cur = fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\r').join('') : '';
  fs.writeFileSync(p, cur.trimEnd() + (cur ? '\n\n' : '') + css.trim() + '\n');
}
const cutBetween = (t, startMarker, endMarker) => {
  const a = t.indexOf(startMarker);
  const b = t.indexOf(endMarker, a);
  if (a < 0 || b < 0) throw new Error('markers not found: ' + startMarker.slice(0, 40));
  return t.slice(0, a) + t.slice(b + endMarker.length);
};

// ── shared top stripe for payment cards ───────────────────────────────────────
appendCss('components/extraHours/extraHoursShared.css', `
/* Three-colour stripe along the top edge of the payment and receipt cards. */
.extra-hours-stripe {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  border-radius: calc(var(--stripe-radius) - 1px) calc(var(--stripe-radius) - 1px) 0 0;
  background: linear-gradient(90deg, #171717 0%, #171717 33.33%, #b91c1c 33.33%, #b91c1c 66.66%, #e2be42 66.66%, #e2be42 100%);
}
`);

// ── Payment.jsx ───────────────────────────────────────────────────────────────
{
  const rel = 'components/extraHours/Payment.jsx';
  const raw = fs.readFileSync(SRC + rel, 'utf8');
  const eol = eolOf(raw);
  let t = raw.split('\r\n').join('\n');
  t = cutBetween(t, '  const optionStyle = (method) => ({', '  });\n').replace(/^(\s*\n){0}/, '');
  // cutBetween removed the helper including its closing; tidy leftover blank line pair
  t = t.replace("import { requestRef, courseLines, topStripeStyle } from '../../utils/extraHoursFormat';", "import { requestRef, courseLines } from '../../utils/extraHoursFormat';\nimport './extraHoursShared.css';");
  t = t.replace('<div style={topStripeStyle(14)}/>', `<div className="extra-hours-stripe" style={{ '--stripe-radius': '14px' }}/>`);
  for (const m of ['WALLET', 'GATEWAY', 'INSTALLMENT']) {
    const a = `<div onClick={() => handleSelectMethod('${m}')} style={optionStyle('${m}')}>`;
    if (!t.includes(a)) throw new Error('option not found ' + m);
    t = t.replace(a, `<div onClick={() => handleSelectMethod('${m}')} className={\`payment__option\${selectedMethod === '${m}' ? ' is-selected' : ''}\`}>`);
  }
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
  appendCss('components/extraHours/Payment.css', `
/* Payment method choice. */
.payment__option {
  border: 1px solid #e8e6e0;
  border-radius: 8px;
  padding: 14px 18px;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: #FFFFFF;
}

.payment__option.is-selected {
  border: 2px solid #171717;
  padding: 13px 17px;
  background: #faf9f5;
}
`);
}

// ── PaymentReceipt.jsx ────────────────────────────────────────────────────────
{
  const rel = 'components/extraHours/PaymentReceipt.jsx';
  const raw = fs.readFileSync(SRC + rel, 'utf8');
  const eol = eolOf(raw);
  let t = raw.split('\r\n').join('\n');
  t = t.replace("import { formatDate, topStripeStyle } from '../../utils/extraHoursFormat';", "import { formatDate } from '../../utils/extraHoursFormat';\nimport './extraHoursShared.css';");
  // remove the two button style objects
  const a = t.indexOf('      const outlineButton = {');
  const aAlt = a >= 0 ? a : t.indexOf('  const outlineButton = {');
  const endMarker = '    opacity: downloading ? 0.7 : 1\n  };\n';
  const b = t.indexOf(endMarker, aAlt) + endMarker.length;
  if (aAlt < 0 || b < endMarker.length) throw new Error('receipt button objects not found');
  t = t.slice(0, aAlt) + t.slice(b);
  // container
  const c0 = t.indexOf('      className="receipt-document-container"\n      style={{');
  const c1 = t.indexOf('      }}\n    >', c0) + '      }}\n    >'.length;
  if (c0 < 0) throw new Error('receipt container not found');
  t = t.slice(0, c0) + '      className={`receipt-document-container${isDeferred ? \' is-deferred\' : \'\'}${isModal ? \' is-modal\' : \'\'}`}\n    >' + t.slice(c1);
  t = t.replace('<div style={topStripeStyle(isModal ? 12 : 14)}/>', "<div className=\"extra-hours-stripe\" style={{ '--stripe-radius': `${isModal ? 12 : 14}px` }}/>");
  t = t.replace("<button type=\"button\" onClick={onClose} style={mode === 'success' && isRefunded ? primaryButton : outlineButton}>", "<button type=\"button\" onClick={onClose} className={`payment-receipt__button${mode === 'success' && isRefunded ? ' payment-receipt__button--primary' : ''}`}>");
  t = t.replace('<button type="button" onClick={handleDownload} disabled={downloading} style={primaryButton}>', '<button type="button" onClick={handleDownload} disabled={downloading} className="payment-receipt__button payment-receipt__button--primary">');
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
  appendCss('components/extraHours/PaymentReceipt.css', `
/* The receipt card; deferred confirmations get a dashed border, modals a floating shadow. */
.receipt-document-container {
  position: relative;
  background: #FFFFFF;
  border: 1px solid #e8e6e0;
  border-radius: 14px;
  padding: 24px 28px;
  max-width: 100%;
  width: 100%;
  box-sizing: border-box;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.03);
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.receipt-document-container.is-deferred {
  border: 1px dashed #d4d1c8;
}

.receipt-document-container.is-modal {
  border-radius: 12px;
  max-width: 640px;
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.16);
}

.payment-receipt__button {
  background: #FFFFFF;
  border: 1px solid #e8e6e0;
  border-radius: 8px;
  padding: 8px 14px;
  font-size: 14px;
  font-weight: 600;
  color: #171717;
  cursor: pointer;
  min-width: 120px;
}

.payment-receipt__button--primary {
  background: #f4e7a1;
  font-weight: 650;
  min-width: 200px;
}

.payment-receipt__button--primary:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}
`);
}

// ── ExtraHoursDecisionHistory.jsx ─────────────────────────────────────────────
{
  const rel = 'components/extraHours/ExtraHoursDecisionHistory.jsx';
  const raw = fs.readFileSync(SRC + rel, 'utf8');
  const eol = eolOf(raw);
  let t = raw.split('\r\n').join('\n');
  const c0 = t.indexOf('      className="decision-history-container"\n      style={{');
  const c1 = t.indexOf('      }}', c0) + '      }}'.length;
  if (c0 < 0) throw new Error('decision container not found');
  t = t.slice(0, c0) + '      className={`decision-history-container${isModal ? \' is-modal\' : \'\'}`}' + t.slice(c1);
  const old = '<div style={{ marginBottom: isModal ? 20 : 10 }}>';
  if (!t.includes(old)) throw new Error('timeline wrapper not found');
  t = t.replace(old, '<div className={`extra-hours-decision-history__timeline${isModal ? \' is-modal\' : \'\'}`}>');
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
  appendCss('components/extraHours/ExtraHoursDecisionHistory.css', `
/* The history card is flat inside a page and a floating card inside a modal. */
.decision-history-container {
  background: transparent;
  border: none;
  border-radius: 0;
  padding: 10px 0 0 0;
  max-width: 100%;
  width: 100%;
  box-sizing: border-box;
  box-shadow: none;
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  max-height: auto;
  overflow-y: visible;
}

.decision-history-container.is-modal {
  background: #FFFFFF;
  border: 1px solid #e8e6e0;
  border-radius: 12px;
  padding: 24px;
  max-width: 640px;
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.16);
  max-height: 90vh;
  overflow-y: auto;
}

.extra-hours-decision-history__timeline {
  margin-bottom: 10px;
}

.extra-hours-decision-history__timeline.is-modal {
  margin-bottom: 20px;
}
`);
}

// ── SubmittedPlansView.jsx skeleton widths ────────────────────────────────────
edit('components/graduation/SubmittedPlansView.jsx', [[
  `<span className="gp-skeleton" style={{ width: c === columns - 1 ? '70%' : '80%' }} />`,
  `<span className={\`gp-skeleton \${c === columns - 1 ? 'gp-skeleton--70' : 'gp-skeleton--80'}\`} />`,
]]);
appendCss('components/graduation/graduationPlans.css', `
/* Skeleton cell widths (the last column is shorter). */
.gp-skeleton--80 { width: 80%; }
.gp-skeleton--70 { width: 70%; }
`);

// ── WeeklySchedule.jsx root ───────────────────────────────────────────────────
{
  const rel = 'components/schedule/WeeklySchedule.jsx';
  const raw = fs.readFileSync(SRC + rel, 'utf8');
  const eol = eolOf(raw);
  let t = raw.split('\r\n').join('\n');
  const old = "style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: embedded ? 0 : '2rem' }}>";
  if (!t.includes(old)) throw new Error('weekly root style not found');
  t = t.replace(old, '>');
  t = t.replace("<div className={`admin-schedule weekly-schedule-page${embedded", "<div className={`admin-schedule weekly-schedule-page weekly-schedule__root${embedded");
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
  appendCss('components/schedule/WeeklySchedule.css', `
/* Page root: font, colour and bottom space (none when embedded in another page). */
.weekly-schedule__root.weekly-schedule__root {
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #171717;
  padding-bottom: 2rem;
}

.weekly-schedule__root.weekly-schedule__root.is-embedded {
  padding-bottom: 0;
}
`);
}

// ── CalendarSyncPage.jsx pills ────────────────────────────────────────────────
{
  const rel = 'pages/student/CalendarSyncPage.jsx';
  const raw = fs.readFileSync(SRC + rel, 'utf8');
  const eol = eolOf(raw);
  let t = raw.split('\r\n').join('\n');
  t = t.replace(/const SUCCESS_TONE = \{[^}]*\};/, "const SUCCESS_TONE = 'success';");
  t = t.replace(/const WARNING_TONE = \{[^}]*\};/, "const WARNING_TONE = 'warning';");
  t = t.replace(/const NEUTRAL_TONE = \{[^}]*\};/, "const NEUTRAL_TONE = 'neutral';");
  t = cutBetween(t, 'const pillStyle = (tone) => ({', '});\n').replace(/\n{3,}/g, '\n\n');
  t = t.replace('<span style={pillStyle(connectionTone)}>', '<span className={`calendar-sync-page__pill calendar-sync-page__pill--${connectionTone}`}>');
  t = t.replace('<span style={pillStyle(scheduleTone)}>', '<span className={`calendar-sync-page__pill calendar-sync-page__pill--${scheduleTone}`}>');
  fs.writeFileSync(SRC + rel, eol === '\r\n' ? t.split('\n').join('\r\n') : t);
  appendCss('pages/student/CalendarSyncPage.css', `
/* Status pill; the tone decides the colours. */
.calendar-sync-page__pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 99px;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.calendar-sync-page__pill--success { background: #f4fbf5; border-color: #cce3d2; color: #326343; }
.calendar-sync-page__pill--warning { background: #fef3c7; border-color: #f1d895; color: #92400e; }
.calendar-sync-page__pill--neutral { background: #f7f6f1; border-color: #e8e6e0; color: #737373; }
`);
}
console.log('manual2 done');
