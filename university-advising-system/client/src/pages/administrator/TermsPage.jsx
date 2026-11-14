import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { termService } from '../../services/termService';
import { offeringService } from '../../services/offeringService';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import TermCalendar, { isTermActive } from '../../components/administrator/TermCalendar';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import './adminTerms.css';

const emptyForm = {
  name: '',
  status: 'INACTIVE',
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
  if (!match || Number(match[2]) < 2020) return '';
  const season = match[1].toLowerCase();
  return `${season[0].toUpperCase()}${season.slice(1)} ${match[2]}`;
}

function validateTerm(form) {
  if (!normalizeTermName(form.name)) {
    return 'Enter a term name as Winter, Spring, or Summer followed by a valid year (for example, Winter 2026).';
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

export default function TermsPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useContext(AuthContext);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showSuccess } = useToast();
  const [error, setError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState('create');
  const [selectedTerm, setSelectedTerm] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [targetTermId, setTargetTermId] = useState('');
  const [duplicateResults, setDuplicateResults] = useState(null);
  const [modalStep, setModalStep] = useState(1);

  const loadTerms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await termService.getAll();
      const list = Array.isArray(response) ? response : (response?.data || []);
      setTerms(list);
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

  const getNextAvailableTermName = () => {
    const currentYear = new Date().getFullYear();
    const seasons = ['Winter', 'Spring', 'Summer'];
    for (let y = currentYear; y <= currentYear + 5; y++) {
      for (const s of seasons) {
        const candidate = `${s} ${y}`;
        const exists = terms.some((t) => normalizeTermName(t.name) === candidate);
        if (!exists) return candidate;
      }
    }
    return `Summer ${currentYear}`;
  };

  const isDuplicateName = (name, excludeId) => {
    const normalized = normalizeTermName(name);
    if (!normalized) return false;
    return terms.some((t) => t._id !== excludeId && normalizeTermName(t.name) === normalized);
  };

  const openCreateModal = () => {
    setSelectedTerm(null);
    const initialName = getNextAvailableTermName();
    setFormData({ ...emptyForm, name: initialName });
    setFormError('');
    setModalType('create');
    setModalStep(1);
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
    setModalStep(1);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (!saving) setIsModalOpen(false);
  };

  const handleDuplicateSubmit = async (event) => {
    event.preventDefault();
    if (!targetTermId) {
      setFormError('Please select a target term.');
      return;
    }
    if (selectedTerm?._id === targetTermId) {
      setFormError('Target term cannot be the same as the source term.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const match = selectedTerm?.name?.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
      if (!match) {
        throw new Error(`Invalid source term name format "${selectedTerm?.name}". Expected format: Season YYYY (e.g. Winter 2026).`);
      }

      const result = await offeringService.duplicate({
        sourceSeason: match[1],
        sourceYear: match[2],
        targetTermId: targetTermId,
      });

      setDuplicateResults(result.data || result);
      setModalType('results');
      showSuccess('Duplication process completed.');
    } catch (err) {
      console.error('Duplicate error:', err);
      setFormError(err.response?.data?.message || err.message || 'Could not duplicate offerings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    if (event?.preventDefault) event.preventDefault();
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
    const submittedForm = {
      ...formData,
      name: normalizedName,
      status: isTermActive({ ...formData, name: normalizedName }) ? 'ACTIVE' : 'INACTIVE',
    };
    try {
      if (modalType === 'create') {
        await termService.createTerm(submittedForm);
      } else {
        await termService.updateTerm(selectedTerm._id, submittedForm);
      }
      const response = await termService.getAll();
      const list = Array.isArray(response) ? response : (response?.data || []);
      setTerms(list);
      setIsModalOpen(false);
      showSuccess(modalType === 'create' ? 'Academic term created successfully.' : 'Academic term updated successfully.');
    } catch (err) {
      console.error('Submit error:', err);
      setFormError(err.response?.data?.message || 'Could not save the academic term. Please try again.');
    } finally {
      setSaving(false);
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
      render: (_, term) => {
        const active = isTermActive(term);
        return (
          <span className={`admin-terms__status${active ? ' is-active' : ' is-inactive'}`}>
            <span aria-hidden="true" />
            {active ? 'Active' : 'Inactive'}
          </span>
        );
      },
    },
    { key: 'termStart', title: 'Start Date', render: formatDate },
    { key: 'termEnd', title: 'End Date', render: formatDate },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      align: 'center',
      render: (_, term) => (
        <div className="admin-terms__row-actions">
          <button
            type="button"
            className="admin-terms__small-button is-accent"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/admin/offerings?termId=${term._id}`);
            }}
          >
            Offerings
          </button>
          <button
            type="button"
            className="admin-terms__small-button is-primary"
            onClick={(e) => {
              e.stopPropagation();
              openEditModal(term);
            }}
          >
            Edit
          </button>
        </div>
      ),
    },
  ];

  const renderModalTitle = () => {
    if (modalType === 'create' || modalType === 'edit') {
      const termTitle = modalType === 'create' ? 'Create Academic Term' : `Edit ${selectedTerm?.name || 'Academic Term'}`;
      return (
        <div className="admin-terms__modal-header-row">
          <span className="admin-terms__modal-header-title">{termTitle}</span>
          <div className="term-cal__steps-container">
            <ol className="term-cal__steps" aria-label="Edit steps">
              <li
                className={`term-cal__step ${modalStep === 1 ? 'is-current' : 'is-done'}`}
                onClick={() => setModalStep(1)}
                role="button"
                tabIndex={0}
              >
                <span className="term-cal__step-num">1</span>
                <span>Term Attributes</span>
              </li>
              <li className="term-cal__step-divider" aria-hidden="true" />
              <li
                className={`term-cal__step ${modalStep === 2 ? 'is-current' : ''}`}
                onClick={() => {
                  if (isDuplicateName(formData.name, selectedTerm?._id)) {
                    setFormError(`An academic term named "${formData.name}" already exists.`);
                    return;
                  }
                  setModalStep(2);
                }}
                role="button"
                tabIndex={0}
              >
                <span className="term-cal__step-num">2</span>
                <span>Dates &amp; Events</span>
              </li>
            </ol>
          </div>
        </div>
      );
    }
    if (modalType === 'duplicate') return `Duplicate Offerings from ${selectedTerm?.name || 'Term'}`;
    if (modalType === 'results') return 'Duplication Results';

    const active = isTermActive(selectedTerm);
    return (
      <div className="admin-terms__modal-title-wrap">
        <span>{selectedTerm?.name || 'Academic Term'}</span>
        {active && (
          <span className="admin-terms__active-pill">Active</span>
        )}
      </div>
    );
  };

  return (
    <div className="admin-terms">
      <header className="admin-terms__heading">
        <div>
          <p>Academic</p>
          <h2>Academic Terms</h2>
        </div>
        {user?.role === 'administrator' && (
          <button type="button" className="admin-terms__create" onClick={openCreateModal}>
            Create New Term
          </button>
        )}
      </header>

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
        title={renderModalTitle()}
        className={`admin-terms__modal ${
          ['view', 'edit', 'create'].includes(modalType)
            ? 'admin-terms__modal--calendar'
            : ''
        }`}
      >
        {modalType === 'view' && selectedTerm ? (
          <div>
            <TermCalendar
              termData={selectedTerm}
              mode="view"
            />
            <div className="admin-terms__modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button
                type="button"
                className="admin-terms__secondary"
                onClick={() => {
                  navigate(`/admin/offerings?termId=${selectedTerm._id}`);
                }}
              >
                View Offerings
              </button>
              {user?.role === 'administrator' && (
                <button
                  type="button"
                  className="admin-terms__submit"
                  onClick={() => openEditModal(selectedTerm)}
                >
                  Edit Term
                </button>
              )}
            </div>
          </div>
        ) : (modalType === 'create' || modalType === 'edit') ? (
          <TermCalendar
            termData={formData}
            mode={modalType}
            step={modalStep}
            setStep={setModalStep}
            existingTerms={terms}
            currentTermId={selectedTerm?._id}
            onChangeField={(field, val) => {
              setFormData((curr) => ({ ...curr, [field]: val }));
              setFormError('');
            }}
            onSave={handleSubmit}
            onCancel={closeModal}
            saving={saving}
            formError={formError}
          />
        ) : modalType === 'results' && duplicateResults ? (
          <div className="admin-terms__results">
            <div className="admin-terms__results-section">
              <h4 className="admin-terms__results-title is-success">Created Offerings ({duplicateResults.created?.length || 0})</h4>
              <div className="admin-terms__results-list" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                gap: '0.5rem',
                listStyle: 'none',
                padding: 0
              }}>
                {duplicateResults.created?.length > 0 ? (
                  duplicateResults.created.map((course, idx) => (
                    <div key={idx} style={{
                      padding: '0.25rem 0.5rem',
                      backgroundColor: 'rgba(0,0,0,0.05)',
                      borderRadius: '4px',
                      fontSize: '0.9rem'
                    }}>
                      {course}
                    </div>
                  ))
                ) : <p className="admin-terms__empty">No offerings were created.</p>}
              </div>
            </div>

            <div className="admin-terms__results-section">
              <h4 className="admin-terms__results-title is-warning">Skipped Offerings ({duplicateResults.skipped?.length || 0})</h4>
              <div className="admin-terms__results-list" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                gap: '0.5rem',
                listStyle: 'none',
                padding: 0
              }}>
                {duplicateResults.skipped?.length > 0 ? (
                  duplicateResults.skipped.map((course, idx) => (
                    <div key={idx} style={{
                      padding: '0.25rem 0.5rem',
                      backgroundColor: 'rgba(0,0,0,0.05)',
                      borderRadius: '4px',
                      fontSize: '0.9rem'
                    }}>
                      {course}
                    </div>
                  ))
                ) : <p className="admin-terms__empty">No offerings were skipped.</p>}
              </div>
            </div>

            <div className="admin-terms__results-section">
              <h4 className="admin-terms__results-title is-error">Conflicts ({duplicateResults.conflicts?.length || 0})</h4>
              <div className="admin-terms__results-list">
                {duplicateResults.conflicts?.length > 0 ? (
                  <ul style={{ paddingLeft: '1.2rem' }}>
                    {duplicateResults.conflicts.map((conflict, idx) => (
                      <li key={idx} className="admin-terms__conflict-item" style={{ marginBottom: '0.5rem', fontSize: '0.9rem' }}>{conflict}</li>
                    ))}
                  </ul>
                ) : <p className="admin-terms__empty">No conflicts found.</p>}
              </div>
            </div>

            <div className="admin-terms__modal-actions">
              <button type="button" className="admin-terms__submit" onClick={closeModal}>
                Done
              </button>
            </div>
          </div>
        ) : modalType === 'duplicate' ? (
          <form className="admin-terms__form" onSubmit={handleDuplicateSubmit} noValidate>
            <div className="admin-terms__form-grid">
              <label className="admin-terms__field">
                <span>Target Academic Term</span>
                <select
                  value={targetTermId}
                  onChange={(e) => setTargetTermId(e.target.value)}
                  className="admin-terms__input"
                >
                  <option value="">Select a term...</option>
                  {terms
                    .filter((t) => t._id !== selectedTerm?._id)
                    .map((t) => (
                      <option key={t._id} value={t._id}>{t.name}</option>
                    ))
                  }
                </select>
              </label>
              {formError && <div className="admin-terms__form-error" role="alert">{formError}</div>}
            </div>
            <div className="admin-terms__modal-actions">
              <button type="button" className="admin-terms__secondary" onClick={() => setModalType('view')} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="admin-terms__submit" disabled={saving}>
                {saving ? 'Duplicating…' : 'Confirm Duplicate'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
