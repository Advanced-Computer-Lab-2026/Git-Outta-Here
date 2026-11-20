import React, { useEffect, useState } from 'react';
import { profileService } from '../../../services/profileService';
import { formatDate } from '../../../utils/dateUtils';
import './ProfileView.css';

const STAFF_ROLE_CONFIG = {
  advisor: {
    title: 'My Profile',
    sectionTitle: 'Account Details',
    roleLabel: 'Advisor',
    accessScope: 'Student Academic Advising',
  },
  coordinator: {
    title: 'My Profile',
    sectionTitle: 'Account Details',
    roleLabel: 'Coordinator',
    accessScope: 'Advising & Schedule Coordination',
  },
  administrator: {
    title: 'My Profile',
    sectionTitle: 'Account Overview',
    roleLabel: 'Administrator',
    accessScope: 'System & Catalog Administration',
  },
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

export function formatProfileDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return formatDate(value) || '—';
}

export function formatAccountStatus(status) {
  if (status === 'INACTIVE') {
    return { value: 'Inactive', tone: 'danger' };
  }
  return { value: 'Active' };
}

/**
 * Fetches the authenticated user's Requirement 4 profile with unmount safety.
 */
export function useMyProfile() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    profileService
      .getMyProfile()
      .then((envelope) => {
        const user = envelope?.data?.user;
        if (!user) {
          throw new Error('Failed to load profile.');
        }
        if (isCurrent) setProfile(user);
      })
      .catch((err) => {
        if (!isCurrent) return;
        if (err.response) {
          setError(err.response.data?.message || 'Failed to load profile.');
        } else if (err.request) {
          setError('Unable to reach the server. Please make sure the backend is running.');
        } else {
          setError(err.message || 'Failed to load profile.');
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  return { profile, loading, error };
}

function ProfileSkeleton({ cols = 3 }) {
  return (
    <div className="profile-dossier" aria-busy="true" aria-label="Loading profile">
      <div className="profile-dossier__stripe" aria-hidden="true" />
      <div className="profile-dossier__header">
        <div className="profile-dossier__identity">
          <div className="profile-skeleton-block" style={{ width: 68, height: 68, borderRadius: 18 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="profile-skeleton-block" style={{ width: '42%', height: 26 }} />
            <div className="profile-skeleton-block" style={{ width: '30%', height: 16 }} />
          </div>
        </div>
      </div>
      <div className="profile-dossier__section">
        <div className="profile-skeleton-block" style={{ width: 160, height: 13, marginBottom: 22 }} />
        <div className={`profile-dossier__grid${cols === 2 ? ' profile-dossier__grid--cols-2' : ''}`}>
          {Array.from({ length: cols === 2 ? 4 : 6 }).map((_, index) => (
            <div key={index} className="profile-dossier__field">
              <div className="profile-skeleton-block" style={{ width: '40%', height: 13 }} />
              <div className="profile-skeleton-block" style={{ width: '70%', height: 18 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function renderFieldValue({ value, tone }) {
  if (React.isValidElement(value)) {
    return value;
  }

  const display =
    value === null || value === undefined || value === '' ? '—' : String(value);

  if (tone === 'danger') {
    return (
      <span className="profile-status profile-status--danger">
        <span className="profile-status__dot" aria-hidden="true" />
        <span>{display}</span>
      </span>
    );
  }

  return display;
}

/**
 * Unified single-dossier profile display shared across all portal roles.
 */
export function ProfileView({
  eyebrow = '',
  title,
  actions = null,
  header,
  sections,
  fields,
  skeletonCols = 3,
  loading = false,
  error = '',
  className = '',
  children = null,
}) {
  const resolvedSections =
    sections && sections.length > 0
      ? sections
      : fields
        ? [{ title: 'Details', columns: 3, fields }]
        : [];

  return (
    <section className={`profile-page ${className}`.trim()}>
      {(title || eyebrow || actions) && (
        <header className="profile-page__heading">
          <div className="profile-page__heading-row">
            <div className="profile-page__heading-copy">
              {eyebrow ? <p className="profile-page__eyebrow">{eyebrow}</p> : null}
              {title ? <h2 className="profile-page__title">{title}</h2> : null}
            </div>
            {actions ? <div className="profile-page__actions">{actions}</div> : null}
          </div>
        </header>
      )}

      {error ? (
        <div className="profile-state--error" role="alert">
          {error}
        </div>
      ) : loading ? (
        <ProfileSkeleton cols={skeletonCols} />
      ) : (
        <>
          <article className="profile-dossier">
            <div className="profile-dossier__stripe" aria-hidden="true" />

            {header && (
              <div className="profile-dossier__header">
                <div className="profile-dossier__identity">
                  <div className="profile-dossier__avatar" aria-hidden="true">
                    {getInitials(header.name)}
                  </div>
                  <div className="profile-dossier__identity-copy">
                    <div className="profile-dossier__title-row">
                      <h3 className="profile-dossier__name">{header.name || '—'}</h3>
                      {header.status && (
                        <span
                          className={`profile-dossier__status-text ${
                            header.status.isActive ? 'is-active' : 'is-inactive'
                          }`}
                        >
                          <span className="profile-dossier__status-dot" aria-hidden="true" />
                          {header.status.label}
                        </span>
                      )}
                    </div>
                    <p className="profile-dossier__email">{header.email || '—'}</p>
                  </div>
                </div>

                {header.chips && header.chips.length > 0 && (
                  <div className="profile-dossier__chips">
                    {header.chips.map((chip) => (
                      <span
                        key={chip.label}
                        className={`profile-chip${chip.tone ? ` profile-chip--${chip.tone}` : ''}`}
                      >
                        {chip.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {resolvedSections.map((section) => {
              const colsClass = section.columns === 2 ? ' profile-dossier__grid--cols-2' : '';
              return (
                <div key={section.key || section.title || 'details'} className="profile-dossier__section">
                  {section.title ? (
                    <h4 className="profile-dossier__section-title">{section.title}</h4>
                  ) : null}
                  {(section.fields && section.fields.length > 0) || section.inlineAction ? (
                    <dl className={`profile-dossier__grid${colsClass}`}>
                      {(section.fields || []).map((field) => (
                        <div key={field.label} className="profile-dossier__field">
                          <dt className="profile-dossier__label">{field.label}</dt>
                          <dd className="profile-dossier__value">{renderFieldValue(field)}</dd>
                        </div>
                      ))}
                      {section.inlineAction ? (
                        <div className="profile-dossier__field profile-dossier__field--action">
                          {section.inlineAction}
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                  {section.content ? (
                    <div className={section.fields?.length ? 'profile-dossier__section-extra' : ''}>
                      {section.content}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </article>
          {children}
        </>
      )}
    </section>
  );
}

/**
 * Shared profile view for Advisor, Coordinator, and Administrator roles.
 */
export function StaffProfileView({ roleKey }) {
  const { profile, loading, error } = useMyProfile();
  const config = STAFF_ROLE_CONFIG[roleKey] || STAFF_ROLE_CONFIG.coordinator;

  const statusField = formatAccountStatus(profile?.accountStatus);
  const roleDisplay = profile?.role
    ? `${profile.role.charAt(0).toUpperCase()}${profile.role.slice(1)}`
    : config.roleLabel;

  return (
    <ProfileView
      title={config.title}
      skeletonCols={2}
      loading={loading}
      error={error}
      header={
        profile
          ? {
              name: profile.name || config.roleLabel,
              email: profile.email,
            }
          : null
      }
      sections={
        profile
          ? [
              {
                title: config.sectionTitle,
                columns: 2,
                fields: [
                  { label: 'Role', value: roleDisplay },
                  { label: 'Access Scope', value: config.accessScope },
                  { label: 'Member Since', value: formatProfileDate(profile.memberSince) },
                  { label: 'Account Status', ...statusField },
                ],
              },
            ]
          : []
      }
    />
  );
}
