import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { pool } from '../db.js';
import { ApiError } from '../errors.js';

const router = Router();

router.get('/access/:serialNumber', async (request, response) => {
  if (!config.SCANNER_API_KEY) {
    throw new ApiError(503, 'SCANNER_UNAVAILABLE', 'Scanner access is not configured.');
  }
  const providedKey = request.get('x-scanner-key') ?? '';
  const expected = Buffer.from(config.SCANNER_API_KEY);
  const provided = Buffer.from(providedKey);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    throw new ApiError(401, 'SCANNER_UNAUTHORIZED', 'A valid scanner key is required.');
  }

  const roomId = Number(request.query.roomId);
  if (!Number.isSafeInteger(roomId) || roomId <= 0) {
    throw new ApiError(400, 'INVALID_ROOM_ID', 'A positive roomId query parameter is required.');
  }

  const [badges] = await pool.execute(
    `SELECT b.id, b.status AS badgeStatus, bo.id AS badgeOwnerId,
            bo.status AS ownerStatus,
            (b.valid_from <= CURRENT_TIMESTAMP()) AS hasStarted,
            (b.valid_until IS NULL OR b.valid_until > UTC_TIMESTAMP()) AS badgeWithinValidity,
            (bo.expires_at IS NULL OR bo.expires_at > UTC_TIMESTAMP()) AS ownerWithinValidity
     FROM badges b
     JOIN badge_owners bo ON bo.id = b.badge_owner_id
     JOIN users u ON u.id = bo.user_id
     WHERE b.serial_number = ? AND u.status = 'active'`,
    [request.params.serialNumber]
  );
  const badge = badges[0];
  if (!badge) {
    response.json({ allowed: false, reason: 'badge_not_found' });
    return;
  }
  if (badge.badgeStatus !== 'active' || badge.ownerStatus !== 'active') {
    response.json({ allowed: false, reason: 'badge_inactive' });
    return;
  }
  if (!badge.hasStarted) {
    response.json({ allowed: false, reason: 'badge_not_yet_valid' });
    return;
  }
  if (!badge.badgeWithinValidity || !badge.ownerWithinValidity) {
    response.json({ allowed: false, reason: 'badge_expired' });
    return;
  }

  const [access] = await pool.execute(
    `SELECT 1
     FROM badge_owner_room_access
     WHERE badge_owner_id = ? AND server_room_id = ?`,
    [badge.badgeOwnerId, roomId]
  );
  response.json({
    allowed: access.length > 0,
    reason: access.length ? 'access_granted' : 'room_access_denied'
  });
});

export default router;
