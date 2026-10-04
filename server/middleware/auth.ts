import type { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import type { AuthenticatedRequest, SessionUser, UserRole } from '../types.js';

export const SESSION_COOKIE = 'campusconnect_session';

export function signSession(user: SessionUser): string {
  return jwt.sign(user, config.JWT_SECRET, {
    expiresIn: '8h',
    issuer: 'campusconnect',
    audience: 'campusconnect-web',
  });
}

export function requireAuth(request: AuthenticatedRequest, response: Response, next: NextFunction): void {
  const token = request.cookies?.[SESSION_COOKIE];
  if (!token) {
    response.status(401).json({ message: 'Please sign in to continue.' });
    return;
  }

  try {
    request.user = jwt.verify(token, config.JWT_SECRET, {
      issuer: 'campusconnect',
      audience: 'campusconnect-web',
    }) as SessionUser;
    next();
  } catch {
    response.clearCookie(SESSION_COOKIE);
    response.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction): void => {
    if (!request.user || (!roles.includes(request.user.role) && request.user.role !== 'super_admin')) {
      response.status(403).json({ message: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
