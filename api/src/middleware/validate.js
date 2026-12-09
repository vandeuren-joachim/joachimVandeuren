import { ApiError } from '../errors.js';

export function validateBody(schema) {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);
    if (!result.success) {
      const details = result.error.issues.map(({ code, path, message }) => ({
        code,
        path,
        message
      }));
      next(new ApiError(400, 'VALIDATION_ERROR', 'Request body is invalid.', details));
      return;
    }
    request.body = result.data;
    next();
  };
}
