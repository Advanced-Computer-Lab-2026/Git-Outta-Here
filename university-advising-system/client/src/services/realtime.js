import { io } from 'socket.io-client';
import { getAuthToken } from './authStorage';

/**
 * Req. 117 — Socket.IO connection for live notifications.
 *
 * The socket reuses the API's JWT and is only opened once the user is signed
 * in. `VITE_SOCKET_URL` is optional; by default we derive the origin from
 * `VITE_API_URL` (e.g. http://localhost:5000/api -> http://localhost:5000).
 */
const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';
const SOCKET_URL = import.meta.env?.VITE_SOCKET_URL || API_URL.replace(/\/api\/?$/, '');

let socket = null;

export function connectRealtime() {
  const token = getAuthToken();
  if (!token) return null;

  if (socket) {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
    return socket;
  }

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socket;
}

export function disconnectRealtime() {
  if (!socket) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
}

export function getRealtime() {
  return socket;
}
