export type UserRole = 'student' | 'admission_admin' | 'placement_officer' | 'store_manager' | 'super_admin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  admissionNumber?: string;
  department?: string;
  semester?: number;
  phone?: string;
  address?: string;
  profilePhotoUrl?: string;
  cgpa?: number;
  activeBacklogs?: number;
  skills?: string[];
}

export interface Course {
  id: string;
  code: string;
  name: string;
  department: string;
  durationYears: number;
  annualFee: number;
  seats: number;
  eligibility: string;
}

export type AdmissionStatus = 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';

export interface Admission {
  id: string;
  studentId?: string;
  studentName?: string;
  email?: string;
  courseId: string;
  courseName: string;
  courseCode: string;
  status: AdmissionStatus;
  guardianName: string;
  guardianPhone: string;
  address: string;
  previousQualification: string;
  aggregatePercentage: number;
  documents: Array<{ name: string; verified: boolean }>;
  reviewerNotes?: string;
  submittedAt?: string;
}

export type AdmissionSubmissionStatus = 'submitted' | 'under_review' | 'approved' | 'rejected';

export interface AdmissionSubmissionInput {
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  department: string;
  courseCode: string;
  guardianName: string;
  guardianPhone: string;
  address: string;
  previousQualification: string;
  aggregatePercentage: number;
}

export interface AdmissionSubmission extends AdmissionSubmissionInput {
  id: string;
  courseName: string;
  status: AdmissionSubmissionStatus;
  documents: Array<{ name: string; verified: boolean }>;
  reviewerNotes?: string;
  submittedAt: string;
  approvedUserId?: string;
}

export interface AdmissionFormLink {
  id: string;
  createdAt: string;
  expiresAt: string;
  isActive: boolean;
  url?: string;
}

export interface AdmissionCredentials {
  username: string;
  password: string;
  fullName: string;
  email: string;
}

export interface PlacementDrive {
  id: string;
  company: string;
  roleTitle: string;
  description: string;
  location: string;
  employmentType: string;
  packageLpa: number;
  minimumCgpa: number;
  maximumBacklogs: number;
  eligibleDepartments: string[];
  requiredSkills: string[];
  minimumSkillMatches: number;
  allowSkillException: boolean;
  skillExceptionCgpaDelta: number;
  applicationDeadline: string;
  driveDate: string;
  eligible: boolean;
  applied: boolean;
  applicationCount?: number;
}

export interface CreatePlacementDriveInput {
  company: string;
  roleTitle: string;
  description: string;
  location: string;
  employmentType: string;
  packageLpa: number;
  minimumCgpa: number;
  maximumBacklogs: number;
  eligibleDepartments: string[];
  requiredSkills: string[];
  minimumSkillMatches: number;
  allowSkillException: boolean;
  skillExceptionCgpaDelta: number;
  applicationDeadline: string;
  driveDate: string;
}

export type CandidateEligibilityStatus = 'eligible' | 'skill_exception' | 'ineligible';

export interface PlacementCandidate {
  id: string;
  fullName: string;
  email: string;
  admissionNumber?: string;
  department?: string;
  semester?: number;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
  notified: boolean;
  eligibility: {
    status: CandidateEligibilityStatus;
    academicMatch: boolean;
    departmentMatch: boolean;
    backlogMatch: boolean;
    skillMatch: boolean;
    matchedSkills: string[];
    missingSkills: string[];
    reasons: string[];
  };
}

export interface PlacementAudience {
  drive: PlacementDrive;
  candidates: PlacementCandidate[];
  counts: {
    eligible: number;
    skillExceptions: number;
    ineligible: number;
    alreadyNotified: number;
  };
}

export interface SendPlacementNotificationResult {
  batchId: string;
  requestedCount: number;
  sentCount: number;
  skipped: Array<{ studentId: string; reason: string }>;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  icon: string;
}

export type StoreOrderStatus = 'pending_payment' | 'confirmed' | 'ready' | 'completed' | 'cancelled';

export interface StoreOrder {
  id: string;
  studentId?: string;
  studentName?: string;
  studentEmail?: string;
  orderNumber: string;
  status: StoreOrderStatus;
  paymentMethod: string;
  totalAmount: number;
  pickupToken: string;
  createdAt: string;
  items: Array<{ productId?: string; productName: string; quantity: number; unitPrice: number }>;
}

export interface PrintJob {
  id: string;
  jobNumber: string;
  originalFilename: string;
  pageCount: number;
  copies: number;
  color: boolean;
  duplex: boolean;
  paperSize: string;
  amount: number;
  status: string;
  pickupToken: string;
  createdAt: string;
  studentName?: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  kind: 'admission' | 'placement' | 'store' | 'print' | 'info';
  isRead: boolean;
  createdAt: string;
}

export interface DashboardData {
  admission: Admission | null;
  upcomingDrives: PlacementDrive[];
  recentOrders: StoreOrder[];
  recentPrintJobs: PrintJob[];
  notifications: Notification[];
}

export interface StaffOverview {
  metrics: {
    pendingAdmissions: number;
    activeDrives: number;
    lowStockProducts: number;
    queuedPrintJobs: number;
    pendingStoreOrders: number;
  };
  admissions: Admission[];
  drives: PlacementDrive[];
  products: Product[];
  storeOrders: StoreOrder[];
  printJobs: PrintJob[];
}
