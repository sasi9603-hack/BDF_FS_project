const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { connectMongo, closeMongo } = require('./mongo');
const { createMinimalPdfBuffer } = require('./seed');
const { ensureDirectories } = require('../services/fileService');

const User = require('../models/User');
const Track = require('../models/Track');
const Paper = require('../models/Paper');
const ReviewAssignment = require('../models/ReviewAssignment');
const Review = require('../models/Review');
const Decision = require('../models/Decision');

const writeSeedPdf = async (title, label) => {
  const filename = `${crypto.randomUUID()}.pdf`;
  const fullPath = path.join(config.uploadDir, filename);
  const buf = createMinimalPdfBuffer(title, label);
  await fs.writeFile(fullPath, buf);
  return { filename, size: buf.length };
};

const seedMongo = async ({ keepConnection = false } = {}) => {
  await ensureDirectories();
  await connectMongo();

  const existing = await User.findOne({ email: 'chair@conference.edu' });
  if (existing) {
    console.log('[Seed:Mongo] MongoDB already contains seed data. Skipping duplicate insert.');
    if (!keepConnection) await closeMongo();
    return;
  }

  console.log('[Seed:Mongo] Populating MongoDB database with initial conference data...');

  const [chairPass, reviewerPass, authorPass] = await Promise.all([
    bcrypt.hash('Chair@123', 10),
    bcrypt.hash('Reviewer@123', 10),
    bcrypt.hash('Author@123', 10),
  ]);

  const users = await User.insertMany([
    { name: 'Dr. Program Chair', email: 'chair@conference.edu', password_hash: chairPass, role: 'chair', affiliation: 'Conference Organizing Committee' },
    { name: 'Dr. Anita Sharma', email: 'reviewer1@conference.edu', password_hash: reviewerPass, role: 'reviewer', affiliation: 'IIT Madras' },
    { name: 'Prof. Vikram Rao', email: 'reviewer2@conference.edu', password_hash: reviewerPass, role: 'reviewer', affiliation: 'IIIT Hyderabad' },
    { name: 'Dr. Meera Nair', email: 'reviewer3@conference.edu', password_hash: reviewerPass, role: 'reviewer', affiliation: 'IISc Bengaluru' },
    { name: 'Sasidhar Reddy', email: 'author1@conference.edu', password_hash: authorPass, role: 'author', affiliation: 'State University' },
    { name: 'Karunya Devi', email: 'author2@conference.edu', password_hash: authorPass, role: 'author', affiliation: 'National Institute of Tech' },
    { name: 'Prem Sai', email: 'author3@conference.edu', password_hash: authorPass, role: 'author', affiliation: 'Metro Engineering College' },
  ]);

  const userMap = Object.fromEntries(users.map((u) => [u.email, u]));

  const tracks = await Track.insertMany([
    { track_name: 'AI', description: 'Artificial Intelligence, Machine Learning, Deep Learning, and NLP' },
    { track_name: 'Systems', description: 'Distributed Systems, Cloud Computing, Databases, and Operating Systems' },
    { track_name: 'Security', description: 'Cybersecurity, Cryptography, Privacy, and Network Defense' },
    { track_name: 'HCI', description: 'Human-Computer Interaction, Accessibility, and Collaborative Computing' },
  ]);
  const trackMap = Object.fromEntries(tracks.map((t) => [t.track_name, t]));

  const paperSpecs = [
    {
      author: 'author1@conference.edu',
      track: 'AI',
      title: 'Machine Learning Pruning for Edge Vision Models',
      abstract: 'We present a structured pruning pipeline for transformer-based edge vision models that reduces latency by 42% while preserving top-1 classification accuracy across resource-constrained IoT benchmarks.',
      keywords: 'machine learning, pruning, edge vision, transformers',
      status: 'accepted',
      origName: 'edge_vision_pruning.pdf',
      submittedAt: new Date('2026-11-10T09:30:00Z'),
    },
    {
      author: 'author2@conference.edu',
      track: 'Security',
      title: 'Zero-Trust Mesh Authentication for Smart Campus Networks',
      abstract: 'This paper evaluates lightweight mutual TLS and rotating hardware attestations inside large smart-campus sensor meshes, showing resilient lateral-movement containment under high node churn.',
      keywords: 'zero-trust, security, iot, authentication',
      status: 'under_review',
      origName: 'zero_trust_mesh.pdf',
      submittedAt: new Date('2026-11-12T14:15:00Z'),
    },
    {
      author: 'author3@conference.edu',
      track: 'Systems',
      title: 'Adaptive Query Optimization for Hybrid Cloud Databases',
      abstract: 'We design a cost-aware feedback loop that combines SQLite edge caches with cloud document stores, cutting tail read latencies by 38% for analytical conference workloads.',
      keywords: 'databases, query optimization, hybrid cloud, systems',
      status: 'accepted',
      origName: 'adaptive_query_opt.pdf',
      submittedAt: new Date('2026-11-15T11:00:00Z'),
    },
    {
      author: 'author1@conference.edu',
      track: 'HCI',
      title: 'Accessible Screen-Reader Workflows for STEM Diagrams',
      abstract: 'Through a participatory study with 24 visually impaired students, we introduce hierarchical audio summaries for complex flowcharts and mathematical plots inside web browsers.',
      keywords: 'accessibility, hci, screen reader, stem',
      status: 'revision_required',
      origName: 'accessible_stem_hci.pdf',
      submittedAt: new Date('2026-11-18T16:40:00Z'),
    },
    {
      author: 'author2@conference.edu',
      track: 'AI',
      title: 'Low-Latency Federated Machine Learning on Mobile GPUs',
      abstract: 'We investigate gradient compression and adaptive client selection for federated machine learning training on mid-range mobile GPUs without sacrificing differential privacy guarantees.',
      keywords: 'machine learning, federated learning, privacy, mobile',
      status: 'rejected',
      origName: 'federated_mobile_ml.pdf',
      submittedAt: new Date('2026-11-20T10:05:00Z'),
    },
  ];

  const papers = [];
  for (let i = 0; i < paperSpecs.length; i += 1) {
    const p = paperSpecs[i];
    const pdf = await writeSeedPdf(p.title, `MGO-${100 + i + 1}`);
    const doc = await Paper.create({
      author_id: userMap[p.author]._id,
      track_id: trackMap[p.track]._id,
      title: p.title,
      abstract: p.abstract,
      keywords: p.keywords,
      pdf_path: pdf.filename,
      original_filename: p.origName,
      file_size: pdf.size,
      status: p.status,
      submitted_at: p.submittedAt,
    });
    papers.push(doc);
  }

  const chair = userMap['chair@conference.edu'];
  const r1 = userMap['reviewer1@conference.edu'];
  const r2 = userMap['reviewer2@conference.edu'];
  const r3 = userMap['reviewer3@conference.edu'];

  const assignAndReview = async (paperIdx, reviewer, review = null) => {
    const a = await ReviewAssignment.create({
      paper_id: papers[paperIdx]._id,
      reviewer_id: reviewer._id,
      assigned_by: chair._id,
    });
    if (review) {
      await Review.create({
        assignment_id: a._id,
        score: review.score,
        comments: review.comments,
        recommendation: review.recommendation,
      });
    }
  };

  await assignAndReview(0, r1, { score: 9, comments: 'Strong empirical evaluation and clear compression trade-offs.', recommendation: 'strong_accept' });
  await assignAndReview(0, r2, { score: 9, comments: 'Well-structured methodology and reproducible benchmarks.', recommendation: 'strong_accept' });
  await assignAndReview(1, r2, { score: 7, comments: 'Solid architecture proposal; clarify certificate rotation overhead.', recommendation: 'weak_accept' });
  await assignAndReview(1, r3, null);
  await assignAndReview(2, r1, { score: 8, comments: 'Practical hybrid database design with compelling latency reductions.', recommendation: 'accept' });
  await assignAndReview(2, r3, { score: 9, comments: 'Excellent experimental rigor and very clean abstraction.', recommendation: 'strong_accept' });
  await assignAndReview(3, r1, { score: 7, comments: 'Valuable user study; expand task timing evaluation.', recommendation: 'revision_required' });
  await assignAndReview(3, r3, { score: 6, comments: 'Promising workflow, needs baseline reader comparisons.', recommendation: 'borderline' });
  await assignAndReview(4, r2, { score: 4, comments: 'Privacy bounds are not rigorously proved in the draft.', recommendation: 'reject' });
  await assignAndReview(4, r3, { score: 4, comments: 'Interesting problem yet experimental results are inconclusive.', recommendation: 'reject' });

  await Decision.insertMany([
    { paper_id: papers[0]._id, chair_id: chair._id, decision: 'accepted', remarks: 'Accepted for oral presentation in the AI Track.' },
    { paper_id: papers[2]._id, chair_id: chair._id, decision: 'accepted', remarks: 'Accepted for publication in the Systems Track.' },
    { paper_id: papers[3]._id, chair_id: chair._id, decision: 'revision_required', remarks: 'Address reviewer feedback and resubmit.' },
    { paper_id: papers[4]._id, chair_id: chair._id, decision: 'rejected', remarks: 'Strengthen privacy proofs for future venues.' },
  ]);

  console.log('[Seed:Mongo] MongoDB seeding complete!');
  if (!keepConnection) await closeMongo();
};

if (require.main === module) {
  seedMongo().catch((err) => {
    console.error('[Seed:Mongo] Error:', err);
    process.exit(1);
  });
}

module.exports = { seedMongo };
