import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getAuthToken } from '../../services/authStorage';
import { advisorService } from '../../services/advisorService';
import { studentService } from '../../services/studentService';
import { useToast } from '../../context/ToastContext';
import '../../components/common/ProfileView/ProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestDetails.css';
import '../../components/common/ExtraHours/extraHours.css';
import '../../components/administrator/ui/adminUI.css';
import '../administrator/adminStudents.css';

const HUMANITIES_COURSE_CODES = [
  'DE 101', 'DE 202', 'DE 303', 'DE 404',
  'HUMA 1001', 'MNGT 601',
];

const isHumanitiesCourse = (course) => {
  const code = (course?.courseCode || '').toUpperCase();
  const name = (course?.courseName || '').toLowerCase();
  return (
    HUMANITIES_COURSE_CODES.includes(code) ||
    name.includes('seminar') ||
    name.includes('introduction to management') ||
    name.includes('project management') ||
    name.includes('german')
  );
};

const buildBachelorTermOptions = (currentTermName) => {
  const match = (currentTermName || '').match(/([A-Za-z]+)\s*(\d{4})/);
  const year = match ? match[2] : String(new Date().getFullYear());
  return [
    { value: `Winter ${year}`, label: `Winter ${year}` },
    { value: `Spring ${year}`, label: `Spring ${year}` },
  ];
};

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

function formatLabel(value) {
  if (value == null || value === '') return '—';
  const s = String(value).replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showSuccess } = useToast();

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [canBuildSchedule, setCanBuildSchedule] = useState(false);

  const [draftedCourses, setDraftedCourses] = useState([]);
  const [bachelorProjectAlreadyAdded, setBachelorProjectAlreadyAdded] = useState(false);
  const [bachelorModalOpen, setBachelorModalOpen] = useState(false);
  const [bachelorTerm, setBachelorTerm] = useState('');
  const [bachelorSubmitting, setBachelorSubmitting] = useState(false);
  const [bachelorError, setBachelorError] = useState('');

  const studentKey = useMemo(
    () => student?.studentId || student?.studentID || id,
    [student, id]
  );

  const loadAdvisingStatusData = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const statusData = await studentService.getAdvisingStatus(id);
      setAdvisingStatus(statusData);
    } catch (err) {
      setStatusError(err.response?.data?.message || err.message || 'Could not load advising status.');
    } finally {
      setStatusLoading(false);
    }
  }, [id]);

  const loadBachelorContext = useCallback(async () => {
    try {
      const res = await advisorService.getDraftSchedule(id);
      const draft = res?.data?.draft || res?.data || null;
      const courses = [
        ...(draft?.courses || []).map((c) => ({
          courseCode: c.course?.courseCode || c.courseCode,
          courseName: c.course?.courseName || c.courseName,
          creditHours: c.course?.creditHours || c.creditHours || 4,
        })),
        ...(draft?.slots || []).map((s) => ({
          courseCode: s.courseCode,
          courseName: s.courseName,
          creditHours: s.creditHours || 4,
        })),
      ];
      const seen = new Set();
      const uniq = courses.filter((c) => {
        if (!c.courseCode || seen.has(c.courseCode)) return false;
        seen.add(c.courseCode);
        return true;
      });
      setDraftedCourses(uniq);
      setBachelorProjectAlreadyAdded(
        uniq.some((c) => (c.courseCode || '').toUpperCase() === 'BACH801')
      );
    } catch {
      // no draft/context available
    }
  }, [id]);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        setLoading(true);
        setError('');
        const token = getAuthToken();
        const response = await fetch(`/api/advisors/advising-students/${id}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.message || 'Student not found.');
        }
        const studentData = result.data;
        setStudent(studentData);

        // Schedule builder only for students under the logged-in advisor
        try {
          const mine = await advisorService.getAdvisorStudents();
          const myList = Array.isArray(mine) ? mine : [];
          const sid = String(studentData.studentId || studentData.studentID || id);
          const mongo = String(studentData.mongoId || studentData._id || '');
          const owned = myList.some((s) => {
            const sSid = String(s.studentId || s.studentID || s.id || '');
            const sMongo = String(s._id || s.mongoId || '');
            return (sid && sSid === sid) || (mongo && sMongo === mongo);
          });
          setCanBuildSchedule(owned);
        } catch {
          setCanBuildSchedule(false);
        }

        loadAdvisingStatusData();
        loadBachelorContext();
      } catch (err) {
        setError(err.message || 'Student not found.');
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchDetails();
  }, [id, loadAdvisingStatusData, loadBachelorContext]);

  const draftCoursesList = draftedCourses.filter(
    (c) => (c.courseCode || '').toUpperCase() !== 'BACH801'
  );
  const totalCourseCount = draftCoursesList.length;
  const coreCount = draftCoursesList.filter((c) => !isHumanitiesCourse(c)).length;
  const humanitiesCount = draftCoursesList.filter((c) => isHumanitiesCourse(c)).length;

  const bachelorRuleViolations = [];
  if (totalCourseCount >= 4) bachelorRuleViolations.push(`Maximum of four courses total with the project. Draft has ${totalCourseCount}.`);
  if (coreCount > 2) bachelorRuleViolations.push(`Maximum of two core courses allowed. Draft has ${coreCount}.`);
  if (humanitiesCount > 2) bachelorRuleViolations.push(`Maximum of two humanities courses allowed. Draft has ${humanitiesCount}.`);

  const bachelorCurrentTerm =
    advisingStatus?.currentTerm ||
    advisingStatus?.academicTerm ||
    `Winter ${new Date().getFullYear()}`;
  const bachelorTermOptions = buildBachelorTermOptions(bachelorCurrentTerm);
  const passedCreditHours = student?.passedCreditHours ?? advisingStatus?.passedCreditHours ?? 0;
  const canAddBachelorProject =
    Boolean(advisingStatus?.bachelorProjectEligibility) &&
    !bachelorProjectAlreadyAdded &&
    bachelorRuleViolations.length === 0;

  const handleAddBachelorProject = async (termOverride) => {
    const targetTerm = termOverride || bachelorCurrentTerm;
    setBachelorSubmitting(true);
    setBachelorError('');
    try {
      await advisorService.addBachelorProject(id, { term: targetTerm, academicTerm: targetTerm });
      showSuccess(`Bachelor Project added for ${targetTerm}.`);
      setBachelorProjectAlreadyAdded(true);
      await loadBachelorContext();
      setBachelorModalOpen(false);
    } catch (err) {
      setBachelorError(err.response?.data?.message || 'Failed to add Bachelor Project.');
    } finally {
      setBachelorSubmitting(false);
    }
  };

  if (loading) return <div className="admin-students__loading">Loading student details...</div>;

  if (error || !student) {
    return (
      <div className="admin-students">
        <header className="admin-students__heading">
          <p>People</p>
          <h2>Student details</h2>
        </header>
        <div className="admin-students__error" role="alert">{error || 'Student not found.'}</div>
      </div>
    );
  }

  const advisorName = student.assignedAdvisor?.name || student.advisor?.name || (typeof student.advisor === 'string' ? student.advisor : '') || 'Not assigned';
  const advisorEmail = student.assignedAdvisor?.email || student.advisor?.email || '—';

  return (
    <div className="admin-students">
      <header className="admin-students__heading">
        <p>People</p>
        <h2>Student details</h2>
      </header>

      <div className="profile-page slot-details">
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {canBuildSchedule && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(studentKey)}`)}
            >
              Build schedule
            </button>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => navigate(`/advisor/students/${encodeURIComponent(studentKey)}/academic-records`)}
          >
            Academic records
          </button>
        </div>

        <article className="profile-dossier slot-details__profile">
          <div className="profile-dossier__header">
            <div className="profile-dossier__identity">
              <div className="profile-dossier__avatar" aria-hidden="true">
                {getInitials(student.fullName)}
              </div>
              <div className="profile-dossier__identity-copy">
                <h3 className="profile-dossier__name">{student.fullName || 'Unknown student'}</h3>
                <p className="profile-dossier__email">{student.gucEmail || 'Email unavailable'}</p>
              </div>
            </div>
          </div>

          <div className="profile-dossier__section">
            <h4 className="profile-dossier__section-title">Academic Information</h4>
            <dl className="profile-dossier__grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              <DetailField label="Student ID" value={student.studentId || student.studentID} />
              <DetailField label="Full name" value={student.fullName} />
              <DetailField label="Email" value={student.gucEmail} />
              <DetailField label="Major" value={student.major} />
              <DetailField label="Current semester" value={student.currentSemester != null ? `Semester ${student.currentSemester}` : '—'} />
              <DetailField label="Study group" value={student.studyGroup != null ? `Group ${student.studyGroup}` : '—'} />
              <DetailField label="GPA" value={student.gpa} />
              <DetailField label="Academic standing" value={formatLabel(student.academicStanding)} />
              <DetailField label="Enrollment status" value={formatLabel(student.enrollmentStatus)} />
            </dl>
          </div>

          <div className="profile-dossier__section">
            <h4 className="profile-dossier__section-title">Academic Advisor</h4>
            <dl className="profile-dossier__grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              <DetailField label="Assigned advisor" value={advisorName} />
              <DetailField label="Advisor email" value={advisorEmail} />
            </dl>
          </div>

          <div className="profile-dossier__section">
            <h4 className="profile-dossier__section-title">Advising status</h4>
            {statusLoading ? (
              <div className="state-message" style={{ fontSize: '0.9rem', padding: '0.5rem 0' }}>Loading advising status...</div>
            ) : statusError ? (
              <div className="admin-alert-error" style={{ fontSize: '0.85rem', padding: '0.5rem' }}>{statusError}</div>
            ) : (
              <dl className="profile-dossier__grid" style={{ margin: 0, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                <DetailField
                  label="Advising reason"
                  value={advisingStatus?.advisingReason ? formatLabel(advisingStatus.advisingReason) : 'No reason specified'}
                />
                <DetailField
                  label="Credit-hour allowance"
                  value={advisingStatus?.creditHourAllowance != null ? `${advisingStatus.creditHourAllowance} hours` : '—'}
                />
                <DetailField
                  label="Schedule status"
                  value={advisingStatus?.scheduleStatus ? formatLabel(advisingStatus.scheduleStatus) : '—'}
                />
                <DetailField
                  label="Bachelor project eligibility"
                  value={advisingStatus?.bachelorProjectEligibility ? 'Eligible' : 'Not eligible'}
                />
              </dl>
            )}
          </div>
        </article>

        {advisingStatus?.bachelorProjectEligibility && !bachelorProjectAlreadyAdded && canBuildSchedule && (
          <div
            style={{
              background: bachelorRuleViolations.length > 0 ? '#fef2f2' : '#fefce8',
              border: `1px solid ${bachelorRuleViolations.length > 0 ? '#fca5a5' : '#fde047'}`,
              borderRadius: 12,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <span className="profile-chip profile-chip--accent" style={{ fontSize: 11, fontWeight: 700 }}>Bachelor project</span>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 6 }}>Eligible for bachelor project</div>
                <div style={{ fontSize: 11.5, color: '#737373', marginTop: 2 }}>
                  Must be taken in Winter or Spring of {bachelorCurrentTerm.split(' ').slice(-1)[0]}.
                </div>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => { setBachelorTerm(bachelorTermOptions[0].value); setBachelorError(''); setBachelorModalOpen(true); }}
                disabled={!canAddBachelorProject}
              >
                + Add bachelor project
              </button>
            </div>
            <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#525252', flexWrap: 'wrap' }}>
              <span><strong>{totalCourseCount}/4</strong> courses in draft</span>
              <span><strong>{coreCount}/2</strong> core</span>
              <span><strong>{humanitiesCount}/2</strong> humanities</span>
            </div>
            {bachelorRuleViolations.length > 0 && (
              <ul style={{ margin: 0, paddingLeft: 18, color: '#991b1b', fontSize: 12, lineHeight: 1.5 }}>
                {bachelorRuleViolations.map((v, i) => <li key={i}>{v}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>

      {bachelorModalOpen && (
        <div
          className="asb-modal-overlay"
          onClick={(e) => { if (e.target === e.currentTarget && !bachelorSubmitting) setBachelorModalOpen(false); }}
        >
          <div className="asb-modal-box" style={{ width: 560 }}>
            <div className="asb-modal-head">
              <h3>Add bachelor project</h3>
              <button type="button" className="asb-modal-close" onClick={() => setBachelorModalOpen(false)} disabled={bachelorSubmitting}>&times;</button>
            </div>
            <div className="asb-modal-body">
              <div style={{ background: '#faf9f5', border: '1px solid #e5e5e5', borderRadius: 10, padding: 14, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div><strong>Student:</strong> {student?.fullName}</div>
                <div><strong>ID:</strong> {student?.studentId || student?.studentID || id}</div>
                <div><strong>Passed credit hours:</strong> {passedCreditHours}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#171717' }}>Select term for bachelor project</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {bachelorTermOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setBachelorTerm(opt.value)}
                      className={bachelorTerm === opt.value ? 'btn-primary' : 'btn-secondary'}
                      style={{ flex: 1, padding: '10px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {bachelorError && <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', padding: 10, borderRadius: 8, fontSize: 12.5 }}>{bachelorError}</div>}
            </div>
            <div className="asb-modal-foot">
              <button type="button" className="btn-secondary" onClick={() => setBachelorModalOpen(false)} disabled={bachelorSubmitting}>Cancel</button>
              <button type="button" className="btn-primary" disabled={bachelorSubmitting || !bachelorTerm || bachelorRuleViolations.length > 0} onClick={() => handleAddBachelorProject(bachelorTerm)}>
                {bachelorSubmitting ? 'Adding...' : 'Confirm & add project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
