import React, { useRef, useState } from 'react';
import { UploadIcon } from '../../components/common/TransferIcons/TransferIcons';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import styles from './ImportCoursesPage.module.css';

// Keep the error list short enough that the modal never needs to scroll.
const MAX_ROWS_SHOWN = 3;
const MAX_PROBLEMS_PER_ROW = 3;

/** What an import did, from the server's counts: how many rows were new, changed or already up to date. */
export function importSummary(counts, fallback) {
  if (!counts) return fallback || 'The courses in the file were imported.';
  const added = Number(counts.inserted) || 0;
  const updated = Number(counts.modified) || 0;
  const unchanged = Math.max(0, (Number(counts.matched) || 0) - updated);
  const total = added + updated + unchanged;
  const parts = [`${added} new`, `${updated} updated`];
  if (unchanged) parts.push(`${unchanged} already up to date`);
  return `${total} course${total === 1 ? '' : 's'} read from the file: ${parts.join(', ')}.`;
}

export function ImportCoursesPanel({ embedded = false, onSuccess, onUploadingChange }) {
  const { showSuccess } = useToast();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  // { message, rows: [{ row, courseCode, problems }] } or null
  const [importError, setImportError] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    setFile(e.target.files?.[0] || null);
    setImportError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setImportError({ message: 'Select a CSV file first.', rows: [] });
      return;
    }

    setLoading(true);
    onUploadingChange?.(true);
    setImportError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post('/courses/import-csv', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      const message = response.data.message;
      const counts = response.data.data;

      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      if (onSuccess) {
        await onSuccess(message, counts);
      } else {
        showSuccess(importSummary(counts, message), 'Courses imported');
      }
    } catch (err) {
      const data = err.response?.data;
      const rows = Array.isArray(data?.errors)
        ? data.errors.filter((entry) => entry && typeof entry === 'object')
        : [];
      setImportError({
        message: data?.message || 'The upload failed. Check your connection and try again.',
        rows,
      });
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
        Upload a CSV file. It is checked against GUC academic rules before import.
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
          />
          <button
            type="submit"
            className={styles.uploadButton}
            disabled={loading}
          >
            <UploadIcon className="transfer-icon--inline" />
            {loading ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      </form>

      {importError && (
        <div className={styles.importError} role="alert" aria-live="assertive">
          <p className={styles.errorTitle}>{importError.message}</p>
          {importError.rows.length > 0 && (
            <>
              {importError.rows.slice(0, MAX_ROWS_SHOWN).map(({ row, problems = [] }) => (
                <div key={row} className={styles.errorRow}>
                  <p className={styles.errorRowLabel}>Row {row}</p>
                  <ul className={styles.errorList}>
                    {problems.slice(0, MAX_PROBLEMS_PER_ROW).map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                    {problems.length > MAX_PROBLEMS_PER_ROW && (
                      <li className={styles.errorMore}>
                        +{problems.length - MAX_PROBLEMS_PER_ROW} more in this row
                      </li>
                    )}
                  </ul>
                </div>
              ))}
              <p className={styles.errorHint}>
                {importError.rows.length > MAX_ROWS_SHOWN
                  ? `…and ${importError.rows.length - MAX_ROWS_SHOWN} more ${importError.rows.length - MAX_ROWS_SHOWN === 1 ? 'row' : 'rows'}. `
                  : ''}
                Fix these rows in your file and upload it again.
              </p>
            </>
          )}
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
