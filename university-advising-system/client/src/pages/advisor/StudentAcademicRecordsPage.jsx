import React, { useEffect, useMemo, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getAuthToken } from '../../services/authStorage';
import { useToast } from '../../context/ToastContext';
import DownloadIconButton from '../../components/common/DownloadIconButton/DownloadIconButton';
import Table from '../../components/common/Table/Table';
import '../administrator/adminUsers.css';
import '../../components/common/ProfileView/AccountProfileView.css';
import './StudentAcademicRecordsPage.css';
import { showGpa } from '../../utils/formatUtils';

const MAJOR_LABELS = { CS: 'CSEN', DMET: 'DMET' };

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1 ? parts[0].charAt(0).toUpperCase() : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

// The student at a glance, designed like the profile page: identity block, then one fixed tab, Academic details.
function StudentSummaryCard({ summary }) {
  const fields = [
    { label: 'Advisor', value: summary.advisor === 'Unassigned' ? 'Not assigned' : summary.advisor },
    { label: 'Major', value: MAJOR_LABELS[summary.major] || summary.major },
    { label: 'Cumulative GPA', value: showGpa(summary.cumulativeGPA ?? summary.gpa) },
    { label: 'Completed hours', value: summary.completedHours != null ? `${summary.completedHours} hrs` : null },
    { label: 'Current semester', value: summary.currentSemester != null ? `Semester ${summary.currentSemester}` : null },
  ];
  return (
    <section className="acct-page" aria-label="Student summary">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(summary.studentName)}</div>
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">{summary.studentName || 'Student'}</h3>
            <p className="acct-identity__meta">{summary.gucEmail && summary.gucEmail !== 'N/A' ? summary.gucEmail : (summary.studentId || '')}</p>
          </div>
        </div>
        <div className="acct-tabs" role="tablist" aria-label="Student sections">
          <button type="button" role="tab" aria-selected="true" className="acct-tab is-active is-fixed">Academic details</button>
        </div>
        <dl className="acct-panel acct-grid">
          {fields.map((field) => (
            <div key={field.label} className="acct-field">
              <dt className="acct-label">{field.label}</dt>
              <dd className="acct-value">{field.value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </article>
    </section>
  );
}

function toYearKey(y) {
  return String(y || '').replace(/\//g, '-');
}

function yearParts(y) {
  const n = toYearKey(y);
  const m = n.match(/^(\d{4})-(\d{4})$/);
  return m ? { start: m[1], end: m[2] } : { start: n, end: n };
}

function defaultTranscripts(year) {
  const { start, end } = yearParts(year);
  return [
    { key: 'winter', label: `Winter ${start}`, courses: [] },
    { key: 'springMakeup', label: `Spring ${end} Makeup`, courses: [] },
    { key: 'spring', label: `Spring ${end}`, courses: [] },
    { key: 'summerRound1', label: `Summer ${end} Round 1`, courses: [] },
    { key: 'summerRound2', label: `Summer ${end} Round 2`, courses: [] },
    { key: 'summerSeptemberMakeup', label: `Summer ${end} September Makeup`, courses: [] },
  ];
}

function groupCompleted(completedByYear, completedCourses) {
  if (Array.isArray(completedByYear) && completedByYear.length) {
    return completedByYear.map((y) => ({
      ...y,
      transcripts: Array.isArray(y.transcripts) && y.transcripts.length ? y.transcripts : defaultTranscripts(y.academicYear),
    }));
  }
  const map = new Map();
  (completedCourses || []).forEach((c) => {
    const year = toYearKey(c.academicYear || c.year) || 'Unknown';
    if (!map.has(year)) {
      const slots = {};
      defaultTranscripts(year).forEach((t) => { slots[t.key] = { ...t, courses: [] }; });
      map.set(year, { academicYear: year, slots });
    }
    const v = String(c.termSeason || '').toUpperCase();
    const key = v === 'SPRING' ? 'spring' : v === 'FIRST_MAKEUP' ? 'springMakeup' : v === 'SECOND_MAKEUP' ? 'summerSeptemberMakeup' : v === 'SUMMER' ? 'summerRound1' : 'winter';
    map.get(year).slots[key].courses.push(c);
  });
  return Array.from(map.values())
    .sort((a, b) => String(b.academicYear).localeCompare(String(a.academicYear)))
    .map((y) => ({ academicYear: y.academicYear, transcripts: defaultTranscripts(y.academicYear).map((t) => y.slots[t.key] || t) }));
}

function fmtList(v) {
  if (Array.isArray(v)) return v.length ? v.join(', ') : '-';
  if (v == null || v === '') return '-';
  return String(v);
}

function CoursesTable({ courses, mode, totals, emptyText }) {
  const showGrade = mode === 'completed' || mode === 'current';
  const columns = [
    // The tables of a page sit one under the other, so each kind has fixed column widths and its tables line up.
    { key: 'courseCode', title: 'Course Code', nowrap: true, width: mode === 'remaining' ? '14%' : '18%' },
    { key: 'courseName', title: 'Course Name', width: mode === 'remaining' ? '30%' : '46%' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, width: mode === 'remaining' ? '14%' : '18%', render: (value) => `${value} hrs` },
    ...(mode === 'remaining'
      ? [
          { key: 'prerequisites', title: 'Prerequisites', width: '24%', render: (value) => fmtList(value) },
          { key: 'offeringSeason', title: 'Offering Season', width: '18%', render: (value) => fmtList(value) },
        ]
      : []),
    ...(showGrade ? [{ key: 'grade', title: mode === 'completed' ? 'Grade' : 'Grade / Status', nowrap: true, width: '18%', render: (_, row) => row.grade ?? row.status ?? '-' }] : []),
  ];
  const data = (courses || []).map((course, index) => ({ ...course, rowKey: `${course.courseCode || course.courseId || course._id || 'course'}-${index}` }));
  // Like the downloaded transcript: a closing row with the term's credit hours and GPA.
  if (mode === 'completed' && data.length > 0 && totals) {
    data.push({ rowKey: 'total', isTotal: true, creditHours: totals.totalCreditsEarned ?? 0, grade: `GPA: ${showGpa(totals.gpa) ?? '0.0'}` });
  }
  return (
    <Table
      columns={columns}
      data={data}
      keyField="rowKey"
      rowClassName={(row) => (row.isTotal ? 'student-academic-records-page__total-row' : '')}
      emptyMessage={emptyText || 'No courses found.'}
    />
  );
}

export default function StudentAcademicRecordsPage({ studentId: studentIdProp }) {
  const { id: idParam } = useParams();
  const { user } = useAuth();
  const { showError } = useToast();
  const id = studentIdProp || idParam;
  const isStudentViewer = String(user?.role || '').toUpperCase() === 'STUDENT';
  const apiBase = isStudentViewer ? '/api/students' : '/api/advisors';
  const effectiveId = isStudentViewer ? 'me' : id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [academicData, setAcademicData] = useState(null);
  const [selectedYear, setSelectedYear] = useState('');
  const [historyTab, setHistoryTab] = useState('completed');

  useEffect(() => {
    const load = async () => {
      if (!effectiveId) return;
      setLoading(true);
      setError('');
      try {
        const token = getAuthToken();
        const headers = { Authorization: `Bearer ${token}` };
        const res = await fetch(`${apiBase}/academic-history/${encodeURIComponent(effectiveId)}`, { headers });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.message || 'Failed to load academic history');
        const payload = json?.data ?? json ?? {};
        const grouped = groupCompleted(payload.completedByYear, payload.completedCourses);
        setAcademicData({
          summary: payload.summary || null,
          completedCourses: Array.isArray(payload.completedCourses) ? payload.completedCourses : [],
          completedByYear: grouped,
          currentCourses: Array.isArray(payload.currentCourses) ? payload.currentCourses : [],
          remainingCourses: Array.isArray(payload.remainingCourses) ? payload.remainingCourses : [],
        });
        setSelectedYear(grouped[0]?.academicYear || '');
      } catch (err) {
        setError(err.message || 'Failed to load academic records');
        setAcademicData(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [effectiveId, apiBase]);

  const years = useMemo(() => (academicData?.completedByYear || []).map((y) => y.academicYear), [academicData]);
  const effectiveYear = selectedYear && years.includes(selectedYear) ? selectedYear : (years[0] || '');
  const selectedYearData = (academicData?.completedByYear || []).find((y) => y.academicYear === effectiveYear);

  const handleDownloadPDF = async () => {
    const year = toYearKey(effectiveYear);
    if (!year || historyTab !== 'completed' || !effectiveId) return;
    // The transcript routes look a student up by student ID, not by the "me" shortcut the history route accepts.
    const transcriptId = isStudentViewer ? academicData?.summary?.studentId : effectiveId;
    if (!transcriptId) {
      showError('The student could not be identified. Reload the page and try again.', 'Download failed');
      return;
    }
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/transcript/${encodeURIComponent(transcriptId)}/${encodeURIComponent(year)}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to download transcript');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Transcript_${transcriptId}_${year}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showError(err.message || 'The transcript could not be downloaded. Try again in a moment.', 'Download failed');
    }
  };

  const currentCourses = academicData?.currentCourses || [];
  const remainingCourses = academicData?.remainingCourses || [];
  const summary = academicData?.summary || null;
  const counts = {
    completed: (academicData?.completedCourses || []).length,
    current: currentCourses.length,
    remaining: remainingCourses.length,
  };

  return (
    <div className="student-academic-records-page">
      {error && <div className="admin-users__load-error" role="alert"><p>{error}</p></div>}
      {loading && <div className="admin-users__loading">Loading academic records…</div>}

      {!loading && !error && academicData && (
        <>
          {summary && <StudentSummaryCard summary={summary} />}

          <div className="student-academic-records-page__bar">
            <div className="acct-tabs student-academic-records-page__tabs" role="tablist" aria-label="Course category">
              {['completed', 'current', 'remaining'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={historyTab === tab}
                  tabIndex={historyTab === tab ? 0 : -1}
                  className={`acct-tab${historyTab === tab ? ' is-active' : ''}`}
                  onClick={() => setHistoryTab(tab)}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)} ({counts[tab]})
                </button>
              ))}
            </div>
            <div className="student-academic-records-page__tools">
              {historyTab === 'completed' && years.length > 0 && (
                <Dropdown
                  className="student-academic-records-page__select"
                  ariaLabel="Academic year"
                  options={years.map((y) => ({ value: y, label: y }))}
                  value={effectiveYear}
                  onChange={setSelectedYear}
                  noun="academic years"
                />
              )}
              <DownloadIconButton
                onClick={handleDownloadPDF}
                disabled={historyTab !== 'completed' || !effectiveYear}
                label="Download transcript as PDF"
                className="icon-btn--outlined student-academic-records-page__download"
              />
            </div>
          </div>

          {historyTab === 'completed' ? (
            <>
              {(selectedYearData?.transcripts || defaultTranscripts(effectiveYear || '')).map((t) => (
                <section key={t.key || t.label} className="student-academic-records-page__transcript">
                  <div className="student-academic-records-page__transcript-head">
                    <h3>{t.label}</h3>
                  </div>
                  <CoursesTable courses={t.courses || []} mode="completed" totals={t.totals} emptyText="No courses in this transcript." />
                </section>
              ))}
              {years.length === 0 && <div className="admin-users__loading">No completed courses found.</div>}
            </>
          ) : historyTab === 'current' ? (
            <CoursesTable courses={currentCourses} mode="current" emptyText="No courses found in this category." />
          ) : (
            <CoursesTable courses={remainingCourses} mode="remaining" emptyText="No courses found in this category." />
          )}
        </>
      )}
    </div>
  );
}
