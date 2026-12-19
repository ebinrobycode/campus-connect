import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { PDFDocument } from 'pdf-lib';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { pool, withTransaction } from './db.js';
import { clearSessionCookie, requireAuth, requireRole, setSessionCookie } from './middleware/auth.js';
import { HttpError, notFound } from './middleware/errors.js';
import { calculatePrintCost } from './services/pricing.js';
import {
  evaluatePlacementEligibility,
  MINIMUM_PLACEMENT_SEMESTER,
  placementDriveInputSchema,
  type PlacementCandidateProfile,
  type PlacementDriveCriteria,
  type PlacementEligibilityEvaluation,
} from './services/placement.js';
import { deleteStoredFile, readStoredFile, storeFile } from './services/storage.js';
import {
  describeStoreOrderTransitionError,
  isStoreOrderTransitionAllowed,
  STORE_ORDER_ACTION_STATUSES,
  type StoreOrderStatus,
} from './services/store-orders.js';
import {
  describeAdmissionTransitionError,
  describePrintJobTransitionError,
  isAdmissionTransitionAllowed,
  isPrintJobTransitionAllowed,
  type AdmissionWorkflowStatus,
  type PrintJobWorkflowStatus,
} from './services/workflows.js';
import type { AuthenticatedRequest, SessionUser, UserRole } from './types.js';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false });
const publicAdmissionLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter: (_request, file, callback) => {
    callback(null, file.mimetype === 'application/pdf');
  },
});
const profilePhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
});

const loginSchema = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(8).max(200) });
const strongPasswordSchema = z.string().min(12).max(200)
  .regex(/[a-z]/, 'Include a lowercase letter.')
  .regex(/[A-Z]/, 'Include an uppercase letter.')
  .regex(/[0-9]/, 'Include a number.')
  .regex(/[^A-Za-z0-9]/, 'Include a symbol.');
const resetPasswordSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  phone: z.string().trim().min(7).max(24),
  newPassword: strongPasswordSchema,
}).strict();
const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(200),
  newPassword: strongPasswordSchema,
}).strict();
const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(24),
  address: z.string().trim().min(5).max(500),
}).strict();
const admissionSchema = z.object({
  courseId: z.string().uuid().optional(),
  guardianName: z.string().trim().min(2).max(120),
  guardianPhone: z.string().trim().min(7).max(24),
  address: z.string().trim().min(5).max(500),
  previousQualification: z.string().trim().min(2).max(160),
  aggregatePercentage: z.coerce.number().min(0).max(100),
  submit: z.boolean().optional().default(false),
});
const admissionSubmissionSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().min(7).max(24),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value && date <= new Date();
  }, 'Enter a valid date of birth.'),
  department: z.string().trim().min(2).max(120),
  courseCode: z.string().trim().min(2).max(32).transform((value) => value.toUpperCase()),
  guardianName: z.string().trim().min(2).max(120),
  guardianPhone: z.string().trim().min(7).max(24),
  address: z.string().trim().min(5).max(500),
  previousQualification: z.string().trim().min(2).max(160),
  aggregatePercentage: z.coerce.number().min(0).max(100),
}).strict();
const admissionReviewSchema = z.object({
  status: z.enum(['under_review', 'approved', 'rejected']),
  reviewerNotes: z.string().trim().max(1000).default(''),
  documentsReviewed: z.boolean().default(false),
}).strict();
const admissionImportSchema = z.object({ students: z.array(admissionSubmissionSchema).min(1).max(500) }).strict();
const orderSchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(10) })).min(1).max(20),
  paymentMethod: z.literal('counter').default('counter'),
});
const storeOrderStatusSchema = z.object({
  status: z.enum(STORE_ORDER_ACTION_STATUSES),
}).strict();
const printSchema = z.object({
  copies: z.coerce.number().int().min(1).max(20),
  color: z.enum(['true', 'false']).transform((value) => value === 'true'),
  duplex: z.enum(['true', 'false']).transform((value) => value === 'true'),
  paperSize: z.enum(['A4', 'A3']).default('A4'),
  notes: z.string().trim().max(240).optional(),
});
const placementNotificationSchema = z.object({
  studentIds: z.array(z.string().uuid()).min(1).max(250)
    .transform((studentIds) => [...new Set(studentIds)]),
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(3).max(1000),
}).strict();

function authRequest(request: AuthenticatedRequest): SessionUser {
  if (!request.user) throw new HttpError(401, 'Please sign in to continue.');
  return request.user;
}

function routeId(value: string | string[] | undefined): string {
  const id = Array.isArray(value) ? value[0] : value;
  if (!id) throw new HttpError(400, 'A resource identifier is required.');
  return id;
}

function publicUser(row: Record<string, unknown>) {
  const profilePhotoUpdatedAt = row.profilePhotoUpdatedAt ? new Date(String(row.profilePhotoUpdatedAt)).valueOf() : undefined;
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    admissionNumber: row.admissionNumber,
    department: row.department,
    semester: row.semester,
    phone: row.phone || '',
    address: row.address || '',
    profilePhotoUrl: row.profilePhotoKey ? `/api/profile/photo${profilePhotoUpdatedAt ? `?v=${profilePhotoUpdatedAt}` : ''}` : undefined,
    cgpa: row.cgpa === null || row.cgpa === undefined ? undefined : Number(row.cgpa),
    activeBacklogs: row.activeBacklogs,
    skills: row.skills || [],
    verifiedSkills: row.verifiedSkills || [],
  };
}

function normalizedPhone(value: string): string {
  return value.replace(/\D/g, '');
}

function isValidProfilePhoto(file: Express.Multer.File): boolean {
  if (file.mimetype === 'image/jpeg') return file.buffer.length >= 3
    && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
  if (file.mimetype === 'image/png') return file.buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (file.mimetype === 'image/webp') return file.buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && file.buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  return false;
}

function applicationFromRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentName: row.studentName,
    email: row.email,
    courseId: row.courseId,
    courseName: row.courseName,
    courseCode: row.courseCode,
    status: row.status,
    guardianName: row.guardianName || '',
    guardianPhone: row.guardianPhone || '',
    address: row.address || '',
    previousQualification: row.previousQualification || '',
    aggregatePercentage: Number(row.aggregatePercentage || 0),
    documents: row.documents || [],
    reviewerNotes: row.reviewerNotes,
    submittedAt: row.submittedAt,
  };
}

function driveCriteriaFromRow(row: Record<string, unknown>): PlacementDriveCriteria {
  return {
    minimumCgpa: Number(row.minimumCgpa),
    maximumBacklogs: Number(row.maximumBacklogs),
    eligibleDepartments: (row.eligibleDepartments || []) as string[],
    requiredSkills: (row.requiredSkills || []) as string[],
    minimumVerifiedSkillMatches: Number(row.minimumVerifiedSkillMatches || 0),
    allowSkillBasedCgpaException: Boolean(row.allowSkillBasedCgpaException),
    skillExceptionMaxCgpaGap: Number(row.skillExceptionMaxCgpaGap ?? 0.5),
  };
}

function driveFromRow(row: Record<string, unknown>, profile?: PlacementCandidateProfile) {
  const criteria = driveCriteriaFromRow(row);
  const evaluation = profile ? evaluatePlacementEligibility(profile, criteria) : undefined;
  return {
    id: row.id,
    company: row.company,
    roleTitle: row.roleTitle,
    description: row.description,
    location: row.location,
    employmentType: row.employmentType,
    packageLpa: Number(row.packageLpa),
    minimumCgpa: criteria.minimumCgpa,
    maximumBacklogs: criteria.maximumBacklogs,
    eligibleDepartments: criteria.eligibleDepartments,
    requiredSkills: criteria.requiredSkills,
    minimumVerifiedSkillMatches: criteria.minimumVerifiedSkillMatches,
    minimumSkillMatches: criteria.minimumVerifiedSkillMatches,
    allowSkillBasedCgpaException: criteria.allowSkillBasedCgpaException,
    allowSkillException: criteria.allowSkillBasedCgpaException,
    skillExceptionMaxCgpaGap: criteria.skillExceptionMaxCgpaGap,
    skillExceptionCgpaDelta: criteria.skillExceptionMaxCgpaGap,
    applicationDeadline: row.applicationDeadline,
    driveDate: row.driveDate,
    eligible: evaluation?.eligible ?? true,
    eligibilityType: evaluation?.eligibilityType,
    eligibilityReasons: evaluation?.reasons,
    applied: Boolean(row.applied),
    applicationCount: Number(row.applicationCount || 0),
  };
}

function productFromRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category,
    description: row.description,
    price: Number(row.price),
    stock: row.stock,
    lowStockThreshold: row.lowStockThreshold,
    icon: row.icon,
  };
}

function printJobFromRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    jobNumber: row.jobNumber,
    originalFilename: row.originalFilename,
    pageCount: row.pageCount,
    copies: row.copies,
    color: row.color,
    duplex: row.duplex,
    paperSize: row.paperSize,
    amount: Number(row.amount),
    status: row.status,
    pickupToken: row.pickupToken,
    createdAt: row.createdAt,
    studentName: row.studentName,
  };
}

function orderFromRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentName: row.studentName,
    studentEmail: row.studentEmail,
    orderNumber: row.orderNumber,
    status: row.status,
    paymentMethod: row.paymentMethod,
    totalAmount: Number(row.totalAmount),
    pickupToken: row.pickupToken,
    createdAt: row.createdAt,
    items: row.items || [],
  };
}

async function getUserById(userId: string, database: PoolClient | typeof pool = pool) {
  const result = await database.query(
    `SELECT u.id, u.email, u.full_name AS "fullName", u.role,
            u.session_version AS "sessionVersion",
            profile.admission_number AS "admissionNumber", profile.department,
            profile.semester, profile.cgpa, profile.active_backlogs AS "activeBacklogs",
            profile.skills, profile.verified_skills AS "verifiedSkills",
            profile.phone, profile.address,
            profile.profile_photo_key AS "profilePhotoKey",
            profile.profile_photo_updated_at AS "profilePhotoUpdatedAt"
       FROM users AS u
       LEFT JOIN student_profiles AS profile ON profile.user_id = u.id
      WHERE u.id = $1 AND u.is_active = TRUE`,
    [userId],
  );
  if (!result.rows[0]) throw new HttpError(401, 'Your account is no longer active.');
  return result.rows[0] as Record<string, unknown>;
}

async function audit(actorId: string, action: string, entityType: string, entityId?: string, metadata: object = {}) {
  await pool.query(
    'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES ($1, $2, $3, $4, $5)',
    [actorId, action, entityType, entityId || null, JSON.stringify(metadata)],
  );
}

async function hasAdmissionEmail(email: string, client: PoolClient | typeof pool = pool): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)
     UNION ALL SELECT 1 FROM admission_submissions
       WHERE LOWER(email) = LOWER($1) AND status IN ('submitted', 'under_review', 'approved')
     LIMIT 1`,
    [email],
  );
  return result.rows.length > 0;
}

function admissionSubmissionFromRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    dateOfBirth: row.dateOfBirth ? String(row.dateOfBirth).slice(0, 10) : '',
    department: row.department,
    courseCode: row.courseCode,
    courseName: row.courseName,
    guardianName: row.guardianName,
    guardianPhone: row.guardianPhone,
    address: row.address,
    previousQualification: row.previousQualification,
    aggregatePercentage: Number(row.aggregatePercentage),
    documents: row.documents || [],
    status: row.status,
    reviewerNotes: row.reviewerNotes,
    submittedAt: row.submittedAt,
    approvedUserId: row.approvedUserId,
  };
}

async function getProfile(userId: string) {
  const result = await pool.query<{
    cgpa: string;
    activeBacklogs: number;
    department?: string;
    semester: number | null;
    skills: string[];
    verifiedSkills: string[];
  }>(
    `SELECT cgpa, active_backlogs AS "activeBacklogs", department, semester, skills,
            verified_skills AS "verifiedSkills"
       FROM student_profiles WHERE user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  return row
    ? {
        profileComplete: true,
        cgpa: Number(row.cgpa),
        activeBacklogs: row.activeBacklogs,
        department: row.department,
        semester: Number(row.semester || 0),
        skills: row.skills || [],
        verifiedSkills: row.verifiedSkills || [],
      }
    : {
        profileComplete: false,
        cgpa: 0,
        activeBacklogs: 0,
        department: undefined,
        semester: 0,
        skills: [],
        verifiedSkills: [],
      };
}

async function listDrives(userId?: string) {
  const result = await pool.query(
    `SELECT d.id, d.company, d.role_title AS "roleTitle", d.description, d.location,
            d.employment_type AS "employmentType", d.package_lpa AS "packageLpa",
            d.minimum_cgpa AS "minimumCgpa", d.maximum_backlogs AS "maximumBacklogs",
            d.eligible_departments AS "eligibleDepartments", d.required_skills AS "requiredSkills",
            d.minimum_verified_skill_matches AS "minimumVerifiedSkillMatches",
            d.allow_skill_based_cgpa_exception AS "allowSkillBasedCgpaException",
            d.skill_exception_max_cgpa_gap AS "skillExceptionMaxCgpaGap",
            d.application_deadline AS "applicationDeadline",
            d.drive_date AS "driveDate",
            EXISTS(SELECT 1 FROM placement_applications pa WHERE pa.drive_id = d.id AND pa.student_id = $1) AS applied,
            (SELECT COUNT(*) FROM placement_applications pa WHERE pa.drive_id = d.id) AS "applicationCount"
       FROM placement_drives d
      WHERE d.is_published = TRUE AND d.application_deadline >= NOW()
      ORDER BY d.application_deadline`,
    [userId || null],
  );
  const profile = userId ? await getProfile(userId) : undefined;
  return result.rows.map((row) => driveFromRow(row, profile));
}

interface PlacementCandidateMatch {
  userId: string;
  fullName: string;
  email: string;
  admissionNumber: string | null;
  department: string | null;
  semester: number | null;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
  verifiedSkills: string[];
  notified: boolean;
  eligible: boolean;
  eligibilityType: PlacementEligibilityEvaluation['eligibilityType'];
  reasons: PlacementEligibilityEvaluation['reasons'];
}

async function getPlacementCandidates(driveId: string, client?: PoolClient) {
  const database = client || pool;
  const driveResult = await database.query(
    `SELECT d.id, d.company, d.role_title AS "roleTitle", d.description, d.location,
            d.employment_type AS "employmentType", d.package_lpa AS "packageLpa",
            d.minimum_cgpa AS "minimumCgpa", d.maximum_backlogs AS "maximumBacklogs",
            d.eligible_departments AS "eligibleDepartments", d.required_skills AS "requiredSkills",
            d.minimum_verified_skill_matches AS "minimumVerifiedSkillMatches",
            d.allow_skill_based_cgpa_exception AS "allowSkillBasedCgpaException",
            d.skill_exception_max_cgpa_gap AS "skillExceptionMaxCgpaGap",
            d.application_deadline AS "applicationDeadline", d.drive_date AS "driveDate",
            d.is_published AS "isPublished",
            (SELECT COUNT(*) FROM placement_applications pa WHERE pa.drive_id = d.id) AS "applicationCount"
       FROM placement_drives d WHERE d.id = $1${client ? ' FOR SHARE' : ''}`,
    [driveId],
  );
  const driveRow = driveResult.rows[0] as Record<string, unknown> | undefined;
  if (!driveRow) throw new HttpError(404, 'Placement drive not found.');

  const criteria = driveCriteriaFromRow(driveRow);
  const candidateResult = await database.query(
    `SELECT u.id AS "userId", u.full_name AS "fullName", u.email,
            s.id AS "profileId", s.admission_number AS "admissionNumber", s.department,
            s.semester, COALESCE(s.cgpa, 0) AS cgpa,
            COALESCE(s.active_backlogs, 0) AS "activeBacklogs",
            COALESCE(s.skills, '{}') AS skills,
            COALESCE(s.verified_skills, '{}') AS "verifiedSkills",
            EXISTS (
              SELECT 1 FROM placement_notification_sends AS sent
               WHERE sent.drive_id = $1 AND sent.recipient_user_id = u.id
            ) AS notified
       FROM users u
       LEFT JOIN student_profiles s ON s.user_id = u.id
      WHERE u.role = 'student' AND u.is_active = TRUE
        AND COALESCE(s.semester, 0) >= $2
      ORDER BY u.full_name, u.id`,
    [driveId, MINIMUM_PLACEMENT_SEMESTER],
  );

  const candidates: PlacementCandidateMatch[] = candidateResult.rows.map((candidateRow) => {
    const candidate = candidateRow as Record<string, unknown>;
    const profile: PlacementCandidateProfile = {
      profileComplete: Boolean(candidate.profileId),
      cgpa: Number(candidate.cgpa),
      activeBacklogs: Number(candidate.activeBacklogs),
      department: candidate.department ? String(candidate.department) : undefined,
      skills: (candidate.skills || []) as string[],
      verifiedSkills: (candidate.verifiedSkills || []) as string[],
    };
    const evaluation = evaluatePlacementEligibility(profile, criteria);
    return {
      userId: String(candidate.userId),
      fullName: String(candidate.fullName),
      email: String(candidate.email),
      admissionNumber: candidate.admissionNumber ? String(candidate.admissionNumber) : null,
      department: profile.department || null,
      semester: candidate.semester === null || candidate.semester === undefined ? null : Number(candidate.semester),
      cgpa: profile.cgpa,
      activeBacklogs: profile.activeBacklogs,
      skills: profile.skills,
      verifiedSkills: profile.verifiedSkills,
      notified: Boolean(candidate.notified),
      eligible: evaluation.eligible,
      eligibilityType: evaluation.eligibilityType,
      reasons: evaluation.reasons,
    };
  });
  const eligibilityRank = { standard: 0, skill_exception: 1, ineligible: 2 } as const;
  candidates.sort((left, right) => eligibilityRank[left.eligibilityType] - eligibilityRank[right.eligibilityType]
    || left.fullName.localeCompare(right.fullName));

  return {
    drive: {
      ...driveFromRow(driveRow),
      isPublished: Boolean(driveRow.isPublished),
    },
    candidates,
  };
}

async function listProducts() {
  const result = await pool.query(
    `SELECT id, sku, name, category, description, price, stock,
            low_stock_threshold AS "lowStockThreshold", icon
       FROM products WHERE is_active = TRUE ORDER BY category, name`,
  );
  return result.rows.map(productFromRow);
}

async function listPrintJobs(userId?: string) {
  const result = await pool.query(
    `SELECT p.id, p.job_number AS "jobNumber", p.original_filename AS "originalFilename",
            p.page_count AS "pageCount", p.copies, p.color, p.duplex, p.paper_size AS "paperSize",
            p.amount, p.status, p.pickup_token AS "pickupToken", p.created_at AS "createdAt",
            u.full_name AS "studentName"
       FROM print_jobs p JOIN users u ON u.id = p.student_id
      WHERE ($1::uuid IS NULL OR p.student_id = $1)
      ORDER BY p.created_at DESC LIMIT 100`,
    [userId || null],
  );
  return result.rows.map(printJobFromRow);
}

async function listOrders(userId?: string) {
  const result = await pool.query(
    `SELECT o.id, o.student_id AS "studentId", u.full_name AS "studentName", u.email AS "studentEmail",
            o.order_number AS "orderNumber", o.status, o.payment_method AS "paymentMethod",
            o.total_amount AS "totalAmount", o.pickup_token AS "pickupToken", o.created_at AS "createdAt",
            COALESCE(json_agg(json_build_object(
              'productId', p.id, 'productName', p.name, 'quantity', i.quantity, 'unitPrice', i.unit_price
            ) ORDER BY i.id)
              FILTER (WHERE i.id IS NOT NULL), '[]') AS items
       FROM store_orders o
       JOIN users u ON u.id = o.student_id
       LEFT JOIN store_order_items i ON i.order_id = o.id
       LEFT JOIN products p ON p.id = i.product_id
      WHERE ($1::uuid IS NULL OR o.student_id = $1)
      GROUP BY o.id, u.id, u.full_name, u.email
      ORDER BY CASE WHEN o.status IN ('pending_payment', 'confirmed', 'ready') THEN 0 ELSE 1 END,
               o.created_at DESC
      LIMIT 100`,
    [userId || null],
  );
  return result.rows.map(orderFromRow);
}

async function listAdmissions() {
  const result = await pool.query(
    `SELECT a.id, a.student_id AS "studentId", u.full_name AS "studentName", u.email,
            a.course_id AS "courseId", c.name AS "courseName", c.code AS "courseCode", a.status,
            a.guardian_name AS "guardianName", a.guardian_phone AS "guardianPhone", a.address,
            a.previous_qualification AS "previousQualification", a.aggregate_percentage AS "aggregatePercentage",
            a.documents, a.reviewer_notes AS "reviewerNotes", a.submitted_at AS "submittedAt"
       FROM admission_applications a JOIN users u ON u.id = a.student_id JOIN courses c ON c.id = a.course_id
      ORDER BY CASE a.status WHEN 'submitted' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END, a.updated_at DESC`,
  );
  return result.rows.map(applicationFromRow);
}

router.get('/health', async (_request, response, next) => {
  try {
    await pool.query('SELECT 1');
    response.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
});

router.post('/auth/login', authLimiter, async (request, response) => {
  const input = loginSchema.parse(request.body);
  const result = await pool.query(
    `SELECT u.id, u.email, u.password_hash AS "passwordHash", u.full_name AS "fullName", u.role,
            u.session_version AS "sessionVersion",
            s.admission_number AS "admissionNumber", s.department, s.semester, s.cgpa,
            s.active_backlogs AS "activeBacklogs", s.skills,
            s.verified_skills AS "verifiedSkills", s.phone, s.address,
            s.profile_photo_key AS "profilePhotoKey", s.profile_photo_updated_at AS "profilePhotoUpdatedAt"
       FROM users u LEFT JOIN student_profiles s ON s.user_id = u.id
      WHERE (LOWER(u.email) = LOWER($1) OR UPPER(u.temporary_login_id) = UPPER($1))
        AND u.is_active = TRUE`,
    [input.email],
  );
  const row = result.rows[0];
  if (!row || !(await bcrypt.compare(input.password, row.passwordHash))) throw new HttpError(401, 'Email or password is incorrect.');
  const sessionUser: SessionUser = {
    id: String(row.id), email: String(row.email), fullName: String(row.fullName), role: row.role,
    sessionVersion: Number(row.sessionVersion),
  };
  setSessionCookie(response, sessionUser);
  await audit(String(row.id), 'login', 'session');
  response.json({ user: publicUser(row) });
});

router.post('/auth/logout', (request, response) => {
  clearSessionCookie(response);
  response.status(204).send();
});

router.post('/auth/reset-password', authLimiter, async (request, response) => {
  const input = resetPasswordSchema.parse(request.body);
  const accountResult = await pool.query<{
    id: string;
    fullName: string;
    phone: string | null;
    dateOfBirth: string | null;
  }>(
    `SELECT u.id, u.full_name AS "fullName", profile.phone,
            profile.date_of_birth::text AS "dateOfBirth"
       FROM users AS u
       JOIN student_profiles AS profile ON profile.user_id = u.id
      WHERE LOWER(u.email) = LOWER($1) AND u.role = 'student' AND u.is_active = TRUE`,
    [input.email],
  );
  const account = accountResult.rows[0];
  const matches = account
    && account.dateOfBirth === input.dateOfBirth
    && normalizedPhone(account.phone || '') === normalizedPhone(input.phone);
  if (!matches) throw new HttpError(400, 'The account details do not match our records. Contact Admissions for help.');
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE users SET password_hash = $1, temporary_login_id = NULL, session_version = session_version + 1, updated_at = NOW()
        WHERE id = $2`,
      [passwordHash, account.id],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'password_reset', 'user', $1, '{}'::jsonb)`,
      [account.id],
    );
  });
  clearSessionCookie(response);
  response.json({ message: 'Password reset successfully. Sign in with your new password.' });
});

router.get('/auth/me', requireAuth, async (request: AuthenticatedRequest, response) => {
  const session = authRequest(request);
  const result = await pool.query(
    `SELECT u.id, u.email, u.full_name AS "fullName", u.role, s.admission_number AS "admissionNumber",
            s.department, s.semester, s.cgpa, s.active_backlogs AS "activeBacklogs",
            s.skills, s.verified_skills AS "verifiedSkills", s.phone, s.address,
            s.profile_photo_key AS "profilePhotoKey", s.profile_photo_updated_at AS "profilePhotoUpdatedAt"
       FROM users u LEFT JOIN student_profiles s ON s.user_id = u.id WHERE u.id = $1 AND u.is_active = TRUE`,
    [session.id],
  );
  if (!result.rows[0]) throw new HttpError(401, 'Your account is no longer active.');
  response.json({ user: publicUser(result.rows[0]) });
});

router.get('/courses', async (_request, response) => {
  const result = await pool.query(
    `SELECT id, code, name, department, duration_years AS "durationYears", annual_fee AS "annualFee",
            seats, eligibility FROM courses WHERE is_active = TRUE ORDER BY name`,
  );
  response.json({ courses: result.rows.map((row) => ({ ...row, annualFee: Number(row.annualFee) })) });
});

router.get('/public/admission-links/:token', publicAdmissionLimiter, async (request, response) => {
  const token = routeId(request.params.token);
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const result = await pool.query(
    `SELECT id, expires_at AS "expiresAt" FROM admission_form_links
      WHERE token_hash = $1 AND is_active = TRUE AND expires_at > NOW()`,
    [tokenHash],
  );
  if (!result.rows[0]) throw new HttpError(404, 'This college application link has expired or is no longer active.');
  response.json({ expiresAt: result.rows[0].expiresAt });
});

router.post('/public/admission-links/:token/applications', publicAdmissionLimiter, upload.array('documents', 5), async (request, response) => {
  const token = routeId(request.params.token);
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const linkResult = await pool.query<{ id: string }>(
    `SELECT id FROM admission_form_links
      WHERE token_hash = $1 AND is_active = TRUE AND expires_at > NOW()`,
    [tokenHash],
  );
  const formLinkId = linkResult.rows[0]?.id;
  if (!formLinkId) throw new HttpError(404, 'This college application link has expired or is no longer active.');
  const input = admissionSubmissionSchema.parse(request.body);
  const files = (request.files || []) as Express.Multer.File[];
  if (!files.length) throw new HttpError(400, 'Upload at least one PDF document.');
  for (const file of files) {
    if (file.mimetype !== 'application/pdf' || file.buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
      throw new HttpError(400, `${file.originalname} is not a valid PDF file.`);
    }
    try { await PDFDocument.load(file.buffer); } catch { throw new HttpError(400, `${file.originalname} could not be opened as a PDF.`); }
  }
  const courseResult = await pool.query<{ id: string }>('SELECT id FROM courses WHERE code = $1 AND is_active = TRUE', [input.courseCode]);
  if (!courseResult.rows[0]) throw new HttpError(400, 'Choose a valid course from the application form.');
  if (await hasAdmissionEmail(input.email)) {
    throw new HttpError(409, 'An account or application already exists for this email address.');
  }
  const documents = await Promise.all(files.map(async (file) => {
    const key = `admission-intake/${formLinkId}/${randomUUID()}-${basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '-')}`;
    await storeFile(key, file.buffer, 'application/pdf');
    return { name: basename(file.originalname), key, verified: false };
  }));
  try {
    const result = await pool.query(
      `INSERT INTO admission_submissions (
         form_link_id, full_name, email, phone, date_of_birth, department, course_id,
         guardian_name, guardian_phone, address, previous_qualification, aggregate_percentage, documents
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
       RETURNING id, submitted_at AS "submittedAt"`,
      [formLinkId, input.fullName, input.email, input.phone, input.dateOfBirth, input.department,
        courseResult.rows[0].id, input.guardianName, input.guardianPhone, input.address,
        input.previousQualification, input.aggregatePercentage, JSON.stringify(documents)],
    );
    response.status(201).json({ applicationId: result.rows[0].id, submittedAt: result.rows[0].submittedAt });
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new HttpError(409, 'An application with this email was just submitted.');
    throw error;
  }
});

router.use(requireAuth);

router.patch('/profile', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const input = profileSchema.parse(request.body);
  const row = await withTransaction(async (client) => {
    await client.query(
      'UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2',
      [input.fullName, user.id],
    );
    await client.query(
      `UPDATE student_profiles SET phone = $1, address = $2, updated_at = NOW()
        WHERE user_id = $3`,
      [input.phone, input.address, user.id],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'profile_updated', 'user', $1, $2::jsonb)`,
      [user.id, JSON.stringify({ fields: ['fullName', 'phone', 'address'] })],
    );
    return getUserById(user.id, client);
  });
  setSessionCookie(response, {
    id: String(row.id), email: String(row.email), fullName: String(row.fullName), role: row.role as UserRole,
    sessionVersion: Number(row.sessionVersion),
  });
  response.json({ user: publicUser(row) });
});

router.post('/profile/photo', requireRole('student'), profilePhotoUpload.single('photo'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const file = request.file;
  if (!file || !isValidProfilePhoto(file)) throw new HttpError(400, 'Choose a valid JPG, PNG, or WebP image up to 5 MB.');
  const extension = file.mimetype === 'image/jpeg' ? 'jpg' : file.mimetype === 'image/png' ? 'png' : 'webp';
  const key = `profile-photos/${user.id}/${randomUUID()}.${extension}`;
  const current = await pool.query<{ profilePhotoKey: string | null }>(
    'SELECT profile_photo_key AS "profilePhotoKey" FROM student_profiles WHERE user_id = $1',
    [user.id],
  );
  if (!current.rows[0]) throw new HttpError(404, 'Student profile not found.');
  await storeFile(key, file.buffer, file.mimetype);
  try {
    await pool.query(
      `UPDATE student_profiles SET profile_photo_key = $1, profile_photo_content_type = $2,
              profile_photo_updated_at = NOW(), updated_at = NOW()
        WHERE user_id = $3`,
      [key, file.mimetype, user.id],
    );
  } catch (error) {
    await deleteStoredFile(key);
    throw error;
  }
  if (current.rows[0].profilePhotoKey && current.rows[0].profilePhotoKey !== key) {
    await deleteStoredFile(current.rows[0].profilePhotoKey).catch((error) => console.error('Could not remove old profile photo', error));
  }
  await audit(user.id, 'profile_photo_updated', 'user', user.id, { contentType: file.mimetype, size: file.size });
  const row = await getUserById(user.id);
  response.status(201).json({ user: publicUser(row) });
});

router.get('/profile/photo', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const result = await pool.query<{ key: string; contentType: string }>(
    `SELECT profile_photo_key AS key, profile_photo_content_type AS "contentType"
       FROM student_profiles WHERE user_id = $1`,
    [user.id],
  );
  const photo = result.rows[0];
  if (!photo?.key || !photo.contentType) throw new HttpError(404, 'Profile photo not found.');
  const content = await readStoredFile(photo.key);
  response.setHeader('Content-Type', photo.contentType);
  response.setHeader('Cache-Control', 'private, max-age=3600');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.send(content);
});

router.post('/auth/change-password', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const input = changePasswordSchema.parse(request.body);
  const updated = await withTransaction(async (client) => {
    const result = await client.query<{ passwordHash: string; sessionVersion: number }>(
      `SELECT password_hash AS "passwordHash", session_version AS "sessionVersion"
         FROM users WHERE id = $1 AND is_active = TRUE FOR UPDATE`,
      [user.id],
    );
    const account = result.rows[0];
    if (!account || !(await bcrypt.compare(input.currentPassword, account.passwordHash))) {
      throw new HttpError(400, 'Your current password is incorrect.');
    }
    if (await bcrypt.compare(input.newPassword, account.passwordHash)) {
      throw new HttpError(400, 'Choose a new password that is different from your current password.');
    }
    const passwordHash = await bcrypt.hash(input.newPassword, 12);
    const update = await client.query<{ sessionVersion: number }>(
      `UPDATE users SET password_hash = $1, temporary_login_id = NULL, session_version = session_version + 1, updated_at = NOW()
        WHERE id = $2 RETURNING session_version AS "sessionVersion"`,
      [passwordHash, user.id],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'password_changed', 'user', $1, '{}'::jsonb)`,
      [user.id],
    );
    return update.rows[0];
  });
  setSessionCookie(response, { ...user, sessionVersion: Number(updated.sessionVersion) });
  response.json({ message: 'Password changed successfully. Other sessions have been signed out.' });
});

router.get('/notifications', async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const result = await pool.query(
    `SELECT n.id, n.title, n.message, n.kind,
            CASE WHEN n.user_id IS NOT NULL THEN n.is_read ELSE EXISTS (
              SELECT 1 FROM notification_reads AS read
               WHERE read.notification_id = n.id AND read.user_id = $1
            ) END AS "isRead",
            n.created_at AS "createdAt"
       FROM notifications AS n
      WHERE (n.user_id = $1 OR n.audience_role = $2::user_role)
        AND (
          $2::user_role <> 'student'
          OR n.kind <> 'placement'
          OR EXISTS (
            SELECT 1 FROM student_profiles profile
             WHERE profile.user_id = $1 AND profile.semester >= $3
          )
        )
      ORDER BY n.created_at DESC LIMIT 50`,
    [user.id, user.role, MINIMUM_PLACEMENT_SEMESTER],
  );
  response.json({ notifications: result.rows });
});

router.patch('/notifications/:id/read', async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const notificationId = z.string().uuid().parse(routeId(request.params.id));
  await withTransaction(async (client) => {
    const result = await client.query<{ userId: string | null }>(
      `SELECT n.user_id AS "userId" FROM notifications AS n
        WHERE n.id = $1 AND (n.user_id = $2 OR n.audience_role = $3::user_role)
          AND (
            $3::user_role <> 'student'
            OR n.kind <> 'placement'
            OR EXISTS (
              SELECT 1 FROM student_profiles profile
               WHERE profile.user_id = $2 AND profile.semester >= $4
            )
          )`,
      [notificationId, user.id, user.role, MINIMUM_PLACEMENT_SEMESTER],
    );
    const notification = result.rows[0];
    if (!notification) throw new HttpError(404, 'Notification not found.');
    if (notification.userId) {
      await client.query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [notificationId, user.id]);
    } else {
      await client.query(
        `INSERT INTO notification_reads (notification_id, user_id) VALUES ($1, $2)
         ON CONFLICT (notification_id, user_id) DO NOTHING`,
        [notificationId, user.id],
      );
    }
  });
  response.status(204).send();
});

router.get('/admissions/me', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const rows = (await listAdmissions()).filter((item) => item.studentId === user.id);
  response.json({ application: rows[0] || null });
});

router.post('/admissions', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const input = admissionSchema.parse(request.body);
  let courseId = input.courseId;
  if (!courseId) {
    const existing = await pool.query<{ courseId: string }>('SELECT course_id AS "courseId" FROM admission_applications WHERE student_id = $1', [user.id]);
    courseId = existing.rows[0]?.courseId;
  }
  if (!courseId) throw new HttpError(400, 'Choose a course before saving your application.');
  const status = input.submit ? 'submitted' : 'draft';
  const result = await pool.query(
    `INSERT INTO admission_applications (student_id, course_id, status, guardian_name, guardian_phone, address, previous_qualification, aggregate_percentage, submitted_at)
     VALUES ($1, $2, $3::admission_status, $4, $5, $6, $7, $8, CASE WHEN $3 = 'submitted' THEN NOW() ELSE NULL END)
     ON CONFLICT (student_id) DO UPDATE SET
       course_id = EXCLUDED.course_id, guardian_name = EXCLUDED.guardian_name, guardian_phone = EXCLUDED.guardian_phone,
       address = EXCLUDED.address, previous_qualification = EXCLUDED.previous_qualification,
       aggregate_percentage = EXCLUDED.aggregate_percentage, updated_at = NOW(),
       status = CASE WHEN admission_applications.status IN ('draft','submitted') THEN EXCLUDED.status ELSE admission_applications.status END,
       submitted_at = COALESCE(admission_applications.submitted_at, EXCLUDED.submitted_at)
     RETURNING id`,
    [user.id, courseId, status, input.guardianName, input.guardianPhone, input.address, input.previousQualification, input.aggregatePercentage],
  );
  await audit(user.id, 'admission_saved', 'admission_application', result.rows[0].id, { submit: input.submit });
  const rows = (await listAdmissions()).filter((item) => item.studentId === user.id);
  response.json({ application: rows[0] });
});

router.post('/admissions/documents', requireRole('student'), upload.array('documents', 5), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const files = (request.files || []) as Express.Multer.File[];
  if (!files.length) throw new HttpError(400, 'Choose at least one PDF document.');
  const application = await pool.query<{ id: string }>('SELECT id FROM admission_applications WHERE student_id = $1', [user.id]);
  if (!application.rows[0]) throw new HttpError(400, 'Save your application before uploading documents.');
  const documents = [];
  for (const file of files) {
    const key = `admissions/${user.id}/${randomUUID()}-${basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '-')}`;
    await storeFile(key, file.buffer, 'application/pdf');
    documents.push({ name: file.originalname, key, verified: false });
  }
  await pool.query(`UPDATE admission_applications SET documents = documents || $1::jsonb, updated_at = NOW() WHERE student_id = $2`, [JSON.stringify(documents), user.id]);
  await audit(user.id, 'admission_documents_uploaded', 'admission_application', application.rows[0].id, { count: documents.length });
  response.status(201).json({ documents });
});

router.get('/placements', requireRole('student', 'placement_officer'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  if (user.role === 'student') {
    const profile = await getProfile(user.id);
    if (profile.semester < MINIMUM_PLACEMENT_SEMESTER) {
      response.json({ drives: [] });
      return;
    }
  }
  response.json({ drives: await listDrives(user.role === 'student' ? user.id : undefined) });
});

router.post('/placements/:id/apply', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const profile = await getProfile(user.id);
  if (profile.semester < MINIMUM_PLACEMENT_SEMESTER) {
    throw new HttpError(403, `Placement services are available from semester ${MINIMUM_PLACEMENT_SEMESTER}.`);
  }
  const drives = await listDrives(user.id);
  const id = routeId(request.params.id);
  const drive = drives.find((item) => item.id === id);
  if (!drive) throw new HttpError(404, 'This placement drive is no longer available.');
  if (!drive.eligible) throw new HttpError(400, 'Your verified academic profile does not meet this drive’s criteria.');
  await pool.query(
    `INSERT INTO placement_applications (drive_id, student_id) VALUES ($1, $2)
     ON CONFLICT (drive_id, student_id) DO NOTHING`,
    [id, user.id],
  );
  await audit(user.id, 'placement_applied', 'placement_drive', id);
  response.status(201).json({ message: 'Application submitted successfully.' });
});

router.post('/admin/placements', requireRole('placement_officer'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const input = placementDriveInputSchema.parse(request.body);
  const drive = await withTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO placement_drives (
         company, role_title, description, location, employment_type, package_lpa,
         minimum_cgpa, maximum_backlogs, eligible_departments, required_skills,
         minimum_verified_skill_matches, allow_skill_based_cgpa_exception,
         skill_exception_max_cgpa_gap, application_deadline, drive_date, is_published, created_by
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10::text[],
         $11, $12, $13, $14, $15, TRUE, $16
       )
       RETURNING id, company, role_title AS "roleTitle", description, location,
         employment_type AS "employmentType", package_lpa AS "packageLpa",
         minimum_cgpa AS "minimumCgpa", maximum_backlogs AS "maximumBacklogs",
         eligible_departments AS "eligibleDepartments", required_skills AS "requiredSkills",
         minimum_verified_skill_matches AS "minimumVerifiedSkillMatches",
         allow_skill_based_cgpa_exception AS "allowSkillBasedCgpaException",
         skill_exception_max_cgpa_gap AS "skillExceptionMaxCgpaGap",
         application_deadline AS "applicationDeadline", drive_date AS "driveDate",
         FALSE AS applied, 0::bigint AS "applicationCount"`,
      [
        input.company,
        input.roleTitle,
        input.description,
        input.location,
        input.employmentType,
        input.packageLpa,
        input.minimumCgpa,
        input.maximumBacklogs,
        input.eligibleDepartments,
        input.requiredSkills,
        input.minimumSkillMatches,
        input.allowSkillException,
        input.skillExceptionCgpaDelta,
        input.applicationDeadline,
        input.driveDate,
        user.id,
      ],
    );
    const created = driveFromRow(result.rows[0] as Record<string, unknown>);
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'placement_drive_created', 'placement_drive', $2, $3::jsonb)`,
      [
        user.id,
        String(created.id),
        JSON.stringify({
          company: input.company,
          roleTitle: input.roleTitle,
          minimumCgpa: input.minimumCgpa,
          maximumBacklogs: input.maximumBacklogs,
          eligibleDepartments: input.eligibleDepartments,
          requiredSkills: input.requiredSkills,
          minimumSkillMatches: input.minimumSkillMatches,
          allowSkillException: input.allowSkillException,
          skillExceptionCgpaDelta: input.skillExceptionCgpaDelta,
        }),
      ],
    );
    return created;
  });

  response.status(201).json({ drive });
});

router.get('/admin/placements/:driveId/candidates', requireRole('placement_officer'), async (request: AuthenticatedRequest, response) => {
  const driveId = z.string().uuid().parse(routeId(request.params.driveId));
  const result = await getPlacementCandidates(driveId);
  response.json({
    ...result,
    summary: {
      total: result.candidates.length,
      standard: result.candidates.filter((candidate) => candidate.eligibilityType === 'standard').length,
      skillException: result.candidates.filter((candidate) => candidate.eligibilityType === 'skill_exception').length,
      ineligible: result.candidates.filter((candidate) => candidate.eligibilityType === 'ineligible').length,
    },
  });
});

router.post('/admin/placements/:driveId/notifications', requireRole('placement_officer'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const driveId = z.string().uuid().parse(routeId(request.params.driveId));
  const input = placementNotificationSchema.parse(request.body);
  const contentFingerprint = createHash('sha256')
    .update(`${input.title}\u0000${input.message}`)
    .digest('hex');

  const outcome = await withTransaction(async (client) => {
    const { drive, candidates } = await getPlacementCandidates(driveId, client);
    if (!drive.isPublished || Date.parse(String(drive.applicationDeadline)) <= Date.now()) {
      throw new HttpError(409, 'Notifications can only be sent for a published drive before its application deadline.');
    }

    const candidatesById = new Map(candidates.map((candidate) => [candidate.userId, candidate]));
    const rejected = input.studentIds.flatMap((studentId) => {
      const candidate = candidatesById.get(studentId);
      return candidate?.eligible ? [] : [{ studentId, reason: candidate?.eligibilityType || 'not_found' }];
    });
    if (rejected.length) {
      const preview = rejected.slice(0, 10).map((candidate) => candidate.studentId).join(', ');
      throw new HttpError(
        422,
        `${rejected.length} selected student(s) are missing or ineligible for this drive: ${preview}${rejected.length > 10 ? ', …' : ''}`,
      );
    }

    const selected = input.studentIds.map((studentId) => candidatesById.get(studentId)!);
    const insertResult = await client.query<{ studentId: string }>(
      `WITH requested AS (
         SELECT * FROM unnest($6::uuid[], $7::text[]) AS selection(student_id, eligibility_type)
       ), recorded AS (
         INSERT INTO placement_notification_sends (
           drive_id, recipient_user_id, sent_by, title, message, eligibility_type, content_fingerprint
         )
         SELECT $1, requested.student_id, $2, $3, $4, requested.eligibility_type, $5
           FROM requested
         ON CONFLICT (drive_id, recipient_user_id, content_fingerprint) DO NOTHING
         RETURNING recipient_user_id
       )
       INSERT INTO notifications (user_id, title, message, kind)
       SELECT recipient_user_id, $3, $4, 'placement' FROM recorded
       RETURNING user_id AS "studentId"`,
      [
        driveId,
        user.id,
        input.title,
        input.message,
        contentFingerprint,
        selected.map((candidate) => candidate.userId),
        selected.map((candidate) => candidate.eligibilityType),
      ],
    );
    const sentStudentIds = insertResult.rows.map((row) => row.studentId);
    const sentSet = new Set(sentStudentIds);
    const duplicateStudentIds = input.studentIds.filter((studentId) => !sentSet.has(studentId));
    const eligibilityBreakdown = selected.reduce(
      (counts, candidate) => {
        if (candidate.eligibilityType === 'standard') counts.standard += 1;
        if (candidate.eligibilityType === 'skill_exception') counts.skillException += 1;
        return counts;
      },
      { standard: 0, skillException: 0 },
    );

    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'placement_candidate_notifications_sent', 'placement_drive', $2, $3::jsonb)`,
      [
        user.id,
        driveId,
        JSON.stringify({
          requestedStudentIds: input.studentIds,
          sentStudentIds,
          duplicateStudentIds,
          requestedCount: input.studentIds.length,
          sentCount: sentStudentIds.length,
          title: input.title,
          contentFingerprint,
          eligibilityBreakdown,
        }),
      ],
    );

    return { sentStudentIds, duplicateStudentIds };
  });

  response.status(outcome.sentStudentIds.length ? 201 : 200).json({
    message: outcome.sentStudentIds.length
      ? `Notification sent to ${outcome.sentStudentIds.length} eligible student(s).`
      : 'All selected students already received this notification.',
    sentCount: outcome.sentStudentIds.length,
    duplicateCount: outcome.duplicateStudentIds.length,
    ...outcome,
  });
});

router.get('/store/products', requireRole('student', 'store_manager'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  response.json({ products: await listProducts(), orders: user.role === 'student' ? await listOrders(user.id) : [] });
});

router.post('/store/orders', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const input = orderSchema.parse(request.body);
  const uniqueItems = new Map<string, number>();
  for (const item of input.items) uniqueItems.set(item.productId, (uniqueItems.get(item.productId) || 0) + item.quantity);
  const order = await withTransaction(async (client) => {
    const ids = [...uniqueItems.keys()];
    const productsResult = await client.query('SELECT id, name, price, stock FROM products WHERE id = ANY($1::uuid[]) AND is_active = TRUE FOR UPDATE', [ids]);
    if (productsResult.rows.length !== ids.length) throw new HttpError(400, 'One or more products are unavailable.');
    let total = 0;
    for (const product of productsResult.rows) {
      const quantity = uniqueItems.get(product.id) || 0;
      if (quantity > product.stock) throw new HttpError(409, `${product.name} has only ${product.stock} item(s) left.`);
      total += Number(product.price) * quantity;
    }
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const created = await client.query(
      `INSERT INTO store_orders (order_number, student_id, payment_method, total_amount, pickup_token)
       VALUES ($1, $2, 'counter', $3, $4) RETURNING id, order_number AS "orderNumber", status,
       payment_method AS "paymentMethod", total_amount AS "totalAmount", pickup_token AS "pickupToken", created_at AS "createdAt"`,
      [`CCS-${suffix}`, user.id, total, `ST-${suffix.slice(0, 4)}`],
    );
    for (const product of productsResult.rows) {
      const quantity = uniqueItems.get(product.id) || 0;
      await client.query('INSERT INTO store_order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)', [created.rows[0].id, product.id, quantity, product.price]);
      await client.query('UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2', [quantity, product.id]);
    }
    return { ...orderFromRow(created.rows[0]), items: productsResult.rows.map((product) => ({ productName: product.name, quantity: uniqueItems.get(product.id), unitPrice: Number(product.price) })) };
  });
  await audit(user.id, 'store_order_created', 'store_order', String(order.id), { total: order.totalAmount });
  response.status(201).json({ order });
});

router.get('/print/jobs', requireRole('student', 'store_manager'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  response.json({ jobs: await listPrintJobs(user.role === 'student' ? user.id : undefined) });
});

router.post('/print/jobs', requireRole('student'), upload.single('file'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  if (!request.file || request.file.mimetype !== 'application/pdf') throw new HttpError(400, 'Choose a valid PDF file.');
  const input = printSchema.parse(request.body);
  let document: PDFDocument;
  try {
    document = await PDFDocument.load(request.file.buffer, { ignoreEncryption: false });
  } catch {
    throw new HttpError(400, 'This PDF is encrypted or could not be read.');
  }
  const pageCount = document.getPageCount();
  if (!pageCount || pageCount > 500) throw new HttpError(400, 'PDFs must contain between 1 and 500 pages.');
  const amount = calculatePrintCost({ pages: pageCount, copies: input.copies, color: input.color, duplex: input.duplex });
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  const key = `print-jobs/${user.id}/${randomUUID()}.pdf`;
  const storageKey = await storeFile(key, request.file.buffer, 'application/pdf');
  const result = await pool.query(
    `INSERT INTO print_jobs (job_number, student_id, original_filename, storage_key, page_count, copies, color, duplex, paper_size, amount, pickup_token, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id, job_number AS "jobNumber", original_filename AS "originalFilename", page_count AS "pageCount",
       copies, color, duplex, paper_size AS "paperSize", amount, status, pickup_token AS "pickupToken", created_at AS "createdAt"`,
    [`CCP-${suffix}`, user.id, basename(request.file.originalname), storageKey, pageCount, input.copies, input.color, input.duplex, input.paperSize, amount, `PR-${suffix.slice(0, 4)}`, input.notes || null],
  );
  await audit(user.id, 'print_job_created', 'print_job', result.rows[0].id, { pageCount, copies: input.copies });
  response.status(201).json({ job: printJobFromRow(result.rows[0]) });
});

router.get('/dashboard', requireRole('student'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const [admissions, drives, orders, jobs, notifications] = await Promise.all([
    listAdmissions(),
    listDrives(user.id),
    listOrders(user.id),
    listPrintJobs(user.id),
    pool.query(
      `SELECT n.id, n.title, n.message, n.kind,
              CASE WHEN n.user_id IS NOT NULL THEN n.is_read ELSE EXISTS (
                SELECT 1 FROM notification_reads AS read
                 WHERE read.notification_id = n.id AND read.user_id = $1
              ) END AS "isRead",
              n.created_at AS "createdAt"
         FROM notifications AS n
        WHERE (n.user_id = $1 OR n.audience_role = 'student')
          AND (
            n.kind <> 'placement'
            OR EXISTS (
              SELECT 1 FROM student_profiles profile
               WHERE profile.user_id = $1 AND profile.semester >= $2
            )
          )
        ORDER BY n.created_at DESC LIMIT 10`,
      [user.id, MINIMUM_PLACEMENT_SEMESTER],
    ),
  ]);
  response.json({
    admission: admissions.find((item) => item.studentId === user.id) || null,
    upcomingDrives: drives.slice(0, 5),
    recentOrders: orders.slice(0, 3),
    recentPrintJobs: jobs.slice(0, 3),
    notifications: notifications.rows,
  });
});

const staffRoles: UserRole[] = ['admission_admin', 'placement_officer', 'store_manager', 'super_admin'];
router.get('/admin/overview', requireRole(...staffRoles), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const canViewAdmissions = user.role === 'admission_admin' || user.role === 'super_admin';
  const canViewPlacements = user.role === 'placement_officer' || user.role === 'super_admin';
  const canViewStore = user.role === 'store_manager' || user.role === 'super_admin';
  const [metricResult, admissions, drives, products, storeOrders, printJobs] = await Promise.all([
    pool.query(`SELECT
      (SELECT COUNT(*) FROM admission_applications WHERE status IN ('submitted','under_review')) AS "pendingAdmissions",
      (SELECT COUNT(*) FROM placement_drives WHERE is_published = TRUE AND application_deadline >= NOW()) AS "activeDrives",
      (SELECT COUNT(*) FROM products WHERE is_active = TRUE AND stock <= low_stock_threshold) AS "lowStockProducts",
      (SELECT COUNT(*) FROM store_orders WHERE status IN ('pending_payment','confirmed','ready')) AS "pendingStoreOrders",
      (SELECT COUNT(*) FROM print_jobs WHERE status IN ('queued','printing')) AS "queuedPrintJobs"`),
    listAdmissions(),
    listDrives(),
    canViewStore ? listProducts() : Promise.resolve([]),
    canViewStore ? listOrders() : Promise.resolve([]),
    canViewStore ? listPrintJobs() : Promise.resolve([]),
  ]);
  const metrics = Object.fromEntries(Object.entries(metricResult.rows[0]).map(([key, value]) => [key, Number(value)]));
  response.json({
    metrics: {
      pendingAdmissions: canViewAdmissions ? metrics.pendingAdmissions : 0,
      activeDrives: canViewPlacements ? metrics.activeDrives : 0,
      lowStockProducts: canViewStore ? metrics.lowStockProducts : 0,
      pendingStoreOrders: canViewStore ? metrics.pendingStoreOrders : 0,
      queuedPrintJobs: canViewStore ? metrics.queuedPrintJobs : 0,
    },
    admissions: canViewAdmissions ? admissions : [],
    drives: canViewPlacements ? drives : [],
    products: canViewStore ? products : [],
    storeOrders: canViewStore ? storeOrders : [],
    printJobs: canViewStore ? printJobs : [],
  });
});

router.patch('/admin/admissions/:id', requireRole('admission_admin'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const id = z.string().uuid().parse(routeId(request.params.id));
  const input = z.object({ status: z.enum(['under_review', 'approved', 'rejected']), reviewerNotes: z.string().trim().max(1000).default('') }).parse(request.body);
  await withTransaction(async (client) => {
    const result = await client.query<{ studentId: string; status: AdmissionWorkflowStatus }>(
      `SELECT student_id AS "studentId", status FROM admission_applications WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const application = result.rows[0];
    if (!application) throw new HttpError(404, 'Admission application not found.');
    if (!isAdmissionTransitionAllowed(application.status, input.status)) {
      throw new HttpError(409, describeAdmissionTransitionError(application.status, input.status));
    }
    await client.query(
      `UPDATE admission_applications SET status = $1::admission_status, reviewer_notes = $2,
              reviewed_at = NOW(), updated_at = NOW()
        WHERE id = $3`,
      [input.status, input.reviewerNotes, id],
    );
    await client.query(
      'INSERT INTO notifications (user_id, title, message, kind) VALUES ($1, $2, $3, $4)',
      [application.studentId, 'Admission status updated', `Your application is now ${input.status.replace('_', ' ')}.`, 'admission'],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'admission_status_updated', 'admission_application', $2, $3::jsonb)`,
      [user.id, id, JSON.stringify({ previousStatus: application.status, ...input })],
    );
  });
  response.status(204).send();
});

router.patch('/admin/store-orders/:id', requireRole('store_manager'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const orderId = z.string().uuid().parse(routeId(request.params.id));
  const input = storeOrderStatusSchema.parse(request.body);

  const result = await withTransaction(async (client) => {
    const orderResult = await client.query<{
      id: string;
      studentId: string;
      orderNumber: string;
      pickupToken: string;
      status: StoreOrderStatus;
    }>(
      `SELECT id, student_id AS "studentId", order_number AS "orderNumber",
              pickup_token AS "pickupToken", status
         FROM store_orders
        WHERE id = $1
        FOR UPDATE`,
      [orderId],
    );
    const order = orderResult.rows[0];
    if (!order) throw new HttpError(404, 'Store reservation not found.');
    if (!isStoreOrderTransitionAllowed(order.status, input.status)) {
      throw new HttpError(409, describeStoreOrderTransitionError(order.status, input.status));
    }

    const restoredItems: Array<{ productId: string; quantity: number }> = [];
    if (input.status === 'cancelled') {
      const itemsResult = await client.query<{ productId: string; quantity: number }>(
        `SELECT product.id AS "productId", item.quantity
           FROM store_order_items AS item
           JOIN products AS product ON product.id = item.product_id
          WHERE item.order_id = $1
          ORDER BY product.id
          FOR UPDATE OF product`,
        [orderId],
      );
      for (const item of itemsResult.rows) {
        await client.query(
          'UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2',
          [item.quantity, item.productId],
        );
        restoredItems.push({ productId: item.productId, quantity: item.quantity });
      }
    }

    await client.query(
      'UPDATE store_orders SET status = $1::order_status, updated_at = NOW() WHERE id = $2',
      [input.status, orderId],
    );

    const notificationByStatus = {
      confirmed: {
        title: 'Reservation accepted',
        message: `${order.orderNumber} is being prepared by the campus store.`,
      },
      ready: {
        title: 'Reservation ready for pickup',
        message: `Collect ${order.orderNumber} using token ${order.pickupToken}.`,
      },
      completed: {
        title: 'Reservation collected',
        message: `${order.orderNumber} has been marked as collected.`,
      },
      cancelled: {
        title: 'Reservation cancelled',
        message: `${order.orderNumber} was cancelled and its reserved stock was released.`,
      },
    } satisfies Record<(typeof STORE_ORDER_ACTION_STATUSES)[number], { title: string; message: string }>;
    const notification = notificationByStatus[input.status];
    await client.query(
      'INSERT INTO notifications (user_id, title, message, kind) VALUES ($1, $2, $3, $4)',
      [order.studentId, notification.title, notification.message, 'store'],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'store_order_status_updated', 'store_order', $2, $3::jsonb)`,
      [
        user.id,
        orderId,
        JSON.stringify({
          orderNumber: order.orderNumber,
          previousStatus: order.status,
          status: input.status,
          stockRestored: input.status === 'cancelled',
          restoredItems,
        }),
      ],
    );

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      previousStatus: order.status,
      status: input.status,
      stockRestored: input.status === 'cancelled',
    };
  });

  response.json({ order: result });
});

router.get('/admin/admission-links', requireRole('admission_admin'), async (_request, response) => {
  const result = await pool.query(
    `SELECT id, created_at AS "createdAt", expires_at AS "expiresAt", is_active AS "isActive"
       FROM admission_form_links ORDER BY created_at DESC LIMIT 30`,
  );
  response.json({ links: result.rows });
});

router.post('/admin/admission-links', requireRole('admission_admin'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const result = await pool.query(
    `INSERT INTO admission_form_links (token_hash, created_by, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '30 days')
     RETURNING id, created_at AS "createdAt", expires_at AS "expiresAt", is_active AS "isActive"`,
    [tokenHash, user.id],
  );
  await audit(user.id, 'admission_form_link_created', 'admission_form_link', result.rows[0].id);
  response.status(201).json({ link: result.rows[0], token });
});

router.get('/admin/admission-submissions', requireRole('admission_admin'), async (_request, response) => {
  const result = await pool.query(
    `SELECT a.id, a.full_name AS "fullName", a.email, a.phone,
            a.date_of_birth AS "dateOfBirth", a.department,
            c.code AS "courseCode", c.name AS "courseName", a.guardian_name AS "guardianName",
            a.guardian_phone AS "guardianPhone", a.address,
            a.previous_qualification AS "previousQualification",
            a.aggregate_percentage AS "aggregatePercentage", a.documents, a.status,
            a.reviewer_notes AS "reviewerNotes", a.submitted_at AS "submittedAt",
            a.approved_user_id AS "approvedUserId"
       FROM admission_submissions a JOIN courses c ON c.id = a.course_id
      ORDER BY CASE a.status WHEN 'submitted' THEN 0 WHEN 'under_review' THEN 1 WHEN 'rejected' THEN 2 ELSE 3 END,
               a.submitted_at DESC LIMIT 500`,
  );
  response.json({ submissions: result.rows.map(admissionSubmissionFromRow) });
});

router.post('/admin/admissions/import', requireRole('admission_admin'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const input = admissionImportSchema.parse(request.body);
  const outcome = await withTransaction(async (client) => {
    const imported: string[] = [];
    const skipped: Array<{ row: number; reason: string }> = [];
    for (const [index, student] of input.students.entries()) {
      const course = await client.query<{ id: string }>('SELECT id FROM courses WHERE code = $1 AND is_active = TRUE', [student.courseCode]);
      if (!course.rows[0]) {
        skipped.push({ row: index + 2, reason: `Course code ${student.courseCode} was not found.` });
        continue;
      }
      if (await hasAdmissionEmail(student.email, client)) {
        skipped.push({ row: index + 2, reason: 'Email already exists.' });
        continue;
      }
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO admission_submissions (
           full_name, email, phone, date_of_birth, department, course_id,
           guardian_name, guardian_phone, address, previous_qualification, aggregate_percentage, documents
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, '[]'::jsonb) RETURNING id`,
        [student.fullName, student.email, student.phone, student.dateOfBirth, student.department,
          course.rows[0].id, student.guardianName, student.guardianPhone, student.address,
          student.previousQualification, student.aggregatePercentage],
      );
      imported.push(inserted.rows[0].id);
    }
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, metadata)
       VALUES ($1, 'admission_csv_imported', 'admission_submission', $2::jsonb)`,
      [user.id, JSON.stringify({ requested: input.students.length, imported: imported.length, skipped })],
    );
    return { importedCount: imported.length, skipped };
  });
  response.status(201).json(outcome);
});

router.get('/admin/admission-submissions/:id/documents/:documentIndex', requireRole('admission_admin'), async (request, response) => {
  const id = z.string().uuid().parse(routeId(request.params.id));
  const documentIndex = z.coerce.number().int().min(0).max(4).parse(routeId(request.params.documentIndex));
  const result = await pool.query<{ documents: Array<{ name: string; key: string }> }>(
    'SELECT documents FROM admission_submissions WHERE id = $1', [id],
  );
  const document = result.rows[0]?.documents?.[documentIndex];
  if (!document?.key) throw new HttpError(404, 'Application document not found.');
  const content = await readStoredFile(document.key);
  response.setHeader('Content-Type', 'application/pdf');
  response.setHeader('Content-Disposition', `inline; filename="${basename(document.name).replace(/[^a-zA-Z0-9._-]/g, '-')}.pdf"`);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.send(content);
});

router.patch('/admin/admission-submissions/:id', requireRole('admission_admin'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const id = z.string().uuid().parse(routeId(request.params.id));
  const input = admissionReviewSchema.parse(request.body);
  if (input.status === 'approved' && !input.documentsReviewed) {
    throw new HttpError(400, 'Confirm that you reviewed the applicant details and documents before approving.');
  }
  const temporaryPassword = input.status === 'approved' ? `Cc${randomBytes(12).toString('base64url')}!7` : undefined;
  const temporaryLoginId = input.status === 'approved' ? `CC-TEMP-${randomBytes(4).toString('hex').toUpperCase()}` : undefined;
  const admissionNumber = input.status === 'approved'
    ? `CC${new Date().getFullYear()}${randomBytes(4).toString('hex').toUpperCase()}`
    : undefined;
  const result = await withTransaction(async (client) => {
    const submissionResult = await client.query(
      `SELECT a.*, c.code AS course_code FROM admission_submissions a
        JOIN courses c ON c.id = a.course_id WHERE a.id = $1 FOR UPDATE`, [id],
    );
    const submission = submissionResult.rows[0] as Record<string, unknown> | undefined;
    if (!submission) throw new HttpError(404, 'Admission application not found.');
    if (submission.status === 'approved') throw new HttpError(409, 'This student account has already been created.');
    if (input.status === 'approved') {
      const studentEmail = String(submission.email);
      const studentName = String(submission.full_name);
      const passwordHash = await bcrypt.hash(temporaryPassword!, 12);
      let studentUser;
      try {
        studentUser = await client.query<{ id: string }>(
          `INSERT INTO users (email, password_hash, full_name, role, temporary_login_id)
           VALUES ($1, $2, $3, 'student', $4) RETURNING id`,
          [studentEmail, passwordHash, studentName, temporaryLoginId],
        );
      } catch (error) {
        if ((error as { code?: string }).code === '23505') throw new HttpError(409, 'A student account already exists for this email.');
        throw error;
      }
      const studentId = studentUser.rows[0].id;
      await client.query(
        `INSERT INTO student_profiles (user_id, admission_number, date_of_birth, phone, address, department, semester)
         VALUES ($1, $2, $3, $4, $5, $6, 1)`,
        [studentId, admissionNumber, submission.date_of_birth, submission.phone, submission.address, submission.department],
      );
      const verifiedDocuments = ((submission.documents || []) as Array<Record<string, unknown>>)
        .map((document) => ({ ...document, verified: true }));
      await client.query(
        `INSERT INTO admission_applications (
           student_id, course_id, status, guardian_name, guardian_phone, address,
           previous_qualification, aggregate_percentage, documents, submitted_at, reviewer_notes, reviewed_at
         ) VALUES ($1, $2, 'approved', $3, $4, $5, $6, $7, $8::jsonb, NOW(), $9, NOW())`,
        [studentId, submission.course_id, submission.guardian_name, submission.guardian_phone, submission.address,
          submission.previous_qualification, submission.aggregate_percentage, JSON.stringify(verifiedDocuments), input.reviewerNotes],
      );
      await client.query(
        `UPDATE admission_submissions SET status = 'approved', reviewer_notes = $1, reviewed_by = $2,
          approved_user_id = $3, documents = $4::jsonb, reviewed_at = NOW() WHERE id = $5`,
        [input.reviewerNotes, user.id, studentId, JSON.stringify(verifiedDocuments), id],
      );
      await client.query(
        `INSERT INTO notifications (user_id, title, message, kind)
         VALUES ($1, 'Admission approved', 'Your student account has been created. Change your temporary password after signing in.', 'admission')`,
        [studentId],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'admission_applicant_approved', 'admission_submission', $2, $3::jsonb)`,
        [user.id, id, JSON.stringify({ studentId, email: studentEmail, admissionNumber, courseCode: submission.course_code })],
      );
      return { fullName: studentName, email: studentEmail, admissionNumber };
    }

    await client.query(
      `UPDATE admission_submissions SET status = $1, reviewer_notes = $2, reviewed_by = $3, reviewed_at = NOW() WHERE id = $4`,
      [input.status, input.reviewerNotes, user.id, id],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'admission_applicant_reviewed', 'admission_submission', $2, $3::jsonb)`,
      [user.id, id, JSON.stringify({ status: input.status, reviewerNotes: input.reviewerNotes })],
    );
    return undefined;
  });
  response.json(result ? {
    status: 'approved',
    credentials: { username: temporaryLoginId!, password: temporaryPassword, fullName: result.fullName, email: result.email },
  } : { status: input.status });
});

router.post('/admin/admission-submissions/:id/reset-credentials', requireRole('admission_admin'), async (request: AuthenticatedRequest, response) => {
  const actor = authRequest(request);
  const id = z.string().uuid().parse(routeId(request.params.id));
  const temporaryPassword = `Cc${randomBytes(12).toString('base64url')}!7`;
  const temporaryLoginId = `CC-TEMP-${randomBytes(4).toString('hex').toUpperCase()}`;
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const student = await withTransaction(async (client) => {
    const result = await client.query<{ userId: string; email: string; fullName: string }>(
      `SELECT submission.approved_user_id AS "userId", users.email, users.full_name AS "fullName"
         FROM admission_submissions AS submission
         JOIN users ON users.id = submission.approved_user_id
        WHERE submission.id = $1 AND submission.status = 'approved'
        FOR UPDATE OF users`,
      [id],
    );
    const account = result.rows[0];
    if (!account) throw new HttpError(409, 'Approve this application before creating student credentials.');
    await client.query(
      `UPDATE users SET password_hash = $1, temporary_login_id = $2,
        session_version = session_version + 1, updated_at = NOW() WHERE id = $3`,
      [passwordHash, temporaryLoginId, account.userId],
    );
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'admission_temporary_credentials_reset', 'admission_submission', $2, $3::jsonb)`,
      [actor.id, id, JSON.stringify({ studentId: account.userId, email: account.email })],
    );
    return account;
  });
  response.json({
    credentials: {
      username: temporaryLoginId,
      password: temporaryPassword,
      fullName: student.fullName,
      email: student.email,
    },
  });
});

router.patch('/admin/print-jobs/:id', requireRole('store_manager'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const id = z.string().uuid().parse(routeId(request.params.id));
  const input = z.object({ status: z.enum(['queued', 'printing', 'ready', 'collected', 'cancelled']) }).parse(request.body);
  await withTransaction(async (client) => {
    const result = await client.query<{ studentId: string; pickupToken: string; jobNumber: string; status: PrintJobWorkflowStatus }>(
      `SELECT student_id AS "studentId", pickup_token AS "pickupToken",
              job_number AS "jobNumber", status
         FROM print_jobs WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const job = result.rows[0];
    if (!job) throw new HttpError(404, 'Print job not found.');
    if (!isPrintJobTransitionAllowed(job.status, input.status)) {
      throw new HttpError(409, describePrintJobTransitionError(job.status, input.status));
    }
    await client.query('UPDATE print_jobs SET status = $1::print_status, updated_at = NOW() WHERE id = $2', [input.status, id]);
    const notifications: Partial<Record<PrintJobWorkflowStatus, { title: string; message: string }>> = {
      ready: { title: 'Print job is ready', message: `Collect ${job.jobNumber} using token ${job.pickupToken}.` },
      collected: { title: 'Print job collected', message: `${job.jobNumber} has been marked as collected.` },
      cancelled: { title: 'Print job cancelled', message: `${job.jobNumber} was cancelled by the print center.` },
    };
    const notification = notifications[input.status];
    if (notification) {
      await client.query(
        'INSERT INTO notifications (user_id, title, message, kind) VALUES ($1, $2, $3, $4)',
        [job.studentId, notification.title, notification.message, 'print'],
      );
    }
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'print_status_updated', 'print_job', $2, $3::jsonb)`,
      [user.id, id, JSON.stringify({ previousStatus: job.status, status: input.status })],
    );
  });
  response.status(204).send();
});

router.patch('/admin/products/:id', requireRole('store_manager'), async (request: AuthenticatedRequest, response) => {
  const user = authRequest(request);
  const id = routeId(request.params.id);
  const input = z.object({ stock: z.number().int().min(0).max(100000) }).parse(request.body);
  const result = await pool.query('UPDATE products SET stock = $1, updated_at = NOW() WHERE id = $2 RETURNING id', [input.stock, id]);
  if (!result.rowCount) throw new HttpError(404, 'Product not found.');
  await audit(user.id, 'product_stock_updated', 'product', id, input);
  response.status(204).send();
});

router.use(notFound);

export const apiRouter = router;
