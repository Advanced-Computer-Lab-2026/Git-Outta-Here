import React, { useState, useEffect } from 'react';
import { DownloadIcon } from '../common/TransferIcons/TransferIcons';
import extraHoursService from '../../services/extraHoursService';
import { requestRef } from '../../utils/extraHoursFormat';

import './ExtraHoursDecisionHistory.css';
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
            currentStatus: initialRequest.settlementStatus === 'Paid'
              ? 'Paid'
              : initialRequest.settlementStatus === 'Deferred to Next Installment'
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
    request?.settlementStatus === 'Paid'
      ? 'Paid'
      : request?.settlementStatus === 'Deferred to Next Installment'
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
      const isDef = currentStatus === 'Deferred to Next Installment' || request?.settlementStatus === 'Deferred to Next Installment';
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
          <strong className="extra-hours-decision-history__strong-1">Approved</strong> {note.slice(9)}
        </>
      );
    }
    if (note.startsWith('Rejected ')) {
      return (
        <>
          <strong className="extra-hours-decision-history__strong-1">Rejected</strong> {note.slice(9)}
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
      className={`decision-history-container${isModal ? ' is-modal' : ''}`}
    >
      {/* Header Row */}
      {isModal ? (
        <div className="extra-hours-decision-history__div-1">
          <div>
            <div className="extra-hours-decision-history__div-2">
              <span className="extra-hours-decision-history__span-1" style={{ '--color': currentStatus === 'Awaiting Payment Choice' ? '#B45309' : '#171717' }}>
                {currentStatus}
              </span>
              <span className="extra-hours-decision-history__span-2">{requestRef(request?._id)}</span>
            </div>
            <h2 className="extra-hours-decision-history__h2-1">
              Decision History
            </h2>
          </div>

        </div>
      ) : hideHeading ? null : (
        <div className="extra-hours-decision-history__div-3">
          <h3 className="extra-hours-decision-history__h3-1">
            Decision & Status History
          </h3>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="extra-hours-decision-history__div-4">
          Loading decision history...
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div
          className="extra-hours-decision-history__div-5"
        >
          <div>{error}</div>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="extra-hours-decision-history__button-1"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && request && (
        <>
          {/* Chronological Lifecycle Timeline */}
          <div className={`extra-hours-decision-history__timeline${isModal ? ' is-modal' : ''}`}>
            {timeline.length > 0 ? (
              <div className="extra-hours-decision-history__div-6">
                {/* Vertical timeline rule */}
                <div className="extra-hours-decision-history__div-7"/>

                {timeline.map((event, idx) => {
                  const isCurrent = newestFirst ? idx === 0 : idx === timeline.length - 1;
                  const actorName = event.actor?.name === 'Academic Coordinator'
                    ? 'Minerva McGonagall'
                    : (event.actor?.name || '');

                  return (
                    <div key={idx} className="extra-hours-decision-history__div-8">
                      {/* Timeline dot */}
                      <div
                        className="extra-hours-decision-history__div-9" style={{ '--background': isCurrent ? '#f4e7a1' : '#FFFFFF', '--border': `2px solid ${isCurrent ? '#171717' : '#b8b5ab'}` }}
                      />

                      <div
                        className="extra-hours-decision-history__div-10" style={{ '--background': isCurrent ? '#fbf5d6' : '#FFFFFF', '--border': `1px solid ${isCurrent ? '#e5ce63' : '#e8e6e0'}` }}
                      >
                        <div className="extra-hours-decision-history__div-11">
                          <span className="extra-hours-decision-history__span-3">
                            {event.title?.startsWith('Coordinator Decision') ? 'Coordinator Decision' : (event.title || event.status)}
                            {actorInTitle && actorName ? ` . ${actorName}` : ''}
                          </span>
                          <span className="extra-hours-decision-history__span-4">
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
                          <div className="extra-hours-decision-history__div-12">
                            {actorName}
                          </div>
                        )}

                        <div className="extra-hours-decision-history__div-13">
                          {renderEventNote(event.note)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : error ? null : (
              <div
                className="extra-hours-decision-history__div-14"
              >
                <div className="extra-hours-decision-history__div-15">No Historical Events Recorded</div>
                <div className="extra-hours-decision-history__div-16">
                  Events will appear as this petition progresses.
                </div>
              </div>
            )}
          </div>

          {/* Action Footer (Only in modal mode) */}
          {isModal && (
            <div className="extra-hours-decision-history__div-17">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="extra-hours-decision-history__button-2"
                >
                  Close
                </button>
              )}

              {/* Contextual Primary Action: Student Awaiting Choice */}
              {userRole === 'STUDENT' && currentStatus === 'Awaiting Payment Choice' && onProceedToPayment && (
                <button
                  type="button"
                  onClick={() => onProceedToPayment(request)}
                  className="extra-hours-decision-history__button-3"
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
                  className="extra-hours-decision-history__button-4" style={{ '--cursor': downloading ? 'not-allowed' : 'pointer', '--opacity': downloading ? 0.75 : 1 }}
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
                  <DownloadIcon className="transfer-icon--inline" />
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
      className="extra-hours-decision-history__div-18"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {content}
    </div>
  );
}
