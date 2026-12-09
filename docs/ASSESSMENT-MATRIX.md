# EduSphere assessment evidence matrix

This matrix maps the 15 required assessments in the supplied Project 05 handbook to this repository. A code artifact is not proof of successful execution; run the commands and capture evidence before claiming completion.

| # | Required assessment | Included implementation/evidence | Remaining verification |
|---|---|---|---|
| 01 | LMS learner and author frontend | Responsive Next.js catalog, sign-up/sign-in, learner enrollments, lesson view, author course creation, AI assistant | Add browser E2E tests; role promotion is intentionally an operator action |
| 02 | LMS backend APIs | Express REST APIs for courses/topics/lessons, enrollment, progress, attempts, submissions, grading, certificates | Expand endpoint integration tests and full CRUD coverage |
| 03 | Learning data model | PostgreSQL/Prisma models for course hierarchy, prerequisites, enrollments, progress, assessment versions, attempts, submissions, rubric/grade, certificates, knowledge chunks | Validate migration on a clean database and review indexes |
| 04 | Learning authorization | JWT, RBAC, course ownership, enrollment checks, sequential lessons, attempt limits, certificate checks | Add full negative authorization matrix and refresh/revocation token rotation |
| 05 | Python grading/content utilities | FastAPI MCQ grading, rubric aggregation, CSV import validation, certificate preparation, benchmark | Add file upload persistence and broader malformed-file tests |
| 06 | FastAPI learning analytics | Cohort completion, assessment average, transparent at-risk rules | Add production data aggregation and load test |
| 07 | Progress and assessment engine | Sequential lesson unlock, due dates, attempt policy, server grading, completion/certificate eligibility | Add concurrency/race regression suite and assessment re-evaluation workflow |
| 08 | EdTech integrations | Lesson video/file URL fields; notification service; sandbox integration boundary documented | Real provider adapters for video/object storage/email/calendar/payment are not configured |
| 09 | Docker LMS environment | Compose: Next.js, Express, FastAPI, PostgreSQL, Redis, BullMQ worker; health checks | Execute clean build, restart, and restore tests |
| 10 | Git and content governance | Versioned source, migration, audit events, CI workflow | Configure protected branches/PR review in GitHub |
| 11 | LMS CI/CD | GitHub Actions API, web, Python test/build jobs | Add security scanning, image publishing and staging release/rollback |
| 12 | Learning workflow testing | Unit tests for attempt limits/sequential unlock; Python grading/analytics tests | Add Supertest, React Testing Library and Playwright end-to-end tests |
| 13 | LMS API documentation | OpenAPI YAML, Postman collection, service docs | Complete schemas/examples for every endpoint |
| 14 | LMS deployment | Docker production-like compose setup, health endpoints, private DB network | Configure real HTTPS domain, object storage, backups, monitoring and deployment |
| 15 | LMS incident simulation | Runbook for incorrect grades, duplicate attempts, progress, video access, certificates and AI provider failure | Execute drills, capture logs and complete incident reports |

## AI & agentic extensions
Included: optional deterministic local assistant; course-grounded evidence references; role-checked knowledge chunk storage and lexical retrieval; bounded workflow proposal with explicit human approval and audit event; configurable AI enablement. The default provider is deterministic and does not call a hosted model. Embeddings/vector search, provider adapter, streaming, prompt injection red-team suite, persistent workflow checkpointing and quantitative evaluation remain further work and must not be represented as complete.
