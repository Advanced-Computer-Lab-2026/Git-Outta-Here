import api from './api';
import { getAuthToken } from './authStorage';

export const paymentService = {
  initiatePayment: async (data) => (await api.post('/payments/charge', data)).data,
  verifyPayment: async (paymentId) => (await api.get(`/payments/verify/${paymentId}`)).data,
  downloadReceiptPDF: async (paymentId, fallbackName) => {
    const token = getAuthToken();
    const res = await fetch(`/api/payments/${paymentId}/pdf`, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || 'Failed to download payment receipt PDF');
    }

    const disposition = res.headers.get('content-disposition');
    let filename = fallbackName || `Payment_Receipt_${paymentId}.pdf`;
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

export default paymentService;
