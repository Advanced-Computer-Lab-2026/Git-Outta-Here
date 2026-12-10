import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { termService } from '../../services/termService';
import Table from '../../components/common/Table/Table';
import { isTermActive } from '../../components/administrator/termUtils';
import TermForm, { suggestTermDates } from '../../components/administrator/TermForm';
import {
  emptySummerSettings, suggestSummerSettings, summerSettingsErrors, summerSettingsFromTerm, summerSettingsPayload,
} from '../../components/administrator/summerSettings';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import { CreateIcon } from '../../components/common/Icons/Icons';
import './adminTerms.css';
import { useSessionState } from '../../hooks/useSessionState';

const STATUS_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' },
];

const emptyForm = {
  name: '',
  status: 'INACTIVE',
  termStart: '',
  termEnd: '',
  teachingStart: '',
  teachingEnd: '',
  advisingDeadline: '',
  scheduleSwapDeadline: '',
  examMidtermDraft: '',
  examMidtermFinal: '',
  examFinalsDraft: '',
  examFinalsFinal: '',
  maxSummerCreditHours: '',
  summer: emptySummerSettings,
};

const dateFields = [
  ['termStart', 'Term Start Date'],
  ['termEnd', 'Term End Date'],
  ['teachingStart', 'Teaching Start Date'],
  ['teachingEnd', 'Teaching End Date'],
  ['advisingDeadline', 'Advising Deadline'],
  ['scheduleSwapDeadline', 'Swap Deadline'],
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

  if (normalizeTermName(form.name).startsWith('Summer ')) {
    const [summerError] = summerSettingsErrors(form);
    if (summerError) return summerError;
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
  if (new Date(scheduleSwapDeadline) <= new Date(termStart)) return 'Swap Deadline must be after Term Start Date.';
  return '';
}

// First Winter/Spring/Summer term (this year onward) that doesn't exist yet.
function nextAvailableTermName(terms) {
  const currentYear = new Date().getFullYear();
  for (let y = currentYear; y <= currentYear + 5; y += 1) {
    for (const season of ['Winter', 'Spring', 'Summer']) {
      const candidate = `${season} ${y}`;
      if (!terms.some((t) => normalizeTermName(t.name) === candidate)) return candidate;
    }
  }
  return `Summer ${currentYear}`;
}

function formFromTerm(term) {
  return {
    name: term.name || '',
    status: term.status || 'ACTIVE',
    termStart: toInputDate(term.termStart),
    termEnd: toInputDate(term.termEnd),
    teachingStart: toInputDate(term.teachingStart),
    teachingEnd: toInputDate(term.teachingEnd),
    advisingDeadline: toInputDate(term.advisingDeadline),
    scheduleSwapDeadline: toInputDate(term.scheduleSwapDeadline),
    examMidtermDraft: toInputDate(term.examDates?.midtermDraft),
    examMidtermFinal: toInputDate(term.examDates?.midtermFinal),
    examFinalsDraft: toInputDate(term.examDates?.finalsDraft),
    examFinalsFinal: toInputDate(term.examDates?.finalsFinal),
    maxSummerCreditHours: term.maxSummerCreditHours ?? '',
    summer: summerSettingsFromTerm(term),
    summerFinalizedAt: term.summer?.finalizedAt || null,
  };
}

export default function TermsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: termId } = useParams();
  const isCreatePage = location.pathname === '/admin/terms/new';
  const isEditPage = Boolean(termId) && location.pathname.endsWith('/edit');
  const isFormPage = isCreatePage || isEditPage;

  const { user, loading: authLoading } = useContext(AuthContext);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showSuccess } = useToast();
  const [error, setError] = useState('');
  const [formData, setFormData] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useSessionState('admin:terms:status', 'all'); // 'all' | 'active' | 'inactive'
  const [searchTerm, setSearchTerm] = useSessionState('admin:terms:search', '');
  const initializedFor = useRef(null);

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

  const editedTerm = isEditPage ? terms.find((t) => String(t._id) === String(termId)) : null;

  // Fill the form once per page visit, after the term list (needed for the default name and edit data) loads.
  useEffect(() => {
    if (!isFormPage) {
      initializedFor.current = null;
      return;
    }
    if (loading || initializedFor.current === location.pathname) return;
    if (isEditPage && !editedTerm) return;
    initializedFor.current = location.pathname;
    setFormError('');
    if (isCreatePage) {
      const name = nextAvailableTermName(terms);
      const dates = suggestTermDates(name);
      setFormData({ ...emptyForm, name, ...dates, summer: suggestSummerSettings(dates.termStart) });
    } else {
      setFormData(formFromTerm(editedTerm));
    }
  }, [isFormPage, isCreatePage, isEditPage, loading, location.pathname, terms, editedTerm]);

  const openCreatePage = () => navigate('/admin/terms/new');
  const openEditPage = (id) => navigate(`/admin/terms/${id}/edit`);
  const backToList = () => {
    if (!saving) navigate('/admin/terms');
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
      term._id !== editedTerm?._id
      && normalizeTermName(term.name) === normalizedName
    );
    if (duplicateTerm) {
      setFormError('An academic term with this name already exists.');
      return;
    }

    setSaving(true);
    setFormError('');
    const isSummer = normalizedName.startsWith('Summer ');
    const {
      summer, summerFinalizedAt, examMidtermDraft, examMidtermFinal, examFinalsDraft, examFinalsFinal, ...fields
    } = formData;
    // Req. 166 — an exam date is the end of that day, like the other deadlines; an empty one is sent as null (no deadline).
    const endOfDay = (value) => (value ? `${value}T23:59:59.000Z` : null);
    const submittedForm = {
      ...fields,
      examDates: {
        midtermDraft: endOfDay(examMidtermDraft),
        midtermFinal: endOfDay(examMidtermFinal),
        finalsDraft: endOfDay(examFinalsDraft),
        finalsFinal: endOfDay(examFinalsFinal),
      },
      name: normalizedName,
      termType: isSummer ? 'SUMMER' : 'REGULAR',
      maxSummerCreditHours: isSummer ? Number(formData.maxSummerCreditHours) : null,
      // A finalized Summer term's settings are fixed, so they are not sent again.
      ...(isSummer && !summerFinalizedAt && { summer: summerSettingsPayload(summer) }),
      status: isTermActive({ ...formData, name: normalizedName }) ? 'ACTIVE' : 'INACTIVE',
    };
    try {
      if (isCreatePage) {
        await termService.createTerm(submittedForm);
      } else {
        await termService.updateTerm(editedTerm._id, submittedForm);
      }
      const statusWord = submittedForm.status === 'ACTIVE' ? 'active' : 'inactive';
      showSuccess(
        isCreatePage
          ? `${submittedForm.name} is in the list as ${statusWord}, based on its dates. Open it from the table to change a date.`
          : `The dates of ${submittedForm.name} were saved. Its status is ${statusWord}.`,
        isCreatePage ? 'Academic term created' : 'Academic term updated'
      );
      navigate('/admin/terms');
      loadTerms();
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
      render: (_, term) => (
        <div className="admin-terms__row-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={`Edit ${term.name || 'term'}`}
            title="Edit"
            onClick={(e) => {
              e.stopPropagation();
              openEditPage(term._id);
            }}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </div>
      ),
    },
  ];

  const visibleTerms = terms.filter((term) => {
    if (searchTerm.trim() && !String(term.name || '').toLowerCase().includes(searchTerm.trim().toLowerCase())) return false;
    if (statusFilter === 'all') return true;
    return isTermActive(term) === (statusFilter === 'active');
  });
  const hasFilters = Boolean(searchTerm.trim() || statusFilter !== 'all');
  const clearFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
  };

  const listError = error ? (
    <div className="admin-terms__notice is-error" role="alert">
      <span>{error}</span>
      <button type="button" className="btn btn--primary admin-terms__small-button" onClick={loadTerms}>Try Again</button>
    </div>
  ) : null;

  const loadingNotice = (
    <div className="admin-terms__loading">
      {authLoading ? 'Authenticating…' : 'Loading academic terms…'}
    </div>
  );

  if (isFormPage) {
    let body;
    if (listError) {
      body = listError;
    } else if (authLoading || loading) {
      body = loadingNotice;
    } else if (isEditPage && !editedTerm) {
      body = (
        <div className="admin-terms__notice is-error" role="alert">
          <span>This academic term could not be found.</span>
          <button type="button" className="btn btn--primary admin-terms__small-button" onClick={backToList}>Back to Terms</button>
        </div>
      );
    } else {
      body = (
        <TermForm
          termData={formData}
          mode={isCreatePage ? 'create' : 'edit'}
          existingTerms={terms}
          currentTermId={editedTerm?._id}
          onChangeField={(field, val) => {
            setFormData((curr) => ({ ...curr, [field]: val }));
            setFormError('');
          }}
          onSave={handleSubmit}
          onCancel={backToList}
          saving={saving}
          formError={formError}
        />
      );
    }

    return (
      <div className="admin-terms">
        <section
          className="admin-terms__form"
          aria-label={isCreatePage ? 'Create term' : `Edit ${editedTerm?.name || 'term'}`}
        >
          {body}
        </section>
      </div>
    );
  }

  return (
    <div className="admin-terms">
      <div className="filter-bar" aria-label="Term filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="term-search">Search Terms</label>
          <SearchBar id="term-search" value={searchTerm} onChange={setSearchTerm} placeholder="Search term name" />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Status"
          options={STATUS_OPTIONS}
          selected={statusFilter}
          onChange={setStatusFilter}
        />
        {user?.role === 'administrator' && (
          <div className="filter-bar__actions">
            <button type="button" className="icon-btn filter-bar__icon-btn" onClick={openCreatePage} title="Create term" aria-label="Create term">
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
              <button type="button" aria-label="Remove search filter" onClick={() => setSearchTerm('')}>×</button>
            </span>
          )}
          {statusFilter !== 'all' && (
            <span className="active-filters__chip">
              Status: {STATUS_OPTIONS.find((option) => option.value === statusFilter)?.label}
              <button type="button" aria-label="Remove status filter" onClick={() => setStatusFilter('all')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>Clear All</button>
        </div>
      )}

      <MessageSlot inline />
      {listError || (authLoading || loading ? loadingNotice : (
        <Table
          columns={columns}
          data={visibleTerms}
          keyField="_id"
          className="admin-terms__table"
          emptyMessage={hasFilters ? 'No academic terms match the current search and filters.' : 'No academic terms yet.'}
        />
      ))}
    </div>
  );
}
