import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

dotenv.config({ quiet: true });

/** For the prisma command; the app connects in src/config/database.ts. */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // Not env(), which refuses to run without the variable: `prisma generate`
  // happens while the image is built, where there is no database.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
