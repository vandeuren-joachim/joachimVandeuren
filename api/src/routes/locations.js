import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();
const dataCenterSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(3).max(255)
});
const hallSchema = z.object({
  dataCenterId: z.coerce.number().int().positive(),
  name: z.string().trim().min(1).max(120)
});
const roomSchema = z.object({
  hallId: z.coerce.number().int().positive(),
  companyId: z.coerce.number().int().positive(),
  name: z.string().trim().min(1).max(120)
});

router.use(authenticate);

router.get('/data-centers', authorize('rooms:read'), async (_request, response) => {
  const [dataCenters] = await pool.execute(
    'SELECT id, name, address FROM data_centers ORDER BY name'
  );
  response.json({ dataCenters });
});

router.post(
  '/data-centers',
  authorize('locations:manage'),
  validateBody(dataCenterSchema),
  async (request, response) => {
    try {
      const [result] = await pool.execute(
        'INSERT INTO data_centers (name, address) VALUES (?, ?)',
        [request.body.name, request.body.address]
      );
      response.status(201).json({
        dataCenter: {
          id: String(result.insertId),
          name: request.body.name,
          address: request.body.address
        }
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'DATA_CENTER_EXISTS', 'A data center with that name already exists.');
      }
      throw error;
    }
  }
);

router.post(
  '/halls',
  authorize('locations:manage'),
  validateBody(hallSchema),
  async (request, response) => {
    try {
      const [result] = await pool.execute(
        'INSERT INTO halls (data_center_id, name) VALUES (?, ?)',
        [request.body.dataCenterId, request.body.name]
      );
      response.status(201).json({
        hall: {
          id: String(result.insertId),
          dataCenterId: String(request.body.dataCenterId),
          name: request.body.name
        }
      });
    } catch (error) {
      if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new ApiError(404, 'DATA_CENTER_NOT_FOUND', 'The selected data center does not exist.');
      }
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'HALL_EXISTS', 'A hall with that name already exists in this data center.');
      }
      throw error;
    }
  }
);

router.get('/halls', authorize('rooms:read'), async (request, response) => {
  const dataCenterId = request.query.dataCenterId;
  const parameters = [];
  let where = '';
  if (dataCenterId !== undefined) {
    const parsedId = Number(dataCenterId);
    if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
      throw new ApiError(400, 'INVALID_DATA_CENTER_ID', 'dataCenterId must be a positive integer.');
    }
    where = 'WHERE h.data_center_id = ?';
    parameters.push(parsedId);
  }
  const [halls] = await pool.execute(
    `SELECT h.id, h.data_center_id AS dataCenterId,
            dc.name AS dataCenterName, h.name
     FROM halls h
     JOIN data_centers dc ON dc.id = h.data_center_id
     ${where}
     ORDER BY dc.name, h.name`,
    parameters
  );
  response.json({ halls });
});

router.get('/rooms', authorize('rooms:read'), async (request, response) => {
  const companyId = request.user.role === 'client' ? request.user.companyId : request.query.companyId;
  const parameters = [];
  let where = '';
  if (companyId) {
    where = 'WHERE sr.company_id = ?';
    parameters.push(companyId);
  }

  const [rooms] = await pool.execute(
    `SELECT sr.id, sr.name, sr.company_id AS companyId, c.name AS companyName,
            h.id AS hallId, h.name AS hallName,
            dc.id AS dataCenterId, dc.name AS dataCenterName
     FROM server_rooms sr
     JOIN companies c ON c.id = sr.company_id
     JOIN halls h ON h.id = sr.hall_id
     JOIN data_centers dc ON dc.id = h.data_center_id
     ${where}
     ORDER BY sr.name, h.name, dc.name, c.name, sr.id`,
    parameters
  );
  response.json({ rooms });
});

router.post(
  '/rooms',
  authorize('locations:manage'),
  validateBody(roomSchema),
  async (request, response) => {
    try {
      const [result] = await pool.execute(
        'INSERT INTO server_rooms (hall_id, company_id, name) VALUES (?, ?, ?)',
        [request.body.hallId, request.body.companyId, request.body.name]
      );
      response.status(201).json({
        room: {
          id: String(result.insertId),
          hallId: String(request.body.hallId),
          companyId: String(request.body.companyId),
          name: request.body.name
        }
      });
    } catch (error) {
      if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new ApiError(404, 'LOCATION_OR_COMPANY_NOT_FOUND', 'The selected hall or company does not exist.');
      }
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ApiError(409, 'ROOM_EXISTS', 'A room with that name already exists in this hall.');
      }
      throw error;
    }
  }
);

export default router;
