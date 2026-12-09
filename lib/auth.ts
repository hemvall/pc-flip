import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { and, eq, gt } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { database } from './db';
import { sessions, users } from './schema';

const cookieName = 'pcflip_session';
const derive = promisify(scrypt);
const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
const options = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' && process.env.PCFLIP_INSECURE_LOCAL !== 'true', path: '/' };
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

export async function viewer() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [user] = await database().select({ id: users.id, email: users.email }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return user ?? null;
}

export async function requireUser() {
  const user = await viewer();
  if (!user) redirect('/connexion');
  return user;
}
