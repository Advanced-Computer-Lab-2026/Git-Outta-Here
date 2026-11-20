import React from 'react';
import { Link } from 'react-router-dom';

import './AdvisingStudentDashboard.css';
export default function AdvisingStudentDashboard() {
  return (
    <div className="page-container advising-student-dashboard__div-1">
      <h2 className="advising-student-dashboard__h2-1">
        Student Advising Dashboard
      </h2>
      <p className="advising-student-dashboard__p-1">
        Welcome to your student advising dashboard view.
      </p>

      <div className="advising-student-dashboard__div-2">
        <Link
          to="/student/preferences"
          className="advising-student-dashboard__link-1"
        >
          Submit Scheduling Preferences
        </Link>
      </div>
    </div>
  );
}
