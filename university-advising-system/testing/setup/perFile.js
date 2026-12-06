// Runs before every test file: points the app at a private copy of the seeded template database.
// MONGO_URI must be set synchronously because test files read config.MONGO_URI when they are required.
const crypto = require('crypto');
const { MongoClient } = require('mongodb');

const base = process.env.TEST_MONGO_BASE;
const options = process.env.TEST_MONGO_OPTIONS || ''; // e.g. ?replicaSet=<name>, see globalSetup.js
const testPath = expect.getState().testPath || 'unknown';
const dbName = `t_${crypto.createHash('md5').update(testPath).digest('hex').slice(0, 12)}`;

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = `${base}${dbName}${options}`;
process.env.JWT_SECRET = 'test-secret';
process.env.GMAIL_USER = ''; // force the console fallback: tests never send mail
process.env.GMAIL_APP_PASSWORD = '';
process.env.RESEND_API_KEY = '';
// Tests never reach Google either: a test that needs the calendar sets fake keys and mocks fetch.
process.env.GOOGLE_CLIENT_ID = '';
process.env.GOOGLE_CLIENT_SECRET = '';
process.env.GOOGLE_REDIRECT_URI = '';

let client;

beforeAll(async () => {
  client = new MongoClient(`${base}${options}`);
  await client.connect();
  const source = client.db('seed_template');
  const target = client.db(dbName);
  await target.dropDatabase();
  const collections = await source.listCollections().toArray();
  for (const { name } of collections) {
    if (name.startsWith('system.')) continue;
    const docs = await source.collection(name).find({}).toArray();
    if (docs.length) await target.collection(name).insertMany(docs);
  }
});

afterAll(async () => {
  if (client) {
    await client.db(dbName).dropDatabase().catch(() => {});
    await client.close();
  }
});
