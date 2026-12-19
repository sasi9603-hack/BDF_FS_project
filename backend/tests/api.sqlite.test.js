process.env.NODE_ENV = 'test';
process.env.DB_MODE = 'sqlite';

const assert = require('assert');
const fs = require('fs/promises');
const path = require('path');
const http = require('http');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { connectSQLite, closeSQLite } = require('../database/sqlite');
const { seedSQLite, createMinimalPdfBuffer } = require('../database/seed');
const { ensureDirectories, safeDeleteFile } = require('../services/fileService');
const app = require('../app');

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
  const tempDbPath = path.join(__dirname, 'test_phase1.sqlite');
  await safeDeleteFile(tempDbPath);
  config.sqliteDbPath = tempDbPath;

  // Seed fresh test DB
  await seedSQLite();
  await connectSQLite();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  console.log(`\nRunning Phase 1 (SQLite) API Test Suite on ${baseUrl}\n`);

  let chairToken;
  let author1Token;
  let author2Token;
  let reviewer1Token;
  let reviewer3Token;
  let createdTrackId;
  let submittedPaperId;
  let assignmentId;
  let reviewId;
  let decisionId;

  await test('GET /api/health returns 200', async () => {
    const res = await api('GET', '/api/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.success, true);
  });

  await test('POST /api/auth/register blocks chair self-registration (403)', async () => {
    const res = await api('POST', '/api/auth/register', {
      body: { name: 'Rogue Chair', email: 'rogue@test.edu', password: 'Password@1', role: 'chair' },
    });
    assert.strictEqual(res.status, 403);
  });

  await test('POST /api/auth/register rejects invalid email (400)', async () => {
    const res = await api('POST', '/api/auth/register', {
      body: { name: 'Bad', email: 'not-an-email', password: '123' },
    });
    assert.strictEqual(res.status, 400);
    assert.ok(Array.isArray(res.data.errors));
  });

  await test('POST /api/auth/register creates author and rejects duplicate (201 -> 409)', async () => {
    const res1 = await api('POST', '/api/auth/register', {
      body: { name: 'Test Author', email: 'newauthor@test.edu', password: 'Password@1', role: 'author' },
    });
    assert.strictEqual(res1.status, 201);
    assert.ok(res1.data.data.token);
    assert.strictEqual(res1.data.data.user.password_hash, undefined);

    const res2 = await api('POST', '/api/auth/register', {
      body: { name: 'Test Author', email: 'newauthor@test.edu', password: 'Password@1', role: 'author' },
    });
    assert.strictEqual(res2.status, 409);
  });

  await test('Login succeeds for chair, authors, reviewers & fails on wrong password (401)', async () => {
    const bad = await api('POST', '/api/auth/login', {
      body: { email: 'chair@conference.edu', password: 'WrongPassword' },
    });
    assert.strictEqual(bad.status, 401);

    const c = await api('POST', '/api/auth/login', { body: { email: 'chair@conference.edu', password: 'Chair@123' } });
    const a1 = await api('POST', '/api/auth/login', { body: { email: 'author1@conference.edu', password: 'Author@123' } });
    const a2 = await api('POST', '/api/auth/login', { body: { email: 'author2@conference.edu', password: 'Author@123' } });
    const r1 = await api('POST', '/api/auth/login', { body: { email: 'reviewer1@conference.edu', password: 'Reviewer@123' } });
    const r3 = await api('POST', '/api/auth/login', { body: { email: 'reviewer3@conference.edu', password: 'Reviewer@123' } });

    assert.strictEqual(c.status, 200);
    chairToken = c.data.data.token;
    author1Token = a1.data.data.token;
    author2Token = a2.data.data.token;
    reviewer1Token = r1.data.data.token;
    reviewer3Token = r3.data.data.token;
  });

  await test('Missing & expired JWT tokens are rejected (401)', async () => {
    const noTok = await api('GET', '/api/papers');
    assert.strictEqual(noTok.status, 401);

    const expired = jwt.sign({ id: 1, role: 'chair', email: 'chair@conference.edu' }, config.jwtSecret, {
      expiresIn: -10,
    });
    const expRes = await api('GET', '/api/papers', { token: expired });
    assert.strictEqual(expRes.status, 401);
    assert.match(expRes.data.message, /expired/i);
  });

  await test('Track CRUD enforces chair authorization and returns 201/409/200/204', async () => {
    const forbidden = await api('POST', '/api/tracks', {
      token: author1Token,
      body: { track_name: 'Robotics', description: 'Autonomous robots' },
    });
    assert.strictEqual(forbidden.status, 403);

    const created = await api('POST', '/api/tracks', {
      token: chairToken,
      body: { track_name: 'Quantum Computing', description: 'Quantum algorithms and hardware' },
    });
    assert.strictEqual(created.status, 201);
    createdTrackId = created.data.data.id;

    const dup = await api('POST', '/api/tracks', {
      token: chairToken,
      body: { track_name: 'quantum computing', description: 'Duplicate check' },
    });
    assert.strictEqual(dup.status, 409);

    const upd = await api('PUT', `/api/tracks/${createdTrackId}`, {
      token: chairToken,
      body: { track_name: 'Quantum Systems', description: 'Updated desc' },
    });
    assert.strictEqual(upd.status, 200);
    assert.strictEqual(upd.data.data.track_name, 'Quantum Systems');
  });

  await test('Paper upload rejects non-PDF, fake PDF bytes, and oversized PDF (400)', async () => {
    // Non-PDF
    const fd1 = new FormData();
    fd1.append('title', 'Invalid File Paper');
    fd1.append('abstract', 'This abstract is sufficiently long to pass length validation checks.');
    fd1.append('track_id', String(createdTrackId));
    fd1.append('pdf', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');
    const r1 = await api('POST', '/api/papers', { token: author1Token, formData: fd1 });
    assert.strictEqual(r1.status, 400);

    // Fake PDF bytes
    const fd2 = new FormData();
    fd2.append('title', 'Fake Signature Paper');
    fd2.append('abstract', 'This abstract is sufficiently long to pass length validation checks.');
    fd2.append('track_id', String(createdTrackId));
    fd2.append('pdf', new Blob(['NOT_A_REAL_PDF'], { type: 'application/pdf' }), 'fake.pdf');
    const r2 = await api('POST', '/api/papers', { token: author1Token, formData: fd2 });
    assert.strictEqual(r2.status, 400);

    // Oversized PDF (> 5 MB)
    const bigBuf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(6 * 1024 * 1024)]);
    const fd3 = new FormData();
    fd3.append('title', 'Oversized Paper');
    fd3.append('abstract', 'This abstract is sufficiently long to pass length validation checks.');
    fd3.append('track_id', String(createdTrackId));
    fd3.append('pdf', new Blob([bigBuf], { type: 'application/pdf' }), 'big.pdf');
    const r3 = await api('POST', '/api/papers', { token: author1Token, formData: fd3 });
    assert.strictEqual(r3.status, 400);
  });

  await test('Author submits valid PDF paper and downloads it (201, 200)', async () => {
    const fd = new FormData();
    fd.append('title', 'Quantum Error Mitigation with Neural Decoders');
    fd.append('abstract', 'We propose a lightweight neural decoder that lowers logical error rates in near-term quantum hardware by 27 percent.');
    fd.append('keywords', 'quantum, neural decoder, error mitigation');
    fd.append('track_id', String(createdTrackId));
    fd.append('pdf', new Blob([createMinimalPdfBuffer('Quantum Neural Decoder', 'TEST-1')], { type: 'application/pdf' }), 'quantum_paper.pdf');

    const res = await api('POST', '/api/papers', { token: author1Token, formData: fd });
    assert.strictEqual(res.status, 201);
    submittedPaperId = res.data.data.id;

    const dl = await api('GET', `/api/papers/${submittedPaperId}/pdf`, { token: author1Token });
    assert.strictEqual(dl.status, 200);
    assert.ok(dl.headers.get('content-type').includes('application/pdf'));
  });

  await test('Author cannot view another author paper or confidential reviews (403)', async () => {
    const crossRead = await api('GET', `/api/papers/${submittedPaperId}`, { token: author2Token });
    assert.strictEqual(crossRead.status, 403);

    const revRead = await api('GET', '/api/reviews', { token: author1Token });
    assert.strictEqual(revRead.status, 403);

    const revByPaper = await api('GET', `/api/reviews/paper/${submittedPaperId}`, { token: author1Token });
    assert.strictEqual(revByPaper.status, 403);
  });

  await test('Reviewer cannot view or review unassigned paper (403)', async () => {
    const view = await api('GET', `/api/papers/${submittedPaperId}`, { token: reviewer3Token });
    assert.strictEqual(view.status, 403);

    const submit = await api('POST', '/api/reviews', {
      token: reviewer3Token,
      body: { paper_id: submittedPaperId, score: 8, comments: 'Attempted unauthorized review.', recommendation: 'accept' },
    });
    assert.strictEqual(submit.status, 403);
  });

  await test('Chair assigns reviewer; reviewer sees blind view (no author info) and submits review', async () => {
    const reviewers = await api('GET', '/api/auth/reviewers', { token: chairToken });
    assert.strictEqual(reviewers.status, 200);
    const rev1 = reviewers.data.data.find((u) => u.email === 'reviewer1@conference.edu');

    const assign = await api('POST', '/api/assignments', {
      token: chairToken,
      body: { paper_id: submittedPaperId, reviewer_id: rev1.id },
    });
    assert.strictEqual(assign.status, 201);
    assignmentId = assign.data.data.id;

    // Duplicate assignment -> 409
    const dup = await api('POST', '/api/assignments', {
      token: chairToken,
      body: { paper_id: submittedPaperId, reviewer_id: rev1.id },
    });
    assert.strictEqual(dup.status, 409);

    // Blind review check on GET /api/papers/:id
    const blindPaper = await api('GET', `/api/papers/${submittedPaperId}`, { token: reviewer1Token });
    assert.strictEqual(blindPaper.status, 200);
    assert.strictEqual(blindPaper.data.data.author_id, undefined);
    assert.strictEqual(blindPaper.data.data.author_name, undefined);
    assert.strictEqual(blindPaper.data.data.author_email, undefined);

    // Blind review check on GET /api/assignments/my
    const myAss = await api('GET', '/api/assignments/my', { token: reviewer1Token });
    assert.strictEqual(myAss.status, 200);
    assert.ok(myAss.data.data.every((item) => item.author_name === undefined && item.author_email === undefined));

    // Submit review
    const rev = await api('POST', '/api/reviews', {
      token: reviewer1Token,
      body: {
        assignment_id: assignmentId,
        score: 8,
        comments: 'Compelling neural decoder benchmarks with reproducible hardware noise profiles.',
        recommendation: 'accept',
      },
    });
    assert.strictEqual(rev.status, 201);
    reviewId = rev.data.data.id;

    // Update review
    const updRev = await api('PUT', `/api/reviews/${reviewId}`, {
      token: reviewer1Token,
      body: {
        score: 9,
        comments: 'After re-checking appendix proofs, the neural decoder results are very strong.',
        recommendation: 'strong_accept',
      },
    });
    assert.strictEqual(updRev.status, 200);
    assert.strictEqual(updRev.data.data.score, 9);
  });

  await test('Decision authorization & lifecycle (403 for author, 201/200 for chair, author sees decision)', async () => {
    const authAttempt = await api('POST', '/api/decisions', {
      token: author1Token,
      body: { paper_id: submittedPaperId, decision: 'accepted', remarks: 'Self accept' },
    });
    assert.strictEqual(authAttempt.status, 403);

    const dec = await api('POST', '/api/decisions', {
      token: chairToken,
      body: { paper_id: submittedPaperId, decision: 'accepted', remarks: 'Strong score and clear novelty.' },
    });
    assert.strictEqual(dec.status, 201);
    decisionId = dec.data.data.id;

    const authorDec = await api('GET', `/api/decisions/paper/${submittedPaperId}`, { token: author1Token });
    assert.strictEqual(authorDec.status, 200);
    assert.strictEqual(authorDec.data.data.decision, 'accepted');
  });

  await test('GET /papers combined search, track filter, decision filter, sort, pagination', async () => {
    const res = await api(
      'GET',
      '/papers?search=machine&track=AI&decision=accepted&sort=averageScore&order=desc&page=1&limit=5',
      { token: chairToken }
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.meta.page, 1);
    assert.strictEqual(res.data.meta.limit, 5);
    assert.strictEqual(res.data.data.length, 1);
    assert.strictEqual(res.data.data[0].track_name, 'AI');
    assert.strictEqual(res.data.data[0].decision, 'accepted');
  });

  await test('Stream CSV report generates ranked CSV with accurate averages', async () => {
    const jsonRes = await api('GET', '/api/reports/ranked-csv?format=json', { token: chairToken });
    assert.strictEqual(jsonRes.status, 200);
    const rankings = jsonRes.data.data.rankings;
    assert.ok(rankings.length >= 5);
    // Verify descending average_score order
    for (let i = 1; i < rankings.length; i += 1) {
      assert.ok(rankings[i - 1].average_score >= rankings[i].average_score);
    }

    const csvRes = await api('GET', '/api/reports/ranked-csv', { token: chairToken });
    assert.strictEqual(csvRes.status, 200);
    assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
    assert.ok(csvRes.data.startsWith('rank,paper_id,title,track_name,review_count,average_score'));

    const sampleRes = await api('POST', '/api/reports/ranked-csv/from-sample', { token: chairToken });
    assert.strictEqual(sampleRes.status, 200);
    assert.strictEqual(sampleRes.data.data.rankings[0].average_score, 9.5);
  });

  await test('Unknown resource returns 404 and cleanup removes test records (204)', async () => {
    const miss = await api('GET', '/api/papers/999999', { token: chairToken });
    assert.strictEqual(miss.status, 404);

    assert.strictEqual((await api('DELETE', `/api/decisions/${decisionId}`, { token: chairToken })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/reviews/${reviewId}`, { token: reviewer1Token })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/assignments/${assignmentId}`, { token: chairToken })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/papers/${submittedPaperId}`, { token: author1Token })).status, 204);
    assert.strictEqual((await api('DELETE', `/api/tracks/${createdTrackId}`, { token: chairToken })).status, 204);
  });

  await test('Error logger wrote entries to backend/logs/error.log', async () => {
    const logContent = await fs.readFile(path.join(config.logDir, 'error.log'), 'utf8');
    assert.ok(logContent.length > 0);
  });

  await new Promise((resolve) => server.close(resolve));
  await closeSQLite();
  await safeDeleteFile(tempDbPath);

  console.log(`\nPhase 1 Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
};

runSuite().catch((err) => {
  console.error('Fatal test suite error:', err);
  process.exit(1);
});
