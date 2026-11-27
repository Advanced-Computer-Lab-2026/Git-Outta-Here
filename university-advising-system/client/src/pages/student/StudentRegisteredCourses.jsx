import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import '../../pages/administrator/adminStudents.css';

import './StudentRegisteredCourses.css';
import { useSessionState } from '../../hooks/useSessionState';
export default function StudentRegisteredCourses() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [totalCH, setTotalCH] = useState(0);
  const [searchQuery, setSearchQuery] = useSessionState('student:registeredCourses:search', '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!studentId) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError('');

    scheduleService
      .getRegisteredCourses(studentId)
      .then((res) => {
        if (!isMounted) return;
        const data = res?.data || res || {};
        setCourses(Array.isArray(data.courses) ? data.courses : []);
        setTotalCH(data.totalCreditHours || 0);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Error fetching registered courses:', err);
        setError(err?.response?.data?.message || err?.message || 'Failed to load registered courses.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [studentId]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        (c.courseCode || '').toLowerCase().includes(q) ||
        (c.courseName || '').toLowerCase().includes(q)
    );
  }, [courses, searchQuery]);

  const columns = [
    {
      key: 'courseCode',
      title: 'Course Code',
      minWidth: 160,
    },
    {
      key: 'courseName',
      title: 'Course Name',
      minWidth: 320,
      render: (val) => val || '—',
    },
    {
      key: 'creditHours',
      title: (
        <>
          Credit Hours <span className="student-registered-courses__span-1">(Total: {totalCH} hrs)</span>
        </>
      ),
      minWidth: 240,
      render: (val) => `${val ?? 0} hrs`,
    },
  ];

  return (
    <div className="admin-students student-registered-courses__div-1">
      {/* Search & Filters (same shared bar and tags as the students list) */}
      <div className="admin-students__filters admin-students__filters--students filter-bar">
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="course-search">Search Registered Courses</label>
          <SearchBar
            id="course-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by course code or course name"
          />
        </div>
      </div>

      {searchQuery.trim() && (
        <div className="admin-students__active-filters active-filters">
          <span className="admin-students__filter-chip active-filters__chip">
            Search: {searchQuery.trim()}
            <button
              type="button"
              aria-label="Remove search filter"
              onClick={() => setSearchQuery('')}
            >
              ×
            </button>
          </span>
          <button
            type="button"
            className="admin-students__clear-all-chips active-filters__clear"
            onClick={() => setSearchQuery('')}
          >
            Clear All
          </button>
        </div>
      )}

      {error ? (
        <div className="admin-students__error" role="alert">
          {error}
        </div>
      ) : loading ? (
        <div className="admin-students__loading">
          Loading registered courses...
        </div>
      ) : (
        <Table
          columns={columns}
          data={filteredCourses}
          keyField="courseCode"
          className="admin-students__table"
          onRowClick={(row) =>
            navigate(`/student/registered-courses/${encodeURIComponent(row.courseCode)}`, {
              state: { course: row },
            })
          }
        />
      )}
    </div>
  );
}
