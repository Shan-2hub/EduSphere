import 'dotenv/config';
import { prisma } from './db.js';

try {
  await prisma.$executeRawUnsafe('CREATE SCHEMA IF NOT EXISTS "edusphere"');
  process.stdout.write('EduSphere database schema is ready.\n');
} finally {
  await prisma.$disconnect();
}
