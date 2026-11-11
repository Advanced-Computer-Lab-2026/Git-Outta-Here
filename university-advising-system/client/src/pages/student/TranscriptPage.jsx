import React, { useState, useEffect, useCallback } from 'react';
import { getAuthToken } from '../../services/authStorage';

export default function TranscriptPage() {
  const [academicYear, setAcademicYear] = useState('2022/2023');
  const [transcriptData, setTranscriptData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState(null);

  // Helper to extract student identifier from stored user session
  const getStudentIdentifier = () => {
    try {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        const userObj = JSON.parse(storedUser);
        return userObj.studentId || userObj._id || userObj.id;
      }

      // Fallback: parse JWT payload
      const token = getAuthToken();
      if (token) {
        const payloadBase64 = token.split('.')[1];
        const decodedPayload = JSON.parse(atob(payloadBase64));
        return decodedPayload.studentId || decodedPayload._id || decodedPayload.id;
      }
    } catch (e) {
      console.error('Failed to resolve student identifier:', e);
    }
    return null;
  };

  const studentIdentifier = getStudentIdentifier();

  // Req 55: Fetch Transcript Data
  const fetchTranscript = useCallback(async () => {
    if (!studentIdentifier) {
      setError('Unable to identify logged-in student. Please log in again.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = getAuthToken();
      const response = await fetch(
        `/api/students/transcript/${studentIdentifier}/${encodeURIComponent(academicYear)}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to load transcript data');
      }

      setTranscriptData(result.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [studentIdentifier, academicYear]);

  useEffect(() => {
    fetchTranscript();
  }, [fetchTranscript]);

  // Req 56: Download PDF Handler
  const handleDownloadPDF = async () => {
    if (!studentIdentifier) return;

    setDownloadingPdf(true);
    setError(null);

    try {
      const token = getAuthToken();
      const response = await fetch(
        `/api/students/transcript/${studentIdentifier}/${encodeURIComponent(academicYear)}/pdf`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to download transcript PDF');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Transcript_${studentIdentifier}_${academicYear.replace('/', '-')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const renderTermTable = (termTitle, courses) => {
    if (!courses || courses.length === 0) return null;

    return (
      <div style={{ marginBottom: '1.5rem' }}>
        <h4 style={{ color: '#1e3a8a', marginBottom: '0.5rem', borderBottom: '2px solid #e2e8f0', paddingBottom: '0.25rem' }}>
          {termTitle}
        </h4>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '0.5rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left', color: '#334155' }}>
              <th style={{ padding: '0.75rem', border: '1px solid #cbd5e1' }}>Course Code</th>
              <th style={{ padding: '0.75rem', border: '1px solid #cbd5e1' }}>Course Name</th>
              <th style={{ padding: '0.75rem', border: '1px solid #cbd5e1' }}>Credit Hours</th>
              <th style={{ padding: '0.75rem', border: '1px solid #cbd5e1' }}>Grade</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c, idx) => (
              <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                <td style={{ padding: '0.75rem', border: '1px solid #cbd5e1', fontWeight: '600' }}>{c.courseCode}</td>
                <td style={{ padding: '0.75rem', border: '1px solid #cbd5e1' }}>{c.courseName}</td>
                <td style={{ padding: '0.75rem', border: '1px solid #cbd5e1' }}>{c.creditHours}</td>
                <td style={{ padding: '0.75rem', border: '1px solid #cbd5e1', fontWeight: 'bold', color: c.grade === 'F' || c.grade === 'FF' ? '#dc2626' : '#166534' }}>
                  {c.grade}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="page-container" style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', fontFamily: 'sans-serif' }}>
      {/* Header & Academic Year Selector */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ margin: 0, color: '#1e3a8a', fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', lineHeight: 1.15 }}>Official Academic Transcript & Cumulative GPA</h2>
          <p style={{ margin: '0.25rem 0 0 0', color: '#64748b' }}>Welcome to your official academic transcript & cumulative GPA view.</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div>
            <label style={{ marginRight: '0.5rem', fontWeight: '600', color: '#334155' }}>Academic Year:</label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#fff',
                fontWeight: '500',
                height: '42px',
                cursor: 'pointer'
              }}
            >
              <option value="2023/2024">2023/2024</option>
              <option value="2022/2023">2022/2023</option>
              <option value="2021/2022">2021/2022</option>
            </select>
          </div>

          {/* Fixed-size PDF Download Button preventing layout shifts */}
          <button
            onClick={handleDownloadPDF}
            style={{
              padding: '0 1.25rem',
              minWidth: '220px',
              height: '42px',
              backgroundColor: '#1e3a8a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              boxSizing: 'border-box',
              transition: 'background-color 0.2s ease',
            }}
          >
            {downloadingPdf && (
              <span
                style={{
                  display: 'inline-block',
                  width: '14px',
                  height: '14px',
                  border: '2px solid rgba(255, 255, 255, 0.3)',
                  borderTopColor: '#ffffff',
                  borderRadius: '50%',
                  boxSizing: 'border-box',
                  animation: 'spin 0.8s linear infinite',
                  flexShrink: 0
                }}
              />
            )}
            <span>{downloadingPdf ? 'Downloading PDF...' : 'Download PDF Transcript'}</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', padding: '1rem', borderRadius: '6px', marginBottom: '1.5rem' }}>
          {error}
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>Loading transcript...</div>
      ) : transcriptData ? (
        <div>
          {/* Student Details Summary Card */}
          <div style={{ backgroundColor: '#f8fafc', padding: '1.5rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.875rem', display: 'block' }}>Student Name</span>
              <strong style={{ color: '#0f172a', fontSize: '1.1rem' }}>{transcriptData.studentName}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.875rem', display: 'block' }}>Student ID</span>
              <strong style={{ color: '#0f172a', fontSize: '1.1rem' }}>{transcriptData.studentId}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.875rem', display: 'block' }}>Major</span>
              <strong style={{ color: '#0f172a', fontSize: '1.1rem' }}>{transcriptData.major}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.875rem', display: 'block' }}>Current Semester</span>
              <strong style={{ color: '#0f172a', fontSize: '1.1rem' }}>Semester {transcriptData.currentSemester}</strong>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '0.875rem', display: 'block' }}>Cumulative GPA</span>
              <strong style={{ color: '#000000', fontSize: '1.25rem' }}>{transcriptData.gpa}</strong>
            </div>
          </div>

          {/* Academic Year Summary */}
          {transcriptData.summary && (
            <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '1rem 1.5rem', borderRadius: '6px', marginBottom: '2rem', display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
              <div>
                <span style={{ color: '#1e40af', fontSize: '0.875rem' }}>Academic Year GPA: </span>
                <strong style={{ color: '#1e3a8a' }}>{transcriptData.summary.academicYearGPA}</strong>
              </div>
              <div>
                <span style={{ color: '#1e40af', fontSize: '0.875rem' }}>Credits Attempted: </span>
                <strong style={{ color: '#1e3a8a' }}>{transcriptData.summary.totalCreditsAttempted}</strong>
              </div>
              <div>
                <span style={{ color: '#1e40af', fontSize: '0.875rem' }}>Credits Earned: </span>
                <strong style={{ color: '#1e3a8a' }}>{transcriptData.summary.totalCreditsEarned}</strong>
              </div>
            </div>
          )}

          {/* Course Tables grouped by Term */}
          {transcriptData.transcript ? (
            <>
              {renderTermTable('Winter Term', transcriptData.transcript.winter)}
              {renderTermTable('Spring Term', transcriptData.transcript.spring)}
              {renderTermTable('Summer Term', transcriptData.transcript.summer)}
              {renderTermTable('First Makeup Exam', transcriptData.transcript.firstMakeup)}
              {renderTermTable('Second Makeup Exam', transcriptData.transcript.secondMakeup)}
            </>
          ) : (
            <p style={{ color: '#64748b' }}>No course records found for this academic year.</p>
          )}
        </div>
      ) : null}

      {/* Keyframe Spinner CSS */}
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}