import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';

export async function authenticate(request, _response, next) {
  const [scheme, token] = (request.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    next(new ApiError(401, 'AUTH_REQUIRED', 'A bearer token is required.'));
    return;
  }

  let claims;
  try {
    claims = jwt.verify(token, config.JWT_SECRET);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new ApiError(401, 'INVALID_TOKEN', 'The bearer token is invalid or expired.'));
      return;
    }
    next(error);
    return;
  }

  if (!claims || typeof claims !== 'object' || typeof claims.sub !== 'string') {
    next(new ApiError(401, 'INVALID_TOKEN', 'The bearer token is invalid or expired.'));
    return;
  }

  const [rows] = await pool.execute(
    `SELECT id, email, role, company_id, status
     FROM users
     WHERE id = ?`,
    [claims.sub]
  );
  const user = rows[0];
  if (!user || user.status !== 'active') {
    next(new ApiError(401, 'ACCOUNT_UNAVAILABLE', 'The account is unavailable.'));
    return;
  }

  request.user = {
    id: String(user.id),
    email: user.email,
    role: user.role,
    companyId: user.company_id === null ? null : String(user.company_id)
  };
  next();
}
