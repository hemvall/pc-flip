import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { z } from 'zod';
import { supabaseRootCa } from './supabase-ca';

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });
const globalDb = globalThis as typeof globalThis & { pcFlipDb?: ReturnType<typeof drizzle> };
export function database() {
  if (!globalDb.pcFlipDb) {
    const url = databaseUrl.safeParse(process.env.DATABASE_URL);
    if (!url.success) throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
    const connection = new URL(url.data);
    const isSupabasePooler = connection.hostname.endsWith('.pooler.supabase.com') && connection.searchParams.get('sslmode') === 'verify-full';
    if (isSupabasePooler) connection.searchParams.delete('sslmode');
    globalDb.pcFlipDb = drizzle(new Pool({
      connectionString: connection.href,
      ...(isSupabasePooler && { ssl: { ca: supabaseRootCa, rejectUnauthorized: true } }),
      max: 8,
      connectionTimeoutMillis: 5000,
    }));
  }
  return globalDb.pcFlipDb;
}
