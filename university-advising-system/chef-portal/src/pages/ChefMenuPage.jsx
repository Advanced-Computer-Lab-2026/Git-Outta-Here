import React, { useState } from 'react';
import { chefOrderService } from '../services/chefApi';
import ConfirmDialog from '../components/common/ConfirmDialog';

const CATEGORIES = ['MEALS', 'SANDWICHES', 'SNACKS', 'DRINKS', 'DESSERTS'];

const EMPTY_ITEM = {
  name: '',
  description: '',
  category: 'MEALS',
  price: '',
  prepTimeMinutes: 10,
  isAvailable: true,
};

function PenIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

export default function ChefMenuPage({ outlet, onOutletChange, notify }) {
  const [form, setForm] = useState(EMPTY_ITEM);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyItemId, setBusyItemId] = useState('');

  // Edit modal state
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_ITEM);
  const [updating, setUpdating] = useState(false);

  // Delete confirmation dialog state
  const [itemToDelete, setItemToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const items = outlet?.menuItems || [];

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

  const openEditModal = (item) => {
    setEditingItem(item);
    setEditForm({
      name: item.name || '',
      description: item.description || '',
      category: item.category || 'MEALS',
      price: item.price ?? '',
      prepTimeMinutes: item.prepTimeMinutes ?? 10,
      isAvailable: Boolean(item.isAvailable),
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editForm.name.trim() || editForm.price === '' || Number(editForm.price) < 0) {
      notify('error', 'Enter a valid item name and non-negative price in EGP.');
      return;
    }

    setUpdating(true);
    try {
      const res = await chefOrderService.updateMenuItem(editingItem._id, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        category: editForm.category,
        price: Number(editForm.price),
        prepTimeMinutes: Math.max(1, Number(editForm.prepTimeMinutes) || 10),
        isAvailable: editForm.isAvailable,
      });
      const updatedItems = res?.data?.data || res?.data || [];
      onOutletChange((prev) => (prev ? { ...prev, menuItems: updatedItems } : prev));
      notify('success', `${editForm.name.trim()} updated.`);
      setEditingItem(null);
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not update menu item.');
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    setDeleting(true);
    try {
      const res = await chefOrderService.deleteMenuItem(itemToDelete._id);
      const updatedItems = res?.data?.data || res?.data;
      onOutletChange((prev) => {
        if (!prev) return prev;
        if (Array.isArray(updatedItems)) {
          return { ...prev, menuItems: updatedItems };
        }
        return {
          ...prev,
          menuItems: (prev.menuItems || []).filter((i) => i._id !== itemToDelete._id),
        };
      });
      notify('success', `${itemToDelete.name} removed from menu.`);
      setItemToDelete(null);
    } catch (err) {
      notify('error', err.response?.data?.message || 'Could not delete menu item.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="chef-page">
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

      {/* Menu Catalog Table */}
      <section className="chef-card">
        <div className="chef-card__head">
          <div>
            <h2 className="chef-card__title">Outlet Menu ({filteredItems.length})</h2>
            <p className="chef-card__sub">
              Toggle availability in real time, edit details, or remove items from your menu.
            </p>
          </div>

          <div className="chef-chips">
            {['ALL', ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip${categoryFilter === cat ? ' is-active' : ''}`}
                onClick={() => setCategoryFilter(cat)}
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
                <th>Availability</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const isBusy = busyItemId === item._id || deleting;
                return (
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
                    <td>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.isAvailable}
                        aria-label={`Toggle availability for ${item.name}`}
                        className={`chef-toggle${item.isAvailable ? ' is-on' : ''}`}
                        disabled={isBusy}
                        onClick={() => handleToggleAvailability(item)}
                      >
                        <span className="chef-toggle__knob" aria-hidden="true" />
                      </button>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="chef-row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit"
                          aria-label={`Edit ${item.name}`}
                          disabled={isBusy}
                          onClick={() => openEditModal(item)}
                        >
                          <PenIcon />
                        </button>
                        <button
                          type="button"
                          className="icon-btn is-danger"
                          title="Delete"
                          aria-label={`Delete ${item.name}`}
                          disabled={isBusy}
                          onClick={() => setItemToDelete(item)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="chef-table__empty">
                    No menu items match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Menu Item Modal */}
      {editingItem && (
        <div
          className="confirm-dialog__backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chef-edit-item-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !updating) setEditingItem(null);
          }}
        >
          <div className="confirm-dialog chef-edit-dialog">
            <div className="confirm-dialog__header">
              <div className="confirm-dialog__icon" aria-hidden="true">
                <PenIcon />
              </div>
              <div className="confirm-dialog__heading">
                <p className="confirm-dialog__eyebrow">Outlet Menu</p>
                <h2 id="chef-edit-item-title">Edit Menu Item</h2>
              </div>
            </div>

            <form id="chef-edit-item-form" onSubmit={handleEditSubmit} className="chef-form-grid">
              <div className="chef-field chef-field--span-all">
                <label htmlFor="chef-edit-name">Item Name</label>
                <input
                  id="chef-edit-name"
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>

              <div className="chef-field">
                <label htmlFor="chef-edit-cat">Category</label>
                <select
                  id="chef-edit-cat"
                  value={editForm.category}
                  onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="chef-field">
                <label htmlFor="chef-edit-price">Price (EGP)</label>
                <input
                  id="chef-edit-price"
                  type="number"
                  min="0"
                  step="0.5"
                  value={editForm.price}
                  onChange={(e) => setEditForm((f) => ({ ...f, price: e.target.value }))}
                  required
                />
              </div>

              <div className="chef-field">
                <label htmlFor="chef-edit-prep">Prep Time (mins)</label>
                <input
                  id="chef-edit-prep"
                  type="number"
                  min="1"
                  value={editForm.prepTimeMinutes}
                  onChange={(e) => setEditForm((f) => ({ ...f, prepTimeMinutes: e.target.value }))}
                />
              </div>

              <div className="chef-field chef-field--checkbox">
                <input
                  id="chef-edit-avail"
                  type="checkbox"
                  checked={editForm.isAvailable}
                  onChange={(e) => setEditForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                />
                <label htmlFor="chef-edit-avail">Available</label>
              </div>

              <div className="chef-field chef-field--span-all">
                <label htmlFor="chef-edit-desc">Description</label>
                <input
                  id="chef-edit-desc"
                  type="text"
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
            </form>

            <div className="confirm-dialog__actions">
              <button
                type="button"
                className="confirm-dialog__cancel"
                disabled={updating}
                onClick={() => setEditingItem(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="chef-edit-item-form"
                className="confirm-dialog__submit--dark"
                disabled={updating}
              >
                {updating ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {itemToDelete && (
        <ConfirmDialog
          idPrefix="chef-delete-item"
          icon={<TrashIcon />}
          eyebrow="Outlet Menu"
          title="Delete this menu item?"
          description={`"${itemToDelete.name}" will be permanently removed from ${outlet?.name || 'your menu'}. This cannot be undone.`}
          tone="danger"
          confirmLabel={deleting ? 'Deleting…' : 'Delete'}
          busy={deleting}
          onCancel={() => setItemToDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}