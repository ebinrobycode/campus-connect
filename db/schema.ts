import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const admissionLinks = sqliteTable('admission_links', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull(),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
}, (table) => [
  uniqueIndex('idx_admission_links_token_hash').on(table.tokenHash),
  index('idx_admission_links_created_at').on(table.createdAt),
]);

export const admissionSubmissions = sqliteTable('admission_submissions', {
  id: text('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  dateOfBirth: text('date_of_birth').notNull(),
  department: text('department').notNull(),
  courseCode: text('course_code').notNull(),
  courseName: text('course_name').notNull(),
  guardianName: text('guardian_name').notNull(),
  guardianPhone: text('guardian_phone').notNull(),
  address: text('address').notNull(),
  previousQualification: text('previous_qualification').notNull(),
  aggregatePercentage: real('aggregate_percentage').notNull(),
  status: text('status').notNull().default('submitted'),
  documentsJson: text('documents_json').notNull().default('[]'),
  reviewerNotes: text('reviewer_notes'),
  submittedAt: text('submitted_at').notNull(),
  approvedUserId: text('approved_user_id'),
}, (table) => [
  uniqueIndex('idx_admission_submissions_email').on(table.email),
  index('idx_admission_submissions_submitted_at').on(table.submittedAt),
  index('idx_admission_submissions_status').on(table.status),
]);
