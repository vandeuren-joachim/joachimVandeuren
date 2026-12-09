import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
const createOwnerSchema = z.object({
  companyId: z.coerce.number().int().positive().optional(),
  email: z.string().email().max(254).transform((email) => email.trim().toLowerCase()),
  password: z.string().min(12).max(128),
  firstName: z.string().trim().min(1).max(120),
  lastName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(''),
  badgeNumber: z.string().trim().min(1).max(80),
  serialNumber: z.string().trim().min(1).max(80),
  ownerType: z.enum(['long_term', 'temporary']),
  expiresAt: z.string().datetime({ offset: true }).optional(),
  roomIds: z.array(z.coerce.number().int().positive()).max(100).default([])
}).superRefine((owner, context) => {
  if (owner.ownerType === 'temporary' && !owner.expiresAt) {
    context.addIssue({
      code: 'custom',
      path: ['expiresAt'],
      message: 'Temporary badgeowners must have an expiry date.'
    });
  }
  if (owner.ownerType === 'long_term' && owner.expiresAt) {
    context.addIssue({
      code: 'custom',
      path: ['expiresAt'],
      message: 'Long-term badgeowners cannot have an expiry date.'
    });
  }
  if (new Set(owner.roomIds).size !== owner.roomIds.length) {
    context.addIssue({
      code: 'custom',
      path: ['roomIds'],
      message: 'Room access entries must be unique.'
    });
  }
});
const statusSchema = z.object({
  status: z.enum(['active', 'suspended', 'revoked'])
});
const accessSchema = z.object({
  roomIds: z.array(z.coerce.number().int().positive()).max(100)
}).superRefine((access, context) => {
  if (new Set(access.roomIds).size !== access.roomIds.length) {
    context.addIssue({
      code: 'custom',
      path: ['roomIds'],
      message: 'Room access entries must be unique.'
    });
  }
});

router.use(authenticate);

router.get('/', authorize('badgeowners:read'), async (request, response) => {
  const companyId = request.user.role === 'client' ? request.user.companyId : request.query.companyId;
  const parameters = [];
  let where = '';
  if (companyId) {
    where = 'WHERE bo.company_id = ?';
    parameters.push(companyId);
  }

  const [badgeowners] = await pool.execute(
    `SELECT bo.id, bo.company_id AS companyId, c.name AS companyName,
            bo.badge_number AS badgeNumber, bo.first_name AS firstName,
            bo.last_name AS lastName, bo.phone, bo.owner_type AS ownerType,
            bo.status,
            DATE_FORMAT(bo.expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresAt,
            u.email,
            b.serial_number AS serialNumber, b.status AS badgeStatus,
            DATE_FORMAT(b.valid_until, '%Y-%m-%dT%H:%i:%s.000Z') AS badgeValidUntil
     FROM badge_owners bo
     JOIN companies c ON c.id = bo.company_id
     JOIN users u ON u.id = bo.user_id
     LEFT JOIN badges b ON b.badge_owner_id = bo.id
     ${where}
     ORDER BY bo.first_name, bo.last_name, u.email, bo.id`,
    parameters
  );
  response.json({ badgeowners });
});

router.post(
  '/',
  authorize('badgeowners:create', 'badgeowners:manage'),
  validateBody(createOwnerSchema),
  async (request, response) => {
    const companyId = request.user.role === 'client'
      ? request.user.companyId
      : request.body.companyId;
    if (!companyId) {
      throw new ApiError(400, 'COMPANY_REQUIRED', 'A company must be selected.');
    }

    const connection = await pool.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;

      const [companies] = await connection.execute(
        'SELECT id FROM companies WHERE id = ?',
        [companyId]
      );
      if (!companies.length) {
        throw new ApiError(404, 'COMPANY_NOT_FOUND', 'The selected company does not exist.');
      }

      if (request.body.roomIds.length) {
        const [rooms] = await connection.query(
          `SELECT id FROM server_rooms
           WHERE company_id = ? AND id IN (?)`,
          [companyId, request.body.roomIds]
        );
        if (rooms.length !== request.body.roomIds.length) {
          throw new ApiError(400, 'INVALID_ROOM_ACCESS', 'Every selected room must belong to the badgeowner company.');
        }
      }

      const passwordHash = await bcrypt.hash(request.body.password, 12);
      const [userResult] = await connection.execute(
        `INSERT INTO users (company_id, email, password_hash, role)
         VALUES (?, ?, ?, 'badgeowner')`,
        [companyId, request.body.email, passwordHash]
      );
      const expiresAt = request.body.expiresAt
        ? new Date(request.body.expiresAt).toISOString().slice(0, 19).replace('T', ' ')
        : null;
      const [ownerResult] = await connection.execute(
        `INSERT INTO badge_owners
           (user_id, company_id, badge_number, first_name, last_name, phone, owner_type, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userResult.insertId,
          companyId,
          request.body.badgeNumber,
          request.body.firstName,
          request.body.lastName,
          request.body.phone || null,
          request.body.ownerType,
          expiresAt
        ]
      );
      await connection.execute(
        'INSERT INTO badges (badge_owner_id, serial_number, valid_until) VALUES (?, ?, ?)',
        [ownerResult.insertId, request.body.serialNumber, expiresAt]
      );

      if (request.body.roomIds.length) {
        const accessRows = request.body.roomIds.map((roomId) => [ownerResult.insertId, roomId]);
        await connection.query(
          'INSERT INTO badge_owner_room_access (badge_owner_id, server_room_id) VALUES ?',
          [accessRows]
        );
      }
      await connection.commit();
      response.status(201).json({
        badgeowner: {
          id: String(ownerResult.insertId),
          companyId: String(companyId),
          email: request.body.email,
          firstName: request.body.firstName,
          lastName: request.body.lastName,
          badgeNumber: request.body.badgeNumber,
          serialNumber: request.body.serialNumber,
          ownerType: request.body.ownerType,
          status: 'active',
          expiresAt,
          roomIds: request.body.roomIds.map(String)
        }
      });
    } catch (error) {
      if (transactionStarted) {
        await connection.rollback();
      }
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'BADGEOWNER_CONFLICT', 'The email or badge number is already in use.');
      }
      throw error;
    } finally {
      connection.release();
    }
  }
);

router.get('/:id', authorize('badgeowners:read'), async (request, response) => {
  const parameters = [request.params.id];
  let companyFilter = '';
  if (request.user.role === 'client') {
    companyFilter = 'AND bo.company_id = ?';
    parameters.push(request.user.companyId);
  }
  const [owners] = await pool.execute(
    `SELECT bo.id, bo.company_id AS companyId, c.name AS companyName,
            bo.badge_number AS badgeNumber, bo.first_name AS firstName,
            bo.last_name AS lastName, bo.phone, bo.owner_type AS ownerType,
            bo.status,
            DATE_FORMAT(bo.expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresAt,
            u.email,
            b.serial_number AS serialNumber, b.status AS badgeStatus,
            DATE_FORMAT(b.valid_until, '%Y-%m-%dT%H:%i:%s.000Z') AS badgeValidUntil
     FROM badge_owners bo
     JOIN companies c ON c.id = bo.company_id
     JOIN users u ON u.id = bo.user_id
     LEFT JOIN badges b ON b.badge_owner_id = bo.id
     WHERE bo.id = ? ${companyFilter}`,
    parameters
  );
  if (!owners.length) {
    throw new ApiError(404, 'BADGEOWNER_NOT_FOUND', 'Badgeowner was not found.');
  }

  const [rooms] = await pool.execute(
    `SELECT sr.id, sr.name, h.name AS hallName, dc.name AS dataCenterName
     FROM badge_owner_room_access access
     JOIN server_rooms sr ON sr.id = access.server_room_id
     JOIN halls h ON h.id = sr.hall_id
     JOIN data_centers dc ON dc.id = h.data_center_id
     WHERE access.badge_owner_id = ?
     ORDER BY dc.name, h.name, sr.name`,
    [request.params.id]
  );
  response.json({ badgeowner: { ...owners[0], rooms } });
});

router.patch(
  '/:id/status',
  authorize('badgeowners:manage'),
  validateBody(statusSchema),
  async (request, response) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [owners] = await connection.execute(
        'SELECT id FROM badge_owners WHERE id = ?',
        [request.params.id]
      );
      if (!owners.length) {
        throw new ApiError(404, 'BADGEOWNER_NOT_FOUND', 'Badgeowner was not found.');
      }
      const [result] = await connection.execute(
        'UPDATE badge_owners SET status = ? WHERE id = ?',
        [request.body.status, request.params.id]
      );
      await connection.execute(
        'UPDATE badges SET status = ? WHERE badge_owner_id = ?',
        [request.body.status, request.params.id]
      );
      await connection.commit();
      response.json({ id: request.params.id, status: request.body.status });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
);

router.put(
  '/:id/room-access',
  authorize('room-access:manage'),
  validateBody(accessSchema),
  async (request, response) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [owners] = await connection.execute(
        'SELECT company_id FROM badge_owners WHERE id = ?',
        [request.params.id]
      );
      if (!owners.length) {
        throw new ApiError(404, 'BADGEOWNER_NOT_FOUND', 'Badgeowner was not found.');
      }

      const companyId = owners[0].company_id;
      if (request.body.roomIds.length) {
        const [rooms] = await connection.query(
          'SELECT id FROM server_rooms WHERE company_id = ? AND id IN (?)',
          [companyId, request.body.roomIds]
        );
        if (rooms.length !== request.body.roomIds.length) {
          throw new ApiError(400, 'INVALID_ROOM_ACCESS', 'Every selected room must belong to the badgeowner company.');
        }
      }

      await connection.execute(
        'DELETE FROM badge_owner_room_access WHERE badge_owner_id = ?',
        [request.params.id]
      );
      if (request.body.roomIds.length) {
        const accessRows = request.body.roomIds.map((roomId) => [request.params.id, roomId]);
        await connection.query(
          'INSERT INTO badge_owner_room_access (badge_owner_id, server_room_id) VALUES ?',
          [accessRows]
        );
      }
      await connection.commit();
      response.json({ badgeownerId: request.params.id, roomIds: request.body.roomIds.map(String) });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
);

export default router;
