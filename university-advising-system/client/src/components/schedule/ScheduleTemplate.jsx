import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { templateService } from '../../services/templateService';
import { termService } from '../../services/termService';
import { offeringService } from '../../services/offeringService';
import { useToast } from '../../context/ToastContext';
import TemplateGrid from './TemplateGrid';
import Table from '../common/Table/Table';
import { Notice } from '../administrator/ui';
import '../common/StudentFilters/StudentsPageStyles.css';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/administrator/adminOfferings.css';
import './adminSchedule.css';
import './scheduleTemplate.css';

const MAJORS = ['CS', 'DMET'];
const EMPTY = { major: '', semester: '', studyGroup: '', term: '', slots: [] };

// Winter runs the odd semesters, Spring the even ones. Summer has no semesters.
const semestersForTerm = (termName) => {
  const season = String(termName || '').trim().split(/\s+/)[0].toLowerCase();
  if (season === 'winter') return [1, 3, 5, 7, 9];
  if (season === 'spring') return [2, 4, 6, 8, 10];
  return [];
};

const toMin = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
};
const overlaps = (a, b) =>
  a.day === b.day && toMin(a.startTime) < toMin(b.endTime) && toMin(b.startTime) < toMin(a.endTime);

const unwrapList = (res) => {
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.data)) return res.data;
  if (res && res.data && Array.isArray(res.data.data)) return res.data.data;
  return [];
};

const UI = {
  ink: '#171717',
  border: '#e8e6e0',
  paper: '#ffffff',
  modalShadow: '0 24px 70px rgba(0, 0, 0, 0.2)',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const secondaryButton = {
  background: '#fff',
  border: `1px solid ${UI.border}`,
  color: UI.ink,
  padding: '6px 14px',
  borderRadius: 10,
  fontWeight: 600,
  fontSize: 13,
  cursor: 'pointer',
  fontFamily: UI.font,
};

export default function ScheduleTemplate() {
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // The URL decides the view, so the sidebar link and the browser back button
  // both return to the list: /schedule-templates?new=1 or ?edit=<id>.
  const editId = searchParams.get('edit');
  const isCreate = searchParams.get('new') === '1';
  const mode = editId ? 'edit' : isCreate ? 'create' : 'list';

  const [templates, setTemplates] = useState([]);
  const [activeTerm, setActiveTerm] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [offeringSlots, setOfferingSlots] = useState([]);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);

  useEffect(() => {
    if (!banner) return undefined;
    const timeout = window.setTimeout(() => setBanner(''), 6000);
    return () => window.clearTimeout(timeout);
  }, [banner]);

  const loadTemplates = async () => {
    try {
      setTemplates(unwrapList(await templateService.getAll()));
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    }
  };

  useEffect(() => {
    loadTemplates();
    termService
      .getActive()
      .then((res) => setActiveTerm(res?.data || res))
      .catch((e) => setError(e.response?.data?.message || e.message));
  }, []);

  // Entering create: blank form, term fixed to the active term.
  useEffect(() => {
    if (mode !== 'create') return;
    setError('');
    setForm({ ...EMPTY, term: activeTerm?.name || '' });
  }, [mode, activeTerm]);

  // Entering edit: load the stored template.
  useEffect(() => {
    if (mode !== 'edit') return;
    const tpl = templates.find((t) => String(t._id) === String(editId));
    if (!tpl) return;
    setError('');
    setForm({
      major: tpl.major,
      semester: tpl.semester,
      studyGroup: String(tpl.studyGroup),
      term: tpl.term,
      slots: (tpl.slots || []).map((s) => ({ ...s, slotId: String(s.slotId || s._id || '') })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editId, templates.length]);

  // Offerings are only fetched once major + semester + term are known.
  useEffect(() => {
    if (mode === 'list' || !form.major || !form.semester || !form.term) {
      setOfferingSlots([]);
      return undefined;
    }
    let cancelled = false;
    offeringService
      .getAll({ termName: form.term, status: 'published', major: form.major, semester: form.semester })
      .then((offerings) => {
        if (cancelled) return;
        const flat = [];
        (Array.isArray(offerings) ? offerings : []).forEach((o) => {
          if (o.publicationStatus && o.publicationStatus !== 'published') return;
          const courseCode = o.course?.courseCode || o.courseCode || 'Unknown';
          (o.slots || []).forEach((s) => {
            flat.push({
              slotId: String(s._id),
              courseCode,
              componentType: s.componentType || s.type,
              groupNumber: s.groupNumber,
              day: s.day,
              startTime: s.startTime,
              endTime: s.endTime,
              room: s.room,
            });
          });
        });
        setOfferingSlots(flat);
      })
      .catch((e) => {
        if (!cancelled) setError(e.response?.data?.message || e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, form.major, form.semester, form.term]);

  const semesterOptions = useMemo(() => semestersForTerm(form.term), [form.term]);

  // The group number is only the template's own label, picked from the group numbers
  // the admin created for this semester's offerings.
  const groupOptions = useMemo(() => {
    const set = new Set(offeringSlots.map((x) => String(x.groupNumber)));
    if (mode === 'edit' && form.studyGroup) set.add(String(form.studyGroup));
    return [...set].sort((x, y) => Number(x) - Number(y));
  }, [offeringSlots, mode, form.studyGroup]);
  const groupNumber = Number(form.studyGroup);
  const groupValid = Number.isInteger(groupNumber) && groupNumber >= 1;

  // Nothing is offered until major and semester are chosen. Then every slot of the
  // semester's offerings is shown, across all groups. The group number is only
  // needed when saving.
  const availableSlots = useMemo(() => {
    if (!form.major || !form.semester) return [];
    return [...offeringSlots].sort(
      (x, y) =>
        String(x.courseCode).localeCompare(String(y.courseCode)) ||
        String(x.componentType).localeCompare(String(y.componentType)) ||
        Number(x.groupNumber) - Number(y.groupNumber)
    );
  }, [offeringSlots, form.major, form.semester]);

  const selectedIds = useMemo(() => new Set(form.slots.map((s) => String(s.slotId))), [form.slots]);
  const isEdit = mode === 'edit';

  const changeFilter = (field, value) => {
    setError('');
    setBanner('');
    setForm((prev) => {
      if (field === 'major') return { ...prev, major: value, slots: [] };
      if (field === 'semester') return { ...prev, semester: value === '' ? '' : Number(value), slots: [] };
      return { ...prev, studyGroup: String(value).replace(/\D/g, '') };
    });
  };

  const addSlot = (slot) => {
    if (selectedIds.has(String(slot.slotId))) return;
    const sameComponent = form.slots.find(
      (s) => s.courseCode === slot.courseCode && s.componentType === slot.componentType
    );
    if (sameComponent) {
      showError(`The template already has a ${slot.componentType} for ${slot.courseCode}.`);
      return;
    }
    const clash = form.slots.find((s) => overlaps(s, slot));
    if (clash) {
      showError(`${slot.courseCode} clashes with ${clash.courseCode} on ${slot.day} at ${slot.startTime}.`);
      return;
    }
    setForm((prev) => ({
      ...prev,
      slots: [...prev.slots, slot],
    }));
  };

  const removeSlot = (slotId) =>
    setForm((prev) => ({ ...prev, slots: prev.slots.filter((s) => String(s.slotId) !== String(slotId)) }));

  const leaveBuilder = () => setSearchParams({});

  const save = async () => {
    if (!groupValid) {
      setError('Select a group number for the template.');
      return;
    }
    setError('');
    setSaving(true);
    const payload = {
      major: form.major,
      semester: Number(form.semester),
      studyGroup: String(form.studyGroup),
      term: form.term,
      slots: form.slots.map((s) => ({
        slotId: s.slotId,
        courseCode: s.courseCode,
        componentType: s.componentType,
        groupNumber: String(s.groupNumber),
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
      })),
    };
    try {
      if (isEdit) {
        await templateService.update(editId, payload);
        showSuccess('Template updated');
      } else {
        await templateService.create(payload);
        showSuccess('Template created');
      }
      await loadTemplates();
      leaveBuilder();
    } catch (e) {
      const message = e.response?.data?.message || e.message;
      if (e.response?.status === 409 || /already exists/i.test(String(message))) {
        // A duplicate is not an error: show a banner instead of the red card.
        setBanner(`A template already exists for ${form.major} · Semester ${form.semester} · Group ${form.studyGroup}.`);
      } else {
        setError(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id) =>
    setConfirmModal({
      title: 'Delete Template',
      message: 'Are you sure you want to delete this template? This action cannot be undone.',
      onConfirm: async () => {
        try {
          await templateService.delete(id);
          await loadTemplates();
          showSuccess('Template deleted');
        } catch (e) {
          setError(e.response?.data?.message || e.message);
        }
      },
    });

  const typeOf = (slot) => String(slot.componentType || 'lecture').toLowerCase();
  const typeLabel = (slot) => typeOf(slot).charAt(0).toUpperCase() + typeOf(slot).slice(1);

  // Slot cards use the same markup as the Course Offering & Slots page.
  const renderAvailableSlot = (slot) => {
    const selected = selectedIds.has(String(slot.slotId));
    const activate = () => addSlot(slot);
    return (
      <div
        className={`admin-slot-schedule__card is-${typeOf(slot)} template-builder__slot${selected ? ' is-selected' : ''}`}
        role="button"
        tabIndex={selected ? -1 : 0}
        aria-disabled={selected}
        title={selected ? 'Already in the template' : 'Click to add to the template'}
        onClick={activate}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate();
          }
        }}
      >
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{slot.courseCode}</strong>
        </div>
        <span className="admin-slot-schedule__meta">{typeLabel(slot)}</span>
        <span className="admin-slot-schedule__meta">Group {slot.groupNumber}</span>
        <span className="admin-slot-schedule__meta">{slot.room || 'TBD'}</span>
      </div>
    );
  };

  const renderDraftSlot = (slot) => (
    <div className={`admin-slot-schedule__card is-${typeOf(slot)}`}>
      <div className="admin-slot-schedule__card-header">
        <strong className="admin-slot-schedule__card-title">{slot.courseCode}</strong>
        <button
          type="button"
          className="admin-slot-schedule__card-delete"
          title="Remove slot"
          aria-label={`Remove ${slot.courseCode} ${typeLabel(slot)} group ${slot.groupNumber}`}
          onClick={() => removeSlot(slot.slotId)}
        >
          ×
        </button>
      </div>
      <span className="admin-slot-schedule__meta">{typeLabel(slot)}</span>
      <span className="admin-slot-schedule__meta">Group {slot.groupNumber}</span>
      <span className="admin-slot-schedule__meta">{slot.room || 'TBD'}</span>
    </div>
  );

  const listColumns = [
    { key: 'major', title: 'Major', align: 'center', render: (value) => <span className="coordinator-advisors__name">{value}</span> },
    { key: 'semester', align: 'center', title: 'Semester', render: (value) => value },
    { key: 'studyGroup', align: 'center', title: 'Group', render: (value) => value },
    { key: 'term', align: 'center', title: 'Term', render: (value) => value },
    { key: 'slots', align: 'center', title: 'Slots', render: (_, row) => (row.slots || []).length },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      align: 'center',
      render: (_, row) => (
        <div className="template-list__actions">
          <button
            type="button"
            className="coordinator-advisor__action"
            onClick={() => setSearchParams({ edit: row._id })}
          >
            Edit
          </button>
          <button
            type="button"
            className="coordinator-advisor__action coordinator-advisor__action--remove"
            onClick={() => handleDelete(row._id)}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="coordinator-advisors">
      {error && <Notice variant="error">{error}</Notice>}
      {banner && <Notice variant="warning">{banner}</Notice>}

      {mode === 'list' && (
        <>
          <section className="coordinator-advisors__filters sf-toolbar" aria-label="Template actions">
            <div className="sf-actions">
              <button type="button" className="admin-offerings__create" onClick={() => setSearchParams({ new: '1' })}>
                Create Template
              </button>
            </div>
          </section>

          <Table
            columns={listColumns}
            data={templates}
            keyField="_id"
            className="coordinator-advisors__table template-list__table sf-table"
            emptyMessage="No templates yet."
          />
        </>
      )}

      {mode !== 'list' && (
        <>
          <section className="coordinator-advisors__filters sf-toolbar" aria-label="Template details">
            <div className="sf-field sf-field--grow">
              <label htmlFor="tpl-major">Major</label>
              <select
                id="tpl-major"
                value={form.major}
                disabled={isEdit}
                onChange={(e) => changeFilter('major', e.target.value)}
              >
                <option value="">Select major</option>
                {MAJORS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="sf-field sf-field--grow">
              <label htmlFor="tpl-semester">Semester</label>
              <select
                id="tpl-semester"
                value={form.semester}
                disabled={isEdit || !form.major}
                onChange={(e) => changeFilter('semester', e.target.value)}
              >
                <option value="">Select semester</option>
                {semesterOptions.map((s) => (
                  <option key={s} value={s}>Semester {s}</option>
                ))}
              </select>
            </div>
            <div className="sf-field sf-field--grow">
              <label htmlFor="tpl-group">Group number</label>
              <select
                id="tpl-group"
                value={form.studyGroup}
                disabled={isEdit || !form.major || !form.semester}
                onChange={(e) => changeFilter('studyGroup', e.target.value)}
              >
                <option value="">Select group</option>
                {groupOptions.map((g) => (
                  <option key={g} value={g}>Group {g}</option>
                ))}
              </select>
            </div>
          </section>

          <section className="admin-schedule__calendar-card">
            <h3 className="admin-schedule__calendar-title">Available Slots</h3>
            <TemplateGrid slots={availableSlots} renderSlot={renderAvailableSlot} ariaLabel="Available slots" />
          </section>

          <section className="admin-schedule__calendar-card">
            <h3 className="admin-schedule__calendar-title">Template</h3>
            <TemplateGrid slots={form.slots} renderSlot={renderDraftSlot} ariaLabel="Template schedule" />
            <div className="template-builder__save-row">
              <button
                type="button"
                className="admin-offerings__create template-builder__save"
                disabled={saving || !groupValid || form.slots.length === 0}
                onClick={save}
              >
                {saving ? 'Saving…' : isEdit ? 'Update Template' : 'Save Template'}
              </button>
            </div>
          </section>
        </>
      )}

      {confirmModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 400, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${UI.border}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 20, fontWeight: 650 }}>{confirmModal.title}</h3>
            <p style={{ color: '#62615c', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>{confirmModal.message}</p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button type="button" onClick={() => setConfirmModal(null)} style={{ ...secondaryButton, flex: 1, padding: '12px 0' }}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                style={{ flex: 1, padding: '12px 0', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontFamily: UI.font }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
