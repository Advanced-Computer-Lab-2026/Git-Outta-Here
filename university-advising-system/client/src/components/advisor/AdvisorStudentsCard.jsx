import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import './AdvisorStudentsCard.css';

const MAX_ROWS = 5;

/**
 * "My students" card for the advisor profile: the advisor's advising students, five at most.
 * Only students assigned to the signed-in advisor are returned by advisorService.getAdvisees().
 */
export default function AdvisorStudentsCard() {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;

    advisorService
      .getAdvisees()
      .then((list) => {
        if (isCurrent) setStudents(Array.isArray(list) ? list : []);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  // Every student in this list shares the same advisor record, so its ID drives the filtered "View all" link.
  const advisorId = students[0]?.advisor?._id || students[0]?.advisor?.id || null;
  const rows = students.slice(0, MAX_ROWS).map((student) => {
    const studentId = student.studentId || student.studentID || '';
    return {
      key: String(student._id || studentId),
      studentId,
      name: student.user?.fullName || student.studentName || 'N/A',
      email: student.user?.email || student.gucEmail || 'N/A',
      major: student.major || 'N/A',
      workflow: student.workflowStatus || 'Not Started',
    };
  });

  const openStudent = (studentId) => {
    if (studentId) navigate(`/advisor/students/${encodeURIComponent(studentId)}`);
  };

  return (
    <section className="adv-students" aria-label="My Students">
      <div className="adv-students__head">
        <h3 className="adv-students__title">My Students</h3>
        {advisorId && students.length > 0 && (
          <Link className="adv-students__view-all" to={`/advisor/students?advisor=${encodeURIComponent(advisorId)}`}>
            View all
          </Link>
        )}
      </div>

      {loading ? (
        <p className="adv-students__state">Loading students...</p>
      ) : rows.length === 0 ? (
        <p className="adv-students__state">No advising students are assigned to you yet.</p>
      ) : (
        <div className="adv-students__scroll">
          <table className="adv-students__table">
            <thead>
              <tr>
                <th scope="col">Full Name</th>
                <th scope="col">Student ID</th>
                <th scope="col">Email</th>
                <th scope="col">Major</th>
                <th scope="col">Workflow Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  className="is-clickable"
                  tabIndex={0}
                  aria-label={`View ${row.name} details`}
                  onClick={(event) => {
                    if (event.target.closest('a, button')) return;
                    openStudent(row.studentId);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openStudent(row.studentId);
                    }
                  }}
                >
                  <td>
                    <Link className="adv-students__name" to={`/advisor/students/${encodeURIComponent(row.studentId)}`}>
                      {row.name}
                    </Link>
                  </td>
                  <td>{row.studentId || '—'}</td>
                  <td>{row.email}</td>
                  <td>{row.major}</td>
                  <td>{row.workflow}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
