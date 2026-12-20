import AppError from '../utils/AppError.js';

const validate = (schema) => (req, _res, next) => {
  const result = schema.safeParse({
    body: req.body,
    query: req.query,
    params: req.params,
  });

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.slice(1).join('.') || 'body',
      message: issue.message,
    }));
    return next(new AppError('Validation failed', 400, errors));
  }

  // Replace with Zod-stripped/sanitized values to prevent mass assignment
  if (result.data.body) req.body = result.data.body;
  if (result.data.query) req.query = result.data.query;
  if (result.data.params) req.params = result.data.params;

  return next();
};

export default validate;
