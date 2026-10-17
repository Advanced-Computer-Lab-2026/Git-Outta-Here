import React, { useCallback, useContext, useEffect, useState } from 'react';
import { termService } from '../../services/termService';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import { AuthContext } from '../../context/AuthContext';
import './adminTerms.css';

const emptyForm = {
  name: '',
  status: 'ACTIVE',
  termStart: '',
  termEnd: '',
  teachingStart: '',
  teachingEnd: '',
  advisingDeadline: '',
  scheduleSwapDeadline: '',
};

const dateFields = [
  ['termStart', 'Term Start Date'],
  ['termEnd', 'Term End Date'],
  ['teachingStart', 'Teaching Start Date'],
  ['teachingEnd', 'Teaching End Date'],
  ['advisingDeadline', 'Advising Deadline'],
  ['scheduleSwapDeadline', 'Schedule Swap Deadline'],
];

function toInputDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().split('T')[0];
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

function normalizeTermName(value) {
  if (typeof value !== 'string') return '';
  const match = value.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match || Number(match[2]) < 2026) return '';
  const season = match[1].toLowerCase();
  return `${season[0].toUpperCase()}${season.slice(1)} ${match[2]}`;
}

function validateTerm(form) {
  if (!normalizeTermName(form.name)) {
    return 'Enter a term name as Winter, Spring, or Summer followed by 2026 or a later year (for example, Winter 2026).';
  }
  const missingField = dateFields.find(([field]) => !form[field]);
  if (missingField) return `Enter a value for ${missingField[1].toLowerCase()}.`;

  const {
    termStart,
    termEnd,
    teachingStart,
    teachingEnd,
    advisingDeadline,
    scheduleSwapDeadline,
  } = form;

  if (new Date(termStart) >= new Date(termEnd)) return 'Term Start Date must be before Term End Date.';
  if (new Date(teachingStart) >= new Date(teachingEnd)) return 'Teaching Start Date must be before Teaching End Date.';
  if (new Date(teachingStart) < new Date(termStart)) return 'Teaching Start Date must be on or after Term Start Date.';
  if (new Date(teachingEnd) > new Date(termEnd)) return 'Teaching End Date must be on or before Term End Date.';
  if (new Date(advisingDeadline) <= new Date(termStart)) return 'Advising Deadline must be after Term Start Date.';
  if (new Date(scheduleSwapDeadline) <= new Date(termStart)) return 'Schedule Swap Deadline must be after Term Start Date.';
  return '';
}

function TermField({ label, value }) {
  return (
    <div className="admin-terms__detail">
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
    </div>
  );
}

export default function TermsPage() {
  const { user, loading: authLoading } = useContext(AuthContext);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState('create');
  const [selectedTerm, setSelectedTerm] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [termToDelete, setTermToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadTerms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await termService.getAll();
      setTerms(Array.isArray(response) ? response : (response?.data || []));
    } catch (err) {
      console.error('Fetch error:', err);
      setError(err.response?.data?.message || 'Could not load academic terms. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTerms();
  }, [loadTerms]);

  const openCreateModal = () => {
    setSelectedTerm(null);
    setFormData(emptyForm);
    setFormError('');
    setModalType('create');
    setIsModalOpen(true);
  };

  const openViewModal = (term) => {
    setSelectedTerm(term);
    setFormError('');
    setModalType('view');
    setIsModalOpen(true);
  };

  const openEditModal = (term) => {
    setSelectedTerm(term);
    setFormData({
      name: term.name || '',
      status: term.status || 'ACTIVE',
      termStart: toInputDate(term.termStart),
      termEnd: toInputDate(term.termEnd),
      teachingStart: toInputDate(term.teachingStart),
      teachingEnd: toInputDate(term.teachingEnd),
      advisingDeadline: toInputDate(term.advisingDeadline),
      scheduleSwapDeadline: toInputDate(term.scheduleSwapDeadline),
    });
    setFormError('');
    setModalType('edit');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (!saving) setIsModalOpen(false);
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationError = validateTerm(formData);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    const normalizedName = normalizeTermName(formData.name);
    const duplicateTerm = terms.find((term) =>
      term._id !== selectedTerm?._id
      && normalizeTermName(term.name) === normalizedName
    );
    if (duplicateTerm) {
      setFormError('An academic term with this name already exists.');
      return;
    }

    setSaving(true);
    setFormError('');
    setNotice('');
    const submittedForm = { ...formData, name: normalizedName };
    try {
      if (modalType === 'create') {
        await termService.createTerm(submittedForm);
      } else {
        await termService.updateTerm(selectedTerm._id, submittedForm);
      }
      const response = await termService.getAll();
      setTerms(Array.isArray(response) ? response : (response?.data || []));
      setIsModalOpen(false);
      setNotice(modalType === 'create' ? 'Academic term created successfully.' : 'Academic term updated successfully.');
    } catch (err) {
      console.error('Submit error:', err);
      setFormError(err.response?.data?.message || 'Could not save the academic term. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!termToDelete) return;
    setDeleting(true);
    setDeleteError('');
    setNotice('');
    try {
      await termService.deleteTerm(termToDelete._id);
      setTerms((currentTerms) => currentTerms.filter((term) => term._id !== termToDelete._id));
      setNotice(`${termToDelete.name} deleted successfully.`);
      setTermToDelete(null);
    } catch (err) {
      console.error('Delete error:', err);
      setDeleteError(err.response?.data?.message || 'Could not delete the academic term. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      title: 'Term Name',
      render: (value) => <span className="admin-terms__name">{value || '—'}</span>,
    },
    {
      key: 'status',
      title: 'Status',
      render: (value) => (
        <span className={`admin-terms__status${value === 'ACTIVE' ? ' is-active' : ' is-inactive'}`}>
          <span aria-hidden="true" />
          {value === 'ACTIVE' ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    { key: 'termStart', title: 'Start Date', render: formatDate },
    { key: 'termEnd', title: 'End Date', render: formatDate },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, term) => (
        <div className="admin-terms__row-actions">
          <button type="button" className="admin-terms__small-button is-primary" onClick={() => openEditModal(term)}>
            Edit
          </button>
          {user?.role === 'administrator' && (
            <button
              type="button"
              className="admin-terms__small-button is-danger"
              onClick={() => {
                setDeleteError('');
                setTermToDelete(term);
              }}
            >
              Delete
            </button>
          )}
        </div>
      ),
    },
  ];

  const modalTitle = modalType === 'create'
    ? 'Create Academic Term'
    : modalType === 'edit'
      ? `Edit ${selectedTerm?.name || 'Academic Term'}`
      : `${selectedTerm?.name || 'Academic Term'} Details`;

  return (
    <div className="admin-terms">
      <header className="admin-terms__heading">
        <div>
          <p>Academic</p>
          <h2>Academic Terms</h2>
          <span>Manage term dates and important scheduling deadlines.</span>
        </div>
        {user?.role === 'administrator' && (
          <button type="button" className="admin-terms__create" onClick={openCreateModal}>
            Create New Term
          </button>
        )}
      </header>

      {notice && <div className="admin-terms__notice is-success" role="status">{notice}</div>}
      {error ? (
        <div className="admin-terms__notice is-error" role="alert">
          <span>{error}</span>
          <button type="button" className="admin-terms__small-button" onClick={loadTerms}>Try Again</button>
        </div>
      ) : authLoading || loading ? (
        <div className="admin-terms__loading">
          {authLoading ? 'Authenticating…' : 'Loading academic terms…'}
        </div>
      ) : (
        <Table
          columns={columns}
          data={terms}
          keyField="_id"
          className="admin-terms__table"
          onRowClick={openViewModal}
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={modalTitle}
        className="admin-terms__modal"
      >
        {modalType === 'view' && selectedTerm ? (
          <div className="admin-terms__view">
            <p className="admin-terms__modal-intro">Term schedule and registration timeline</p>
            <dl className="admin-terms__details-grid">
              <TermField label="Status" value={selectedTerm.status === 'ACTIVE' ? 'Active' : 'Inactive'} />
              <TermField label="Term Start Date" value={formatDate(selectedTerm.termStart)} />
              <TermField label="Term End Date" value={formatDate(selectedTerm.termEnd)} />
              <TermField label="Teaching Start Date" value={formatDate(selectedTerm.teachingStart)} />
              <TermField label="Teaching End Date" value={formatDate(selectedTerm.teachingEnd)} />
              <TermField label="Advising Deadline" value={formatDate(selectedTerm.advisingDeadline)} />
              <TermField label="Schedule Swap Deadline" value={formatDate(selectedTerm.scheduleSwapDeadline)} />
            </dl>
            <div className="admin-terms__modal-actions">
              <button type="button" className="admin-terms__secondary" onClick={closeModal}>Close</button>
            </div>
          </div>
        ) : (
          <form className="admin-terms__form" onSubmit={handleSubmit} noValidate>
            <p className="admin-terms__modal-intro">
              Set the academic period and the related scheduling deadlines.
            </p>
            <div className="admin-terms__form-grid">
              <label className="admin-terms__field admin-terms__field--wide" htmlFor="term-name">
                <span>Term Name</span>
                <input
                  id="term-name"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="e.g. Winter 2027"
                  required
                />
                <small className="admin-terms__field-hint">
                  Use Winter, Spring, or Summer followed by 2026 or a later year.
                </small>
              </label>
              <label className="admin-terms__field" htmlFor="term-status">
                <span>Status</span>
                <select id="term-status" name="status" value={formData.status} onChange={handleInputChange}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>
              {dateFields.map(([field, label]) => (
                <label className="admin-terms__field" htmlFor={`term-${field}`} key={field}>
                  <span>{label}</span>
                  <input
                    id={`term-${field}`}
                    type="date"
                    name={field}
                    value={formData[field]}
                    onChange={handleInputChange}
                    required
                  />
                </label>
              ))}
            </div>
            {formError && <div className="admin-terms__form-error" role="alert">{formError}</div>}
            <div className="admin-terms__modal-actions">
              <button type="button" className="admin-terms__secondary" onClick={closeModal} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="admin-terms__submit" disabled={saving}>
                {saving ? 'Saving…' : modalType === 'create' ? 'Create Term' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        isOpen={Boolean(termToDelete)}
        onClose={() => {
          if (!deleting) setTermToDelete(null);
        }}
        title="Delete Academic Term?"
        className="admin-terms__modal admin-terms__confirm-modal"
      >
        {termToDelete && (
          <section
            className="admin-terms__confirmation"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-term-title"
            aria-describedby="delete-term-description"
          >
            <div className="admin-terms__confirmation-icon" aria-hidden="true">!</div>
            <p className="admin-terms__confirmation-eyebrow">Academic Terms</p>
            <h3 id="delete-term-title">Delete {termToDelete.name}?</h3>
            <p id="delete-term-description">
              This action will permanently delete this academic term. This cannot be undone.
            </p>
            {deleteError && <div className="admin-terms__form-error" role="alert">{deleteError}</div>}
            <div className="admin-terms__modal-actions">
              <button
                type="button"
                className="admin-terms__secondary"
                onClick={() => setTermToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-terms__delete-confirm"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Delete Term'}
              </button>
            </div>
          </section>
        )}
      </Modal>
    </div>
  );
}
