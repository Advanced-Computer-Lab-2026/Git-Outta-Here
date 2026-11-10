import api from './api';

export const scheduleService = {

  getMySchedule: async (termId) => (await api.get(`/schedules/my?termId=${termId}`)).data,
  generateSchedule: async (data) => (await api.post('/schedules/generate', data)).data,

  // Req. 30 — assign/reassign a normal student to a schedule group (coordinator)
  assignGroup: async ({ studentId, studyGroup, term }) =>
    (await api.post('/schedules/assign-group', { studentId, studyGroup, term })).data,
  getNormalStudentsForAssign: async () => (await api.get('/schedules/normal-students')).data,
  bulkAssignGroup: async (data) => (await api.post('/schedules/bulk-assign', data)).data,

  // Req. 31 — weekly schedule for a specific student
  getWeeklySchedule: async (studentId) =>
    (await api.get(`/schedules/${studentId}/weekly`)).data,

  // Reqs 80, 81 — advising student accepts reviewed schedule -> Ready to Process
  acceptAdvisingSchedule: async (studentId) =>
    (await api.post(`/schedules/${encodeURIComponent(studentId)}/accept`)).data,
  
  // Req. 32 — registered courses + credit hours
  getRegisteredCourses: async (studentId) =>
    (await api.get(`/schedules/${studentId}/courses`)).data,

  // Req. 33 — slot details for one course
  getCourseSlots: async (studentId, courseCode) =>
    (await api.get(`/schedules/${studentId}/courses/${encodeURIComponent(courseCode)}`)).data,

  // Req. 34 — eligible swap groups
  getSwapEligibleGroups: async (studentId) =>
    (await api.get(`/schedules/${studentId}/swap-eligible-groups`)).data,

  getAvailableGroups: async (term) => (await api.get(`/schedules/available-groups?term=${term}`)).data,
  
  submitSlotChange: async (data) => (await api.post('/schedules/slots/request', data)).data,

  // Req. 38 & 39 — My Swaps
  getMySwapRequests: async () => (await api.get('/schedules/swaps/my')).data,
  withdrawSwapRequest: async (id) => (await api.patch(`/schedules/swaps/${id}/withdraw`)).data,

  // Req. 40, 41, 42 — My Slots
  getMySlotRequests: async () => (await api.get('/schedules/slots/my')).data,
  withdrawSlotRequest: async (id) => (await api.patch(`/schedules/slots/${id}/withdraw`)).data,

  // ==========================================
  // NEW: Req. 35, 36, 37 (SWAP REQUESTS)
  // ==========================================
  createSwapRequest: async (data) => (await api.post('/schedules/swaps', data)).data,
  getEligibleOpenSwaps: async () => (await api.get('/schedules/swaps/eligible')).data,
  completeSwapRequest: async (id) => (await api.patch(`/schedules/swaps/${id}/complete`)).data,

};