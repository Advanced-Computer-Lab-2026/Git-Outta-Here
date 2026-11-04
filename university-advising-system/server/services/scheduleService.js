import api from './api'; // 👈 THIS LINE MUST BE HERE

class ScheduleService {
  async execute(params) {
    return { success: true, timestamp: new Date().toISOString() };
  }

  getWeeklySchedule(studentId) { return api.get(`/schedules/${studentId}/weekly`); }
  getRegisteredCourses(studentId) { return api.get(`/schedules/${studentId}/courses`); }
  getCourseSlots(studentId, courseCode) { return api.get(`/schedules/${studentId}/courses/${courseCode}`); }
  getSwapEligibleGroups(studentId) { return api.get(`/schedules/${studentId}/swap-eligible-groups`); }
  
  getMySwapRequests() { return api.get('/schedules/swaps/my'); }
  withdrawSwapRequest(id) { return api.patch(`/schedules/swaps/${id}/withdraw`); }
  getMySlotRequests() { return api.get('/schedules/slots/my'); }
  submitSlotChange(data) { return api.post('/schedules/slots/request', data); }
  withdrawSlotRequest(id) { return api.patch(`/schedules/slots/${id}/withdraw`); }

  // NEW: Reqs 35, 36, 37
  createSwapRequest(data) { return api.post('/schedules/swaps', data); }
  getEligibleOpenSwaps() { return api.get('/schedules/swaps/eligible'); }
  completeSwapRequest(id) { return api.patch(`/schedules/swaps/${id}/complete`); }
}

export const scheduleService = new ScheduleService();