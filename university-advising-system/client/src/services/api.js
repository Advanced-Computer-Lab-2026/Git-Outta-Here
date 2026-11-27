import axios from 'axios';
import { getAuthToken } from './authStorage';
import { notifyRequestStart, notifyRequestEnd } from '../context/LoadingContext';

const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

console.log('API Base URL:', import.meta.env?.VITE_API_URL);

api.interceptors.request.use(
  (config) => {
    if (!config.silent) {
      notifyRequestStart();
    }
    const token = getAuthToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    if (!error?.config?.silent) {
      notifyRequestEnd();
    }
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    if (!response.config?.silent) {
      notifyRequestEnd();
    }
    return response;
  },
  (error) => {
    if (!error?.config?.silent) {
      notifyRequestEnd();
    }
    return Promise.reject(error);
  }
);

export default api;