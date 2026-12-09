import { ApiError } from '../errors.js';
import { hasPermission } from '../permissions.js';

export function authorize(...permissions) {
  return (request, _response, next) => {
    if (permissions.some((permission) => hasPermission(request.user?.role, permission))) {
      next();
      return;
    }
    next(new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
  };
}
