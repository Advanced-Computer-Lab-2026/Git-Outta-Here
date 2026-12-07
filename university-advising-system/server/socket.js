// Requirements: 117 — real-time notifications

/**
 * Req. 117 — realtime notification delivery (Socket.IO).
 *
 * The REST endpoints remain the source of truth; this layer only mirrors newly
 * created notifications to the signed-in student so the bell updates without a
 * refresh.
 *
 * Authentication reuses the same JWT as the HTTP API: the client passes it in
 * the Socket.IO handshake (`auth.token`). Each socket joins a private room
 * named `user:<userId>`, so a broadcast can never leak across accounts.
 *
 * `socket.io` is required lazily so the API still boots (and tests still run)
 * before the optional dependency is installed.
 */

const jwt = require('jsonwebtoken');
const config = require('./config/env');

let io = null;

const roomFor = (userId) => `user:${userId}`;

function getAllowedSocketOrigins() {
  return Array.from(
    new Set([
      config.CLIENT_URL,
      config.CHEF_URL,
    ].filter(Boolean))
  );
}

function initRealtime(httpServer) {
  const { Server } = require('socket.io');

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (getAllowedSocketOrigins().includes(origin)) return callback(null, true);
        return callback(new Error(`Socket origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = jwt.verify(token, config.JWT_SECRET);
      const userId = payload.id || payload._id || payload.userId;
      if (!userId) return next(new Error('Token does not identify a user'));
      socket.userId = String(userId);
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(roomFor(socket.userId));
    socket.emit('ready', { userId: socket.userId });
  });

  return io;
}

/** Push an event to one user's private room. No-op while realtime is offline. */
function emitToUser(userId, event, payload) {
  if (!io || !userId) return false;
  io.to(roomFor(userId)).emit(event, payload);
  return true;
}

function getRealtime() {
  return io;
}

function closeRealtime() {
  if (!io) return;
  io.close();
  io = null;
}

module.exports = { initRealtime, emitToUser, getRealtime, closeRealtime, roomFor };
