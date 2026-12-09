import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'mini_talabat_chef_token';

export const chefTokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY) || '',
  set: (token) => {
    if (token) localStorage.setItem(TOKEN_KEY, token.trim());
    else localStorage.removeItem(TOKEN_KEY);
  },
};

const chefHttp = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

chefHttp.interceptors.request.use((config) => {
  const token = chefTokenStorage.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const chefOrderService = {
  getMyOutlet: () => chefHttp.get('/food-orders/chef/outlet'),
  addMenuItem: (payload) => chefHttp.post('/food-orders/chef/menu', payload),
  updateMenuItem: (itemId, payload) => chefHttp.patch(`/food-orders/chef/menu/${itemId}`, payload),
  getIncomingOrders: (params = {}) => chefHttp.get('/food-orders/chef/orders', { params }),
  updateOrderStatus: (orderId, payload) => chefHttp.patch(`/food-orders/chef/orders/${orderId}/status`, payload),
  deleteMenuItem: (itemId) => chefHttp.delete(`/food-orders/chef/menu/${itemId}`),
  // Optional: sign in via existing /api/auth/login if logging in with email/password
  login: (credentials) => chefHttp.post('/auth/login', credentials),
};

export const chefNotificationService = {
  list: (params = {}) => chefHttp.get('/notifications', { params }),
  markRead: (id) => chefHttp.patch(`/notifications/${encodeURIComponent(id)}/read`),
  markAllRead: () => chefHttp.post('/notifications/read-all'),
};

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '');