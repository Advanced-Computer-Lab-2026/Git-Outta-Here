// Starts one in-memory MongoDB for the whole run and seeds a template database with server/seed/seed.js.
// Every test file then gets its own copy of that template (see perFile.js), so no test touches real data.
const path = require('path');
const { spawn } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');

const SERVER_DIR = path.resolve(__dirname, '..', '..', 'server');

module.exports = async () => {
  const mongod = await MongoMemoryServer.create();
  const base = mongod.getUri(); // mongodb://127.0.0.1:<port>/
  const templateUri = `${base}seed_template`;

  const exitCode = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['seed/seed.js'], {
      cwd: SERVER_DIR,
      env: { ...process.env, MONGO_URI: templateUri, NODE_ENV: 'development', GMAIL_USER: '', GMAIL_APP_PASSWORD: '' },
      stdio: 'ignore',
    });
    child.on('close', resolve);
  });
  if (exitCode !== 0) {
    await mongod.stop();
    throw new Error(`Seeding the template database failed (exit code ${exitCode})`);
  }

  global.__MONGOD__ = mongod;
  process.env.TEST_MONGO_BASE = base;
};
