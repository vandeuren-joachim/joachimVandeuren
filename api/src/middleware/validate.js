import { ApiError } from '../errors.js';

export function validateBody(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      next(new ApiError(400, 'VALIDATION_ERROR', 'Request body is invalid.', result.error.issues));
      return;
    }
    request.body = result.data;
    next();
  };
}
