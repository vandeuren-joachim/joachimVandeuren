import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(120),
  lastName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default('')
});

router.use(authenticate);
router.use(authorize('profile:read'));

router.get('/', async (request, response) => {
  const [owners] = await pool.execute(
    `SELECT bo.id, bo.badge_number AS badgeNumber, bo.first_name AS firstName,
            bo.last_name AS lastName, bo.phone, bo.owner_type AS ownerType,
    bo.status,
    DATE_FORMAT(bo.expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresAt,
    u.email
     FROM badge_owners bo
     JOIN users u ON u.id = bo.user_id
     WHERE bo.user_id = ?`,
    [request.user.id]
  );
  if (!owners.length) {
    throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Badgeowner profile was not found.');
  }
  response.json({ profile: owners[0] });
});

router.patch(
  '/',
  authorize('profile:update'),
  validateBody(profileSchema),
  async (request, response) => {
    const [owners] = await pool.execute(
      'SELECT id FROM badge_owners WHERE user_id = ?',
      [request.user.id]
    );
    if (!owners.length) {
      throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Badgeowner profile was not found.');
    }
    await pool.execute(
      `UPDATE badge_owners
       SET first_name = ?, last_name = ?, phone = ?
       WHERE user_id = ?`,
      [
        request.body.firstName,
        request.body.lastName,
        request.body.phone || null,
        request.user.id
      ]
    );
    response.json({
      profile: {
        firstName: request.body.firstName,
        lastName: request.body.lastName,
        phone: request.body.phone || null
      }
    });
  }
);

export default router;
