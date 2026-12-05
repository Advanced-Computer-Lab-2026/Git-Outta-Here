// Starts one in-memory MongoDB for the whole run and seeds a template database with server/seed/seed.js.
// Every test file then gets its own copy of that template (see perFile.js), so no test touches real data.
// It runs as a one-node replica set because wallet payments use MongoDB transactions (Req. 91),
// which a standalone server refuses. Atlas, used in development, is already a replica set.
const path = require('path');
const { spawn } = require('child_process');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const SERVER_DIR = path.resolve(__dirname, '..', '..', 'server');

module.exports = async () => {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  // getUri() ends with "/?replicaSet=<name>"; split it so perFile.js can put a database name between the two parts.
  const [base, query] = replSet.getUri().split('/?');
  const host = `${base}/`; // mongodb://127.0.0.1:<port>/
  const options = query ? `?${query}` : '';
  const templateUri = `${host}seed_template${options}`;

  const exitCode = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['seed/seed.js'], {
      cwd: SERVER_DIR,
      env: { ...process.env, MONGO_URI: templateUri, NODE_ENV: 'development', GMAIL_USER: '', GMAIL_APP_PASSWORD: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' },
      stdio: 'ignore',
    });
    child.on('close', resolve);
  });
  if (exitCode !== 0) {
    await replSet.stop();
    throw new Error(`Seeding the template database failed (exit code ${exitCode})`);
  }

  global.__MONGOD__ = replSet;
  process.env.TEST_MONGO_BASE = host;
  process.env.TEST_MONGO_OPTIONS = options;
};
