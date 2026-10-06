import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const routes = readFileSync(resolve('server/routes.ts'), 'utf8');

const routeContracts = [
  "router.post('/auth/login'",
  "router.post('/auth/logout'",
  "router.post('/auth/reset-password'",
  "router.post('/auth/change-password'",
  "router.get('/auth/me'",
  "router.patch('/profile'",
  "router.post('/profile/photo'",
  "router.get('/profile/photo'",
  "router.get('/courses'",
  "router.get('/dashboard'",
  "router.get('/notifications'",
  "router.patch('/notifications/:id/read'",
  "router.get('/admissions/me'",
  "router.post('/admissions'",
  "router.post('/admissions/documents'",
  "router.get('/placements'",
  "router.post('/placements/:id/apply'",
  "router.get('/store/products'",
  "router.post('/store/orders'",
  "router.get('/print/jobs'",
  "router.post('/print/jobs'",
  "router.get('/admin/overview'",
  "router.patch('/admin/admissions/:id'",
  "router.post('/admin/placements'",
  "router.get('/admin/placements/:driveId/candidates'",
  "router.post('/admin/placements/:driveId/notifications'",
  "router.patch('/admin/store-orders/:id'",
  "router.patch('/admin/products/:id'",
  "router.patch('/admin/print-jobs/:id'",
  "router.get('/admin/admission-links'",
  "router.post('/admin/admission-links'",
  "router.get('/admin/admission-submissions'",
  "router.post('/admin/admissions/import'",
  "router.get('/admin/admission-submissions/:id/documents/:documentIndex'",
  "router.patch('/admin/admission-submissions/:id'",
  "router.post('/admin/admission-submissions/:id/reset-credentials'",
  "router.get('/public/admission-links/:token'",
  "router.post('/public/admission-links/:token/applications'",
];

describe('frontend API route contract', () => {
  it.each(routeContracts)('implements %s', (route) => {
    expect(routes).toContain(route);
  });
});
