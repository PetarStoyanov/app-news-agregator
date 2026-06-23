# Personalized News Aggregator — Implementation Plan

## Context

We are building a full-stack **Personalized News Aggregator** as a graded assignment. Each user defines RSS/Atom sources and interest keywords; the system periodically fetches, parses, normalizes, de-duplicates, and keyword-ranks articles, then presents a unified, filterable feed with per-article read/save/hide state. All data is private per user.

**What exists today:** A clean Angular 22 standalone scaffold (signals, zone.js, Vitest via `@angular/build:unit-test`, strict TS, single quotes / 2-space / 100-width). Empty routes, **no** `provideHttpClient()` yet. **No backend at all.** Supporting docs already created: `DEVELOPMENT_LOG.md` (10-module breakdown + per-module process template), updated `README.md`, and three Claude Code agents (`software-developer`, `frontend-developer`, `backend-database-developer`).

**Goal/outcome:** A working, documented, per-user news aggregator with the backend in a `server/` subfolder and the Angular app at the repo root, executed phase-by-phase with the development log kept current throughout.

## Confirmed stack decisions

| Concern | Choice | Rationale |
| --- | --- | --- |
| Backend framework | **Express + TypeScript** | Most documented, simplest to explain in the write-up; TS matches the frontend and the strict-typing bar. |
| Database + access | **SQLite + Prisma** | Zero-install file DB; typed Prisma models mirror cleanly to frontend DTOs; trivial to run/grade locally. |
| Auth | **JWT** (stateless) + **bcrypt** password hashing | Simple, secure, no session store needed. |
| Validation | **zod** | Typed, composable input validation at the API boundary. |
| RSS/Atom parsing | **rss-parser** | Handles both RSS and Atom; tolerant of real-world feed quirks. |
| Scheduling | **node-cron** | Simple cron-style background job; runs off the request path. |
| HTTP client (server→feeds) | global `fetch` (Node 24) with timeout/abort | No extra dependency; per-feed timeout + error isolation. |
| Backend tests | **Vitest** | Consistency with the frontend test runner. |
| Layout | Backend in `server/`, Angular app stays at repo root | Keeps the existing scaffold intact; clear separation. |

## Target repository structure

```
app-news-agregator/
├── src/                         # Angular 22 frontend (exists)
│   └── app/
│       ├── core/                # auth service, token interceptor, guards, api base
│       ├── features/
│       │   ├── auth/            # login + register
│       │   ├── feed/            # unified feed + filters + interactions
│       │   ├── sources/         # source management
│       │   └── topics/          # keyword management
│       ├── shared/              # models (DTOs), ui components
│       └── app.routes.ts / app.config.ts (modified)
├── server/                      # Node.js + Express + TypeScript backend (new)
│   ├── src/
│   │   ├── index.ts            # app bootstrap + cron start
│   │   ├── app.ts              # express app, middleware, route mounting
│   │   ├── config/env.ts       # typed env loading
│   │   ├── db/prisma.ts        # Prisma client singleton
│   │   ├── middleware/         # auth (JWT), error handler, validate(zod)
│   │   ├── modules/
│   │   │   ├── auth/           # routes, controller, service
│   │   │   ├── sources/
│   │   │   ├── topics/
│   │   │   ├── articles/       # feed query + interactions
│   │   │   └── refresh/        # manual refresh endpoint
│   │   ├── pipeline/           # fetch, parse, normalize, dedup
│   │   ├── ranking/            # relevance scoring
│   │   ├── scheduler/          # node-cron job
│   │   └── utils/
│   ├── prisma/schema.prisma
│   ├── tests/                  # Vitest unit/integration tests
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── DEVELOPMENT_LOG.md
├── PROJECT_PLAN.md             # ← this plan, copied into the repo (Phase 0)
└── README.md
```

## Data model (Prisma sketch)

Articles are stored **per user** (denormalized `userId`) so scoping, dedup, and interaction flags are simple — no join table needed.

```prisma
model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  hideUnmatched Boolean @default(false)   // feed preference
  createdAt    DateTime @default(now())
  sources Source[]
  topics  Topic[]
  articles Article[]
}

model Source {
  id            String   @id @default(cuid())
  userId        String
  url           String
  title         String
  isActive      Boolean  @default(true)
  lastFetchedAt DateTime?
  lastError     String?
  createdAt     DateTime @default(now())
  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  articles Article[]
  @@unique([userId, url])
}

model Topic {
  id      String @id @default(cuid())
  userId  String
  keyword String
  user    User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([userId, keyword])
}

model Article {
  id          String   @id @default(cuid())
  userId      String
  sourceId    String
  title       String
  summary     String?
  link        String
  imageUrl    String?
  publishedAt DateTime?
  dedupKey    String          // hash of normalized URL (fallback: normalized title)
  isRead      Boolean  @default(false)
  isSaved     Boolean  @default(false)
  isHidden    Boolean  @default(false)
  createdAt   DateTime @default(now())
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  source Source @relation(fields: [sourceId], references: [id], onDelete: Cascade)
  @@unique([userId, dedupKey])     // de-duplication guarantee per user
  @@index([userId, publishedAt])
}
```

## API contract (REST, all `/api/*`, JWT-protected except register/login)

| Method | Path | Body / Query | Returns |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `{email, password}` | `{token, user}` |
| POST | `/api/auth/login` | `{email, password}` | `{token, user}` |
| GET | `/api/auth/me` | — | `{user}` |
| GET | `/api/sources` | — | `Source[]` |
| POST | `/api/sources` | `{url}` (validates reachability+parse) | `Source` |
| PATCH | `/api/sources/:id` | `{title?, isActive?}` | `Source` |
| DELETE | `/api/sources/:id` | — | `204` |
| GET | `/api/topics` | — | `Topic[]` |
| POST | `/api/topics` | `{keyword}` | `Topic` |
| DELETE | `/api/topics/:id` | — | `204` |
| PATCH | `/api/preferences` | `{hideUnmatched?}` | `{user}` |
| GET | `/api/feed` | `source?, topic?, from?, to?, status? (read\|unread\|saved\|hidden), page?, pageSize?` | `{items: ArticleDto[], total, page, pageSize}` |
| PATCH | `/api/articles/:id` | `{isRead?, isSaved?, isHidden?}` | `ArticleDto` |
| POST | `/api/refresh` | — | `{fetched, new, perSource[]}` |

`ArticleDto` = article fields + `sourceTitle`, `relevanceScore`, `matchedKeywords: string[]`. Error responses share one shape: `{error: {message, code?, details?}}`.

## Ranking algorithm (Module 6)

Computed in the ranking service at **read time** against the feed result set (always fresh w.r.t. current keywords; fine for hundreds of articles):
1. Build searchable text = `title` (weight ×3) + `summary` (weight ×1), lowercased.
2. For each user keyword/phrase: count occurrences; multi-word phrase matches weighted higher than single-word. `score += weightedHits`.
3. `matchedKeywords` = keywords with ≥1 hit. Recency used as tiebreaker (newer first) and a small recency boost on equal scores.
4. If `user.hideUnmatched` is true (or `status` excludes them), articles with score 0 are dropped; otherwise they sort last.
5. Final order: `relevanceScore desc, publishedAt desc`.

(Optional optimization noted for later: denormalize a stored score recomputed on fetch + on topic change. Not required initially.)

---

## Phased execution plan (point by point)

> Each phase ends with: run its tests/build, then **update `DEVELOPMENT_LOG.md`** (status table + that module's section: approach, workflow, testing, tool, 2–3 prompts).

### Phase 0 — Repo, tooling & docs setup
1. Copy this plan into the repo as `PROJECT_PLAN.md` (version-controlled, executable checklist).
2. Make the initial git commit of the current state (scaffold + docs + agents) so progress is trackable.
3. Scaffold `server/`: `package.json`, `tsconfig.json` (strict, matching root style), Express + TS + tsx (dev runner), Prisma, zod, bcrypt, jsonwebtoken, rss-parser, node-cron, vitest. Add scripts: `dev`, `build`, `start`, `test`, `prisma:*`.
4. Create `server/.env.example` (`DATABASE_URL`, `JWT_SECRET`, `PORT`, `FETCH_INTERVAL_MINUTES`, `CORS_ORIGIN`) and ensure `.env` + `server/dev.db` are gitignored.
5. Add root `package.json` convenience scripts (optional): `dev:all` to run frontend + backend concurrently.
6. **Log:** record stack decisions and module-by-module process kickoff.

### Phase 1 — Database layer (Module 2)
1. Write `prisma/schema.prisma` (model above), set SQLite datasource.
2. Run initial migration; generate Prisma client; add `db/prisma.ts` singleton.
3. Add a seed script (one demo user + a couple of well-known feeds + sample keywords) for manual testing.
4. **Tests:** a smoke test that the client connects and CRUDs a user. **Log Module 2.**

### Phase 2 — Authentication & user management (Module 1)
1. `config/env.ts` (typed), `middleware/error.ts` (central error handler), `middleware/validate.ts` (zod wrapper), `app.ts` (helmet, cors, json, routes), `index.ts` (listen + start cron later).
2. Auth service: register (hash with bcrypt), login (verify, issue JWT), `me`. zod schemas for inputs.
3. `middleware/auth.ts`: verify `Authorization: Bearer` → attach `req.userId`.
4. Mount `/api/auth/*`. Ensure passwords never returned; secrets only from env.
5. **Tests:** unit (hashing, token issue/verify), integration (register→login→me; duplicate email; bad creds). **Log Module 1.**

### Phase 3 — Source management (Module 3)
1. Sources service + routes (CRUD), all scoped by `req.userId`.
2. On create: a lightweight validation step — fetch the URL with a timeout and parse with rss-parser; reject unreachable/unparseable feeds with a clear error; capture feed title.
3. `@@unique([userId, url])` enforced; friendly duplicate error.
4. **Tests:** CRUD + isolation (user A cannot see/modify user B's sources) + invalid-feed rejection (mock fetch). **Log Module 3.**

### Phase 4 — Topic / keyword management (Module 4)
1. Topics service + routes (list/create/delete), scoped by user; `@@unique([userId, keyword])`, normalized (trim/lowercase compare).
2. `PATCH /api/preferences` for `hideUnmatched`.
3. **Tests:** CRUD + isolation + duplicate handling. **Log Module 4.**

### Phase 5 — Data processing pipeline (Module 5)
1. `pipeline/fetchFeed.ts`: fetch with AbortController timeout; isolate errors per feed (never throw out of the cycle).
2. `pipeline/normalize.ts`: map parsed items → normalized fields (title, summary/snippet, link, source, publishedAt, imageUrl from enclosure/media/content).
3. `pipeline/dedup.ts`: compute `dedupKey` (hash of canonicalized URL; fallback normalized-title hash); skip items already present per user; optional title-similarity check for near-dupes.
4. `pipeline/ingest.ts`: orchestrate fetch→normalize→dedup→persist for one source; update `lastFetchedAt`/`lastError`; return counts.
5. **Tests (priority):** parse a sample RSS and a sample Atom fixture; normalization correctness; dedup by URL and by title; malformed/empty feed handled gracefully. **Log Module 5.**

### Phase 6 — Relevance ranking (Module 6)
1. `ranking/score.ts` implementing the algorithm above; pure function `(article, keywords) → {score, matchedKeywords}`.
2. Wire into the feed query (Phase 8).
3. **Tests (priority):** title weighting > summary; phrase vs word; zero-match handling; ordering + recency tiebreak. **Log Module 6.**

### Phase 7 — Backend API surface: feed + interactions + refresh (Module 8)
1. `GET /api/feed` with filtering (source/topic/date/status), pagination, ranking applied; returns `ArticleDto[]`.
2. `PATCH /api/articles/:id` for read/save/hide (scoped).
3. `POST /api/refresh`: run the pipeline for the current user's active sources on demand (bounded concurrency), return counts; responds without blocking other requests.
4. **Tests:** feed filtering/pagination/order; interaction persistence + isolation; refresh returns counts and tolerates a failing feed. **Log Module 8.**

### Phase 8 — Automation / scheduler (Module 7)
1. `scheduler/cron.ts`: node-cron job on `FETCH_INTERVAL_MINUTES` iterating all active sources across users with bounded concurrency; logs per-source outcome; errors isolated.
2. Start it from `index.ts` (guard so tests don't start it). Ensure it runs off the request path.
3. **Tests:** job invokes ingest per active source; one failing feed doesn't stop the rest (mocked). **Log Module 7.**

### Phase 9 — Frontend foundation (Module 9a)
1. `app.config.ts`: add `provideHttpClient(withInterceptors([authInterceptor]))`.
2. `core/`: `auth.service.ts` (signals for current user/token; login/register/logout; token in `localStorage`), `auth.interceptor.ts` (attach Bearer), `auth.guard.ts` (protect routes), `api.config.ts` (base URL via environment).
3. `shared/models/`: TypeScript DTOs mirroring the API contract.
4. `app.routes.ts`: routes for `/login`, `/register`, `/feed` (guarded, default), `/sources`, `/topics`; a shell/nav layout.
5. **Tests:** auth service (login stores token), guard redirects when unauthenticated, interceptor adds header. **Log Module 9.**

### Phase 10 — Feed UI: view, interactions, filtering (Module 9b)
1. `features/feed`: `feed.service.ts` (typed `getFeed(filters)`, `updateArticle`, `refresh`), `feed.component` with card/list layout (title, source, snippet, time, original link), loading indicators, `trackBy`, OnPush.
2. Filter controls: source, topic, date range, read/unread/saved status; manual **Refresh** button.
3. Article actions: mark read, save/bookmark, hide — optimistic UI, persisted via API.
4. Responsive SCSS (desktop + mobile); readable with hundreds of items (pagination/infinite scroll).
5. **Tests:** feed renders items, filter triggers request, interaction calls API + updates state. **Log Module 9 (cont.).**

### Phase 11 — Source & topic management UI (Module 9c)
1. `features/sources`: list + add (URL, with inline validation feedback from API) + edit (title/active) + delete.
2. `features/topics`: list + add/remove keywords; `hideUnmatched` preference toggle.
3. **Tests:** add/remove flows call API and update UI; error display on invalid feed. **Log Module 9 (cont.).**

### Phase 12 — Testing pass, polish & final docs (Module 10)
1. Fill any coverage gaps (auth, pipeline, dedup, ranking are the priorities); ensure `npm test` (frontend) and `server` Vitest both green; `npm run build` clean.
2. End-to-end manual smoke (see Verification).
3. Finalize `README.md` backend setup section; complete `DEVELOPMENT_LOG.md` Section 3 (Challenges & Tool Comparison) and the status table; update env var docs.

---

## Verification

**Automated**
- Backend: `cd server && npm test` — auth, sources isolation, pipeline (RSS+Atom fixtures), dedup, ranking, feed filtering, refresh.
- Frontend: `npm test` (Vitest) — auth service/guard/interceptor, feed rendering/filtering/interactions.
- Builds: `npm run build` (frontend) and `cd server && npm run build` both succeed.

**End-to-end manual smoke**
1. Start backend (`cd server && npm run dev`) and frontend (`npm start`).
2. Register a user → land on empty feed.
3. Add 2 real RSS feeds (e.g. a tech + a news feed); add keywords (e.g. "AI", "climate").
4. Click Refresh → articles appear, ranked, with matched keywords highlighted; most relevant first.
5. Mark read / save / hide → state persists across reload.
6. Filter by source, topic, date, status → results update.
7. Add an unreachable/garbage URL → friendly validation error, app stays stable.
8. Confirm a second user sees none of the first user's data (isolation).
9. Confirm the cron job runs on schedule (lower `FETCH_INTERVAL_MINUTES` temporarily) without freezing the UI.

## Notes / conventions to honor
- Match existing style: standalone components + signals, single quotes, 2-space, 100-width, strict TS.
- Secrets only via `server/.env` (gitignored); never in client code or commits.
- Every backend query scoped by `req.userId`; never trust client-supplied user identity.
- One bad feed must never crash a fetch cycle or the process.
- Keep `DEVELOPMENT_LOG.md` current at the end of every phase (this is graded).
