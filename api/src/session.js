import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.js';
import { pool } from './db.js';

export const sessionCookieName = config.NODE_ENV === 'production'
  ? '__Host-badge_session'
  : 'badge_session';

const sessionTtlMs = config.SESSION_TTL_SECONDS * 1000;
const cookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/',
  maxAge: sessionTtlMs
};

export function isSafeMethod(method) {
  return ['GET', 'HEAD', 'OPTIONS'].includes(method);
}

export function getSessionToken(request) {
  const header = request.get('cookie');
  if (!header) {
    return null;
  }

  const prefix = `${sessionCookieName}=`;
  const matchingCookies = header
    .split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(prefix));
  if (matchingCookies.length !== 1) {
    return null;
  }

  const token = matchingCookies[0].slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const csrfToken = randomBytes(32).toString('base64url');
  await pool.execute('DELETE FROM user_sessions WHERE expires_at <= UTC_TIMESTAMP()');
  await pool.execute(
    `INSERT INTO user_sessions (token_hash, user_id, csrf_token, expires_at)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
    [hashSessionToken(token), userId, csrfToken, config.SESSION_TTL_SECONDS]
  );
  return { token, csrfToken };
}

export async function deleteSession(tokenHash) {
  await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash]);
}

export async function updateUserStatus(userId, status) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('UPDATE users SET status = ? WHERE id = ?', [status, userId]);
    if (status === 'disabled') {
      await connection.execute('DELETE FROM user_sessions WHERE user_id = ?', [userId]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export function setSessionCookie(response, token) {
  response.cookie(sessionCookieName, token, cookieOptions);
}

export function clearSessionCookie(response) {
  const { maxAge: _maxAge, ...clearOptions } = cookieOptions;
  response.clearCookie(sessionCookieName, clearOptions);
}
