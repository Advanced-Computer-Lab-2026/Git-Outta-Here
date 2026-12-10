import React, { useState, useEffect, useContext } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { foodOutletService } from '../../services/foodOutletService';
import { userService } from '../../services/userService';
import Table from '../../components/common/Table/Table';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import { PenIcon, TrashIcon, CreateIcon } from '../../components/common/Icons/Icons';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import './adminOfferings.css';
import './adminCourses.css';
import './CoursesPage.css';
// import './OfferingsPage.css';
import './offeringsTheme.css';
import '../../../../chef-portal/src/styles/chef-portal.css';

const EMPTY_FORM = {
  name: '',
  location: '',
  operatingHours: '08:00 AM - 06:00 PM',
  chefUserId: '',
  isOpen: true,
  supportsDelivery: true,
};

const STATUS_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: 'open' },
  { label: 'Closed', value: 'closed' },
];

const DELIVERY_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Delivery & Pickup', value: 'delivery' },
  { label: 'Pickup Only', value: 'pickup' },
];

export default function FoodOutletsPage() {
  const { user } = useContext(AuthContext);
  const { showSuccess } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { id: outletId } = useParams();

  const isCreatePage = location.pathname === '/admin/outlets/new';
  const isEditPage = location.pathname.endsWith('/edit');
  const isFormPage = isCreatePage || isEditPage;

  const [outlets, setOutlets] = useState([]);
  const [chefUsers, setChefUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters (persisted per session tab)
  const [searchTerm, setSearchTerm] = useSessionState('admin:outlets:search', '');
  const [statusFilter, setStatusFilter] = useSessionState('admin:outlets:status', 'all');
  const [deliveryFilter, setDeliveryFilter] = useSessionState('admin:outlets:delivery', 'all');

  // Form Page state (Create / Edit)
  const [editingOutlet, setEditingOutlet] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete ConfirmDialog state
  const [outletToDelete, setOutletToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const isAdmin = String(user?.role || '').toLowerCase() === 'administrator';

  useEffect(() => {
    loadInitialData();
  }, []);

  // Populate form when entering /admin/outlets/new or /admin/outlets/:id/edit
  useEffect(() => {
    if (!isFormPage) return;

    if (isCreatePage) {
      setEditingOutlet(null);
      setFormData(EMPTY_FORM);
      setFormError('');
      return;
    }

    if (isEditPage && outletId && outlets.length > 0) {
      const found = outlets.find((o) => String(o._id || o.id) === String(outletId));
      if (found) {
        setEditingOutlet(found);
        setFormData({
          name: found.name || '',
          location: found.location || '',
          operatingHours: found.operatingHours || '08:00 AM - 06:00 PM',
          chefUserId: String(found.chefUser?._id || found.chefUser || ''),
          isOpen: Boolean(found.isOpen),
          supportsDelivery: Boolean(found.supportsDelivery),
        });
        setFormError('');
      }
    }
  }, [isFormPage, isCreatePage, isEditPage, outletId, outlets]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [outletsRes, usersRes] = await Promise.all([
        foodOutletService.getAllAdmin(),
        userService.getAllUsers(),
      ]);

      const loadedOutlets = Array.isArray(outletsRes?.data?.data)
        ? outletsRes.data.data
        : Array.isArray(outletsRes?.data)
        ? outletsRes.data
        : [];
      setOutlets(loadedOutlets);

      const loadedUsers = Array.isArray(usersRes?.data)
        ? usersRes.data
        : Array.isArray(usersRes)
        ? usersRes
        : [];
      const chefs = loadedUsers.filter(
        (u) => String(u.role || '').toUpperCase() === 'CHEF'
      );
      setChefUsers(chefs);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load campus food outlets.');
    } finally {
      setLoading(false);
    }
  };

  const fetchOutlets = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await foodOutletService.getAllAdmin();
      const data = Array.isArray(res?.data?.data)
        ? res.data.data
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setOutlets(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load campus food outlets.');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim() || !formData.location.trim() || !formData.chefUserId) {
      setFormError('Outlet name, campus location, and assigned Chef/Cafe user are required.');
      return;
    }

    const payload = {
      name: formData.name.trim(),
      location: formData.location.trim(),
      operatingHours: formData.operatingHours.trim() || '08:00 AM - 06:00 PM',
      chefUserId: formData.chefUserId,
      isOpen: Boolean(formData.isOpen),
      supportsDelivery: Boolean(formData.supportsDelivery),
    };

    try {
      setSaving(true);
      if (isEditPage && outletId) {
        await foodOutletService.update(outletId, payload);
        showSuccess(
          `${payload.name} details and assigned chef were saved.`,
          'Outlet updated'
        );
      } else {
        await foodOutletService.create(payload);
        showSuccess(
          `${payload.name} was created and assigned to its Chef/Cafe account.`,
          'Outlet created'
        );
      }
      await fetchOutlets();
      navigate('/admin/outlets');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Could not save food outlet.';
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (outlet) => {
    setDeleteError('');
    setOutletToDelete(outlet);
  };

  const handleDeleteOutlet = async () => {
    if (!outletToDelete) return;
    try {
      setDeleting(true);
      setDeleteError('');
      await foodOutletService.delete(outletToDelete._id);
      setOutlets((prev) => prev.filter((o) => o._id !== outletToDelete._id));
      showSuccess(
        `${outletToDelete.name} was removed from campus food outlets.`,
        'Outlet deleted'
      );
      setOutletToDelete(null);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Could not delete this food outlet.';
      setDeleteError(msg);
    } finally {
      setDeleting(false);
    }
  };

  // Match controller rule: each CHEF user can only be assigned to one outlet at a time
  const assignedChefIds = new Set(
    outlets
      .filter((o) => !editingOutlet || String(o._id) !== String(editingOutlet._id))
      .map((o) => String(o.chefUser?._id || o.chefUser || ''))
      .filter(Boolean)
  );

  const chefDropdownOptions = chefUsers.map((chef) => {
    const id = String(chef._id || chef.id);
    const isTaken = assignedChefIds.has(id);
    return {
      value: id,
      label: `${chef.fullName || chef.email}${chef.email ? ` (${chef.email})` : ''}${isTaken ? ' — Assigned' : ''}`,
      disabled: isTaken,
    };
  });

  // Filter outlets by status, delivery support, and search query
  const filteredOutlets = (Array.isArray(outlets) ? outlets : []).filter((outlet) => {
    if (statusFilter === 'open' && !outlet.isOpen) return false;
    if (statusFilter === 'closed' && outlet.isOpen) return false;

    if (deliveryFilter === 'delivery' && !outlet.supportsDelivery) return false;
    if (deliveryFilter === 'pickup' && outlet.supportsDelivery) return false;

    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;

    const name = (outlet.name || '').toLowerCase();
    const chefEmail = (outlet.chefUser?.email || '').toLowerCase();
    const hours = (outlet.operatingHours || '').toLowerCase();

    return name.includes(search) || chefEmail.includes(search) || hours.includes(search);
  });

  const columns = [
    {
      title: 'Outlet Name',
      key: 'name',
      nowrap: true,
      render: (_, outlet) => outlet.name || '—',
    },
    {
      title: 'Assigned Chef Email',
      key: 'chefEmail',
      render: (_, outlet) => outlet.chefUser?.email || '—',
    },
    {
      title: 'Operating Hours',
      key: 'operatingHours',
      nowrap: true,
      render: (_, outlet) => outlet.operatingHours || '—',
    },
    {
      title: 'Fulfillment',
      key: 'supportsDelivery',
      nowrap: true,
      render: (_, outlet) => (outlet.supportsDelivery ? 'Delivery & Pickup' : 'Pickup Only'),
    },
    {
      title: 'Status',
      key: 'isOpen',
      nowrap: true,
      render: (_, outlet) => (
        <span className={`offering-status ${outlet.isOpen ? 'is-published' : 'is-draft'}`}>
          <span aria-hidden="true" />
          {outlet.isOpen ? 'Open' : 'Closed'}
        </span>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      nowrap: true,
      render: (_, outlet) => {
        if (!isAdmin) return null;
        return (
          <div className="offering-row-actions">
            <button
              type="button"
              className="icon-btn"
              title="Edit"
              aria-label={`Edit ${outlet.name}`}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/admin/outlets/${outlet._id}/edit`);
              }}
            >
              <PenIcon />
            </button>
            <button
              type="button"
              className="icon-btn is-danger"
              title="Delete"
              aria-label={`Delete ${outlet.name}`}
              onClick={(e) => {
                e.stopPropagation();
                requestDelete(outlet);
              }}
            >
              <TrashIcon />
            </button>
          </div>
        );
      },
    },
  ];

  const hasFilters = Boolean(
    searchTerm.trim() || statusFilter !== 'all' || deliveryFilter !== 'all'
  );

  if (isFormPage) {
    if (isEditPage && loading && !editingOutlet) {
      return (
        <div className="admin-courses">
          <div className="admin-courses__state">Loading outlet details…</div>
        </div>
      );
    }

    if (isEditPage && !loading && !editingOutlet) {
      return (
        <div className="admin-courses">
          <div className="admin-courses__create-page-card">
            <div className="admin-courses__notice is-error" role="alert">
              Campus food outlet not found.
            </div>
            <div className="admin-courses__modal-actions administrator-courses-page__div-2">
              <button
                type="button"
                className="btn btn--secondary admin-courses__secondary"
                onClick={() => navigate('/admin/outlets')}
              >
                Back to Outlets
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="admin-courses">
        <section
          className="admin-courses__create-page-card"
          aria-label={isEditPage ? 'Edit campus food outlet' : 'Create campus food outlet'}
        >
          <div className="admin-courses__section-header">
            <div className="admin-courses__form-grid">
              <h3>
                {isEditPage
                  ? `${'Outlet Details'}`
                  : 'Create Campus Food Outlet'}
              </h3>
              {/* <span className="admin-courses__section-hint">
                Configure outlet details and assign a user with the{' '}
                <strong>CHEF</strong> role to manage its menu and live orders.
              </span> */}
            </div>
          </div>

          <form className="admin-courses__form" onSubmit={handleFormSubmit} noValidate>
            <div className="admin-courses__form-grid">
              <label className="admin-courses__field" htmlFor="outlet-name">
                <span>Outlet Name</span>
                <input
                  id="outlet-name"
                  name="name"
                  type="text"
                  placeholder="e.g. Friends Cafe"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData((f) => ({ ...f, name: e.target.value }));
                    setFormError('');
                  }}
                  disabled={saving}
                  required
                />
                <span className="admin-courses__field-message" />
              </label>

              <label className="admin-courses__field" htmlFor="outlet-location">
                <span>Campus Location</span>
                <input
                  id="outlet-location"
                  name="location"
                  type="text"
                  placeholder="e.g. C-Building Ground Floor"
                  value={formData.location}
                  onChange={(e) => {
                    setFormData((f) => ({ ...f, location: e.target.value }));
                    setFormError('');
                  }}
                  disabled={saving}
                  required
                />
                <span className="admin-courses__field-message" />
              </label>

              <label className="admin-courses__field" htmlFor="outlet-hours">
                <span>Operating Hours</span>
                <input
                  id="outlet-hours"
                  name="operatingHours"
                  type="text"
                  placeholder="08:00 AM - 06:00 PM"
                  value={formData.operatingHours}
                  onChange={(e) => {
                    setFormData((f) => ({ ...f, operatingHours: e.target.value }));
                    setFormError('');
                  }}
                  disabled={saving}
                />
                <span className="admin-courses__field-message" />
              </label>

              <div className="admin-courses__field">
                <span id="outlet-chef-label">Assigned Chef / Cafe User</span>
                <Dropdown
                  id="outlet-chef"
                  ariaLabel="Assigned Chef / Cafe User"
                  options={chefDropdownOptions}
                  value={String(formData.chefUserId || '')}
                  placeholder="Select Chef / Cafe account"
                  noun="chefs"
                  onChange={(val) => {
                    setFormData((f) => ({ ...f, chefUserId: val }));
                    setFormError('');
                  }}
                  disabled={saving}
                />
                <span className="admin-courses__field-message" />
              </div>

              <div className="admin-courses__field">
                <span id="outlet-status-label">Ordering Status</span>
                <Dropdown
                  id="outlet-status-select"
                  ariaLabel="Ordering Status"
                  options={[
                    { value: 'open', label: 'Open for Ordering' },
                    { value: 'closed', label: 'Closed' },
                  ]}
                  value={formData.isOpen ? 'open' : 'closed'}
                  onChange={(val) => {
                    setFormData((f) => ({ ...f, isOpen: val === 'open' }));
                    setFormError('');
                  }}
                  disabled={saving}
                />
                <span className="admin-courses__field-message" />
              </div>

              <div className="admin-courses__field">
                <span id="outlet-fulfillment-label">Fulfillment Mode</span>
                <Dropdown
                  id="outlet-fulfillment-select"
                  ariaLabel="Fulfillment Mode"
                  options={[
                    { value: 'delivery', label: 'Delivery & Pickup' },
                    { value: 'pickup', label: 'Pickup Only' },
                  ]}
                  value={formData.supportsDelivery ? 'delivery' : 'pickup'}
                  onChange={(val) => {
                    setFormData((f) => ({ ...f, supportsDelivery: val === 'delivery' }));
                    setFormError('');
                  }}
                  disabled={saving}
                />
                <span className="admin-courses__field-message" />
              </div>
            </div>

            {formError && (
              <div className="admin-courses__form-error administrator-courses-page__div-1" role="alert">
                {formError}
              </div>
            )}

            <div className="admin-courses__modal-actions">
              <button
                type="button"
                className="btn btn--secondary admin-courses__secondary"
                onClick={() => navigate('/admin/outlets')}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn--primary admin-courses__submit is-dark"
                disabled={
                  saving ||
                  !formData.name.trim() ||
                  !formData.location.trim() ||
                  !formData.chefUserId
                }
              >
                {saving ? 'Saving…' : isEditPage ? 'Save Changes' : 'Create Outlet'}
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="offerings-list">
      {error && (
        <div className="offering-state is-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      <div className="filter-bar" aria-label="Campus food outlet filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="outlet-search">Search Outlets</label>
          <SearchBar
            id="outlet-search"
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Outlet name, chef email, or operating hours"
          />
        </div>

        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Status"
          options={STATUS_OPTIONS}
          selected={statusFilter}
          onChange={setStatusFilter}
        />

        <Filter
          className="filter-bar__field filter-bar__field--wide"
          label="Fulfillment"
          options={DELIVERY_OPTIONS}
          selected={deliveryFilter}
          onChange={setDeliveryFilter}
        />

        {isAdmin && (
          <div className="filter-bar__actions">
            <button
              type="button"
              className="icon-btn filter-bar__icon-btn"
              title="Create outlet"
              aria-label="Create campus food outlet"
              onClick={() => navigate('/admin/outlets/new')}
            >
              <CreateIcon />
            </button>
          </div>
        )}
      </div>

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {searchTerm.trim() && (
            <span className="active-filters__chip">
              Search: {searchTerm.trim()}
              <button
                type="button"
                aria-label="Remove search filter"
                onClick={() => setSearchTerm('')}
              >
                ×
              </button>
            </span>
          )}
          {statusFilter !== 'all' && (
            <span className="active-filters__chip">
              Status: {statusFilter === 'open' ? 'Open' : 'Closed'}
              <button
                type="button"
                aria-label="Remove status filter"
                onClick={() => setStatusFilter('all')}
              >
                ×
              </button>
            </span>
          )}
          {deliveryFilter !== 'all' && (
            <span className="active-filters__chip">
              Fulfillment: {deliveryFilter === 'delivery' ? 'Delivery & Pickup' : 'Pickup Only'}
              <button
                type="button"
                aria-label="Remove fulfillment filter"
                onClick={() => setDeliveryFilter('all')}
              >
                ×
              </button>
            </span>
          )}
          <button
            type="button"
            className="active-filters__clear"
            onClick={() => {
              setSearchTerm('');
              setStatusFilter('all');
              setDeliveryFilter('all');
            }}
          >
            Clear All
          </button>
        </div>
      )}

      <MessageSlot inline />

      {loading && outlets.length === 0 ? (
        <div className="offering-state">Loading campus food outlets…</div>
      ) : filteredOutlets.length === 0 ? (
        <div className="offering-state">
          <p>
            {hasFilters
              ? 'No campus food outlets match these filters.'
              : 'There are no campus food outlets configured yet.'}
          </p>
          {!hasFilters && isAdmin && (
            <button
              type="button"
              className="btn btn--primary offering-state__action"
              onClick={() => navigate('/admin/outlets/new')}
            >
              Create first outlet
            </button>
          )}
        </div>
      ) : (
        <Table
          columns={columns}
          data={filteredOutlets}
          keyField="_id"
          className="offerings-table"
          onRowClick={(outlet) => {
            if (isAdmin) navigate(`/admin/outlets/${outlet._id}/edit`);
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      {outletToDelete && (
        <ConfirmDialog
          idPrefix="outlet-delete"
          eyebrow="Food Outlets"
          title="Delete this campus food outlet?"
          description={`${outletToDelete.name} and its menu items will be permanently removed. This cannot be undone.`}
          tone="danger"
          confirmLabel={deleting ? 'Deleting…' : 'Delete'}
          error={deleteError}
          busy={deleting}
          onCancel={() => setOutletToDelete(null)}
          onConfirm={handleDeleteOutlet}
        />
      )}
    </div>
  );
}