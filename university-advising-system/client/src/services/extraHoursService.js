import api from './api';
import { getAuthToken } from './authStorage';

export const extraHoursService = {
  submitRequest: async (data) => (await api.post('/extra-hours', data)).data,
  // Req. 83: how many extra hours may still be requested for a student in a term (the server's rule).
  // With requestId, the limit that applies to deciding that request.
  getLimit: async (params) => (await api.get('/extra-hours/limit', { params })).data?.data || null,
  getMyRequests: async () => (await api.get('/extra-hours/my')).data,
  getRequestById: async (id) => (await api.get(`/extra-hours/${id}`)).data,
  chooseSettlement: async (id, choice) => (await api.post(`/extra-hours/${id}/settlement-choice`, { choice })).data,
  payRequest: async (id, paymentData) => (await api.post(`/extra-hours/${id}/pay`, paymentData)).data,
  // Req. 91 / 93: Stripe Checkout (test mode). createCheckout returns the Stripe page link; a new call retries.
  createCheckout: async (id) => (await api.post(`/extra-hours/${id}/checkout`)).data,
  confirmCheckout: async (sessionId) => (await api.get(`/extra-hours/checkout/${encodeURIComponent(sessionId)}/confirm`)).data,
  getFinancialRecords: async () => (await api.get('/extra-hours/financials')).data,
  cancelRequest: async (id, reason) => (await api.patch(`/extra-hours/${id}/cancel`, { reason })).data,
  // Req. 102: reverses a paid or deferred request; an approved one is cancelled in the same call (reason optional).
  refundOrCancelRecord: async (id, reason) => {
    return (await api.post(`/extra-hours/${id}/refund`, reason ? { reason } : {})).data;
  },
  // Req. 94: View settlement document metadata (Paid Receipt or Deferral Confirmation)
  getSettlementDocument: async (id) => (await api.get(`/extra-hours/${id}/document`)).data,
  // Req. 95: View status and decision history of an extra-hours request
  getRequestHistory: async (id) => (await api.get(`/extra-hours/${id}/history`)).data,
  // Req. 96: Advisor withdraw extra-hours request before coordinator approval
  withdrawRequest: async (id, reason) => (await api.put(`/extra-hours/${id}/withdraw`, { reason })).data,
  // Req. 97: Advising Student view extra-hours payment and deferred-charge history
  getMySettlements: async () => (await api.get('/extra-hours/my/settlements')).data,
  // Req. 94: Download official PDF. For a refunded request, documentKind picks 'refund' (the refund record,
  // the server's default) or 'receipt' (the receipt of the original payment).
  downloadSettlementDocumentPDF: async (id, fallbackName, documentKind) => {
    const token = getAuthToken();
    const query = documentKind ? `?document=${encodeURIComponent(documentKind)}` : '';
    const res = await fetch(`/api/extra-hours/${id}/document/pdf${query}`, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || 'Failed to download document PDF');
    }

    const disposition = res.headers.get('content-disposition');
    let filename = fallbackName || `Document_${id}.pdf`;
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename="?([^"]+)"?/);
      if (match && match[1]) filename = match[1];
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return filename;
  }
};

export default extraHoursService;
