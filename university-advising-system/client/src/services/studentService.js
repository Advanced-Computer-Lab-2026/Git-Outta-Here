import api from './api';

export const studentService = {
  getAll: async () => {
    const response = await api.get('/students');
    return response.data.data;
  },
  search: async (query) => {
    const response = await api.get('/students/search', { params: { query } });
    return response.data.data;
  },
  filter: async (filters) => {
    // Only send parameters that have a value to prevent backend 500 errors
    const params = Object.fromEntries(
      Object.entries(filters)
        .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : value])
        .filter(([_, value]) => value !== '' && value !== null && value !== undefined)
    );
    const response = await api.get('/students/filter', { params });
    return response.data.data;
  },
  getAllAdvisors: async () => {
    const response = await api.get('/advisors');
    return response.data.data;
  },
  getStudentDetails: async (id) => {
    try {
      const response = await api.get(`/students/${id}`);
      return response.data.data;
    } catch (err) {
      // Advisors may not use the coordinator/administrator route; they open advising students here.
      if (err?.response?.status !== 403) throw err;
      const response = await api.get(`/advisors/students/${id}/profile`);
      return response.data.data;
    }
  },
   getAdvisingStatus: async (id) => {
    const response = await api.get(`/students/advising-details/${id}`);
    return response.data.data;
  },
  assignAdvisor: async (studentId, advisorId) => {
    const response = await api.patch(`/students/${studentId}/advisor`, { advisorId });
    return response.data.data;
  },
  
  // In studentService.js
  getPendingSwapRequests: async () => {
    // There's no coordinator endpoint for swaps yet. We'll add it in step 2.
    try { return await api.get('/swaps'); } 
    catch { return { data: [] }; }
  },
  getPendingExitExamRequests: async () => {
    // Your server mounts this at /api/exit-exams
    try { return await api.get('/exit-exams'); } 
    catch { return { data: [] }; }
  },
  getPendingExtraHoursRequests: async () => {
    // Your server mounts this at /api/extra-hours
    try { return await api.get('/extra-hours'); } 
    catch { return { data: [] }; }
  },
  getPendingMandatoryRemovals: async () => {
    // Your server mounts this at /api/mandatory-courses
    try { return await api.get('/mandatory-courses'); } 
    catch { return { data: [] }; }
  },
  getPendingSlotChanges: async () => {
    // Your server mounts this at /api/slot-changes
    try { return await api.get('/slot-changes'); } 
    catch { return { data: [] }; }
  }
}; 
