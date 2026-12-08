import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

const hasValidPgEnv =
  typeof process.env.DATABASE_URL === 'string' &&
  /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL);
dotenv.config({ path: '.env.local', override: !hasValidPgEnv });
dotenv.config();

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL_UNPOOLED or DATABASE_URL must be set in .env.local or environment.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: connectionString,
  },
  verbose: true,
});
