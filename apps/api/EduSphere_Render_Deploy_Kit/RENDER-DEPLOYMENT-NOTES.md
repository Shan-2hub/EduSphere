# EduSphere deployment notes

## Before committing

1. Keep `.env`, `.env.local`, `.env.*` (except `.env.example`), credentials and tokens out of Git.
2. In `apps/api/src/server.js`, change the listener to honor Render's dynamic port:

```js
const port = Number(process.env.PORT || process.env.API_PORT || 4000);
const server = app.listen(port, '0.0.0.0', () => process.stdout.write(`EduSphere API listening on ${port}\n`));
```

3. In `services/learning/Dockerfile`, make the Uvicorn port dynamic:

```dockerfile
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000}"]
```

4. Keep the API Dockerfile migration startup command. The API service applies Prisma migrations before starting.

## Deploy on Render

1. Push the repo to GitHub first.
2. In Render, create a Blueprint and select this repository. Render reads `render.yaml` from the repo root.
3. When prompted for `WEB_ORIGIN`, enter the exact Vercel production URL after Vercel is deployed; otherwise use a temporary placeholder and update it later.
4. Confirm the database, Key Value, API, FastAPI and worker services before applying. The worker uses a Starter plan; check its price before provisioning.
5. For a temporary demo, the Blueprint sets Postgres and web services to Free where supported. Render's Free Postgres database expires after 30 days; use a paid database for lasting data.
6. Copy the public API URL after deployment.

## Deploy frontend on Vercel

1. Import the same GitHub repository into Vercel.
2. Set Root Directory to `apps/web` (Next.js auto-detected; keep default build command and output directory).
3. Add `NEXT_PUBLIC_API_URL=https://YOUR-API-SERVICE.onrender.com/api/v1` to Production and Preview environments before the build.
4. Deploy.
5. Copy the Vercel production URL into the Render API service's `WEB_ORIGIN` variable and redeploy the API.
6. Verify `https://YOUR-API-SERVICE.onrender.com/api/v1/health` and the Vercel frontend.

## Important operational notes

- Render creates a separate API web service, background worker, FastAPI web service, Key Value instance and Postgres database.
- Keep Postgres and Redis connection URLs in Render environment settings; never commit them.
- `NEXT_PUBLIC_API_URL` is bundled into the Next.js build, so set it before building/deploying Vercel.
- The configured AI provider is `mock` (deterministic local behavior), not a hosted LLM.
- The current project is suitable for an assessment/demo deployment, not yet a hardened production service.
