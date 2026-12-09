# EduSphere — Learning Management & Course Authoring Platform

EduSphere is a Docker Compose LMS with a Next.js learner/educator interface, Express + Prisma API, PostgreSQL, Redis/BullMQ worker, and FastAPI learning service.

## Local run (Windows PowerShell)

1. Copy `.env.example` to `.env` if you do not already have your local `.env`. Keep your existing `.env` when updating an existing installation.
2. Set unique, random `JWT_SECRET` and `JWT_REFRESH_SECRET` values. Do not share them or commit `.env`.
3. Run from this folder: `docker compose up --build -d`.
4. Open the app at **http://localhost:3003**.

Service endpoints:
- Web: `http://localhost:3003`
- Express API health: `http://localhost:4003/api/v1/health`
- FastAPI docs: `http://localhost:8003/docs`
- PostgreSQL and Redis are private to the Docker network.

The compose file uses internal service DNS names and internal ports for container-to-container calls. Do not change `postgres:5432`, `redis:6379`, or `learning:8000` to host ports.

## Main application workflows

- Account registration and sign-in; the browser session token is retained in `sessionStorage` and checked through `/me` on refresh.
- Learner: browse/search/filter published courses, view the curriculum, enroll, track lesson completion, and take available MCQ assessments.
- Educator/Admin: create draft courses, add topics and lessons, create a one-question MCQ assessment, publish courses, and view platform insights.
- AI assistant uses the configured deterministic local provider by default. It is not a hosted generative model unless a compatible provider is configured server-side.

## Roles

Registration creates a `LEARNER`. For local development only, an administrator can assign an educator role through a controlled database operation. Do not expose direct role-changing SQL in a public production deployment.

## Validation

- Python service tests: `docker compose exec -e PYTHONPATH=/app learning python -m pytest -q`
- Frontend TypeScript: `cd apps/web; npm install; npx tsc --noEmit`
- API tests: `cd apps/api; npm install; npm test` (the current starter API test script may report zero tests; that is not a passing test suite).

Payment, video, email, calendar and external integrations are not production-connected in this assessment build. Review `docs/ASSESSMENT-MATRIX.md` and `docs/OPERATIONS.md` for remaining scope and deployment caveats.
