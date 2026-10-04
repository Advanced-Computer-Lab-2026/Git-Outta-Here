const http = require('http');
const assert = require('assert');

const PORT = 4000;
const HOST = 'localhost';
const BASE_URL = `http://${HOST}:${PORT}`;

async function request(path, method, body, token = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: HOST,
      port: PORT,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          body: data ? JSON.parse(data) : {},
        });
      });
    });

    req.on('error', (err) => reject(err));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🚀 Starting Course Offerings CRUD Tests (Req 22-27)...\n');

  try {
    // 1. Authenticate first to get a token
    console.log('🔐 Authenticating as Administrator...');
    const loginRes = await request('/api/auth/login', 'POST', {
      email: 'albus.dumbledore@guc.edu.eg',
      password: 'admin123'
    });

    if (loginRes.status !== 200) {
      throw new Error(`Authentication failed with status ${loginRes.status}: ${JSON.stringify(loginRes.body)}`);
    }
    const token = loginRes.body.data.token;
    console.log('✅ Authenticated successfully\n');

    // Note: These tests assume existing Course and AcademicTerm IDs in the database.
    // Using real IDs from seed data for a realistic test.

const TEST_COURSE_ID = '6ac226a903eacd411f666f82'; // ELCT301

const TEST_TERM_ID = '6abf8000c872370a0ea11700'; // Winter 2026

console.log('--- Requirement 22: Create Offering & Slots ---');

console.log('Test 22.1: Create valid offering...');

const createPayload = {
  courseId: TEST_COURSE_ID,
  termId: TEST_TERM_ID,
  instructors: ['Dr. Ahmed'],
  eligibleGroups: [{ major: 'BOTH', semester: 3 }],
  slots: [
    {
      type: 'lecture',
      groupNumber: 1,
      day: 'Monday',
      startTime: '08:00',
      endTime: '10:00',
      room: 'R101',
      maxCapacity: 50
    },
    {
      type: 'tutorial',
      groupNumber: 1,
      day: 'Tuesday',
      startTime: '10:00',
      endTime: '12:00',
      room: 'T101',
      maxCapacity: 25
    }
  ]
};
    const resCreate = await request('/api/offerings', 'POST', createPayload, token);

if (resCreate.status === 201) {
  console.log('✅ Passed');
} else {
  console.log(`❌ Failed: Received status ${resCreate.status}`);
  console.log('Error response:', JSON.stringify(resCreate.body, null, 2));
}

    console.log('\n--- Requirement 23: View Offerings ---');
    console.log('Test 23.1: List offerings for term...');
    const resList = await request(`/api/offerings?termId=${TEST_TERM_ID}`, 'GET', null, token);
    if (resList.status === 200) {
      console.log('✅ Passed');
    } else {
      console.log(`❌ Failed: Received status ${resList.status}`);
    }

    console.log('\n--- Requirement 25: Update Offering/Slots ---');
    // This would require a real ID from a successful create
    if (resCreate.status === 201) {
      const offeringId = resCreate.body.data._id;
      const slotId = resCreate.body.data.slots[0]._id;

      console.log('Test 25.1: Update offering instructors...');
      const resUpdateOff = await request(`/api/offerings/${offeringId}`, 'PUT', { instructors: ['Dr. Ahmed', 'Dr. Sarah'] }, token);
      assert.strictEqual(resUpdateOff.status, 200);
      console.log('✅ Passed');

      console.log('Test 25.2: Update slot capacity (Valid)...');
      const resUpdateSlot = await request(`/api/offerings/${offeringId}/slots/${slotId}`, 'PUT', { maxCapacity: 60 }, token);
      assert.strictEqual(resUpdateSlot.status, 200);
      console.log('✅ Passed');
    } else {
      console.log('⚠️ Skipping update tests due to failed creation');
    }

    console.log('\n--- Requirement 26: Delete Offering/Slots ---');
    if (resCreate.status === 201) {
      const offeringId = resCreate.body.data._id;
      console.log('Test 26.1: Delete offering...');
      const resDelete = await request(`/api/offerings/${offeringId}`, 'DELETE', null, token);
      assert.strictEqual(resDelete.status, 200);
      console.log('✅ Passed');
    } else {
      console.log('⚠️ Skipping delete tests due to failed creation');
    }

    console.log('--- Requirement 27: Publish/Unpublish ---');
console.log('Test 27.1: Create offering for publish test...');

const publishPayload = {
  courseId: TEST_COURSE_ID,
  termId: TEST_TERM_ID,
  instructors: ['Dr. Ahmed'],
  eligibleGroups: [{ major: 'BOTH', semester: 3 }],
  slots: [
    {
      type: 'lecture',
      groupNumber: 1,
      day: 'Wednesday',
      startTime: '08:00',
      endTime: '10:00',
      room: 'R102',
      maxCapacity: 50
    }
  ]
};

const resPublishCreate = await request(
  '/api/offerings',
  'POST',
  publishPayload,
  token
);

if (resPublishCreate.status === 201) {
  const publishOfferingId = resPublishCreate.body.data._id;

  // Publish
  console.log('Test 27.2: Publish offering...');

  const resPub = await request(
    `/api/offerings/${publishOfferingId}/publish`,
    'PATCH',
    { status: 'published' },
    token
  );

  console.log('Publish response:', JSON.stringify(resPub.body, null, 2));

  assert.strictEqual(resPub.status, 200);
  console.log('✅ Publish Passed');

  // Unpublish
  console.log('Test 27.3: Unpublish offering...');

  const resUnpub = await request(
    `/api/offerings/${publishOfferingId}/publish`,
    'PATCH',
    { status: 'draft' },
    token
  );

  console.log('Unpublish response:', JSON.stringify(resUnpub.body, null, 2));

  assert.strictEqual(resUnpub.status, 200);
  console.log('✅ Unpublish Passed');

} else {
  console.log('❌ Failed to create offering for publish/unpublish test');
  console.log(
    'Response:',
    JSON.stringify(resPublishCreate.body, null, 2)
  );
}

    console.log('\n✨ Finished Offering CRUD tests!');

  } catch (error) {
    console.error('\n❌ Test Failed:');
    console.error(error);
    process.exit(1);
  }
}

runTests();
