import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cache } from 'react';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { database } from './db';
import { sessions, users } from './schema';

const cookieName = 'pcflip_session';
const derive = promisify(scrypt);
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
const options = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' && process.env.PCFLIP_INSECURE_LOCAL !== 'true', path: '/' };
export function accessCode() {
  const value = process.env.PCFLIP_ACCESS_CODE?.trim();
  if (value && !/^[0-9]{6}$/.test(value)) throw new Error('PCFLIP_ACCESS_CODE must contain exactly six digits.');
  return value;
}

export async function signInWithCode(submitted: FormDataEntryValue | null, configured: string) {
  if (typeof submitted !== 'string' || !/^[0-9]{6}$/.test(submitted)) return 'Saisissez un code à six chiffres.';
  const db = database();
  const attempt = await db.execute(sql.raw(
    "INSERT INTO pc_flip.code_attempts (id, started_at, attempts) VALUES (1, now(), 1) " +
    "ON CONFLICT (id) DO UPDATE SET " +
    "started_at = CASE WHEN code_attempts.started_at <= now() - interval '1 minute' THEN now() ELSE code_attempts.started_at END, " +
    "attempts = CASE WHEN code_attempts.started_at <= now() - interval '1 minute' THEN 1 ELSE code_attempts.attempts + 1 END " +
    "WHERE code_attempts.attempts < 5 OR code_attempts.started_at <= now() - interval '1 minute' RETURNING attempts"
  ));
  if (!attempt.rows.length) return 'Trop de tentatives. Réessayez dans une minute.';
  const digest = (value: string) => createHash('sha256').update(value).digest();
  if (!timingSafeEqual(digest(submitted), digest(configured))) return 'Code incorrect.';

  const email = 'workspace@pcflip.invalid';
  let [account] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!account) {
    const [created] = await db.insert(users)
      .values({ email, passwordHash: await makePassword(randomUUID()) })
      .onConflictDoNothing().returning({ id: users.id });
    account = created ?? (await db.select({ id: users.id }).from(users).where(eq(users.email, email)))[0];
  }
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await startSession(account.id);
}

export const signupEnabled = () => process.env.ALLOW_SIGNUP === 'true';

export async function makePassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(password, salt, 64) as Buffer).toString('hex');
}

export async function verifyPassword(password: string, stored?: string) {
  const [salt, digest] = (stored ?? '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
  const actual = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(actual, Buffer.from(digest, 'hex')) && Boolean(stored);
}

export async function startSession(userId: string) {
  const cookieJar = await cookies();
  const previous = cookieJar.get(cookieName)?.value;
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 14 * 86400000);
  await database().transaction(async tx => {
    if (previous) await tx.delete(sessions).where(eq(sessions.tokenHash, hashToken(previous)));
    await tx.insert(sessions).values({ userId, tokenHash: hashToken(token), expiresAt });
  });
  cookieJar.set(cookieName, token, { ...options, expires: expiresAt });
}

export async function stopSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await database().delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  jar.delete(cookieName);
}

export const viewer = cache(async function viewer() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [user] = await database().select({ id: users.id, email: users.email }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return user ?? null;
});

export async function requireUser() {
  const user = await viewer();
  if (!user) redirect('/connexion');
  return user;
}
