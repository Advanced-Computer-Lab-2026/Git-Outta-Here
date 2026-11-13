import React, { useRef, useState } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import styles from './ImportCoursesPage.module.css';

export function ImportCoursesPanel({ embedded = false, onSuccess, onUploadingChange }) {
  const { showSuccess } = useToast();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState([]);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    setFile(e.target.files?.[0] || null);
    setErrors([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrors(['Please select a CSV file first.']);
      return;
    }

    setLoading(true);
    onUploadingChange?.(true);
    setErrors([]);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post('/courses/import-csv', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      const message = response.data.message;

      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      if (onSuccess) {
        await onSuccess(message);
      } else {
        showSuccess(message || 'Courses imported successfully.');
      }
    } catch (err) {
      if (err.response && err.response.data && err.response.data.errors) {
        setErrors(err.response.data.errors);
      } else {
        setErrors([err.response?.data?.message || 'An unexpected error occurred during upload.']);
      }
    } finally {
      setLoading(false);
      onUploadingChange?.(false);
    }
  };

  const content = (
    <>
      {!embedded && (
        <div className={styles.cardHeading}>
          <div>
            <h3 id="import-card-title">Import courses and schedules</h3>
          </div>
        </div>
      )}

      <p className={styles.description}>
        Upload a course data file - it is validated against GUC academic rules before import.
      </p>

      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.formRow}>
          <input
            ref={fileInputRef}
            id={embedded ? 'modalCsvFileInput' : 'csvFileInput'}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className={styles.fileInput}
            aria-describedby={embedded ? 'modal-csv-file-help' : 'csv-file-help'}
          />
          <button
            type="submit"
            className={styles.uploadButton}
            disabled={loading}
          >
            {loading ? 'Uploading…' : 'Upload Courses'}
          </button>
        </div>
        <p id={embedded ? 'modal-csv-file-help' : 'csv-file-help'} className={styles.fileHelp}>
          {file ? `Selected: ${file.name}` : 'Choose a file from your device.'}
        </p>
      </form>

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
    </>
  );

  if (embedded) {
    return <div className={styles.embeddedPanel}>{content}</div>;
  }

  return (
    <section className={styles.card} aria-labelledby="import-card-title">
      {content}
    </section>
  );
}

export default function ImportCoursesPage() {
  return (
    <div className={styles.container}>
      <header className={styles.heading}>
        <div className={styles.headingCopy}>
          <p className={styles.eyebrow}>Academic</p>
          <h2 className={styles.title}>Bulk Course Import</h2>
        </div>
      </header>

      <ImportCoursesPanel />
    </div>
  );
}
