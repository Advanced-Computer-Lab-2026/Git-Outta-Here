import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import { requestRef } from '../../utils/extraHoursFormat';

/**
 * Requirement 95: View Status and Decision History of Extra-Hours Requests
 * Roles: Advising Student / Advisor / Coordinator / Administrator
 * Displays Coordinator decision and whether request is:
 * - Awaiting Payment Choice
 * - Paid
 * - Deferred to Next Installment
 * - Failed
 * - Cancelled
 * - Refunded
 * Strict UI/UX Standards: Zero emojis/icons, 6px/8px/12px tokens, 8px spacing scale, university brand blue.
 */
export default function ExtraHoursDecisionHistory({
  requestId,
  request: initialRequest,
  onClose,
  isModal = true,
  userRole = 'STUDENT',
  onProceedToPayment,
  onDownloadDocument,
  // Opt-in presentation tweaks (defaults keep the original behaviour):
  hideHeading = false,   // inline mode: omit the built-in "Decision & Status History" heading
  newestFirst = false,   // list the most recent event first
  actorInTitle = false   // show "Title . Actor name" on one line
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(requestId));
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchHistory = async () => {
      const targetId = requestId || initialRequest?._id;
      if (!targetId) {
        if (initialRequest) {
          setData({
            request: initialRequest,
            currentStatus: initialRequest.settlementStatus === 'PAID'
              ? 'Paid'
              : initialRequest.settlementStatus === 'DEFERRED'
              ? 'Deferred to Next Installment'
              : initialRequest.status === 'APPROVED'
              ? 'Awaiting Payment Choice'
              : initialRequest.status === 'REJECTED'
              ? 'Rejected'
              : 'Pending Review',
            coordinatorDecision: {
              decision: initialRequest.status || 'PENDING',
              responseNote: initialRequest.coordinatorResponse || 'Decision pending coordinator review.',
              decidedAt: initialRequest.updatedAt
            },
            timeline: []
          });
        }
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await extraHoursService.getRequestHistory(targetId);
        if (active) {
          setData(res.data);
        }
      } catch (err) {
        if (active) {
          const status = err.response?.status;
          setError(
            status && status < 500
              ? (err.response?.data?.message || 'Failed to load request history.')
              : "Couldn't load the history. Check your connection and try again."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchHistory();
    return () => {
      active = false;
    };
  }, [requestId, initialRequest, attempt]);

  const request = data?.request || initialRequest;
  const currentStatus = data?.currentStatus || (
    request?.settlementStatus === 'PAID'
      ? 'Paid'
      : request?.settlementStatus === 'DEFERRED'
      ? 'Deferred to Next Installment'
      : request?.status === 'APPROVED'
      ? 'Awaiting Payment Choice'
      : request?.status === 'REJECTED'
      ? 'Rejected'
      : 'Pending Review'
  );
  const coordinatorDecision = data?.coordinatorDecision || {
    decision: request?.status || 'PENDING',
    responseNote: request?.coordinatorResponse || 'Decision pending coordinator review.',
    decidedAt: request?.updatedAt
  };
  const chronologicalTimeline = data?.timeline || [];
  const timeline = newestFirst ? [...chronologicalTimeline].reverse() : chronologicalTimeline;

  const handleDownloadPDF = async () => {
    if (onDownloadDocument) {
      return onDownloadDocument(request);
    }
    if (!request?._id) return;

    setDownloading(true);
    try {
      const isDef = currentStatus === 'Deferred to Next Installment' || request?.settlementStatus === 'DEFERRED';
      await extraHoursService.downloadSettlementDocumentPDF(
        request._id,
        isDef ? `Deferred_Confirmation_${request._id}.pdf` : `Payment_Receipt_${request._id}.pdf`
      );
    } catch (err) {
      setError(err.message || 'Failed to download document PDF');
    } finally {
      setDownloading(false);
    }
  };

  const renderEventNote = (note) => {
    if (typeof note !== 'string') return note;
    if (note.startsWith('Advisor petitioned for ') && note.includes('course(s)')) {
      const match = note.match(/across (\d+ course\(s\))/);
      const coursesCountStr = match ? match[1] : '1 course(s)';
      return `Advisor petitioned for extra credit hours across ${coursesCountStr}.`;
    }
    if (note.startsWith('Approved ')) {
      return (
        <>
          <strong style={{ fontWeight: 700, color: '#171717' }}>Approved</strong> {note.slice(9)}
        </>
      );
    }
    if (note.startsWith('Rejected ')) {
      return (
        <>
          <strong style={{ fontWeight: 700, color: '#171717' }}>Rejected</strong> {note.slice(9)}
        </>
      );
    }
    if (note.includes('credit hours are active on student schedule') || note.includes('credit hours registered and active') || note.includes('Hours Activated')) {
      return 'The extra credit hours are active on student schedule.';
    }
    if (note.startsWith('Payment of EGP ') || note.startsWith('Payment completed via ')) {
      let cleaned = note.replace(/Payment of EGP [\d,]+ completed via /, 'Payment completed via ');
      cleaned = cleaned.replace(/\s*Approved \+\d+ credit hours are active on student schedule\./, '');
      cleaned = cleaned.replace(/\s*\+\d+ approved credit hours registered and active in student term schedule\./, '');
      return cleaned;
    }
    if (note.startsWith('Overload tuition of EGP ') || note.startsWith('Settlement deferred to ')) {
      let cleaned = note.replace(
        /Overload tuition of EGP [\d,]+ deferred to upcoming university installment bill\. Reference: ([^\.\s]+).*/,
        'Settlement deferred to upcoming university installment. Deferral Reference: $1.'
      );
      cleaned = cleaned.replace(/\s*Approved \+\d+ credit hours are active on student schedule\./, '');
      return cleaned;
    }
    return note;
  };

  const content = (
    <div
      className="decision-history-container"
      style={{
        background: isModal ? '#FFFFFF' : 'transparent',
        border: isModal ? '1px solid #e8e6e0' : 'none',
        borderRadius: isModal ? 12 : 0,
        padding: isModal ? '24px' : '10px 0 0 0',
        maxWidth: isModal ? 640 : '100%',
        width: '100%',
        boxSizing: 'border-box',
        boxShadow: isModal ? '0 16px 36px rgba(15, 23, 42, 0.16)' : 'none',
        fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        maxHeight: isModal ? '90vh' : 'auto',
        overflowY: isModal ? 'auto' : 'visible'
      }}
    >
      {/* Header Row */}
      {isModal ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, borderBottom: '1px solid #e8e6e0', paddingBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '14px', fontWeight: 600, color: currentStatus === 'Awaiting Payment Choice' ? '#B45309' : '#171717' }}>
                {currentStatus}
              </span>
              <span style={{ fontSize: '14px', color: '#737373' }}>{requestRef(request?._id)}</span>
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 650, color: '#171717', margin: 0, letterSpacing: '-0.02em' }}>
              Decision History
            </h2>
          </div>

        </div>
      ) : hideHeading ? null : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <h3 style={{ fontSize: '12px', fontWeight: 700, color: '#171717', textTransform: 'uppercase', letterSpacing: '0.04em', margin: 0 }}>
            Decision & Status History
          </h3>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#737373', fontSize: '13px' }}>
          Loading decision history...
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div
          style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
            borderRadius: 6,
            padding: '12px 16px',
            marginBottom: 16,
            fontSize: '13px'
          }}
        >
          <div>{error}</div>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            style={{ marginTop: 8, background: '#FFFFFF', border: '1px solid #FECACA', borderRadius: 8, padding: '6px 16px', fontSize: '14px', fontWeight: 600, color: '#991B1B', cursor: 'pointer' }}
          >
            Try again
          </button>
        </div>
      )}

      {!loading && request && (
        <>
          {/* Chronological Lifecycle Timeline */}
          <div style={{ marginBottom: isModal ? 20 : 10 }}>
            {timeline.length > 0 ? (
              <div style={{ position: 'relative', paddingLeft: 22, display: 'grid', gap: 14 }}>
                {/* Vertical timeline rule */}
                <div style={{ position: 'absolute', left: 7, top: 8, bottom: 8, width: 2, background: '#e8e6e0' }} />

                {timeline.map((event, idx) => {
                  const isCurrent = newestFirst ? idx === 0 : idx === timeline.length - 1;
                  const actorName = event.actor?.name === 'Academic Coordinator'
                    ? 'Minerva McGonagall'
                    : (event.actor?.name || '');

                  return (
                    <div key={idx} style={{ position: 'relative' }}>
                      {/* Timeline dot */}
                      <div
                        style={{
                          position: 'absolute',
                          left: -22,
                          top: 4,
                          width: 12,
                          height: 12,
                          borderRadius: '50%',
                          background: isCurrent ? '#f4e7a1' : '#FFFFFF',
                          border: `2px solid ${isCurrent ? '#171717' : '#b8b5ab'}`,
                          boxSizing: 'border-box'
                        }}
                      />

                      <div
                        style={{
                          background: isCurrent ? '#fbf5d6' : '#FFFFFF',
                          border: `1px solid ${isCurrent ? '#e5ce63' : '#e8e6e0'}`,
                          borderRadius: 8,
                          padding: '12px 16px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <span style={{ fontWeight: 650, fontSize: '14px', color: '#171717' }}>
                            {event.title?.startsWith('Coordinator Decision') ? 'Coordinator Decision' : (event.title || event.status)}
                            {actorInTitle && actorName ? ` . ${actorName}` : ''}
                          </span>
                          <span style={{ fontSize: '13px', color: '#737373' }}>
                            {event.timestamp ? new Date(event.timestamp).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            }) : ''}
                          </span>
                        </div>

                        {actorName && !actorInTitle && (
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#737373', marginBottom: 4 }}>
                            {actorName}
                          </div>
                        )}

                        <div style={{ fontSize: '14px', color: '#171717', lineHeight: 1.45 }}>
                          {renderEventNote(event.note)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : error ? null : (
              <div
                style={{
                  background: '#faf9f5',
                  border: '1px solid #e8e6e0',
                  borderRadius: 8,
                  padding: '1.5rem',
                  textAlign: 'center'
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>No Historical Events Recorded</div>
                <div style={{ fontSize: '12px', color: '#737373', marginTop: 2 }}>
                  Events will appear as this petition progresses.
                </div>
              </div>
            )}
          </div>

          {/* Action Footer (Only in modal mode) */}
          {isModal && (
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', alignItems: 'center', borderTop: '1px solid #e8e6e0', paddingTop: 16 }}>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #d4d1c8',
                    borderRadius: 6,
                    padding: '8px 18px',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: '#171717',
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              )}

              {/* Contextual Primary Action: Student Awaiting Choice */}
              {userRole === 'STUDENT' && currentStatus === 'Awaiting Payment Choice' && onProceedToPayment && (
                <button
                  type="button"
                  onClick={() => onProceedToPayment(request)}
                  style={{
                    background: '#f4e7a1',
                    color: '#171717',
                    border: '1px solid #e8e6e0',
                    borderRadius: 6,
                    padding: '8px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                    transition: 'background 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#e5ce63'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = '#f4e7a1'; }}
                >
                  Proceed to Payment or Deferral
                </button>
              )}

              {/* Download Document PDF Action if settled */}
              {['Paid', 'Deferred to Next Installment'].includes(currentStatus) && (
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  disabled={downloading}
                  style={{
                    background: '#f4e7a1',
                    color: '#171717',
                    border: '1px solid #e8e6e0',
                    borderRadius: 6,
                    padding: '8px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: downloading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                    opacity: downloading ? 0.75 : 1,
                    transition: 'background 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!downloading) e.currentTarget.style.background = '#e5ce63';
                  }}
                  onMouseLeave={(e) => {
                    if (!downloading) e.currentTarget.style.background = '#f4e7a1';
                  }}
                >
                  {downloading
                    ? 'Generating PDF...'
                    : currentStatus === 'Paid'
                    ? 'Download receipt (PDF)'
                    : 'Download confirmation (PDF)'}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );

  if (!isModal) {
    return content;
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.5)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 9999
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {content}
    </div>
  );
}
