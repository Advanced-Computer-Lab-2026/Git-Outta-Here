import React from 'react';
import { formatRoom } from '../../../utils/formatUtils';
import Modal from '../Modal/Modal';
import SlotChangeStatus from './SlotChangeStatus';
import '../../../pages/administrator/adminStudents.css';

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: '#737373',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {label}
      </span>
      <div style={{ fontSize: 14, fontWeight: 600, color: '#171717' }}>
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0, fontFamily: 'Inter, system-ui, sans-serif' }}>
        {/* Core Metadata Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '16px 20px',
            paddingBottom: 16,
            borderBottom: '1px solid #e8e6e0',
          }}
        >
          <DetailRow label="Course">
            <div>{courseDisplayName}</div>
            {showCodeSub && (
              <span style={{ fontSize: 12, color: '#737373', fontWeight: 500 }}>
                {request.courseCode}
              </span>
            )}
          </DetailRow>

          <DetailRow label="Component">
            <span style={{ textTransform: 'capitalize' }}>
              {request.componentType || '—'}
            </span>
          </DetailRow>

          <DetailRow label="Current Group">
            {request.currentGroup ? `Group ${request.currentGroup}` : '—'}
          </DetailRow>

          <DetailRow label="Status">
            <SlotChangeStatus status={request.status} />
          </DetailRow>
        </div>

        {/* Preference Note */}
        <div style={{ marginTop: 16 }}>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#171717',
              display: 'block',
              marginBottom: 6,
            }}
          >
            Your Preference Note
          </span>
          <div
            style={{
              background: '#f9f9f8',
              border: '1px solid #e8e6e0',
              borderRadius: 8,
              padding: '10px 14px',
              fontSize: 13.5,
              color: request.preferenceNote ? '#171717' : '#737373',
              fontStyle: request.preferenceNote ? 'normal' : 'italic',
              lineHeight: 1.5,
              wordBreak: 'break-word',
            }}
          >
            {request.preferenceNote || 'No preference note provided.'}
          </div>
        </div>

        {/* Advisor Response / Decision */}
        <div style={{ marginTop: 16 }}>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#171717',
              display: 'block',
              marginBottom: 6,
            }}
          >
            Advisor Decision & Feedback
          </span>
          <div
            style={{
              background:
                request.status === 'Approved'
                  ? '#f0fdf4'
                  : request.status === 'Rejected'
                  ? '#fef2f2'
                  : '#f9f9f8',
              border: `1px solid ${
                request.status === 'Approved'
                  ? '#bbf7d0'
                  : request.status === 'Rejected'
                  ? '#fecaca'
                  : '#e8e6e0'
              }`,
              borderRadius: 8,
              padding: '10px 14px',
              fontSize: 13.5,
              color: request.advisorResponse ? '#171717' : '#737373',
              fontStyle: request.advisorResponse ? 'normal' : 'italic',
              lineHeight: 1.5,
              wordBreak: 'break-word',
            }}
          >
            {request.advisorResponse ||
              (request.status === 'Pending'
                ? 'Awaiting review by your academic advisor.'
                : 'No advisor feedback notes provided.')}
          </div>
        </div>

        {/* Assigned Replacement Slot (if approved and assigned) */}
        {request.status === 'Approved' && request.replacementSlot && (
          <div style={{ marginTop: 16 }}>
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: '#166534',
                display: 'block',
                marginBottom: 6,
              }}
            >
              Assigned Replacement Slot
            </span>
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 8,
                padding: '10px 14px',
                fontSize: 13.5,
                color: '#166534',
                lineHeight: 1.5,
              }}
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
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            marginTop: 24,
            paddingTop: 16,
            borderTop: '1px solid #e8e6e0',
          }}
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
            style={{
              background: '#171717',
              color: '#ffffff',
              border: '1px solid #171717',
              borderRadius: 8,
              padding: '8px 20px',
              fontSize: 13,
              fontWeight: 650,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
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
