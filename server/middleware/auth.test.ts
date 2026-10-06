import { describe, expect, it } from 'vitest';
import { canAccessRoles } from './auth.js';

describe('role access', () => {
  it('allows assigned roles and denies unrelated staff roles', () => {
    expect(canAccessRoles('admission_admin', ['admission_admin'])).toBe(true);
    expect(canAccessRoles('placement_officer', ['admission_admin'])).toBe(false);
  });

  it('allows super admins to perform staff work', () => {
    expect(canAccessRoles('super_admin', ['admission_admin'])).toBe(true);
    expect(canAccessRoles('super_admin', ['placement_officer'])).toBe(true);
    expect(canAccessRoles('super_admin', ['store_manager'])).toBe(true);
  });

  it('does not treat a super admin as a student account', () => {
    expect(canAccessRoles('super_admin', ['student'])).toBe(false);
    expect(canAccessRoles('super_admin', ['student', 'store_manager'])).toBe(false);
  });
});
