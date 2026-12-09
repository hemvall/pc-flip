import { config } from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { z } from 'zod';

config({ path: '.env.local', quiet: true });
const url = z.url({ protocol: /^postgres(ql)?$/ }).safeParse(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
if (!url.success) throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
const pool = new pg.Pool({ connectionString: url.data, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: './drizzle', migrationsSchema: 'pc_flip_migrations' });
  console.log('Database migrations applied.');
} finally {
  await pool.end();
}
