import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const notFound: RequestHandler = (_request, response) => {
  response.status(404).json({ message: 'The requested resource was not found.' });
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      message: 'Please correct the highlighted information.',
      issues: error.flatten().fieldErrors,
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    response.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? 'The uploaded file is larger than the allowed limit.' : error.message });
    return;
  }

  if (error instanceof HttpError) {
    response.status(error.status).json({ message: error.message });
    return;
  }

  console.error(error);
  response.status(500).json({ message: 'Something went wrong. Please try again.' });
};
