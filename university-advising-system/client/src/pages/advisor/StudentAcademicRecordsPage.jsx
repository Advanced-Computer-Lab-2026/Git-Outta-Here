import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getAuthToken } from '../../services/authStorage';
import { useToast } from '../../context/ToastContext';
import DownloadIconButton from '../../components/common/DownloadIconButton/DownloadIconButton';
import '../../components/common/ProfileView/ProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestDetails.css';
import '../administrator/adminStudents.css';
import '../../components/common/ExtraHours/extraHours.css';

import './StudentAcademicRecordsPage.css';
function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function DetailField({ label, value, className = '' }) {
  return (
    <div className={`profile-dossier__field ${className}`.trim()}>
      <dt className="profile-dossier__label">{label}</dt>
      <dd className="profile-dossier__value">{value == null || value === '' ? '—' : value}</dd>
    </div>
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
  const showRemainingMeta = mode === 'remaining';
  const cols = showGrade ? 4 : showRemainingMeta ? 5 : 3;
  const hasCourses = courses && courses.length > 0;
  return (
    <div className="admin-table-wrapper">
      <table className="admin-table admin-table--static">
        <thead>
          <tr>
            <th>Course code</th>
            <th>Course name</th>
            <th>Credit hours</th>
            {showRemainingMeta && <th>Prerequisites</th>}
            {showRemainingMeta && <th>Offering season</th>}
            {showGrade && <th>Grade / Status</th>}
          </tr>
        </thead>
        <tbody>
          {!hasCourses ? (
            <tr>
              <td colSpan={cols} className="text-center">{emptyText || 'No courses found.'}</td>
            </tr>
          ) : (
            courses.map((c, i) => (
              <tr key={`${c.courseCode || c.courseId || c._id || i}-${i}`} className="student-academic-records-page__tr-1">
                <td><strong>{c.courseCode}</strong></td>
                <td>{c.courseName}</td>
                <td>{c.creditHours} hrs</td>
                {showRemainingMeta && <td>{fmtList(c.prerequisites)}</td>}
                {showRemainingMeta && <td>{fmtList(c.offeringSeason)}</td>}
                {showGrade && <td>{c.grade ?? c.status ?? '-'}</td>}
              </tr>
            ))
          )}
        </tbody>
        {mode === 'completed' && hasCourses && totals && (
          <tfoot>
            <tr className="student-academic-records-page__tr-2">
              <td></td>
              <td></td>
              <td>{totals.totalCreditsEarned ?? 0} hrs</td>
              <td>GPA: {totals.gpa ?? 0}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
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
    <div className="admin-students">
      <div className="student-academic-records-page__div-1">
        <header className="admin-students__heading">
          <p>{isStudentViewer ? 'Academic' : 'People'}</p>
          <h2>Academic Records</h2>
        </header>
        <DownloadIconButton
          onClick={handleDownloadPDF}
          disabled={historyTab !== 'completed' || !effectiveYear}
          label="Download transcript as PDF"
        />
      </div>

      {error && <div className="admin-students__error" role="alert">{error}</div>}
      {loading && <div className="admin-students__loading">Loading academic records...</div>}

      {!loading && !error && academicData && (
        <>
          {summary && (
            <div className="profile-page student-academic-records-page__div-2">
              <article className="profile-dossier slot-details__profile">
                <div className="profile-dossier__header">
                  <div className="profile-dossier__identity">
                    <div className="profile-dossier__avatar" aria-hidden="true">{getInitials(summary.studentName)}</div>
                    <div className="profile-dossier__identity-copy">
                      <h3 className="profile-dossier__name">{summary.studentName || 'Student'}</h3>
                      <p className="profile-dossier__email">{summary.gucEmail || summary.studentId || id || '—'}</p>
                    </div>
                  </div>
                </div>
                <div className="profile-dossier__section">
                  <dl className="profile-dossier__grid slot-details__fields">
                    <DetailField label="Student name" value={summary.studentName || '-'}/>
                    <DetailField label="Advisor" value={summary.advisor || 'Unassigned'}/>
                    <DetailField label="Major" value={summary.major || '-'}/>
                    <DetailField label="Cumulative GPA" value={summary.cumulativeGPA ?? summary.gpa ?? 'N/A'}/>
                    <DetailField label="Current semester" value={summary.currentSemester ?? '-'}/>
                  </dl>
                </div>
              </article>
            </div>
          )}

          <div className="content-section-box student-academic-records-page__div-3">
            <div className="student-academic-records-page__div-4">
              <div className="student-academic-records-page__div-5">
                {['completed', 'current', 'remaining'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={`chip${historyTab === tab ? ' is-active' : ''} student-academic-records-page__button-1`}
                    
                    onClick={() => setHistoryTab(tab)}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)} ({counts[tab]})
                  </button>
                ))}
              </div>
              <div className="student-academic-records-page__div-6">
                {historyTab === 'completed' && years.length > 0 && (
                  <select
                    className="filter-select student-academic-records-page__select-1"
                    value={effectiveYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    
                    aria-label="Academic year"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {historyTab === 'completed' ? (
              <div className="student-academic-records-page__div-7">
                {(selectedYearData?.transcripts || defaultTranscripts(effectiveYear || '')).map((t) => (
                  <div key={t.key || t.label}>
                    <h4 className="student-academic-records-page__h4-1">{t.label}</h4>
                    <CoursesTable courses={t.courses || []} mode="completed" totals={t.totals} emptyText="No courses in this transcript."/>
                  </div>
                ))}
                {years.length === 0 && <div className="admin-students__empty">No completed courses found.</div>}
              </div>
            ) : historyTab === 'current' ? (
              <CoursesTable courses={currentCourses} mode="current" emptyText="No courses found in this category."/>
            ) : (
              <CoursesTable courses={remainingCourses} mode="remaining" emptyText="No courses found in this category."/>
            )}
          </div>
        </>
      )}
    </div>
  );
}
