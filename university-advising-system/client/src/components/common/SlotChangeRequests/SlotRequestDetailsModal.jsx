import React from 'react';
import { formatRoom } from '../../../utils/formatUtils';
import Modal from '../Modal/Modal';
import SlotChangeStatus from './SlotChangeStatus';
import '../../../pages/administrator/adminStudents.css';

import './SlotRequestDetailsModal.css';
function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DetailRow({ label, children }) {
  return (
    <div className="slot-request-details-modal__div-1">
      <span
        className="slot-request-details-modal__span-1"
      >
        {label}
      </span>
      <div className="slot-request-details-modal__div-2">
        {children}
      </div>
    </div>
  );
}

export default function SlotRequestDetailsModal({
  isOpen,
  onClose,
  request,
  onWithdraw,
}) {
  if (!request) return null;

  const courseDisplayName = request.courseName || request.courseCode || '—';
  const showCodeSub = request.courseName && request.courseCode && request.courseName !== request.courseCode;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Slot Change Request Details"
      subtitle={`Submitted on ${formatDate(request.createdAt || request.submittedAt)}`}
    >
      <div className="slot-request-details-modal__div-3">
        {/* Core Metadata Grid */}
        <div
          className="slot-request-details-modal__div-4"
        >
          <DetailRow label="Course">
            <div>{courseDisplayName}</div>
            {showCodeSub && (
              <span className="slot-request-details-modal__span-2">
                {request.courseCode}
              </span>
            )}
          </DetailRow>

          <DetailRow label="Component">
            <span className="slot-request-details-modal__span-3">
              {request.componentType || '—'}
            </span>
          </DetailRow>

          <DetailRow label="Current Group">
            {request.currentGroup ? `Group ${request.currentGroup}` : '—'}
          </DetailRow>

          <DetailRow label="Status">
            <SlotChangeStatus status={request.status}/>
          </DetailRow>
        </div>

        {/* Preference Note */}
        <div className="slot-request-details-modal__div-5">
          <span
            className="slot-request-details-modal__span-4"
          >
            Your Preference Note
          </span>
          <div
            className="slot-request-details-modal__div-6" style={{ '--color': request.preferenceNote ? '#171717' : '#737373', '--font-style': request.preferenceNote ? 'normal' : 'italic' }}
          >
            {request.preferenceNote || 'No preference note provided.'}
          </div>
        </div>

        {/* Advisor Response / Decision */}
        <div className="slot-request-details-modal__div-5">
          <span
            className="slot-request-details-modal__span-4"
          >
            Advisor Decision & Feedback
          </span>
          <div
            className="slot-request-details-modal__div-7" style={{ '--background': request.status === 'Approved'
                  ? '#f0fdf4'
                  : request.status === 'Rejected'
                  ? '#fef2f2'
                  : '#f9f9f8', '--border': `1px solid ${
                request.status === 'Approved'
                  ? '#bbf7d0'
                  : request.status === 'Rejected'
                  ? '#fecaca'
                  : '#e8e6e0'
              }`, '--color': request.advisorResponse ? '#171717' : '#737373', '--font-style': request.advisorResponse ? 'normal' : 'italic' }}
          >
            {request.advisorResponse ||
              (request.status === 'Pending'
                ? 'Awaiting review by your academic advisor.'
                : 'No advisor feedback notes provided.')}
          </div>
        </div>

        {/* Assigned Replacement Slot (if approved and assigned) */}
        {request.status === 'Approved' && request.replacementSlot && (
          <div className="slot-request-details-modal__div-5">
            <span
              className="slot-request-details-modal__span-5"
            >
              Assigned Replacement Slot
            </span>
            <div
              className="slot-request-details-modal__div-8"
            >
              <strong>Group {request.replacementSlot.groupNumber || '—'}</strong>
              {request.replacementSlot.day && ` · ${request.replacementSlot.day}`}
              {request.replacementSlot.startTime &&
                ` (${request.replacementSlot.startTime} - ${request.replacementSlot.endTime})`}
              {request.replacementSlot.room &&
                ` · Room ${formatRoom(request.replacementSlot.room)}`}
            </div>
          </div>
        )}

        {/* Modal Actions */}
        <div
          className="slot-request-details-modal__div-9"
        >
          {request.status === 'Pending' && onWithdraw && (
            <button
              type="button"
              className="coordinator-advisor__action coordinator-advisor__action--remove"
              onClick={() => onWithdraw(request)}
            >
              Withdraw Request
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="slot-request-details-modal__button-1"
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#333333';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#171717';
            }}
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
