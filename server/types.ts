import type { Request } from 'express';

export type UserRole =
  | 'student'
  | 'admission_admin'
  | 'placement_officer'
  | 'store_manager'
  | 'super_admin';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  sessionVersion: number;
}

export interface AuthenticatedRequest extends Request {
  user?: SessionUser;
}
