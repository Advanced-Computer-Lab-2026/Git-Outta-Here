import React, { useState } from 'react';
import { chefOrderService } from '../services/chefApi';

const CATEGORIES = ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'];

const EMPTY_ITEM = {
  name: '',
  description: '',
  category: 'MEALS',
  price: '',
  prepTimeMinutes: 10,
  isAvailable: true,
};

export default function ChefMenuPage({ outlet, onOutletChange, notify }) {
  const [form, setForm] = useState(EMPTY_ITEM);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyItemId, setBusyItemId] = useState('');

  const items = outlet?.menuItems || [];
  const availableCount = items.filter((i) => i.isAvailable).length;
  const soldOutCount = items.length - availableCount;

  const filteredItems = items.filter((item) => {
    const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (item.name || '').toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || form.price === '' || Number(form.price) < 0) {
      notify('error', 'Enter a valid item name and non-negative price in EGP.');
      return;
    }
    setSaving(true);
    try {
      const res = await chefOrderService.addMenuItem({
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        price: Number(form.price),
        prepTimeMinutes: Math.max(1, Number(form.prepTimeMinutes) || 10),
        isAvailable: form.isAvailable,
      });
      const updatedItems = res?.data?.data || res?.data || [];
      onOutletChange((prev) => (prev ? { ...prev, menuItems: updatedItems } : prev));
      setForm(EMPTY_ITEM);
      notify('success', `${form.name.trim()} added to ${outlet?.name || 'your menu'}.`);
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not add menu item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (item) => {
    setBusyItemId(item._id);
    try {
      const res = await chefOrderService.updateMenuItem(item._id, {
        isAvailable: !item.isAvailable,
      });
      const updatedItems = res?.data?.data || res?.data || [];
      onOutletChange((prev) => (prev ? { ...prev, menuItems: updatedItems } : prev));
      notify(
        'success',
        `${item.name} is now ${!item.isAvailable ? 'available' : 'marked unavailable'}.`
      );
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not update menu item.');
    } finally {
      setBusyItemId('');
    }
  };

  return (
    <div className="chef-page">
      {/* Single Compact Summary Card
      <section className="chef-summary-bar" aria-label="Menu summary">
        <div className="chef-summary-bar__cell">
          <span className="chef-summary-bar__label">Outlet</span>
          <strong className="chef-summary-bar__val">{outlet?.name || '—'}</strong>
        </div>

        <span className="chef-summary-bar__sep" aria-hidden="true" />

        <div className="chef-summary-bar__cell">
          <span className="chef-summary-bar__label">Status</span>
          <span className={`chef-status ${outlet?.isOpen ? 'is-active' : 'is-danger'}`}>
            <span className="chef-status__dot" aria-hidden="true" />
            {outlet?.isOpen ? 'Open' : 'Closed'}
          </span>
        </div>

        <span className="chef-summary-bar__sep" aria-hidden="true" />

        <div className="chef-summary-bar__cell">
          <span className="chef-summary-bar__label">Available</span>
          <strong className="chef-summary-bar__val">{availableCount}</strong>
        </div>

        <span className="chef-summary-bar__sep" aria-hidden="true" />

        <div className="chef-summary-bar__cell">
          <span className="chef-summary-bar__label">Sold Out</span>
          <strong className="chef-summary-bar__val">{soldOutCount}</strong>
        </div>
      </section> */}

{/* Add Menu Item Card */}
      <section className="chef-card">
        <form onSubmit={handleAddItem}>
          <div className="chef-card__head">
            <div>
              <h2 className="chef-card__title">Add Menu Item</h2>
              <p className="chef-card__sub">
                Publish a new item to {outlet?.name || 'your outlet'} ({outlet?.location || 'Campus'}).
              </p>
            </div>

            <div className="chef-card__head-actions">
              <label htmlFor="chef-item-avail" className="chef-head-checkbox">
                <input
                  id="chef-item-avail"
                  type="checkbox"
                  checked={form.isAvailable}
                  onChange={(e) => setForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                />
                <span>Available immediately</span>
              </label>

              <button
                type="submit"
                className="btn btn--secondary btn--sm"
                disabled={saving}
                aria-label={saving ? 'Adding menu item' : 'Add menu item'}
                title={saving ? 'Adding menu item…' : 'Add menu item'}
              >
                <span className="chef-plus-icon" aria-hidden="true">+</span>
              </button>
            </div>
          </div>

          <div className="chef-form-grid">
            <div className="chef-field">
              <label htmlFor="chef-item-name">Item Name</label>
              <input
                id="chef-item-name"
                type="text"
                placeholder="e.g. Grilled Chicken Wrap"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>

            <div className="chef-field">
              <label htmlFor="chef-item-cat">Category</label>
              <select
                id="chef-item-cat"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="chef-field">
              <label htmlFor="chef-item-price">Price (EGP)</label>
              <input
                id="chef-item-price"
                type="number"
                min="0"
                step="0.5"
                placeholder="85"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                required
              />
            </div>

            <div className="chef-field">
              <label htmlFor="chef-item-prep">Prep Time (mins)</label>
              <input
                id="chef-item-prep"
                type="number"
                min="1"
                value={form.prepTimeMinutes}
                onChange={(e) => setForm((f) => ({ ...f, prepTimeMinutes: e.target.value }))}
              />
            </div>

            <div className="chef-field chef-field--span-all">
              <label htmlFor="chef-item-desc">Description</label>
              <input
                id="chef-item-desc"
                type="text"
                placeholder="Short description, ingredients, or serving note"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
          </div>
        </form>
      </section>

      {/* Menu Catalog Table matching .asb-clean-table */}
      <section className="chef-card">
        <div className="chef-card__head">
          <div>
            <h2 className="chef-card__title">Outlet Menu ({filteredItems.length})</h2>
            <p className="chef-card__sub">
              Toggle availability in real time for advisors and staff ordering on campus.
            </p>
          </div>

          <div className="chef-chip">
            {['ALL', ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip${categoryFilter === cat ? ' is-active' : ''}`}
                onClick={() => setCategoryFilter(cat)}
                style={{marginRight: 4}}
              >
                {cat === 'ALL' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <input
            type="search"
            className="chef-search-input"
            placeholder="Search menu items by name or description…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="chef-table-wrap">
          <table className="chef-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Prep Time</th>
                <th>Price</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Availability</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item._id}>
                  <td>
                    <div className="chef-table__item-title">{item.name}</div>
                    {item.description && (
                      <div className="chef-table__item-sub">{item.description}</div>
                    )}
                  </td>
                  <td>
                    <span className="chef-cat-pill">{item.category}</span>
                  </td>
                  <td>{item.prepTimeMinutes || 10} mins</td>
                  <td className="chef-money">
                    <strong>EGP {Number(item.price).toFixed(2)}</strong>
                  </td>
                  <td>
                    <span className={`chef-status ${item.isAvailable ? 'is-active' : 'is-danger'}`}>
                      <span className="chef-status__dot" aria-hidden="true" />
                      {item.isAvailable ? 'Available' : 'Sold Out'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.isAvailable}
                      aria-label={`Toggle availability for ${item.name}`}
                      className={`chef-toggle${item.isAvailable ? ' is-on' : ''}`}
                      disabled={busyItemId === item._id}
                      onClick={() => handleToggleAvailability(item)}
                    >
                      <span className="chef-toggle__knob" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={6} className="chef-table__empty">
                    No menu items match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}