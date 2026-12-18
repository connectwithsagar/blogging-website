# Fieldnotes — a full-stack publishing workspace

Fieldnotes is a community blogging application for discovering stories, publishing your own articles and discussing them. It pairs a responsive editorial interface with an Express JSON API and MongoDB persistence.

## Features

- Public article discovery with text search, topic filters and pagination
- Registration and sign-in, with a one-hour JWT session
- Create, read, edit and archive articles; editing and archival are restricted to their authors
- Comment threads with author-only comment deletion
- Profile biography editing
- Validated requests, sanitized public response fields and a deployment health endpoint

## Architecture

| Layer | Technology |
| --- | --- |
| Interface | React, Vite, CSS |
| API | Node.js, Express |
| Data | MongoDB, Mongoose |
| Authentication | bcrypt, JSON Web Tokens |
| Verification | Node test runner, GitHub Actions |

The React app calls the `/api` routes. Express validates input and permissions before querying MongoDB through a store adapter. Article and comment bodies are displayed as plain text, not injected HTML.

## Run locally

Prerequisites: Node.js 22, npm and a running MongoDB instance (local or managed). Clone this repository and open two terminals.

Backend:

```bash
cd blogging-website-backend-final-main
npm ci
```

Copy `.env.example` to `.env` in the backend directory. Configure `DATABASE_URI` and generate a unique signing secret locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste that value into `ACCESS_TOKEN_SECRET` in the local `.env`; never commit or share it. Start the API:

```bash
npm start
```

Frontend (second terminal, from repo root):

```bash
cd blogging-website-frontend-final-main
npm ci
npm run dev
```

Open the URL printed by Vite (normally http://127.0.0.1:5173). The development proxy forwards API requests to port 4000.

## Production deployment

Use a Node web service with the repository root as its working directory. Build the frontend and install backend dependencies:

```bash
npm --prefix blogging-website-frontend-final-main ci
npm --prefix blogging-website-frontend-final-main run build
npm --prefix blogging-website-backend-final-main ci
```

Start command:

```bash
npm --prefix blogging-website-backend-final-main start
```

Set `HOST=0.0.0.0`, provide `DATABASE_URI` and a newly generated `ACCESS_TOKEN_SECRET` in the hosting service's secret environment configuration, and use its assigned `PORT`. Express serves the compiled frontend and API at the same origin. Configure the health check at `/api/health`.

The frontend can also be built with `VITE_API_BASE_URL` set to an alternate API origin (without /api); allow its exact origin in backend `ALLOWED_ORIGINS`. Same-origin deployment is recommended. GitHub Pages alone cannot run the Node API; the legacy Pages workflow is not a full-stack deployment. No live demo is claimed here.

## API overview

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | /api/health | Public |
| POST | /api/users, /api/users/login | Public |
| GET, PUT | /api/user | Signed in |
| GET | /api/articles, /api/tags | Public |
| POST | /api/articles | Signed in |
| GET | /api/articles/:slug | Public |
| PUT, DELETE | /api/articles/:slug | Article author |
| GET, POST | /api/articles/:slug/comments | Public read, signed-in write |
| DELETE | /api/articles/:slug/comments/:id | Comment author, matching article |

## Tests

Run `npm test` in the backend directory. The HTTP regression suite uses a disposable in-memory fixture instead of accessing an existing database. It verifies authentication, validation, public discovery and author permissions. Run `npm run build` in the frontend directory to check production bundling. CI installs both existing lockfiles and runs these checks.

## Upgrade notes

This revision retains the original MongoDB collection names and fields. Article archival hides an article without dropping its record; existing comment references are retained. Newly created slugs include a random suffix. Back up existing data and test against a staging database before production migration. Old session tokens must be replaced: rotate the signing secret before deployment, and investigate any historical exposure of password hashes in tokens or logs. The auth limiter is per-process and is not a production-grade distributed rate limiter. This app currently has no password reset, email verification, or moderation system; use it as a portfolio demo rather than an unrestricted production community.
