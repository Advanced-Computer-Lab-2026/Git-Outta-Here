import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getAuthToken } from '../../services/authStorage';
import '../../components/common/ProfileView/ProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestDetails.css';
import '../administrator/adminStudents.css';
import '../../components/common/ExtraHours/extraHours.css';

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
              <tr key={`${c.courseCode || c.courseId || c._id || i}-${i}`} style={{ cursor: 'default' }}>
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
            <tr style={{ fontWeight: 600, fontSize: 13, color: '#374151' }}>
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
    try {
      const token = getAuthToken();
      const res = await fetch(`${apiBase}/transcript/${encodeURIComponent(effectiveId)}/${encodeURIComponent(year)}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to download transcript');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Transcript_${effectiveId}_${year}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <header className="admin-students__heading">
          <p>{isStudentViewer ? 'Academic' : 'People'}</p>
          <h2>Academic Records</h2>
        </header>
        <button type="button" className="btn-secondary" style={{ fontSize: 13, minHeight: 40, padding: '0 16px' }} onClick={handleDownloadPDF} disabled={historyTab !== 'completed' || !effectiveYear}>
          Download as PDF
        </button>
      </div>

      {error && <div className="admin-students__error" role="alert">{error}</div>}
      {loading && <div className="admin-students__loading">Loading academic records...</div>}

      {!loading && !error && academicData && (
        <>
          {summary && (
            <div className="profile-page" style={{ marginBottom: 16, gap: 0 }}>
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
                    <DetailField label="Student name" value={summary.studentName || '-'} />
                    <DetailField label="Advisor" value={summary.advisor || 'Unassigned'} />
                    <DetailField label="Major" value={summary.major || '-'} />
                    <DetailField label="Cumulative GPA" value={summary.cumulativeGPA ?? summary.gpa ?? 'N/A'} />
                    <DetailField label="Current semester" value={summary.currentSemester ?? '-'} />
                  </dl>
                </div>
              </article>
            </div>
          )}

          <div className="content-section-box" style={{ marginTop: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['completed', 'current', 'remaining'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={`btn-secondary view-section-btn ${historyTab === tab ? 'active' : ''}`}
                    style={{ fontSize: 12, padding: '4px 12px', height: 34 }}
                    onClick={() => setHistoryTab(tab)}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)} ({counts[tab]})
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {historyTab === 'completed' && years.length > 0 && (
                  <select
                    className="filter-select"
                    value={effectiveYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    style={{ padding: '6px 10px', fontSize: 12, height: 34 }}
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
              <div style={{ display: 'grid', gap: 28 }}>
                {(selectedYearData?.transcripts || defaultTranscripts(effectiveYear || '')).map((t) => (
                  <div key={t.key || t.label}>
                    <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 600 }}>{t.label}</h4>
                    <CoursesTable courses={t.courses || []} mode="completed" totals={t.totals} emptyText="No courses in this transcript." />
                  </div>
                ))}
                {years.length === 0 && <div className="admin-students__empty">No completed courses found.</div>}
              </div>
            ) : historyTab === 'current' ? (
              <CoursesTable courses={currentCourses} mode="current" emptyText="No courses found in this category." />
            ) : (
              <CoursesTable courses={remainingCourses} mode="remaining" emptyText="No courses found in this category." />
            )}
          </div>
        </>
      )}
    </div>
  );
}
