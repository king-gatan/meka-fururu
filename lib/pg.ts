import { Pool } from 'pg';

declare global {
  // eslint-disable-next-line no-var
  var __mekaPgPool: Pool | undefined;
}

function createPool(): Pool {
  return new Pool({
    host: process.env.PG_HOST,
    port: Number(process.env.PG_PORT || 5432),
    database: process.env.PG_DBNAME || 'postgres',
    user: process.env.PG_USER,
    password: process.env.PG_PASSWORD,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

export const pgPool: Pool = globalThis.__mekaPgPool ?? createPool();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__mekaPgPool = pgPool;
}

export function fmtVector(vec: number[]): string {
  return '[' + vec.map((x) => x.toFixed(8)).join(',') + ']';
}