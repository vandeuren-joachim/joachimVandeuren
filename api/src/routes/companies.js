import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
const createCompanySchema = z.object({
  name: z.string().trim().min(2).max(160)
});

router.use(authenticate);

router.get('/', authorize('companies:read'), async (_request, response) => {
  const [companies] = await pool.execute(
    'SELECT id, name, created_at AS createdAt FROM companies ORDER BY name'
  );
  response.json({ companies });
});

router.post(
  '/',
  authorize('companies:manage'),
  validateBody(createCompanySchema),
  async (request, response) => {
    try {
      const [result] = await pool.execute(
        'INSERT INTO companies (name) VALUES (?)',
        [request.body.name]
      );
      response.status(201).json({
        company: { id: String(result.insertId), name: request.body.name }
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'COMPANY_EXISTS', 'A company with that name already exists.');
      }
      throw error;
    }
  }
);

export default router;
