import React, { useState } from 'react';
import api from '../../services/api';
import styles from './ImportCoursesPage.module.css';

export default function ImportCoursesPage() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState([]);
  const [successMessage, setSuccessMessage] = useState('');

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
    // Clear old messages when picking a new file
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

    // Package the file for upload
    const formData = new FormData();
    formData.append('file', file);

    try {
      // Send to our backend route using the central api interceptor (adds auth token automatically)
      const response = await api.post('/courses/import-csv', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      // Show the beautiful 201 Success message
      setSuccessMessage(response.data.message);
      
      // Reset the file input visually
      setFile(null);
      document.getElementById('csvFileInput').value = '';
    } catch (err) {
      // Catch our 400 Bad Request error and display the row-level details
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
      <h1 className={styles.title}>Batch Import Courses & Schedules</h1>
      
      <div className={styles.card}>
        <p style={{ color: 'var(--gray, #838383)', marginBottom: '1rem' }}>
          Upload a CSV file containing course data. Note: The file will be strictly validated against GUC academic rules. If ANY row contains an error, the entire file will be rejected to prevent corrupting the catalog.
        </p>
        
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <input 
            id="csvFileInput"
            type="file" 
            accept=".csv" 
            onChange={handleFileChange}
            className={styles.fileInput}
          />
          
          <button 
            type="submit" 
            className={styles.uploadButton} 
            disabled={loading || !file}
          >
            {loading ? 'Uploading...' : 'Upload Courses'}
          </button>
        </form>

        {/* Success Box */}
        {successMessage && (
          <div className={styles.successBox}>
            {successMessage}
          </div>
        )}

        {/* Error Box */}
        {errors.length > 0 && (
          <div className={styles.errorBox}>
            <div className={styles.errorTitle}>Import Failed - Please fix these rows in Excel:</div>
            <ul className={styles.errorList}>
              {errors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
