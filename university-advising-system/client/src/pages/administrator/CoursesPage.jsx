import React, { useState, useEffect, useContext } from 'react';
import { courseService } from '../../services/courseService';
import Table from '../../components/common/Table/Table';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import Modal from '../../components/common/Modal/Modal';
import Button from '../../components/common/Button/Button';
import { AuthContext } from '../../context/AuthContext';

export default function CoursesPage() {
  const { user, loading: authLoading } = useContext(AuthContext);
  const [courses, setCourses] = useState([]);
  const [filteredCourses, setFilteredCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState('view'); // 'view' | 'create' | 'edit'
  const [formData, setFormData] = useState({
    courseCode: '',
    courseName: '',
    creditHours: '',
    courseType: 'core',
    faculty: '',
    major: 'BOTH',
    recommendedSemester: [],
    offeringSeason: [],
    prerequisites: [],
    lectureHours: 0,
    tutorialHours: 0,
    labHours: 0,
  });

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        setLoading(true);
        const response = await courseService.getAll();
        let coursesData = [];
        if (response && Array.isArray(response.data)) {
          coursesData = response.data;
        } else if (Array.isArray(response)) {
          coursesData = response;
        } else if (response && response.courses && Array.isArray(response.courses)) {
          coursesData = response.courses;
        }

        setCourses(coursesData);
        setFilteredCourses(coursesData);
      } catch (err) {
        setError('Failed to fetch course catalogue. Please try again later.');
        console.error('Fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, []);

  const refreshCourses = async () => {
    try {
      const response = await courseService.getAll();
      let coursesData = [];
      if (response && Array.isArray(response.data)) {
        coursesData = response.data;
      } else if (Array.isArray(response)) {
        coursesData = response;
      } else if (response && response.courses && Array.isArray(response.courses)) {
        coursesData = response.courses;
      }
      setCourses(coursesData);
    } catch (err) {
      console.error('Refresh error:', err);
    }
  };

  useEffect(() => {
    const filtered = courses.filter(course => {
      const matchesSearch = (
        course.courseName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        course.courseCode?.toLowerCase().includes(searchTerm.toLowerCase())
      );
      const matchesType = typeFilter === 'all' || course.courseType === typeFilter;
      return matchesSearch && matchesType;
    });
    setFilteredCourses(filtered);
  }, [searchTerm, typeFilter, courses]);

  const handleViewDetails = (course) => {
    setSelectedCourse(course);
    setModalType('view');
    setIsModalOpen(true);
  };

  const handleEdit = (course) => {
    setSelectedCourse(course);
    setFormData(course);
    setModalType('edit');
    setIsModalOpen(true);
  };

  const handleCreateClick = () => {
    setSelectedCourse(null);
    setFormData({
      courseCode: '',
      courseName: '',
      creditHours: '',
      courseType: 'core',
      faculty: '',
      major: 'BOTH',
      recommendedSemester: [],
      offeringSeason: [],
      prerequisites: [],
      lectureHours: 0,
      tutorialHours: 0,
      labHours: 0,
    });
    setModalType('create');
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to remove this course? This action cannot be undone.')) {
      try {
        await courseService.deleteCourse(id);
        await refreshCourses();
        alert('Course removed successfully');
      } catch (err) {
        console.error('Delete error:', err);
        alert('Failed to remove course');
      }
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (modalType === 'create') {
        await courseService.createCourse(formData);
      } else if (modalType === 'edit') {
        await courseService.updateCourse(selectedCourse._id, formData);
      }
      await refreshCourses();
      setIsModalOpen(false);
      alert(modalType === 'create' ? 'Course created successfully' : 'Course updated successfully');
    } catch (err) {
      console.error('Submit error:', err);
      alert('Failed to save course');
    }
  };

  const columns = [
    { key: 'courseCode', title: 'Code' },
    { key: 'courseName', title: 'Course Name' },
    { key: 'creditHours', title: 'Credits' },
    {
      key: 'courseType',
      title: 'Type',
      render: (val) => {
        const labels = { core: 'Core', elective: 'Elective', huma: 'Humanities' };
        return labels[val] || val;
      }
    },
    {
      key: 'actions',
      title: 'Actions',
      render: (_, row) => (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button variant="outline" size="sm" onClick={() => handleViewDetails(row)}>
            View
          </Button>
          {/* {user?.role === 'administrator' && ( */}
            <>
              <Button variant="outline" size="sm" onClick={() => handleEdit(row)}>
                Edit
              </Button>
              <Button variant="outline" size="sm" style={{ color: '#dc2626' }} onClick={() => handleDelete(row._id)}>
                Delete
              </Button>
            </>
          {/* )} */}
        </div>
      )
    }
  ];

  if (authLoading || loading) {
    return (
      <div className="page-container" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
        {authLoading ? 'Authenticating...' : 'Loading Course Catalogue...'}
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-container" style={{ padding: '2rem', textAlign: 'center', color: '#dc2626' }}>
        {error}
      </div>
    );
  }

  return (
    <div className="page-container" style={{ padding: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h2 style={{ margin: 0, color: '#1e3a8a' }}>Course Catalogue</h2>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          {user?.role === 'administrator' && (
            <Button onClick={handleCreateClick} variant="primary">
              Create Course
            </Button>
          )}
        </div>
      </div>

      <Table
        columns={columns}
        data={filteredCourses}
        keyField="_id"
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalType === 'create' ? 'Create New Course' :
          modalType === 'edit' ? `Edit Course: ${selectedCourse?.courseCode}` :
          `Course Details: ${selectedCourse?.courseCode}`
        }
      >
        {modalType === 'view' && selectedCourse && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.95rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Course Name</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.courseName}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Credit Hours</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.creditHours}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Course Type</label>
                <div style={{ fontWeight: '500', textTransform: 'capitalize' }}>{selectedCourse.courseType}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Faculty</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.faculty}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Major</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.major}</div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', marginTop: '0.5rem' }}>
              <div style={{ marginBottom: '0.75rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Recommended Semesters</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.recommendedSemester?.join(', ') || 'N/A'}</div>
              </div>
              <div style={{ marginBottom: '0.75rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Offering Seasons</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.offeringSeason?.join(', ') || 'N/A'}</div>
              </div>
              <div style={{ marginBottom: '0.75rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Prerequisites</label>
                <div style={{ fontWeight: '500' }}>{selectedCourse.prerequisites?.length > 0 ? selectedCourse.prerequisites.join(', ') : 'None'}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', background: '#f8fafc', padding: '1rem', borderRadius: '6px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>Lecture Hrs</label>
                <div style={{ fontWeight: '600' }}>{selectedCourse.lectureHours || 0}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>Tutorial Hrs</label>
                <div style={{ fontWeight: '600' }}>{selectedCourse.tutorialHours || 0}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>Lab Hrs</label>
                <div style={{ fontWeight: '600' }}>{selectedCourse.labHours || 0}</div>
              </div>
            </div>
          </div>
        )}

        {(modalType === 'create' || modalType === 'edit') && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label htmlFor="courseCode" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Course Code</label>
                <input
                  id="courseCode"
                  name="courseCode"
                  value={formData.courseCode || ''}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  required
                />
              </div>
              <div>
                <label htmlFor="courseName" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Course Name</label>
                <input
                  id="courseName"
                  name="courseName"
                  value={formData.courseName || ''}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  required
                />
              </div>
              <div>
                <label htmlFor="creditHours" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Credit Hours</label>
                <input
                  id="creditHours"
                  type="number"
                  name="creditHours"
                  value={formData.creditHours || ''}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                  required
                />
              </div>
              <div>
                <label htmlFor="courseType" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Course Type</label>
                <select
                  id="courseType"
                  name="courseType"
                  value={formData.courseType || 'core'}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                >
                  <option value="core">Core</option>
                  <option value="elective">Elective</option>
                  <option value="huma">Humanities</option>
                </select>
              </div>
              <div>
                <label htmlFor="faculty" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Faculty</label>
                <input
                  id="faculty"
                  name="faculty"
                  value={formData.faculty || ''}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="major" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Major</label>
                <select
                  id="major"
                  name="major"
                  value={formData.major || 'BOTH'}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                >
                  <option value="CS">CS</option>
                  <option value="DMET">DMET</option>
                  <option value="BOTH">BOTH</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
              <div>
                <label htmlFor="recommendedSemester" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Recommended Semesters (comma separated)</label>
                <input
                  id="recommendedSemester"
                  name="recommendedSemester"
                  value={formData.recommendedSemester?.join(', ') || formData.recommendedSemester || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData(prev => ({ ...prev, recommendedSemester: val.split(',').map(s => s.trim()) }));
                  }}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="offeringSeason" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Offering Season (comma separated)</label>
                <input
                  id="offeringSeason"
                  name="offeringSeason"
                  value={formData.offeringSeason?.join(', ') || formData.offeringSeason || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData(prev => ({ ...prev, offeringSeason: val.split(',').map(s => s.trim()) }));
                  }}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="prerequisites" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Prerequisites (comma separated)</label>
                <input
                  id="prerequisites"
                  name="prerequisites"
                  value={formData.prerequisites?.join(', ') || formData.prerequisites || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData(prev => ({ ...prev, prerequisites: val.split(',').map(s => s.trim()) }));
                  }}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <label htmlFor="lectureHours" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Lecture Hrs</label>
                <input
                  id="lectureHours"
                  type="number"
                  name="lectureHours"
                  value={formData.lectureHours || 0}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="tutorialHours" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Tutorial Hrs</label>
                <input
                  id="tutorialHours"
                  type="number"
                  name="tutorialHours"
                  value={formData.tutorialHours || 0}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="labHours" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Lab Hrs</label>
                <input
                  id="labHours"
                  type="number"
                  name="labHours"
                  value={formData.labHours || 0}
                  onChange={handleInputChange}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1.5rem' }}>
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit">
                {modalType === 'create' ? 'Create Course' : 'Save Changes'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
