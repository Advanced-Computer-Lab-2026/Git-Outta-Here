import api from './api';

export const extraHoursService = {
  submitRequest: async (data) => (await api.post('/extra-hours', data)).data,
  getMyRequests: async () => (await api.get('/extra-hours/my')).data,
  getFinancialRecords: async () => (await api.get('/extra-hours/financials')).data,
  refundOrCancelRecord: async (id) => {
    return (await api.post(`/extra-hours/${id}/refund`)).data;
  }
};
