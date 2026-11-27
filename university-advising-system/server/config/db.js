// Requirements: none — database connection

const mongoose = require('mongoose');
const config = require('./env');
const dns = require('dns');
const net = require('net');
if (dns.setDefaultResultOrder) dns.setDefaultResultOrder('ipv4first');
if (net.setDefaultAutoSelectFamily) net.setDefaultAutoSelectFamily(false);

const connectDB = async (retryCount = 0) => {
  try {
    const conn = await mongoose.connect(config.MONGO_URI, {
      family: 4,
      serverSelectionTimeoutMS: 30000,
      connectTimeoutMS: 30000,
      maxPoolSize: 5,
      minPoolSize: 0,
      maxConnecting: 1,
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    // Course slots used to allow one slot per type per group (a unique index). Sync drops that old index on
    // databases created before the rule changed, so a group can hold its full number of slots.
    try {
      await require('../models/CourseSlot').syncIndexes();
    } catch (indexError) {
      console.error(`Course slot index sync failed: ${indexError.message}`);
    }
  } catch (error) {
    console.error(`Database Connection Error: ${error.message}. Retrying in 2 seconds... (attempt ${retryCount + 1})`);
    setTimeout(() => connectDB(retryCount + 1), 2000);
  }
};

module.exports = connectDB;
