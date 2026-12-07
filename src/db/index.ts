import { parseEnv } from '@neon/env';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import neonConfig from '../../neon.ts';
import * as schema from './schema.ts';

declare global {
  var _pgPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export const getPool = (): Pool => {
  if (!isPostgresConfigured()) {
    throw new Error(
      'Neon Postgres DATABASE_URL is not configured yet in .env.local or environment secrets.'
    );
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
