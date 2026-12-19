process.env.NODE_ENV = 'test';
process.env.DB_MODE = 'mongodb';

const assert = require('assert');
const http = require('http');
const config = require('../config/env');
const { connectMongo, closeMongo } = require('../database/mongo');
const { seedMongo } = require('../database/seedMongo');
const { createMinimalPdfBuffer } = require('../database/seed');
const { ensureDirectories } = require('../services/fileService');
const app = require('../app');

let mongod;
let server;
let baseUrl;
let passed = 0;
let failed = 0;

const test = async (name, fn) => {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
  }
};

const api = async (method, urlPath, { token, body, formData } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, { method, headers, body: payload });
  const contentType = res.headers.get('content-type') || '';
  let data = null;
  if (res.status !== 204) {
    data = contentType.includes('application/json') ? await res.json() : await res.text();
  }
  return { status: res.status, headers: res.headers, data };
};

const runSuite = async () => {
  await ensureDirectories();
  config.dbMode = 'mongodb';

  if (process.env.MONGODB_URI) {
    config.mongodbUri = process.env.MONGODB_URI;
  } else {
    try {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      mongod = await MongoMemoryServer.create();
      config.mongodbUri = mongod.getUri();
    } catch {
      console.error(
        'No MONGODB_URI provided and mongodb-memory-server is not installed.\n' +
          'Run with: MONGODB_URI=mongodb://127.0.0.1:27017/lg7_test npm run test:mongo\n' +
          'or install mongodb-memory-server as a devDependency.'
      );
      process.exit(1);
    }
  }

  await connectMongo(config.mongodbUri);
  await seedMongo({ keepConnection: true });

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  console.log(`\nRunning Phase 2 (MongoDB + Mongoose) API Test Suite on ${baseUrl}\n`);

  let chairToken;
  let author1Token;
  let author2Token;
  let reviewer1Token;
  let createdTrackId;
  let submittedPaperId;
  let assignmentId;
  let reviewId;
  let decisionId;
  const runId = Date.now();
  const testEmail = `mauthor_${runId}@mongo.edu`;
  const testTrackName = `Cloud Native ${runId}`;

  await test('GET /api/health reports mongodb mode', async () => {
    const res = await api('GET', '/api/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.data.dbMode, 'mongodb');
  });

  await test('Auth register, duplicate email (409), chair blocked (403), login', async () => {
    const blocked = await api('POST', '/api/auth/register', {
      body: { name: 'Bad Chair', email: 'bad@mongo.edu', password: 'Password@1', role: 'chair' },
    });
    assert.strictEqual(blocked.status, 403);

    const reg = await api('POST', '/api/auth/register', {
      body: { name: 'Mongo Author', email: testEmail, password: 'Password@1', role: 'author' },
    });
    assert.strictEqual(reg.status, 201);
    assert.strictEqual(reg.data.data.user.password_hash, undefined);

    const dup = await api('POST', '/api/auth/register', {
      body: { name: 'Mongo Author', email: testEmail, password: 'Password@1', role: 'author' },
    });
    assert.strictEqual(dup.status, 409);

    chairToken = (await api('POST', '/api/auth/login', { body: { email: 'chair@conference.edu', password: 'Chair@123' } })).data.data.token;
    author1Token = (await api('POST', '/api/auth/login', { body: { email: 'author1@conference.edu', password: 'Author@123' } })).data.data.token;
    author2Token = (await api('POST', '/api/auth/login', { body: { email: 'author2@conference.edu', password: 'Author@123' } })).data.data.token;
    reviewer1Token = (await api('POST', '/api/auth/login', { body: { email: 'reviewer1@conference.edu', password: 'Reviewer@123' } })).data.data.token;
  });

  await test('Track CRUD with Mongoose validation & duplicate prevention', async () => {
    const c = await api('POST', '/api/tracks', {
      token: chairToken,
      body: { track_name: testTrackName, description: 'Kubernetes and serverless architectures' },
    });
    assert.strictEqual(c.status, 201);
    createdTrackId = c.data.data.id;

    const dup = await api('POST', '/api/tracks', {
      token: chairToken,
      body: { track_name: testTrackName.toLowerCase(), description: 'Duplicate' },
    });
    assert.strictEqual(dup.status, 409);

    const list = await api('GET', '/api/tracks');
    assert.strictEqual(list.status, 200);
    assert.ok(list.data.data.length >= 5);
  });

  await test('Paper submission, populate() fields, author isolation, PDF download', async () => {
    const fd = new FormData();
    fd.append('title', 'Serverless Cold-Start Optimization for ML APIs');
    fd.append('abstract', 'We present a snapshot-restoration strategy reducing cold-start latencies for Python ML inference containers by 61 percent.');
    fd.append('keywords', 'serverless, machine learning, cloud native');
    fd.append('track_id', createdTrackId);
    fd.append('pdf', new Blob([createMinimalPdfBuffer('Serverless ML', 'MGO-TEST')], { type: 'application/pdf' }), 'serverless_ml.pdf');

    const res = await api('POST', '/api/papers', { token: author1Token, formData: fd });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.data.track_name, testTrackName);
    assert.strictEqual(res.data.data.author_name, 'Sasidhar Reddy');
    submittedPaperId = res.data.data.id;

    const otherAuthor = await api('GET', `/api/papers/${submittedPaperId}`, { token: author2Token });
    assert.strictEqual(otherAuthor.status, 403);

    const dl = await api('GET', `/api/papers/${submittedPaperId}/pdf`, { token: author1Token });
    assert.strictEqual(dl.status, 200);
  });

  await test('Assignment, blind review populate(), review CRUD, and decision lifecycle', async () => {
    const reviewers = await api('GET', '/api/auth/reviewers', { token: chairToken });
    const rev1 = reviewers.data.data.find((u) => u.email === 'reviewer1@conference.edu');

    const assign = await api('POST', '/api/assignments', {
      token: chairToken,
      body: { paper_id: submittedPaperId, reviewer_id: rev1.id },
    });
    assert.strictEqual(assign.status, 201);
    assignmentId = assign.data.data.id;

    const blind = await api('GET', `/api/papers/${submittedPaperId}`, { token: reviewer1Token });
    assert.strictEqual(blind.status, 200);
    assert.strictEqual(blind.data.data.author_id, undefined);
    assert.strictEqual(blind.data.data.author_name, undefined);
    assert.strictEqual(blind.data.data.author_email, undefined);

    const badScore = await api('POST', '/api/reviews', {
      token: reviewer1Token,
      body: { assignment_id: assignmentId, score: 15, comments: 'Invalid score test comment.', recommendation: 'accept' },
    });
    assert.strictEqual(badScore.status, 400);

    const rev = await api('POST', '/api/reviews', {
      token: reviewer1Token,
      body: {
        assignment_id: assignmentId,
        score: 9,
        comments: 'Impressive snapshot latency improvements with rigorous cloud evaluation.',
        recommendation: 'strong_accept',
      },
    });
    assert.strictEqual(rev.status, 201);
    reviewId = rev.data.data.id;

    const dec = await api('POST', '/api/decisions', {
      token: chairToken,
      body: { paper_id: submittedPaperId, decision: 'accepted', remarks: 'Outstanding work.' },
    });
    assert.strictEqual(dec.status, 201);
    decisionId = dec.data.data.id;

    const authorDec = await api('GET', `/api/decisions/paper/${submittedPaperId}`, { token: author1Token });
    assert.strictEqual(authorDec.status, 200);
    assert.strictEqual(authorDec.data.data.decision, 'accepted');
  });

  await test('GET /papers supports combined search + track + decision + averageScore sort + pagination', async () => {
    const res = await api(
      'GET',
      '/papers?search=machine&track=AI&decision=accepted&sort=averageScore&order=desc&page=1&limit=10',
      { token: chairToken }
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.data.length, 1);
    assert.strictEqual(res.data.data[0].track_name, 'AI');
    assert.strictEqual(res.data.data[0].decision, 'accepted');
    assert.strictEqual(res.data.data[0].average_score, 9);

    const sorted = await api('GET', '/papers?sort=averageScore&order=desc&page=1&limit=3', { token: chairToken });
    assert.strictEqual(sorted.status, 200);
    assert.strictEqual(sorted.data.data.length, 3);
    assert.ok(sorted.data.data[0].average_score >= sorted.data.data[1].average_score);
  });

  await test('Mongoose cursor stream CSV report generates ranked CSV', async () => {
    const res = await api('GET', '/api/reports/ranked-csv?format=json', { token: chairToken });
    assert.strictEqual(res.status, 200);
    const ranks = res.data.data.rankings;
    assert.ok(ranks.length >= 6);
    for (let i = 1; i < ranks.length; i += 1) {
      assert.ok(ranks[i - 1].average_score >= ranks[i].average_score);
    }

    const csv = await api('GET', '/api/reports/ranked-csv', { token: chairToken });
    assert.strictEqual(csv.status, 200);
    assert.ok(csv.data.startsWith('rank,paper_id,title,track_name,review_count,average_score'));
  });

  await test('Unknown/invalid ObjectId returns 404 and cleanup removes created docs', async () => {
    const miss = await api('GET', '/api/papers/not-a-valid-id', { token: chairToken });
    assert.strictEqual(miss.status, 404);

    assert.strictEqual((await api('DELETE', `/api/decisions/${decisionId}`, { token: chairToken })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/reviews/${reviewId}`, { token: reviewer1Token })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/assignments/${assignmentId}`, { token: chairToken })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/papers/${submittedPaperId}`, { token: author1Token })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/tracks/${createdTrackId}`, { token: chairToken })).status, 204);
  });

  // Remove the temporary test user created during this run
  const User = require('../models/User');
  await User.deleteOne({ email: testEmail });

  await new Promise((resolve) => server.close(resolve));
  await closeMongo();
  if (mongod) await mongod.stop();

  console.log(`\nPhase 2 (MongoDB) Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
};

runSuite().catch((err) => {
  console.error('Fatal MongoDB test suite error:', err);
  process.exit(1);
});
