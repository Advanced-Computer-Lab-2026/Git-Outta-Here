import api from './api';

export const extraHoursService = {
  submitRequest: async (data) => (await api.post('/extra-hours', data)).data,
  getMyRequests: async () => (await api.get('/extra-hours/my')).data,
  getRequestById: async (id) => (await api.get(`/extra-hours/${id}`)).data,
  chooseSettlement: async (id, choice) => (await api.post(`/extra-hours/${id}/settlement-choice`, { choice })).data,
  payRequest: async (id, paymentData) => (await api.post(`/extra-hours/${id}/pay`, paymentData)).data,
  getFinancialRecords: async () => (await api.get('/extra-hours/financials')).data,
  cancelRequest: async (id, reason) => (await api.patch(`/extra-hours/${id}/cancel`, { reason })).data,
  refundOrCancelRecord: async (id) => {
    return (await api.post(`/extra-hours/${id}/refund`)).data;
  }
};

export default extraHoursService;
