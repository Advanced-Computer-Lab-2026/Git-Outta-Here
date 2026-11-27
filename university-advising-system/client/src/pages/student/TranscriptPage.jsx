import React, { useState, useEffect, useCallback } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { DownloadIcon } from '../../components/common/TransferIcons/TransferIcons';
import { getAuthToken } from '../../services/authStorage';

import './TranscriptPage.css';
import { showGpa } from '../../utils/formatUtils';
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
      <div className="transcript-page__div-1">
        <h4 className="transcript-page__h4-1">
          {termTitle}
        </h4>
        <table className="transcript-page__table-1">
          <thead>
            <tr className="transcript-page__tr-1">
              <th className="transcript-page__th-1">Course Code</th>
              <th className="transcript-page__th-1">Course Name</th>
              <th className="transcript-page__th-1">Credit Hours</th>
              <th className="transcript-page__th-1">Grade</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c, idx) => (
              <tr key={idx} className="transcript-page__tr-2" style={{ '--background-color': idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                <td className="transcript-page__td-1">{c.courseCode}</td>
                <td className="transcript-page__th-1">{c.courseName}</td>
                <td className="transcript-page__th-1">{c.creditHours}</td>
                <td className="transcript-page__td-2" style={{ '--color': c.grade === 'F' || c.grade === 'FF' ? '#dc2626' : '#166534' }}>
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
    <div className="page-container transcript-page__div-2">
      {/* Header & Academic Year Selector */}
      <div className="transcript-page__div-3">
        <div>
          <h2 className="transcript-page__h2-1">Official Academic Transcript & Cumulative GPA</h2>
          <p className="transcript-page__p-1">Welcome to your official academic transcript & cumulative GPA view.</p>
        </div>

        <div className="transcript-page__div-4">
          <div>
            <label className="transcript-page__label-1">Academic Year:</label>
            <Dropdown
              className="transcript-page__select-1"
              ariaLabel="Academic year"
              options={['2023/2024', '2022/2023', '2021/2022'].map((y) => ({ value: y, label: y }))}
              value={academicYear}
              onChange={setAcademicYear}
              noun="academic years"
            />
          </div>

          {/* Fixed-size PDF Download Button preventing layout shifts */}
          <button
            onClick={handleDownloadPDF}
            className="transcript-page__button-1"
          >
            {downloadingPdf && (
              <span
                className="transcript-page__span-1"
              />
            )}
            {!downloadingPdf && <DownloadIcon className="transfer-icon--inline" />}
            <span>{downloadingPdf ? 'Downloading PDF...' : 'Download PDF Transcript'}</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="transcript-page__div-5">
          {error}
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="transcript-page__div-6">Loading transcript...</div>
      ) : transcriptData ? (
        <div>
          {/* Student Details Summary Card */}
          <div className="transcript-page__div-7">
            <div>
              <span className="transcript-page__span-2">Student Name</span>
              <strong className="transcript-page__strong-1">{transcriptData.studentName}</strong>
            </div>
            <div>
              <span className="transcript-page__span-2">Student ID</span>
              <strong className="transcript-page__strong-1">{transcriptData.studentId}</strong>
            </div>
            <div>
              <span className="transcript-page__span-2">Major</span>
              <strong className="transcript-page__strong-1">{transcriptData.major}</strong>
            </div>
            <div>
              <span className="transcript-page__span-2">Current Semester</span>
              <strong className="transcript-page__strong-1">Semester {transcriptData.currentSemester}</strong>
            </div>
            <div>
              <span className="transcript-page__span-2">Cumulative GPA</span>
              <strong className="transcript-page__strong-2">{showGpa(transcriptData.gpa) ?? '—'}</strong>
            </div>
          </div>

          {/* Academic Year Summary */}
          {transcriptData.summary && (
            <div className="transcript-page__div-8">
              <div>
                <span className="transcript-page__span-3">Academic Year GPA: </span>
                <strong className="transcript-page__strong-3">{showGpa(transcriptData.summary.academicYearGPA) ?? '—'}</strong>
              </div>
              <div>
                <span className="transcript-page__span-3">Credits Attempted: </span>
                <strong className="transcript-page__strong-3">{transcriptData.summary.totalCreditsAttempted}</strong>
              </div>
              <div>
                <span className="transcript-page__span-3">Credits Earned: </span>
                <strong className="transcript-page__strong-3">{transcriptData.summary.totalCreditsEarned}</strong>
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
            <p className="transcript-page__p-2">No course records found for this academic year.</p>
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