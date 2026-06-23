# Personalized News Aggregator

A full-stack web application that helps users cut through information overload by gathering articles from multiple RSS/Atom sources into a single, intelligently filtered and ranked feed — personalized to each user's interests.

## Overview

Instead of visiting many news sites manually, users define the sources they trust and the topics they care about. The application fetches, parses, de-duplicates, and ranks articles automatically — surfacing only what matters to each individual user.

## Features

- **Authentication** — register and log in; all data is private per user
- **Source management** — add, edit, and remove RSS/Atom feed URLs with live validation
- **Topic / keyword management** — define interest keywords (e.g. "artificial intelligence", "climate") used to rank the feed
- **Unified feed** — all sources merged into one clean, card-based reading view
- **Relevance ranking** — articles are scored against your keywords; the most relevant appear first
- **Article interactions** — mark as read, save/bookmark, or hide articles (state persisted across sessions)
- **Filtering** — filter by source, topic, date range, or read/unread status
- **Auto + manual refresh** — content updates on a schedule in the background; a manual refresh is always available
- **Responsive layout** — works on desktop and mobile

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Angular 22 (standalone components, RxJS, SCSS) |
| Frontend tests | Vitest |
| Backend | Node.js + Express + TypeScript |
| Backend tests | Vitest + supertest |
| Database | SQLite + Prisma ORM |
| Auth | JWT + bcrypt |
| Validation | zod |
| RSS parsing | rss-parser |
| Scheduling | node-cron |

## Getting Started

### Prerequisites

- Node.js 20+
- npm 10+

### Frontend (Angular)

```bash
# Install dependencies
npm install

# Start development server (http://localhost:4200)
npm start

# Run unit tests
npm test

# Build for production
npm run build
```

### Backend (Express API)

```bash
cd server

# Install dependencies
npm install

# Create your local env file (then edit JWT_SECRET, etc.)
cp .env.example .env

# Apply the database schema (creates prisma/dev.db) and generate the client
npm run prisma:migrate

# (Optional) seed a demo user + sample feeds/keywords
npm run db:seed

# Start the API in watch mode (http://localhost:3000)
npm run dev

# Run the test suite
npm test

# Production build + run
npm run build && npm start
```

Run the backend (`http://localhost:3000`) and the frontend (`http://localhost:4200`) together; the API has CORS locked to the frontend origin via `CORS_ORIGIN`. The seeded demo account is `demo@example.com` / `password123`.

## Environment Variables

All secrets and credentials are kept server-side only and must never be committed.

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | Connection string for the database |
| `JWT_SECRET` | Secret key for signing authentication tokens |
| `PORT` | Port the API server listens on (default: `3000`) |
| `FETCH_INTERVAL_MINUTES` | How often the background job fetches feeds |

Copy `.env.example` to `.env` (gitignored) and fill in values before starting the server.

## Architecture

The application is built around a clear data pipeline:

```
RSS/Atom feeds ──► Fetch + Parse + Normalize + Dedup ──► Database
                                                              │
                             Scheduler (background cron) ◄───┘
                                                              │
                                                Rank vs. user keywords
                                                              │
                         REST API (token-authenticated) ◄────┘
                                   │
                          Angular frontend
                    (feed · filters · interactions)
```

See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) for the full module breakdown and development process documentation.

## Development Log

A living development log is maintained at [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md). It documents the system architecture, the AI-assisted development process per module, and challenges encountered — as required by the course assignment.

## Running Tests

```bash
# Frontend unit tests (Vitest)
npm test

# Backend tests (runner TBD — documented in DEVELOPMENT_LOG.md Module 10)
# cd server && npm test
```
