import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DownloadIconButton from '../../../components/common/DownloadIconButton/DownloadIconButton';
import { HistoryIcon } from '../../../components/common/ExtraHours/ExtraHoursFinancialsView';
import FeeCoursesTable from './FeeCoursesTable';
import '../../../components/common/ProfileView/AccountProfileView.css';
import '../../../components/common/ExtraHours/extraHoursFinancials.css';
import './wallet.css';

/**
 * The one card of Receipt, Refund and Deferred Payment Details, laid out like the request card of Extra Hours
 * Financials: pressable tabs (the details, then the courses) with the Download PDF icon at the right end of the tab
 * line, the facts in the account grid, and the courses table with the history icon on its header line. The history
 * icon opens the request's status and decision history on Extra Hours Financials (Req 95).
 *
 * fields: [[label, value], ...]. download: { onClick, disabled, title, label } or null (no PDF, for example a
 * cancelled deferral).
 */
export default function FeeDetailsCard({ detailsLabel, fields, record, request, download }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState('details');
  const tabs = [['details', detailsLabel], ['courses', 'Courses']];

  return (
    <article className="acct-card wallet-detail__card">
      {download && (
        <DownloadIconButton
          onClick={download.onClick}
          disabled={download.disabled}
          title={download.title}
          label={download.label}
          className="wallet-detail__download"
        />
      )}
      <div className="acct-tabs" role="tablist" aria-label="Fee sections">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`fee-tab-${key}`}
            aria-selected={tab === key}
            aria-controls="fee-tabpanel"
            tabIndex={tab === key ? 0 : -1}
            className={`acct-tab${tab === key ? ' is-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="fee-tabpanel" role="tabpanel" aria-labelledby={`fee-tab-${tab}`} className="acct-panel eh-financials__panel">
        {tab === 'details' && (
          <dl className="acct-grid wallet-detail__grid">
            {fields.map(([label, value]) => (
              <div key={label} className="acct-field">
                <dt className="acct-label">{label}</dt>
                <dd className="acct-value">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === 'courses' && (
          <>
            <button
              type="button"
              className="icon-btn eh-financials__history-btn"
              title="View history"
              aria-label="View the status and decision history of this request"
              onClick={() => navigate(`/student/extra-hours?request=${record._id}&view=history`)}
            >
              <HistoryIcon />
            </button>
            <FeeCoursesTable record={record} request={request} />
          </>
        )}
      </div>
    </article>
  );
}
