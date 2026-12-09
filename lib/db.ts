import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { z } from 'zod';

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });
const globalDb = globalThis as typeof globalThis & { pcFlipDb?: ReturnType<typeof drizzle> };
export function database() {
  if (!globalDb.pcFlipDb) {
    const url = databaseUrl.safeParse(process.env.DATABASE_URL);
    if (!url.success) throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
    globalDb.pcFlipDb = drizzle(new Pool({ connectionString: url.data, max: 8, connectionTimeoutMillis: 5000 }));
  }
  return globalDb.pcFlipDb;
}
