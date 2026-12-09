#!/bin/sh
set -eu

# Keep Prisma's migration history and all EduSphere queries inside its own schema.
export DATABASE_URL="$(node -e 'const u = new URL(process.env.DATABASE_URL); u.searchParams.set("schema", "edusphere"); process.stdout.write(u.toString())')"

node src/prepare-db.js
npx prisma migrate deploy
exec npm start
