import type { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';
import type { AuthenticatedRequest, SessionUser, UserRole } from '../types.js';

export const SESSION_COOKIE = 'campusconnect_session';

export function signSession(user: SessionUser): string {
  return jwt.sign({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    sessionVersion: user.sessionVersion,
  }, config.JWT_SECRET, {
    expiresIn: '8h',
    issuer: 'campusconnect',
    audience: 'campusconnect-web',
  });
}

export function setSessionCookie(response: Response, user: SessionUser): void {
  response.cookie(SESSION_COOKIE, signSession(user), {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE, { path: '/', sameSite: 'lax', secure: config.COOKIE_SECURE });
}

export function canAccessRoles(userRole: UserRole, roles: UserRole[]): boolean {
  return roles.includes(userRole) || (userRole === 'super_admin' && !roles.includes('student'));
}

export async function requireAuth(request: AuthenticatedRequest, response: Response, next: NextFunction): Promise<void> {
  const token = request.cookies?.[SESSION_COOKIE];
  if (!token) {
    response.status(401).json({ message: 'Please sign in to continue.' });
    return;
  }

  let decoded: SessionUser;
  try {
    decoded = jwt.verify(token, config.JWT_SECRET, {
      issuer: 'campusconnect',
      audience: 'campusconnect-web',
    }) as SessionUser;
  } catch {
    clearSessionCookie(response);
    response.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    return;
  }

  try {
    const result = await pool.query<{ role: UserRole; isActive: boolean; sessionVersion: number }>(
      `SELECT role, is_active AS "isActive", session_version AS "sessionVersion"
         FROM users WHERE id = $1`,
      [decoded.id],
    );
    const account = result.rows[0];
    if (!account?.isActive || Number(account.sessionVersion) !== Number(decoded.sessionVersion)) {
      clearSessionCookie(response);
      response.status(401).json({ message: 'Your session is no longer valid. Please sign in again.' });
      return;
    }
    request.user = { ...decoded, role: account.role, sessionVersion: Number(account.sessionVersion) };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction): void => {
    if (!request.user || !canAccessRoles(request.user.role, roles)) {
      response.status(403).json({ message: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
