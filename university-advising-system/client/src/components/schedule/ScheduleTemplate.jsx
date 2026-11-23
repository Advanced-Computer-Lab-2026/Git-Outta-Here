import React, { useEffect, useMemo, useState } from 'react';
import { formatRoom } from '../../utils/formatUtils';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { templateService } from '../../services/templateService';
import { termService } from '../../services/termService';
import { offeringService } from '../../services/offeringService';
import { useToast } from '../../context/ToastContext';
import TemplateGrid from './TemplateGrid';
import Table from '../common/Table/Table';
import { CreateIcon } from '../common/Icons/Icons';
import { Notice } from '../administrator/ui';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/administrator/adminOfferings.css';
import './adminSchedule.css';
import './scheduleTemplate.css';

const MAJORS = ['CS', 'DMET'];
// The faculty shown in the list filter bar. Terms and templates carry no faculty of their own; MET is the faculty
// of every course (the offerings pages default to it too).
const FACULTY = 'MET';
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

export default function ScheduleTemplate() {
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // The URL decides the view, so the sidebar link and the browser back button
  // both return to the list: /schedule-templates?new=1 or ?edit=<id>.
  const editId = searchParams.get('edit');
  const isCreate = searchParams.get('new') === '1';
  const mode = editId ? 'edit' : isCreate ? 'create' : 'list';

  const [templates, setTemplates] = useState([]);
  // Major filter of the list ('' = all majors).
  const [listMajor, setListMajor] = useState('');
  // Course filter of the template form ('' = all courses): only that course's slots are shown in both grids.
  const [courseFilter, setCourseFilter] = useState('');
  const [activeTerm, setActiveTerm] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [offeringSlots, setOfferingSlots] = useState([]);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!banner) return undefined;
    const timeout = window.setTimeout(() => setBanner(''), 6000);
    return () => window.clearTimeout(timeout);
  }, [banner]);

  // The list only shows the active term's templates; the term is shown once in the toolbar.
  // Refresh after a save: the term is known by then, so the server filters.
  const loadTemplates = async () => {
    if (!activeTerm?.name) return;
    try {
      setTemplates(unwrapList(await templateService.getAll({ term: activeTerm.name })));
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    }
  };

  // First load: fetch the active term and the templates at the same time instead of waiting for
  // the term first, then keep only that term's templates.
  useEffect(() => {
    Promise.all([termService.getActive(), templateService.getAll()])
      .then(([termRes, templatesRes]) => {
        const term = termRes?.data || termRes;
        setActiveTerm(term);
        setTemplates(unwrapList(templatesRes).filter((t) => t.term === term?.name));
        setError('');
      })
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

  useEffect(() => {
    setCourseFilter('');
  }, [mode, editId]);

  // Offerings are only fetched once major + semester + term are known.
  useEffect(() => {
    if (mode === 'list' || !form.major || !form.semester || !form.term) {
      setOfferingSlots([]);
      return undefined;
    }
    let cancelled = false;
    offeringService
      .getAll({ termName: form.term, status: 'published', major: form.major, semester: form.semester, skipConflicts: true })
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

  // A saved slot is matched by id, or by its details when the stored id is missing or
  // stale (e.g. the offering slot was re-created after the template was saved).
  const slotKey = (s) =>
    [s.courseCode, String(s.componentType || '').toLowerCase(), s.groupNumber, s.day, s.startTime, s.endTime].join('|');
  const selectedIds = useMemo(() => new Set(form.slots.map((s) => String(s.slotId))), [form.slots]);
  const selectedKeys = useMemo(() => new Set(form.slots.map(slotKey)), [form.slots]);
  const isSelected = (slot) => selectedIds.has(String(slot.slotId)) || selectedKeys.has(slotKey(slot));
  const isEdit = mode === 'edit';
  // Once students are assigned, the template is a read-only schedule.
  const assignedCount = isEdit
    ? Number(templates.find((t) => String(t._id) === String(editId))?.assignedCount || 0)
    : 0;
  const isLocked = assignedCount > 0;

  // The courses of the schedule (the semester's offerings and any course already in the template), for the filter.
  const courseOptions = useMemo(() => {
    const codes = new Set(offeringSlots.map((x) => x.courseCode));
    form.slots.forEach((x) => codes.add(x.courseCode));
    return [...codes].filter(Boolean).sort((x, y) => String(x).localeCompare(String(y)));
  }, [offeringSlots, form.slots]);
  const matchesCourse = (slot) => !courseFilter || slot.courseCode === courseFilter;
  const shownAvailableSlots = useMemo(() => availableSlots.filter(matchesCourse), [availableSlots, courseFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownTemplateSlots = useMemo(() => form.slots.filter(matchesCourse), [form.slots, courseFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeFilter = (field, value) => {
    setError('');
    setBanner('');
    if (field === 'major' || field === 'semester') setCourseFilter('');
    setForm((prev) => {
      if (field === 'major') return { ...prev, major: value, slots: [] };
      if (field === 'semester') return { ...prev, semester: value === '' ? '' : Number(value), slots: [] };
      return { ...prev, studyGroup: String(value).replace(/\D/g, '') };
    });
  };

  const addSlot = (slot) => {
    if (isSelected(slot)) return;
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

  // Remove by identity: saved slots can share an empty slotId, so the id alone would
  // match (and delete) all of them.
  const removeSlot = (slot) =>
    setForm((prev) => ({ ...prev, slots: prev.slots.filter((s) => s !== slot) }));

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
      // Updating keeps you on the template; only a newly created one returns to the list.
      if (!isEdit) leaveBuilder();
    } catch (e) {
      const message = e.response?.data?.message || e.message;
      if (isEdit) {
        setError(message);
      } else if (e.response?.status === 409 || /already exists/i.test(String(message))) {
        // A duplicate is not an error: show a banner instead of the red card.
        setBanner(`A template already exists for ${form.major} · Semester ${form.semester} · Group ${form.studyGroup}.`);
      } else {
        setError(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAssignStudents = (row) => navigate(`/coordinator/schedule-templates/${row._id}/students`);

  const typeOf = (slot) => String(slot.componentType || 'lecture').toLowerCase();
  const typeLabel = (slot) => typeOf(slot).charAt(0).toUpperCase() + typeOf(slot).slice(1);

  // Slot cards use the same markup as the Course Offering & Slots page.
  const renderAvailableSlot = (slot) => {
    const selected = isSelected(slot);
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
        <span className="admin-slot-schedule__meta">{formatRoom(slot.room) || 'TBD'}</span>
      </div>
    );
  };

  const renderDraftSlot = (slot) => (
    <div className={`admin-slot-schedule__card is-${typeOf(slot)}`}>
      <div className="admin-slot-schedule__card-header">
        <strong className="admin-slot-schedule__card-title">{slot.courseCode}</strong>
        {!isLocked && (
          <button
            type="button"
            className="admin-slot-schedule__card-delete"
            title="Remove slot"
            aria-label={`Remove ${slot.courseCode} ${typeLabel(slot)} group ${slot.groupNumber}`}
            onClick={() => removeSlot(slot)}
          >
            ×
          </button>
        )}
      </div>
      <span className="admin-slot-schedule__meta">{typeLabel(slot)}</span>
      <span className="admin-slot-schedule__meta">Group {slot.groupNumber}</span>
      <span className="admin-slot-schedule__meta">{formatRoom(slot.room) || 'TBD'}</span>
    </div>
  );

  const listColumns = [
    { key: 'major', title: 'Major', render: (value) => <span className="coordinator-advisors__name">{value}</span> },
    { key: 'semester', title: 'Semester', render: (value) => value },
    { key: 'studyGroup', title: 'Group', render: (value) => value },
    { key: 'slots', title: 'Slots', render: (_, row) => (row.slots || []).length },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, row) => (
        <div className="template-list__actions">
          <button
            type="button"
            className="coordinator-advisor__action"
            onClick={() => handleAssignStudents(row)}
          >
            Assign students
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
        <div className="template-list">
          {/* Current term and faculty are fixed; the major narrows the list; the create icon opens the form. */}
          <section className="coordinator-advisors__filters filter-bar" aria-label="Group schedule filters">
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-list-term">Current term</label>
              <select id="tpl-list-term" value="term" disabled>
                <option value="term">{activeTerm?.name || '—'}</option>
              </select>
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-list-faculty">Faculty</label>
              <select id="tpl-list-faculty" value="faculty" disabled>
                <option value="faculty">{FACULTY}</option>
              </select>
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-list-major">Major</label>
              <select id="tpl-list-major" value={listMajor} onChange={(e) => setListMajor(e.target.value)}>
                <option value="">All majors</option>
                {MAJORS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div className="filter-bar__actions">
              <button
                type="button"
                className="icon-btn icon-btn--lg icon-btn--outlined"
                title="Create template"
                aria-label="Create a group schedule template"
                onClick={() => setSearchParams({ new: '1' })}
              >
                <CreateIcon />
              </button>
            </div>
          </section>

          {listMajor && (
            <div className="active-filters">
              <span className="active-filters__chip">
                Major: {listMajor}
                <button type="button" aria-label="Remove major filter" onClick={() => setListMajor('')}>×</button>
              </span>
              <button type="button" className="active-filters__clear" onClick={() => setListMajor('')}>Clear All</button>
            </div>
          )}

          <Table
            columns={listColumns}
            data={listMajor ? templates.filter((t) => t.major === listMajor) : templates}
            keyField="_id"
            onRowClick={(row) => setSearchParams({ edit: row._id })}
            className="coordinator-advisors__table template-list__table"
            emptyMessage={listMajor ? 'No templates for this major.' : 'No templates yet.'}
          />
        </div>
      )}

      {mode !== 'list' && (
        <>
          <section className="coordinator-advisors__filters template-builder__filters filter-bar" aria-label="Template details">
            <div className="filter-bar__field filter-bar__field--grow">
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
            <div className="filter-bar__field filter-bar__field--grow">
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
            <div className="filter-bar__field filter-bar__field--grow">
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
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-course">Course</label>
              <select
                id="tpl-course"
                value={courseFilter}
                disabled={courseOptions.length === 0}
                onChange={(e) => setCourseFilter(e.target.value)}
              >
                <option value="">All courses</option>
                {courseOptions.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </select>
            </div>
          </section>

          {!isLocked && (
            <section className="admin-schedule__calendar-card template-builder__grid">
              <h3 className="admin-schedule__calendar-title">Available Slots</h3>
              <TemplateGrid slots={shownAvailableSlots} renderSlot={renderAvailableSlot} ariaLabel="Available slots" />
            </section>
          )}

          <section className="admin-schedule__calendar-card template-builder__grid">
            <div className="template-builder__heading">
              <h3 className="admin-schedule__calendar-title">Template</h3>
              {isLocked && (
                <span
                  className="template-builder__readonly"
                  title={`${assignedCount} student${assignedCount === 1 ? ' is' : 's are'} assigned to this template`}
                >
                  Read only
                </span>
              )}
            </div>
            <TemplateGrid slots={shownTemplateSlots} renderSlot={renderDraftSlot} ariaLabel="Template schedule" />
            {!isLocked && (
            <div className="template-builder__save-row">
              <button
                type="button"
                className="template-builder__save"
                disabled={saving || !groupValid || form.slots.length === 0}
                onClick={save}
              >
                {saving ? 'Saving…' : isEdit ? 'Update Template' : 'Save Template'}
              </button>
            </div>
            )}
          </section>
        </>
      )}

    </div>
  );
}
