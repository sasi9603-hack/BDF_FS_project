# LG-7 Team Resource Ownership (Planning Template)

Per the LG-7 project instructions, the team roster has five members. Below is a balanced end-to-end ownership proposal — **confirm and update with your team** before final submission so each member commits their owned modules under their own GitHub account.

| Member | Owned Resource / Module | Backend Files | Frontend Pages | Evidence to Show |
| --- | --- | --- | --- | --- |
| **Prem Sai** | Authentication, Users & Middleware | `controllers/authController.js`, `controllers/mongo/authController.js`, `routes/authRoutes.js`, `middleware/auth.js`, `middleware/validate.js`, `middleware/logger.js`, `middleware/errorHandler.js` | `Login.jsx`, `Register.jsx`, `Profile.jsx`, `AuthContext.jsx` | Commits, auth API tests (401/403/409), viva explanation of JWT & bcrypt |
| **Karunya** | Tracks & Paper Submissions + PDF Uploads | `controllers/trackController.js`, `controllers/paperController.js`, `controllers/mongo/trackController.js`, `controllers/mongo/paperController.js`, `middleware/upload.js`, `services/fileService.js` | `TracksList.jsx`, `ChairTracks.jsx`, `SubmitPaper.jsx`, `MySubmissions.jsx`, `AuthorPaperDetail.jsx` | Commits, Multer PDF magic-byte validation tests, UI submission flow |
| **Hema Charan** | Reviewer Assignments & Blind Review Workflow | `controllers/assignmentController.js`, `controllers/mongo/assignmentController.js`, `routes/assignmentRoutes.js`, `models/ReviewAssignment.js` | `ReviewerDashboard.jsx`, `ChairAssignments.jsx` | Commits, blind-review verification (no author fields leaked) |
| **Sasidhar Reddy** | Review Management & Query API (`GET /papers`) | `controllers/reviewController.js`, `controllers/mongo/reviewController.js`, `routes/reviewRoutes.js`, `models/Review.js`, `database/sqlite.js`, `database/mongo.js` | `ReviewPaper.jsx`, `ChairReviews.jsx`, `ChairPapers.jsx` | Commits, combined search/filter/sort/pagination tests, Mongoose `populate()` demo |
| **Lokesh** | Decisions & Streaming Ranked CSV Reports | `controllers/decisionController.js`, `controllers/reportController.js`, `controllers/mongo/decisionController.js`, `controllers/mongo/reportController.js`, `services/reportService.js`, `reports/sample_reviews_input.csv` | `ChairDashboard.jsx`, `ChairPaperDetail.jsx`, `ChairDecisions.jsx`, `ChairReports.jsx` | Commits, Transform stream pipeline demo, ranked CSV verification |

## Git Workflow Reminder

- Push to **one shared GitHub repository** with both evaluated tags:
  - `v1-sqlite` — Phase 1 (SQLite backend, Modules 1–7)
  - `v2-mongodb` — Phase 2 (MongoDB + Mongoose migration + React frontend)
- Each team member should make commits using their own Git account (`git config user.name` and `git config user.email`).
- Never commit `.env`, `node_modules/`, `*.sqlite`, `backend/logs/*.log`, or private uploaded PDFs.
