// Requirements: 1, 10 — JWT authentication; a deactivated account loses access immediately

const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authorization token missing or invalid' });
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Session expired or token invalid' });
  }

  try {
    const user = await User.findById(decoded.id).select('status').lean();
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, message: 'Account is deactivated or no longer exists' });
    }
  } catch (err) {
    return next(err);
  }

  req.user = decoded;
  next();
};

module.exports = authMiddleware;
