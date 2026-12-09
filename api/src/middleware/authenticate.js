import { timingSafeEqual } from 'node:crypto';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import {
  clearSessionCookie,
  getSessionToken,
  hashSessionToken,
  isSafeMethod
} from '../session.js';

export async function authenticate(request, response, next) {
  try {
    const token = getSessionToken(request);
    if (!token) {
      next(new ApiError(401, 'AUTH_REQUIRED', 'An active session is required.'));
      return;
    }

    const tokenHash = hashSessionToken(token);
    const [rows] = await pool.execute(
      `SELECT s.csrf_token AS csrfToken, u.id, u.email, u.role, u.company_id, u.status
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`,
      [tokenHash]
    );
    const user = rows[0];
    if (!user || user.status !== 'active') {
      if (user) {
        await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash]);
      }
      clearSessionCookie(response);
      next(new ApiError(401, 'SESSION_UNAVAILABLE', 'The session is invalid or expired.'));
      return;
    }

    if (user.role === 'client' && user.company_id === null) {
      await pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash]);
      clearSessionCookie(response);
      next(new ApiError(
        403,
        'CLIENT_COMPANY_REQUIRED',
        'Client accounts must be assigned to a company. Contact an administrator.'
      ));
      return;
    }

    if (!isSafeMethod(request.method)) {
      const suppliedToken = request.get('x-csrf-token') ?? '';
      const suppliedBuffer = Buffer.from(suppliedToken);
      const expectedBuffer = Buffer.from(user.csrfToken);
      if (
        suppliedBuffer.length !== expectedBuffer.length
        || !timingSafeEqual(suppliedBuffer, expectedBuffer)
      ) {
        next(new ApiError(403, 'CSRF_VALIDATION_FAILED', 'The CSRF token is missing or invalid.'));
        return;
      }
    }

    request.user = {
      id: String(user.id),
      email: user.email,
      role: user.role,
      companyId: user.company_id === null ? null : String(user.company_id)
    };
    request.csrfToken = user.csrfToken;
    request.sessionTokenHash = tokenHash;
    next();
  } catch (error) {
    next(error);
  }
}
