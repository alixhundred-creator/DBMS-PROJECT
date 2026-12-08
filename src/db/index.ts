import { parseEnv } from '@neon/env';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import neonConfig from '../../neon.ts';
import * as schema from './schema.ts';

declare global {
  var _pgPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL && /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL)
  );
}

export function getPostgresConfigError(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return 'DATABASE_URL in AI Studio Secrets is currently an https:// Data API URL. Replace it with your Neon postgresql:// connection string in AI Studio Secrets and redeploy.';
  }
  return 'Neon Postgres DATABASE_URL is not configured in AI Studio Secrets yet. Add your postgresql:// connection string to DATABASE_URL in Secrets and redeploy.';
}

export const getPool = (): Pool => {
  if (!isPostgresConfigured()) {
    throw new Error(getPostgresConfigError());
  }
  if (!global._pgPool) {
    const { postgres } = parseEnv(neonConfig, ['DATABASE_URL']);
    global._pgPool = new Pool({
      connectionString: postgres.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 15000,
    });
  }
  return global._pgPool;
};

export function getDb() {
  return drizzle(getPool(), { schema });
}
