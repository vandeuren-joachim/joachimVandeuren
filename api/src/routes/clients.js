import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
const createClientSchema = z.object({
  companyId: z.coerce.number().int().positive(),
  email: z.string().email().max(254).transform((email) => email.trim().toLowerCase()),
  password: z.string().min(12).max(128)
});
const statusSchema = z.object({
  status: z.enum(['active', 'disabled'])
});

router.use(authenticate);

router.get('/', authorize('clients:read'), async (_request, response) => {
  const [clients] = await pool.execute(
    `SELECT u.id, u.email, u.status, u.company_id AS companyId, c.name AS companyName
     FROM users u
     JOIN companies c ON c.id = u.company_id
     WHERE u.role = 'client'
     ORDER BY c.name, u.email`
  );
  response.json({ clients });
});

router.post(
  '/',
  authorize('clients:manage'),
  validateBody(createClientSchema),
  async (request, response) => {
    const [companies] = await pool.execute(
      'SELECT id FROM companies WHERE id = ?',
      [request.body.companyId]
    );
    if (!companies.length) {
      throw new ApiError(404, 'COMPANY_NOT_FOUND', 'The selected company does not exist.');
    }

    const passwordHash = await bcrypt.hash(request.body.password, 12);
    try {
      const [result] = await pool.execute(
        `INSERT INTO users (company_id, email, password_hash, role)
         VALUES (?, ?, ?, 'client')`,
        [request.body.companyId, request.body.email, passwordHash]
      );
      response.status(201).json({
        client: {
          id: String(result.insertId),
          email: request.body.email,
          companyId: String(request.body.companyId),
          status: 'active'
        }
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'EMAIL_EXISTS', 'An account with that email already exists.');
      }
      throw error;
    }
  }
);

router.patch(
  '/:id/status',
  authorize('clients:manage'),
  validateBody(statusSchema),
  async (request, response) => {
    const [clients] = await pool.execute(
      `SELECT id FROM users WHERE id = ? AND role = 'client'`,
      [request.params.id]
    );
    if (!clients.length) {
      throw new ApiError(404, 'CLIENT_NOT_FOUND', 'Client account was not found.');
    }
    await pool.execute(
      'UPDATE users SET status = ? WHERE id = ?',
      [request.body.status, request.params.id]
    );
    response.json({ id: request.params.id, status: request.body.status });
  }
);

export default router;
