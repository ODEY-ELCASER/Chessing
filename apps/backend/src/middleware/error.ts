import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@chessing/shared';
import { AppError } from '../lib/AppError.js';
import { isProd } from '../config/env.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

// Express recognizes error handlers by their 4-argument signature.
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = String(req.id);
  let status = 500;
  let body: ApiErrorBody['error'] = {
    code: 'INTERNAL_ERROR',
    message: 'Something went wrong',
    requestId,
  };

  if (err instanceof AppError) {
    status = err.statusCode;
    body = { code: err.code, message: err.message, details: err.details, requestId };
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid request data',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      requestId,
    };
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    body = { code: 'INVALID_JSON', message: 'Malformed JSON body', requestId };
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    body = { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large', requestId };
  }

  if (status >= 500) {
    req.log?.error({ err }, 'Unhandled error');
    if (!isProd && err instanceof Error) body.details = { stack: err.stack };
  } else {
    req.log?.warn({ code: body.code, status }, body.message);
  }

  res.status(status).json({ error: body } satisfies ApiErrorBody);
};
