import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  setSessionCookie
} from '../session.js';

const router = Router();
const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128)
});

router.post('/login', validateBody(loginSchema), async (request, response) => {
  const [rows] = await pool.execute(
    `SELECT id, email, password_hash, role, company_id, status
     FROM users
     WHERE email = ?`,
    [request.body.email]
  );
  const user = rows[0];
  if (!user || user.status !== 'active' || !(await bcrypt.compare(request.body.password, user.password_hash))) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  const session = await createSession(user.id);
  setSessionCookie(response, session.token);
  response.json({
    csrfToken: session.csrfToken,
    user: {
      id: String(user.id),
      email: user.email,
      role: user.role,
      companyId: user.company_id === null ? null : String(user.company_id)
    }
  });
});

router.get('/me', authenticate, (request, response) => {
  response.json({ user: request.user, csrfToken: request.csrfToken });
});

router.post('/logout', authenticate, async (request, response) => {
  await deleteSession(request.sessionTokenHash);
  clearSessionCookie(response);
  response.status(204).end();
});

export default router;
