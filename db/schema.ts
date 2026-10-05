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

export const hostedStudents = sqliteTable('hosted_students', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  department: text('department').notNull(),
  semester: integer('semester').notNull().default(1),
  profilePhotoKey: text('profile_photo_key'),
  profilePhotoContentType: text('profile_photo_content_type'),
  profilePhotoUpdatedAt: text('profile_photo_updated_at'),
  passwordSalt: text('password_salt').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  uniqueIndex('idx_hosted_students_email').on(table.email),
]);

export const hostedStudentSessions = sqliteTable('hosted_student_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  studentId: text('student_id').notNull().references(() => hostedStudents.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at').notNull(),
}, (table) => [
  index('idx_hosted_student_sessions_student').on(table.studentId),
  index('idx_hosted_student_sessions_expires').on(table.expiresAt),
]);
