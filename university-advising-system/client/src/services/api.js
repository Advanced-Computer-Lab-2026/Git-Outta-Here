import axios from 'axios';

// Backend runs on PORT=4000 (see server/.env). The previous default of 5000
// pointed at a port nothing listens on, so every request failed at the network
// layer and the login form showed its generic "Authentication failed" fallback
// instead of the server's real error message.
const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || 'http://localhost:4000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
