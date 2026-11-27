import React, { useEffect, useState } from 'react';
import { termService } from '../../../services/termService';
import { formatProfileDate, useMyProfile } from './ProfileView';
import './AccountProfileView.css';

import './AccountProfileView.css';
const STAFF_ROLE_LABELS = {
  advisor: 'Advisor',
  coordinator: 'Coordinator',
  administrator: 'Administrator',
};

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

/**
 * Name of the current academic term, from the backend's active-term logic
 * (the term whose dates contain today, then the ACTIVE status, then the first term).
 */
export function useActiveTermName() {
  const [termName, setTermName] = useState('');

  useEffect(() => {
    let isCurrent = true;

    termService
      .getActive()
      .then((body) => {
        const name = body?.data?.name;
        if (isCurrent && name) setTermName(name);
      })
      .catch(() => {});

    return () => {
      isCurrent = false;
    };
  }, []);

  return termName;
}

function renderValue({ value, tone }) {
  if (React.isValidElement(value)) return value;

  const display = value === null || value === undefined || value === '' ? '—' : String(value);

  // A status inside a field is coloured text, no dot (the Academic standing style): green good or done, red probation or
  // problem, olive waiting, grey not started.
  if (['active', 'danger', 'pending', 'muted'].includes(tone)) {
    return <span className={`acct-status acct-status--${tone}`}>{display}</span>;
  }

  return display;
}

function AccountSkeleton() {
  return (
    <div className="acct-card" aria-busy="true" aria-label="Loading profile">
      <div className="acct-identity acct-identity--in-card">
        <div className="acct-skeleton account-profile-view__div-1"/>
        <div className="acct-identity__copy">
          <div className="acct-skeleton account-profile-view__div-2"/>
          <div className="acct-skeleton account-profile-view__div-3"/>
        </div>
      </div>
      <div className="acct-panel">
        <div className="acct-grid">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="acct-field">
              <div className="acct-skeleton account-profile-view__div-4"/>
              <div className="acct-skeleton account-profile-view__div-5"/>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * One card: identity at the top, pressable section tabs, and the selected section's fields.
 * Extra cards (for example the schedule) are passed as children and render below it.
 */
export function AccountProfileView({ header, sections = [], loading = false, error = '', children = null }) {
  const [activeTab, setActiveTab] = useState(0);

  if (error) {
    return (
      <section className="acct-page">
        <div className="acct-error" role="alert">
          {error}
        </div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="acct-page">
        <AccountSkeleton/>
      </section>
    );
  }

  const currentTab = Math.min(activeTab, Math.max(sections.length - 1, 0));
  const currentSection = sections[currentTab];
  const isFixed = sections.length === 1;

  return (
    <section className="acct-page">
      <article className="acct-card">
        {header && (
          <div className="acct-identity acct-identity--in-card">
            <div className="acct-identity__avatar" aria-hidden="true">
              {getInitials(header.name)}
            </div>
            <div className="acct-identity__copy">
              <h3 className="acct-identity__name">{header.name || '—'}</h3>
              <p className="acct-identity__meta">{header.email || '—'}</p>
            </div>
          </div>
        )}

        {currentSection && (
          <>
            <div className="acct-tabs" role="tablist" aria-label="Profile sections">
              {sections.map((section, index) => (
                <button
                  key={section.key || index}
                  id={`acct-tab-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={index === currentTab}
                  aria-controls="acct-tabpanel"
                  tabIndex={index === currentTab ? 0 : -1}
                  className={`acct-tab${index === currentTab ? ' is-active' : ''}${isFixed ? ' is-fixed' : ''}`}
                  onClick={() => {
                    if (!isFixed) setActiveTab(index);
                  }}
                >
                  {section.title}
                </button>
              ))}
            </div>

            <div
              id="acct-tabpanel"
              role="tabpanel"
              aria-labelledby={`acct-tab-${currentTab}`}
              className="acct-panel"
            >
              <dl className="acct-grid">
                {(currentSection.fields || []).map((field) => (
                  <div key={field.label} className="acct-field">
                    <dt className="acct-label">{field.label}</dt>
                    <dd className="acct-value">{renderValue(field)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </>
        )}
      </article>

      {children}
    </section>
  );
}

/**
 * Account page for Advisor, Coordinator, and Administrator.
 * Shows the single "Account details" tab, which is selected and cannot be changed.
 */
export function StaffProfileView({ roleKey, children = null }) {
  const { profile, loading, error } = useMyProfile();
  const termName = useActiveTermName();

  const roleLabel = STAFF_ROLE_LABELS[roleKey] || 'Coordinator';
  const roleDisplay = profile?.role
    ? `${profile.role.charAt(0).toUpperCase()}${profile.role.slice(1)}`
    : roleLabel;

  return (
    <AccountProfileView
      loading={loading}
      error={error}
      header={
        profile
          ? {
              name: profile.name || roleLabel,
              email: profile.email,
            }
          : null
      }
      sections={
        profile
          ? [
              {
                key: 'account',
                title: 'Account details',
                fields: [
                  { label: 'Role', value: roleDisplay },
                  { label: 'Current term', value: termName || null },
                  { label: 'Member since', value: formatProfileDate(profile.memberSince) },
                ],
              },
            ]
          : []
      }
    >
      {children}
    </AccountProfileView>
  );
}
