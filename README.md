# LG-7 Full-Stack Project — Conference Paper Submission and Review System

A full-stack academic conference management web application supporting **Authors**, **Reviewers** (strict double-blind review), and the **Program Chair**. Built in two evaluated backend phases (**SQLite** tagged `v1-sqlite` and **MongoDB + Mongoose** tagged `v2-mongodb`) with a complete responsive **React + Vite** frontend.

---

## Features & Role Permissions

| Role | Capabilities | Security / Access Boundary |
| --- | --- | --- |
| **Author** | Register/login, browse tracks, submit paper PDF, view/withdraw own submissions, view final decision & remarks | Cannot view other authors' papers (`403`) or access confidential reviews (`403`) |
| **Reviewer** | View assigned papers (blind review), download blinded PDF, submit/update score (1–10), comments & recommendation | Cannot access unassigned papers (`403`); author identity (`author_id`, `author_name`, `author_email`) and original filenames are strictly stripped |
| **Program Chair** | Track CRUD, view/search/filter/sort/paginate all papers, assign/unassign reviewers, inspect confidential reviews, record/update/delete final decisions, generate ranked CSV reports | Full administrative workflow access; only Chair can manage tracks, assign reviewers, view reports, and issue decisions |

---

## Architecture & Directory Structure

```text
full_stack_project/
├── backend/
│   ├── config/           # env.js (PORT, JWT_SECRET, DB_MODE, SQLITE/MONGODB config)
│   ├── controllers/      # SQLite controllers (Phase 1) + index.js DB_MODE selector
│   │   └── mongo/        # Mongoose controllers with populate() & aggregation (Phase 2)
│   ├── database/         # sqlite.js (6 normalized tables + FK/indexes), mongo.js, seed scripts
│   ├── middleware/       # auth, authorize, multer PDF upload, validator, logger, errorHandler
│   ├── models/           # Mongoose schemas (User, Track, Paper, ReviewAssignment, Review, Decision)
│   ├── reports/          # sample_reviews_input.csv + generated ranked CSV outputs
│   ├── routes/           # Modular Express routers for every resource
│   ├── services/         # fileService (fs/promises), reportService (Transform stream pipeline), response helpers
│   ├── tests/            # Automated SQLite & MongoDB API test suites
│   ├── uploads/          # Stored PDF manuscripts (gitignored)
│   ├── logs/             # access.log & error.log (gitignored)
│   ├── .env.example
│   ├── app.js
│   └── server.js
├── frontend/             # React + Vite role-aware SPA
│   ├── src/api/          # Axios client, token interceptor, protected PDF/CSV downloaders
│   ├── src/components/   # Layout, ProtectedRoute, StatusBadge, LoadingSpinner
│   ├── src/context/      # AuthContext, ToastContext
│   └── src/pages/        # Auth, Author, Reviewer, Program Chair dashboards & workflows
├── postman/              # Exported Postman collection covering success & error cases
├── docs/                 # TEAM_OWNERSHIP.md (5-member ownership template)
└── README.md
```

---

## Technology Stack

- **Frontend**: React 18, Vite, React Router v6, Axios, Lucide Icons, custom responsive CSS design system
- **Backend**: Node.js (v22), Express.js
- **Phase 1 DB**: SQLite (`sqlite3`) with foreign keys, CHECK constraints, parameterized SQL, and multi-table JOINs
- **Phase 2 DB**: MongoDB + Mongoose with schema validation, `ObjectId` refs, `populate()`, aggregation pipelines, and `.cursor()` streaming
- **Security**: `bcryptjs`, `jsonwebtoken` (JWT with expiry), `helmet`, CORS, role-check middleware, file/access/error logging
- **Files & Streams**: `multer` (MIME, extension, size + `%PDF-` magic-byte verification), `fs/promises`, Node.js `Readable` → `Transform` → `Writable` stream pipeline via `stream.promises.pipeline`
- **Testing**: Node automated API suites + Postman collection

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` (never commit `.env`):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `5100` | Express server port |
| `NODE_ENV` | `development` | Environment (`development` / `production` / `test`) |
| `CLIENT_URL` | `http://localhost:5173` | Frontend origin for CORS |
| `DB_MODE` | `sqlite` | Active database engine: `sqlite` or `mongodb` |
| `SQLITE_DB_PATH` | `./database/conference.sqlite` | SQLite database file path |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/lg7_conference` | MongoDB connection string |
| `JWT_SECRET` | *(required in prod)* | Secret key for signing JWTs |
| `JWT_EXPIRES_IN` | `24h` | JWT expiry duration |
| `ALLOW_CHAIR_SIGNUP` | `false` | Block self-registration as Program Chair by default |
| `MAX_FILE_SIZE_MB` | `5` | Max PDF upload size in MB |

Frontend (`frontend/.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5100/api` | Backend API base URL |

---

## Quick Start & Run Commands

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
```

#### Phase 1 — SQLite Mode (`v1-sqlite`)

Set `DB_MODE=sqlite` in `backend/.env`, then:

```bash
npm run seed          # Populates demo users, tracks, papers (+ sample PDFs), reviews & decisions
npm run start:sqlite  # Starts API on http://localhost:5100 with SQLite
# or for hot reload: npm run dev
```

#### Phase 2 — MongoDB Mode (`v2-mongodb`)

Ensure MongoDB is running (or set a MongoDB Atlas `MONGODB_URI` in `backend/.env`) and set `DB_MODE=mongodb`:

```bash
npm run seed:mongo    # Populates MongoDB collections with matching sample data
npm run start:mongo   # Starts API on http://localhost:5100 with MongoDB + Mongoose
```

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev           # Starts Vite dev server on http://localhost:5173
```

To create a production build:

```bash
npm run build
```

---

## Seeded Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| **Program Chair** | `chair@conference.edu` | `Chair@123` |
| **Reviewer 1** | `reviewer1@conference.edu` | `Reviewer@123` |
| **Reviewer 2** | `reviewer2@conference.edu` | `Reviewer@123` |
| **Reviewer 3** | `reviewer3@conference.edu` | `Reviewer@123` |
| **Author 1** | `author1@conference.edu` | `Author@123` |
| **Author 2** | `author2@conference.edu` | `Author@123` |
| **Author 3** | `author3@conference.edu` | `Author@123` |

---

## REST API Endpoints & Planned Ownership

> Base URL: `http://localhost:5100`. All responses use `{ success, message, data?, meta?, errors? }`.  
> Convenience alias: `/papers` mirrors `/api/papers` to match the assignment specification directly.

| Method | Endpoint | Access | Description | Planned Owner* |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & active `DB_MODE` health check | Prem Sai |
| `POST` | `/api/auth/register` | Public | Register `author` or `reviewer` (`chair` blocked unless enabled) | Prem Sai |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue expiring JWT | Prem Sai |
| `POST` | `/api/auth/logout` | Authenticated | Logout endpoint (stateless JWT client cleanup) | Prem Sai |
| `GET` | `/api/auth/me` | Authenticated | Current user profile | Prem Sai |
| `GET` | `/api/auth/reviewers` | Chair | List reviewers & current assignment workload | Prem Sai |
| `GET` | `/api/tracks` | Public | List conference tracks with paper counts | Karunya |
| `GET` | `/api/tracks/:id` | Public | Get single track details | Karunya |
| `POST` | `/api/tracks` | Chair | Create track | Karunya |
| `PUT` | `/api/tracks/:id` | Chair | Update track | Karunya |
| `DELETE` | `/api/tracks/:id` | Chair | Delete empty track | Karunya |
| `GET` | `/api/papers` (and `/papers`) | Role-scoped | Combined search, track filter, decision filter, sorting & pagination | Sasidhar Reddy |
| `GET` | `/api/papers/:id` | Owner / Assigned / Chair | Paper details (blinded for reviewers; no reviews for authors) | Karunya |
| `GET` | `/api/papers/:id/pdf` | Owner / Assigned / Chair | Stream/download PDF (blinded filename for reviewers) | Karunya |
| `POST` | `/api/papers` | Author | Submit paper with PDF upload (`multipart/form-data`, field `pdf`) | Karunya |
| `PUT` | `/api/papers/:id` | Owner / Chair | Update paper metadata or replace PDF | Karunya |
| `DELETE` | `/api/papers/:id` | Owner / Chair | Delete paper & clean up PDF file on disk | Karunya |
| `GET` | `/api/assignments` | Chair | List all reviewer assignments with JOIN / populate details | Hema Charan |
| `GET` | `/api/assignments/my` | Reviewer | Blind review queue for logged-in reviewer | Hema Charan |
| `POST` | `/api/assignments` | Chair | Assign reviewer to paper (conflict-of-interest & duplicate check) | Hema Charan |
| `DELETE` | `/api/assignments/:id` | Chair | Remove reviewer assignment | Hema Charan |
| `GET` | `/api/reviews` | Reviewer (own) / Chair | List reviews (authors blocked `403`) | Sasidhar Reddy |
| `GET` | `/api/reviews/paper/:paperId` | Chair | Paper reviews + calculated average score | Sasidhar Reddy |
| `GET` | `/api/reviews/:id` | Reviewer (own) / Chair | Single review detail | Sasidhar Reddy |
| `POST` | `/api/reviews` | Assigned Reviewer | Submit score (1–10), comments & recommendation | Sasidhar Reddy |
| `PUT` | `/api/reviews/:id` | Owning Reviewer | Update submitted review | Sasidhar Reddy |
| `DELETE` | `/api/reviews/:id` | Owning Reviewer / Chair | Delete review | Sasidhar Reddy |
| `GET` | `/api/decisions` | Chair | List all final decisions with average review scores | Lokesh |
| `GET` | `/api/decisions/paper/:paperId` | Owner / Chair | View decision status for a paper | Lokesh |
| `POST` | `/api/decisions` | Chair | Record final decision (`accepted`, `rejected`, `revision_required`) | Lokesh |
| `PUT` | `/api/decisions/:id` | Chair | Update decision & sync paper status | Lokesh |
| `DELETE` | `/api/decisions/:id` | Chair | Delete decision & revert paper status | Lokesh |
| `GET` | `/api/reports/overview` | Chair | Summary KPIs, track distribution & top-ranked papers | Lokesh |
| `GET` | `/api/reports/ranked-csv` | Chair | Stream pipeline generating ranked CSV download (`?format=json` preview) | Lokesh |
| `POST` | `/api/reports/ranked-csv/from-sample` | Chair | Stream `backend/reports/sample_reviews_input.csv` → Transform → Ranked CSV | Lokesh |

*Planned ownership template — confirm final allocation in [docs/TEAM_OWNERSHIP.md](docs/TEAM_OWNERSHIP.md).

---

## Combined Paper Query Example

```http
GET /papers?search=machine&track=AI&decision=accepted&sort=averageScore&order=desc&page=1&limit=10
Authorization: Bearer <JWT_TOKEN>
```

---

## Testing & Stream Pipeline Demo

```bash
cd backend

# Run full automated SQLite API test suite (17 checks: auth, RBAC, blind review, PDF validation, JOINs, queries, CSV stream, error logs)
npm run test:sqlite

# Run standalone Node.js stream pipeline on backend/reports/sample_reviews_input.csv
npm run report:sample

# Run MongoDB API test suite (requires MONGODB_URI or mongodb-memory-server)
MONGODB_URI=mongodb://127.0.0.1:27017/lg7_test npm run test:mongo
```

Import **`postman/LG7_Conference_System.postman_collection.json`** into Postman to interactively test every endpoint and negative/security case.

---

## Git Tags

- `v1-sqlite` — Complete Phase 1 SQLite backend (Modules 1–7) passing all automated tests
- `v2-mongodb` — Phase 2 MongoDB + Mongoose migration, combined query API, React + Vite full-stack frontend, Postman collection & documentation
