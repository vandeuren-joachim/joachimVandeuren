import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validateBody } from '../middleware/validate.js';
import { updateUserStatus } from '../session.js';

const router = Router();
const createAdminSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(128),
  role: z.enum(['noc_admin', 'security'])
});
const statusSchema = z.object({
  status: z.enum(['active', 'disabled'])
});

router.use(authenticate, authorize('users:manage'));

router.get('/', async (_request, response) => {
  const [users] = await pool.execute(
    `SELECT id, email, role, status, created_at AS createdAt
     FROM users
     WHERE role IN ('superadmin', 'noc_admin', 'security')
     ORDER BY email, role, id`
  );
  response.json({ users });
});

router.post('/', validateBody(createAdminSchema), async (request, response) => {
  const passwordHash = await bcrypt.hash(request.body.password, 12);
  try {
    const [result] = await pool.execute(
      'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)',
      [request.body.email, passwordHash, request.body.role]
    );
    response.status(201).json({
      user: {
        id: String(result.insertId),
        email: request.body.email,
        role: request.body.role,
        status: 'active'
      }
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, 'EMAIL_EXISTS', 'An account with that email already exists.');
    }
    throw error;
  }
});

router.patch('/:id/status', validateBody(statusSchema), async (request, response) => {
  if (request.params.id === request.user.id) {
    throw new ApiError(400, 'CANNOT_DISABLE_SELF', 'You cannot change your own account status.');
  }
  const [users] = await pool.execute(
    `SELECT id FROM users
     WHERE id = ? AND role IN ('superadmin', 'noc_admin', 'security')`,
    [request.params.id]
  );
  if (!users.length) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Administrative user was not found.');
  }
  await updateUserStatus(request.params.id, request.body.status);
  response.json({ id: request.params.id, status: request.body.status });
});

export default router;
