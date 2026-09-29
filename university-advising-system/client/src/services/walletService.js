import api from './api';

export const walletService = {
  getBalance: async () => (await api.get('/wallet/balance')).data,
  getTransactions: async () => (await api.get('/wallet/transactions')).data,
};
