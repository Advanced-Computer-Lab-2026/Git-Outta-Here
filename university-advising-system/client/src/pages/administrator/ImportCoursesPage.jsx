import React, { useRef, useState } from 'react';
import api from '../../services/api';
import styles from './ImportCoursesPage.module.css';

export default function ImportCoursesPage() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState([]);
  const [successMessage, setSuccessMessage] = useState('');
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    setFile(e.target.files?.[0] || null);
    setErrors([]);
    setSuccessMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrors(['Please select a CSV file first.']);
      return;
    }

    setLoading(true);
    setErrors([]);
    setSuccessMessage('');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post('/courses/import-csv', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      setSuccessMessage(response.data.message);
      
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      if (err.response && err.response.data && err.response.data.errors) {
        setErrors(err.response.data.errors);
      } else {
        setErrors([err.response?.data?.message || 'An unexpected error occurred during upload.']);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.container}>
      <header className={styles.heading}>
        <div className={styles.headingCopy}>
          <p className={styles.eyebrow}>Course Management</p>
          <h2 className={styles.title}>Bulk Course Import</h2>
        </div>
      </header>

      <section className={styles.card} aria-labelledby="import-card-title">
        <div className={styles.cardHeading}>
          <div>
            <h3 id="import-card-title">Import courses and schedules</h3>
          </div>
          <span className={styles.fileBadge}>.csv</span>
        </div>

        <p className={styles.description}>
          Upload a course data file - it is validated against GUC academic rules before import.
        </p>

        <form onSubmit={handleSubmit} className={styles.form}>
          <input
            ref={fileInputRef}
            id="csvFileInput"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className={styles.fileInput}
            aria-describedby="csv-file-help"
          />
          <p id="csv-file-help" className={styles.fileHelp}>
            {file ? `Selected: ${file.name}` : 'Choose a file from your device.'}
          </p>

          <div className={styles.formActions}>
            <button
              type="submit"
              className={styles.uploadButton}
              disabled={loading}
            >
              {loading ? 'Uploading…' : 'Upload Courses'}
            </button>
          </div>
        </form>

        {successMessage && (
          <div className={styles.successBox} role="status" aria-live="polite">
            {successMessage}
          </div>
        )}

        {errors.length > 0 && (
          <div className={styles.errorBox} role="alert" aria-live="assertive">
            <div className={styles.errorTitle}>Import failed. Review these errors and update your CSV:</div>
            <ul className={styles.errorList}>
              {errors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
