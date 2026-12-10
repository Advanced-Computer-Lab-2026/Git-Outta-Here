import React from 'react';
import { getInitials } from '../config/chefShellConfig';
import { getOutletLogo } from '../config/chefOutletLogo';

export default function ChefOutletProfilePage({ outlet }) {
  const chef = outlet?.chefUser || {};
  const displayName = chef.fullName || chef.email || 'Chef / Cafe Account';
  const outletLogo = getOutletLogo(outlet);
  const items = outlet?.menuItems || [];
  const availableCount = items.filter((item) => item.isAvailable).length;
  const unavailableCount = items.length - availableCount;

  return (
    <div className="chef-page">
      <article className="chef-card">
        <div className="acct-identity">
          <div className="acct-identity__avatar" aria-hidden={!outletLogo}>
            {outletLogo ? (
              <img src={outletLogo} alt={`${outlet?.name || 'Outlet'} logo`} />
            ) : (
              getInitials(displayName)
            )}
          </div>
          <div className="acct-identity__info">
            <div className="acct-identity__name-row">
              <h2 className="acct-identity__name">{outlet?.name || 'Assigned Outlet'}</h2>
              <strong><span
                className={`chef-status acct-identity__status ${outlet?.isOpen ? 'is-active' : 'is-danger'}`}
              >
                <span className="chef-status__dot" aria-hidden="true" />
                {outlet?.isOpen ? 'Open' : 'Closed'}
              </span></strong>
            </div>
            <p className="acct-identity__meta">{chef.email || '—'}</p>
          </div>
        </div>

        <dl className="acct-grid">
          <div className="acct-field">
            <dt className="acct-label">Outlet Name</dt>
            <dd className="acct-value">{outlet?.name || '—'}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Campus Location</dt>
            <dd className="acct-value">{outlet?.location || '—'}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Operating Hours</dt>
            <dd className="acct-value">{outlet?.operatingHours || '—'}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Campus Delivery</dt>
            <dd className="acct-value">{outlet?.supportsDelivery ? 'Supported' : 'Pickup Only'}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Assigned Chef / Manager</dt>
            <dd className="acct-value">{displayName}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Menu Items Count</dt>
            <dd className="acct-value">{outlet?.menuItems?.length ?? 0} items</dd>
          </div>
          <div>
            <dt className="acct-label">Available Items</dt>
            <dd className="acct-value">{availableCount} Items</dd>
          </div>
          <div>
            <dt className="acct-label">Unavailable / Sold Out</dt>
            <dd className="acct-value">{unavailableCount} Items</dd>
          </div>
        </dl>
      </article>
    </div>
  );
}