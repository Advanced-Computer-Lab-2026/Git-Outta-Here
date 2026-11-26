import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import { formatRoom } from '../../utils/formatUtils';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { templateService } from '../../services/templateService';
import { termService } from '../../services/termService';
import { offeringService } from '../../services/offeringService';
import { useToast } from '../../context/ToastContext';
import TemplateGrid from './TemplateGrid';
import Table from '../common/Table/Table';
import { CreateIcon, TrashIcon } from '../common/Icons/Icons';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { useBackGuard } from '../layout/PageTitleContext';
import { Notice } from '../administrator/ui';
import { requiredSlotCounts } from '../advising/scheduleBuilder/courseRules';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/administrator/adminOfferings.css';
import './adminSchedule.css';
import './scheduleTemplate.css';
import { useSessionState } from '../../hooks/useSessionState';
import useCourseNames, { normalizeCourseCode } from '../../hooks/useCourseNames';

const MAJORS = ['CS', 'DMET'];
// The faculty shown in the list filter bar. Terms and templates carry no faculty of their own; MET is the faculty
// of every course (the offerings pages default to it too).
const FACULTY = 'MET';
const EMPTY = { major: '', semester: '', studyGroup: '', term: '', slots: [] };

// The parts of the form that make up the template, for telling whether it changed since it was loaded or saved.
const formSignature = (f) => JSON.stringify([
  f.major, String(f.semester), String(f.studyGroup),
  (f.slots || []).map((s) => [s.courseCode, s.componentType, s.groupNumber, s.day, s.startTime, s.endTime].join('|')).sort(),
]);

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
  // Saved filters are kept per page (route), so the same component used by several roles keeps them apart.
  const pathname = useLocation().pathname;
  // Major filter of the list ('' = all majors).
  const [listMajor, setListMajor] = useSessionState(`${pathname}:major`, '');
  // Course filter of the template form ('' = all courses): only that course's slots are shown in both grids.
  const [courseFilter, setCourseFilter] = useState('');
  const [activeTerm, setActiveTerm] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [offeringSlots, setOfferingSlots] = useState([]);
  // Course code -> its lecture, tutorial and lab hours: every 2 hours of a component is one slot of the template.
  const [courseHours, setCourseHours] = useState({});
  const [clearing, setClearing] = useState(false);
  // What the form held when it was loaded or last saved: Back with a different form asks to save first.
  const [baseline, setBaseline] = useState('');
  const [leaveBack, setLeaveBack] = useState(null);
  // Save Template with missing or extra slots: one short line per course, shown in a dialog instead of saving.
  const [slotIssues, setSlotIssues] = useState([]);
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
    const blank = { ...EMPTY, term: activeTerm?.name || '' };
    setForm(blank);
    setBaseline(formSignature(blank));
  }, [mode, activeTerm]);

  // Entering edit: load the stored template.
  useEffect(() => {
    if (mode !== 'edit') return;
    const tpl = templates.find((t) => String(t._id) === String(editId));
    if (!tpl) return;
    setError('');
    const loaded = {
      major: tpl.major,
      semester: tpl.semester,
      studyGroup: String(tpl.studyGroup),
      term: tpl.term,
      slots: (tpl.slots || []).map((s) => ({ ...s, slotId: String(s.slotId || s._id || '') })),
    };
    setForm(loaded);
    setBaseline(formSignature(loaded));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editId, templates.length]);

  useEffect(() => {
    setCourseFilter('');
  }, [mode, editId]);

  // Offerings are only fetched once major + semester + term are known.
  useEffect(() => {
    if (mode === 'list' || !form.major || !form.semester || !form.term) {
      setOfferingSlots([]);
      setCourseHours({});
      return undefined;
    }
    let cancelled = false;
    offeringService
      .getAll({ termName: form.term, status: 'published', major: form.major, semester: form.semester, skipConflicts: true })
      .then((offerings) => {
        if (cancelled) return;
        const flat = [];
        const hours = {};
        (Array.isArray(offerings) ? offerings : []).forEach((o) => {
          if (o.publicationStatus && o.publicationStatus !== 'published') return;
          const courseCode = o.course?.courseCode || o.courseCode || 'Unknown';
          hours[courseCode] = { lectureHours: o.course?.lectureHours, tutorialHours: o.course?.tutorialHours, labHours: o.course?.labHours };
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
        setCourseHours(hours);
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

  // Why an available slot cannot be added, or '' when it can: it clashes with a slot already chosen, or its course already
  // has all the slots its credit hours need (every 2 hours of a component is one slot).
  const blockedReason = (slot) => {
    const clash = form.slots.find((s) => overlaps(s, slot));
    if (clash) return `Clashes with ${clash.courseCode} ${clash.componentType} on ${clash.day} at ${clash.startTime}`;
    const needed = requiredSlotCounts(courseHours[slot.courseCode])[slot.componentType] ?? 1;
    const taken = form.slots.filter((s) => s.courseCode === slot.courseCode && s.componentType === slot.componentType).length;
    if (taken >= needed) return `${slot.courseCode} already has ${taken} of ${needed} ${slot.componentType} slot${needed === 1 ? '' : 's'}. Remove one first`;
    return '';
  };

  const addSlot = (slot) => {
    // Clicking a slot that is already in the template takes it out again.
    if (isSelected(slot)) {
      const chosen = form.slots.find((s) => String(s.slotId) === String(slot.slotId) || slotKey(s) === slotKey(slot));
      if (chosen) removeSlot(chosen);
      return;
    }
    // Every 2 credit hours of a component is one slot (a 4-hour lecture takes 2 lecture slots), so a course can hold
    // several slots of a component, up to that number.
    const needed = requiredSlotCounts(courseHours[slot.courseCode])[slot.componentType] ?? 1;
    const taken = form.slots.filter((s) => s.courseCode === slot.courseCode && s.componentType === slot.componentType).length;
    if (taken >= needed) {
      showError(`${slot.courseCode} already has ${taken} of ${needed} ${slot.componentType} slot${needed === 1 ? '' : 's'}. Remove one first.`);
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

  // The template must hold every course offered to its major and semester, each with exactly the slots its credit hours call
  // for (every 2 hours of a component is one slot; a component the offering has fewer slots for is held to the slots it has):
  // "DE 101: lecture 1 of 2 slots, tutorial 0 of 1 slot". A course with no slots at all is listed too.
  const findSlotIssues = () => {
    const have = new Map();
    form.slots.forEach((s) => {
      if (!have.has(s.courseCode)) have.set(s.courseCode, { lecture: 0, tutorial: 0, lab: 0 });
      have.get(s.courseCode)[s.componentType] += 1;
    });
    const offered = {};
    offeringSlots.forEach((s) => {
      if (!offered[s.courseCode]) offered[s.courseCode] = { lecture: 0, tutorial: 0, lab: 0 };
      offered[s.courseCode][s.componentType] += 1;
    });
    const codes = new Set([...have.keys(), ...Object.keys(offered), ...Object.keys(courseHours)]);
    const lines = [];
    [...codes].sort().forEach((code) => {
      if (!courseHours[code]) return;
      const needed = requiredSlotCounts(courseHours[code]);
      const counts = have.get(code) || { lecture: 0, tutorial: 0, lab: 0 };
      const parts = ['lecture', 'tutorial', 'lab']
        .map((type) => [type, offered[code] ? Math.min(needed[type], offered[code][type]) : needed[type]])
        .filter(([type, target]) => counts[type] !== target)
        .map(([type, target]) => `${type} ${counts[type]} of ${target} slot${target === 1 ? '' : 's'}`);
      if (parts.length) lines.push(`${code}: ${parts.join(', ')}`);
    });
    return lines;
  };

  // Save Template: group chosen, every course complete, then the request. Returns true when the template was saved.
  const save = async () => {
    if (!groupValid) {
      setError('Select a group number for the template.');
      return false;
    }
    const issues = findSlotIssues();
    if (issues.length) {
      setSlotIssues(issues);
      return false;
    }
    return doSave();
  };

  // Back with changes since the template was loaded or saved: ask first (Leave discards, Save saves, then goes back).
  const dirty = mode !== 'list' && !isLocked && baseline !== '' && formSignature(form) !== baseline;
  const guardBack = useCallback((proceed) => {
    if (!dirty) return false;
    setLeaveBack(() => proceed);
    return true;
  }, [dirty]);
  useBackGuard(guardBack);
  const saveAndLeave = async () => {
    const proceed = leaveBack;
    setLeaveBack(null);
    const saved = await save();
    // A new template returns to the list by itself once it is saved; an updated one stays, so Back goes on.
    if (saved && isEdit) proceed();
  };
  const leaveWithoutSaving = () => {
    const proceed = leaveBack;
    setLeaveBack(null);
    proceed();
  };

  const doSave = async () => {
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
      setBaseline(formSignature(form));
      // Updating keeps you on the template; only a newly created one returns to the list.
      if (!isEdit) leaveBuilder();
      return true;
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
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAssignStudents = (row) => navigate(`/coordinator/schedule-templates/${row._id}/students`);

  const typeOf = (slot) => String(slot.componentType || 'lecture').toLowerCase();
  const typeLabel = (slot) => typeOf(slot).charAt(0).toUpperCase() + typeOf(slot).slice(1);

  // Slot cards use the same markup as the Course Offering & Slots page.
  // Course name under the code, like every other schedule (from the slot, else the course catalogue).
  const courseNames = useCourseNames();
  const nameOf = (slot) => slot.courseName || courseNames.get(normalizeCourseCode(slot.courseCode));
  const renderName = (slot) => (nameOf(slot)
    ? <span className="admin-slot-schedule__meta schedule-slots__slot-name">{nameOf(slot)}</span>
    : null);

  const renderAvailableSlot = (slot) => {
    const selected = isSelected(slot);
    const blocked = !selected ? blockedReason(slot) : '';
    const activate = () => addSlot(slot);
    return (
      <div
        className={`admin-slot-schedule__card is-${typeOf(slot)} template-builder__slot${selected ? ' is-selected' : ''}${blocked ? ' template-builder__slot--blocked' : ''}`}
        role="button"
        tabIndex={blocked ? -1 : 0}
        aria-disabled={Boolean(blocked)}
        title={selected ? 'In the template. Click to remove it' : blocked || 'Click to add to the template'}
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
        {renderName(slot)}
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
      {renderName(slot)}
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
      align: 'center',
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
              <Dropdown id="tpl-list-term" ariaLabel="Current term" options={[{ value: 'term', label: activeTerm?.name || '—' }]} value="term" onChange={() => {}} disabled />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-list-faculty">Faculty</label>
              <Dropdown id="tpl-list-faculty" ariaLabel="Faculty" options={[{ value: 'faculty', label: FACULTY }]} value="faculty" onChange={() => {}} disabled />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-list-major">Major</label>
              <Dropdown
                id="tpl-list-major"
                ariaLabel="Major"
                options={[{ value: '', label: 'All majors' }, ...MAJORS.map((m) => ({ value: m, label: m }))]}
                value={listMajor}
                onChange={setListMajor}
              />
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
              <Dropdown
                id="tpl-major"
                ariaLabel="Major"
                options={MAJORS.map((m) => ({ value: m, label: m }))}
                value={form.major}
                placeholder="Select major"
                disabled={isEdit}
                onChange={(next) => changeFilter('major', next)}
              />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-semester">Semester</label>
              <Dropdown
                id="tpl-semester"
                ariaLabel="Semester"
                options={semesterOptions.map((n) => ({ value: String(n), label: `Semester ${n}` }))}
                value={String(form.semester ?? '')}
                placeholder="Select semester"
                noun="semesters"
                disabled={isEdit || !form.major}
                onChange={(next) => changeFilter('semester', next)}
              />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-group">Group number</label>
              <Dropdown
                id="tpl-group"
                ariaLabel="Group number"
                options={groupOptions.map((g) => ({ value: String(g), label: `Group ${g}` }))}
                value={String(form.studyGroup ?? '')}
                placeholder="Select group"
                noun="groups"
                disabled={isEdit || !form.major || !form.semester}
                onChange={(next) => changeFilter('studyGroup', next)}
              />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="tpl-course">Course</label>
              <Dropdown
                id="tpl-course"
                ariaLabel="Course"
                options={[{ value: '', label: 'All courses' }, ...courseOptions.map((code) => ({ value: code, label: code }))]}
                value={courseFilter}
                noun="courses"
                disabled={courseOptions.length === 0}
                onChange={setCourseFilter}
              />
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
              {!isLocked && form.slots.length > 0 && (
                <button
                  type="button"
                  className="icon-btn is-danger"
                  title="Clear all slots"
                  aria-label="Clear all slots"
                  onClick={() => setClearing(true)}
                >
                  <TrashIcon />
                </button>
              )}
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

      {leaveBack && (
        <ConfirmDialog
          idPrefix="template-save-reminder"
          eyebrow="Group schedule"
          title="Save the template before leaving?"
          description="You changed the template since the last save."
          tone="primary"
          busy={saving}
          cancelLabel="Leave"
          confirmLabel="Save"
          onCancel={leaveWithoutSaving}
          onDismiss={() => setLeaveBack(null)}
          onConfirm={saveAndLeave}
        />
      )}
      {slotIssues.length > 0 && (
        <ConfirmDialog
          idPrefix="template-slot-issues"
          eyebrow="Group schedule"
          title="Fix before saving"
          tone="dark"
          cancelLabel={null}
          confirmLabel={null}
          showClose
          onCancel={() => setSlotIssues([])}
        >
          <ul className="template-builder__issues" aria-label="Missing slots">
            {slotIssues.map((line) => <li key={line} className="template-builder__issue">{line}</li>)}
          </ul>
        </ConfirmDialog>
      )}
      {clearing && (
        <ConfirmDialog
          idPrefix="clear-template"
          eyebrow="Group schedule"
          title="Clear all slots?"
          description="Every slot is removed from this template. It is only saved when you press Save."
          tone="danger"
          confirmLabel="Clear all"
          onCancel={() => setClearing(false)}
          onConfirm={() => { setClearing(false); setForm((prev) => ({ ...prev, slots: [] })); }}
        />
      )}
    </div>
  );
}
