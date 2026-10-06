import type {
  Admission,
  AdmissionCredentials,
  AdmissionFormLink,
  AdmissionSubmission,
  AdmissionSubmissionInput,
  AdmissionSubmissionStatus,
  AdmissionStatus,
  Course,
  CreatePlacementDriveInput,
  DashboardData,
  Notification,
  PlacementAudience,
  PlacementCandidate,
  PlacementDrive,
  PrintJob,
  Product,
  SendPlacementNotificationResult,
  StaffOverview,
  StoreOrder,
  StoreOrderStatus,
  User,
  UserRole,
} from '../types';

const isDemo = import.meta.env.VITE_DEMO_MODE === 'true';
const apiBase = import.meta.env.VITE_API_URL || '/api';
const usesHostedBackend = isDemo && !['localhost', '127.0.0.1'].includes(window.location.hostname);
const today = new Date();
const isoDaysFromNow = (days: number) => new Date(today.getTime() + days * 86_400_000).toISOString();

type PlacementDriveResponse = Omit<PlacementDrive, 'minimumSkillMatches' | 'allowSkillException' | 'skillExceptionCgpaDelta'> & Partial<Pick<PlacementDrive, 'minimumSkillMatches' | 'allowSkillException' | 'skillExceptionCgpaDelta'>> & {
  minimumVerifiedSkillMatches?: number;
  allowSkillBasedCgpaException?: boolean;
  skillExceptionMaxCgpaGap?: number;
};

interface PlacementCandidateResponse {
  userId: string;
  fullName: string;
  email: string;
  admissionNumber?: string | null;
  department?: string | null;
  semester?: number | null;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
  notified?: boolean;
  eligibilityType: 'standard' | 'skill_exception' | 'ineligible';
  reasons: {
    profile: { passed: boolean };
    cgpa: { passed: boolean; actual: number; minimum: number; gap: number };
    backlogs: { passed: boolean; actual: number; maximum: number };
    department: { passed: boolean; actual: string | null; eligibleDepartments: string[] };
    skills: { passed: boolean; minimumVerifiedMatches: number; matchedVerifiedSkills: string[]; missingVerifiedSkills: string[] };
    skillException: { maximumCgpaGap: number; allRequiredSkillsVerified: boolean };
  };
}

function normalizePlacementDrive(drive: PlacementDriveResponse): PlacementDrive {
  return {
    ...drive,
    minimumSkillMatches: drive.minimumSkillMatches ?? drive.minimumVerifiedSkillMatches ?? 0,
    allowSkillException: drive.allowSkillException ?? drive.allowSkillBasedCgpaException ?? false,
    skillExceptionCgpaDelta: drive.skillExceptionCgpaDelta ?? drive.skillExceptionMaxCgpaGap ?? 0,
  };
}

function normalizePlacementCandidate(candidate: PlacementCandidateResponse): PlacementCandidate {
  const reasons: string[] = [];
  if (!candidate.reasons.profile.passed) reasons.push('The student profile is incomplete.');
  if (!candidate.reasons.department.passed) reasons.push('Department is not included for this drive.');
  if (!candidate.reasons.backlogs.passed) reasons.push(`Has ${candidate.reasons.backlogs.actual} active backlog(s); maximum is ${candidate.reasons.backlogs.maximum}.`);
  if (!candidate.reasons.cgpa.passed && candidate.eligibilityType !== 'skill_exception') reasons.push(`CGPA is ${candidate.reasons.cgpa.actual.toFixed(2)}; minimum is ${candidate.reasons.cgpa.minimum.toFixed(2)}.`);
  if (!candidate.reasons.skills.passed) reasons.push(`Matches ${candidate.reasons.skills.matchedVerifiedSkills.length} verified skills; at least ${candidate.reasons.skills.minimumVerifiedMatches} required.`);
  if (candidate.eligibilityType === 'standard') reasons.push('Meets department, CGPA, backlog, and verified-skill criteria.');
  if (candidate.eligibilityType === 'skill_exception') reasons.push(`Skill exception: every required skill is verified; CGPA is ${candidate.reasons.cgpa.gap.toFixed(2)} below the standard cutoff.`);
  return {
    id: candidate.userId,
    fullName: candidate.fullName,
    email: candidate.email,
    admissionNumber: candidate.admissionNumber || undefined,
    department: candidate.department || undefined,
    semester: candidate.semester ?? undefined,
    cgpa: Number(candidate.cgpa),
    activeBacklogs: Number(candidate.activeBacklogs),
    skills: candidate.skills || [],
    notified: Boolean(candidate.notified),
    eligibility: {
      status: candidate.eligibilityType === 'standard' ? 'eligible' : candidate.eligibilityType,
      academicMatch: candidate.reasons.cgpa.passed,
      departmentMatch: candidate.reasons.department.passed,
      backlogMatch: candidate.reasons.backlogs.passed,
      skillMatch: candidate.reasons.skills.passed,
      matchedSkills: candidate.reasons.skills.matchedVerifiedSkills,
      missingSkills: candidate.reasons.skills.missingVerifiedSkills,
      reasons,
    },
  };
}

const demoUsers: Record<string, User> = {
  'student@campusconnect.edu': {
    id: 'user-student',
    email: 'student@campusconnect.edu',
    fullName: 'Maya Thomas',
    role: 'student',
    admissionNumber: 'CC23CSE142',
    department: 'Computer Science & Engineering',
    semester: 7,
    cgpa: 8.42,
    activeBacklogs: 0,
    skills: ['React', 'TypeScript', 'Node.js', 'SQL', 'Python'],
  },
  'admissions@campusconnect.edu': { id: 'user-admissions', email: 'admissions@campusconnect.edu', fullName: 'Anita Joseph', role: 'admission_admin' },
  'placement@campusconnect.edu': { id: 'user-placement', email: 'placement@campusconnect.edu', fullName: 'Rahul Menon', role: 'placement_officer' },
  'store@campusconnect.edu': { id: 'user-store', email: 'store@campusconnect.edu', fullName: 'Priya Nair', role: 'store_manager' },
  'admin@campusconnect.edu': { id: 'user-admin', email: 'admin@campusconnect.edu', fullName: 'Campus Administrator', role: 'super_admin' },
};
const demoPasswords: Record<string, string> = Object.fromEntries(Object.keys(demoUsers).map((email) => [email, 'Campus@123']));
const demoAdmissionState = (() => {
  try {
    return JSON.parse(window.localStorage.getItem('campusconnect-demo-admission-intake') || '{}') as {
      links?: Array<AdmissionFormLink & { token: string }>;
      submissions?: AdmissionSubmission[];
    };
  } catch {
    return {};
  }
})();
const demoAdmissionLinks: Array<AdmissionFormLink & { token: string }> = Array.isArray(demoAdmissionState.links) ? demoAdmissionState.links : [];
let demoAdmissionSubmissions: AdmissionSubmission[] = Array.isArray(demoAdmissionState.submissions) ? demoAdmissionState.submissions : [];
const demoAdmissionDocuments = new Map<string, File[]>();
const demoDocumentDatabase = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const opening = indexedDB.open('campusconnect-demo-admission-documents', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('documents');
  opening.onsuccess = () => resolve(opening.result);
  opening.onerror = () => reject(opening.error || new Error('Could not open document storage.'));
});
const saveDemoAdmissionDocuments = async (submissionId: string, files: File[]) => {
  const database = await demoDocumentDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('documents', 'readwrite');
    files.forEach((file, index) => transaction.objectStore('documents').put(file, `${submissionId}:${index}`));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Could not save uploaded documents.'));
    transaction.onabort = () => reject(transaction.error || new Error('Document storage was interrupted.'));
  }).finally(() => database.close());
};
const readDemoAdmissionDocument = async (submissionId: string, index: number): Promise<Blob | undefined> => {
  const database = await demoDocumentDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('documents', 'readonly');
    const reading = transaction.objectStore('documents').get(`${submissionId}:${index}`);
    reading.onsuccess = () => resolve(reading.result as Blob | undefined);
    reading.onerror = () => reject(reading.error || new Error('Could not read the uploaded document.'));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('Could not read the uploaded document.')); };
  });
};
const saveDemoAdmissionState = () => {
  try {
    window.localStorage.setItem('campusconnect-demo-admission-intake', JSON.stringify({ links: demoAdmissionLinks, submissions: demoAdmissionSubmissions }));
  } catch {
    // Demo intake remains usable for this session when browser storage is unavailable.
  }
};

const courses: Course[] = [
  { id: 'course-cse', code: 'BTECH-CSE', name: 'B.Tech Computer Science & Engineering', department: 'Computer Science & Engineering', durationYears: 4, annualFee: 85000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-ece', code: 'BTECH-ECE', name: 'B.Tech Electronics & Communication', department: 'Electronics & Communication', durationYears: 4, annualFee: 78000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-me', code: 'BTECH-ME', name: 'B.Tech Mechanical Engineering', department: 'Mechanical Engineering', durationYears: 4, annualFee: 72000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
];

const admission: Admission = {
  id: 'admission-1',
  studentId: 'user-student',
  studentName: 'Maya Thomas',
  email: 'student@campusconnect.edu',
  courseId: 'course-cse',
  courseName: 'B.Tech Computer Science & Engineering',
  courseCode: 'BTECH-CSE',
  status: 'under_review',
  guardianName: 'Thomas Mathew',
  guardianPhone: '+91 98760 12345',
  address: 'Kochi, Kerala',
  previousQualification: 'Higher Secondary (Science)',
  aggregatePercentage: 91.4,
  documents: [
    { name: 'Class 12 marksheet.pdf', verified: true },
    { name: 'Transfer certificate.pdf', verified: false },
  ],
  reviewerNotes: 'Academic documents received. Transfer certificate verification is in progress.',
  submittedAt: isoDaysFromNow(-2),
};

let drives: PlacementDrive[] = [
  { id: 'drive-tcs', company: 'Tata Consultancy Services', roleTitle: 'Graduate Engineer Trainee', description: 'Build and support enterprise digital platforms with structured training and mentorship.', location: 'Kochi / Hybrid', employmentType: 'Full-time', packageLpa: 7.2, minimumCgpa: 7, maximumBacklogs: 0, eligibleDepartments: ['Computer Science & Engineering', 'Electronics & Communication'], requiredSkills: ['Java', 'SQL'], minimumSkillMatches: 1, allowSkillException: false, skillExceptionCgpaDelta: 0, applicationDeadline: isoDaysFromNow(8), driveDate: isoDaysFromNow(16), eligible: true, applied: false, applicationCount: 42 },
  { id: 'drive-zoho', company: 'Zoho', roleTitle: 'Software Developer', description: 'Work on cloud products used by businesses worldwide across the full development lifecycle.', location: 'Chennai', employmentType: 'Full-time', packageLpa: 10.5, minimumCgpa: 8, maximumBacklogs: 0, eligibleDepartments: ['Computer Science & Engineering'], requiredSkills: ['React', 'Node.js', 'SQL'], minimumSkillMatches: 2, allowSkillException: true, skillExceptionCgpaDelta: 0.5, applicationDeadline: isoDaysFromNow(4), driveDate: isoDaysFromNow(12), eligible: true, applied: true, applicationCount: 31 },
  { id: 'drive-bosch', company: 'Bosch', roleTitle: 'Associate Engineer', description: 'Join the connected mobility engineering team working on embedded and cloud systems.', location: 'Bengaluru', employmentType: 'Full-time', packageLpa: 8.4, minimumCgpa: 7.5, maximumBacklogs: 1, eligibleDepartments: ['Computer Science & Engineering', 'Electronics & Communication', 'Mechanical Engineering'], requiredSkills: ['Python', 'C++', 'Embedded Systems'], minimumSkillMatches: 1, allowSkillException: true, skillExceptionCgpaDelta: 0.3, applicationDeadline: isoDaysFromNow(13), driveDate: isoDaysFromNow(22), eligible: true, applied: false, applicationCount: 18 },
];

interface DemoCandidateProfile {
  id: string;
  fullName: string;
  email: string;
  admissionNumber?: string;
  department: string;
  semester: number;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
}

const demoCandidateProfiles: DemoCandidateProfile[] = [
  { id: 'user-student', fullName: 'Maya Thomas', email: 'student@campusconnect.edu', admissionNumber: 'CC23CSE142', department: 'Computer Science & Engineering', semester: 7, cgpa: 8.42, activeBacklogs: 0, skills: ['React', 'TypeScript', 'Node.js', 'SQL', 'Python'] },
  { id: 'student-aaron', fullName: 'Aaron George', email: 'aaron@campusconnect.edu', admissionNumber: 'CC23CSE118', department: 'Computer Science & Engineering', semester: 7, cgpa: 7.72, activeBacklogs: 0, skills: ['React', 'Node.js', 'SQL', 'Java'] },
  { id: 'student-anjali', fullName: 'Anjali Nair', email: 'anjali@campusconnect.edu', admissionNumber: 'CC23CSE126', department: 'Computer Science & Engineering', semester: 7, cgpa: 8.61, activeBacklogs: 0, skills: ['React', 'TypeScript', 'SQL', 'Node.js'] },
  { id: 'student-nikhil', fullName: 'Nikhil Raj', email: 'nikhil@campusconnect.edu', admissionNumber: 'CC23CSE151', department: 'Computer Science & Engineering', semester: 7, cgpa: 8.4, activeBacklogs: 1, skills: ['React', 'Node.js', 'SQL'] },
  { id: 'student-diya', fullName: 'Diya Mathew', email: 'diya@campusconnect.edu', admissionNumber: 'CC23ECE104', department: 'Electronics & Communication', semester: 7, cgpa: 9.1, activeBacklogs: 0, skills: ['React', 'Node.js', 'SQL', 'Python'] },
];

const demoNotifiedRecipients = new Map<string, Set<string>>();
const MINIMUM_PLACEMENT_SEMESTER = 5;

function evaluateDemoCandidate(candidate: DemoCandidateProfile, drive: PlacementDrive): PlacementCandidate {
  const normalizedSkills = new Set(candidate.skills.map((skill) => skill.toLowerCase()));
  const matchedSkills = drive.requiredSkills.filter((skill) => normalizedSkills.has(skill.toLowerCase()));
  const missingSkills = drive.requiredSkills.filter((skill) => !normalizedSkills.has(skill.toLowerCase()));
  const departmentMatch = drive.eligibleDepartments.length === 0 || drive.eligibleDepartments.includes(candidate.department);
  const backlogMatch = candidate.activeBacklogs <= drive.maximumBacklogs;
  const academicMatch = candidate.cgpa >= drive.minimumCgpa;
  const skillMatch = matchedSkills.length >= drive.minimumSkillMatches;
  const shortfall = Math.max(0, drive.minimumCgpa - candidate.cgpa);
  const canUseSkillException = drive.allowSkillException
    && departmentMatch
    && backlogMatch
    && !academicMatch
    && shortfall <= drive.skillExceptionCgpaDelta
    && drive.requiredSkills.length > 0
    && matchedSkills.length === drive.requiredSkills.length;
  const status = departmentMatch && backlogMatch && academicMatch && skillMatch
    ? 'eligible'
    : canUseSkillException ? 'skill_exception' : 'ineligible';
  const reasons: string[] = [];
  if (!departmentMatch) reasons.push('Department is not included for this drive.');
  if (!backlogMatch) reasons.push(`Has ${candidate.activeBacklogs} active backlog(s); maximum is ${drive.maximumBacklogs}.`);
  if (!academicMatch && !canUseSkillException) reasons.push(`CGPA is ${candidate.cgpa.toFixed(2)}; minimum is ${drive.minimumCgpa.toFixed(2)}.`);
  if (!skillMatch) reasons.push(`Matches ${matchedSkills.length} of ${drive.requiredSkills.length} skills; at least ${drive.minimumSkillMatches} required.`);
  if (status === 'eligible') reasons.push('Meets department, CGPA, backlog, and skill criteria.');
  if (status === 'skill_exception') reasons.push(`Skill exception: all required skills verified; CGPA is ${shortfall.toFixed(2)} below the standard cutoff.`);
  return {
    ...candidate,
    notified: demoNotifiedRecipients.get(drive.id)?.has(candidate.id) || false,
    eligibility: { status, academicMatch, departmentMatch, backlogMatch, skillMatch, matchedSkills, missingSkills, reasons },
  };
}

let products: Product[] = [
  { id: 'product-uniform', sku: 'UNI-CSE-M', name: 'CSE Department Uniform', category: 'Uniforms', description: 'Official navy department shirt, size M.', price: 650, stock: 22, lowStockThreshold: 5, icon: 'Shirt' },
  { id: 'product-notebook', sku: 'NOTE-A4-200', name: 'Campus Notebook', category: 'Stationery', description: 'A4 ruled notebook with 200 pages.', price: 95, stock: 48, lowStockThreshold: 10, icon: 'Notebook' },
  { id: 'product-calculator', sku: 'CALC-SCI', name: 'Scientific Calculator', category: 'Electronics', description: 'Approved non-programmable scientific calculator.', price: 820, stock: 3, lowStockThreshold: 4, icon: 'Calculator' },
  { id: 'product-record', sku: 'LAB-REC-CSE', name: 'CSE Lab Record', category: 'Academic', description: 'Department-standard bound laboratory record.', price: 120, stock: 31, lowStockThreshold: 8, icon: 'BookOpen' },
];

let orders: StoreOrder[] = [
  { id: 'order-1', studentId: 'user-student', studentName: 'Maya Thomas', studentEmail: 'student@campusconnect.edu', orderNumber: 'CCS-24091', status: 'ready', paymentMethod: 'counter', totalAmount: 215, pickupToken: 'ST-A184', createdAt: isoDaysFromNow(-1), items: [{ productId: 'product-notebook', productName: 'Campus Notebook', quantity: 1, unitPrice: 95 }, { productId: 'product-record', productName: 'CSE Lab Record', quantity: 1, unitPrice: 120 }] },
  { id: 'order-2', studentId: 'student-aaron', studentName: 'Aaron George', studentEmail: 'aaron@campusconnect.edu', orderNumber: 'CCS-24103', status: 'pending_payment', paymentMethod: 'counter', totalAmount: 650, pickupToken: 'ST-C219', createdAt: isoDaysFromNow(0), items: [{ productId: 'product-uniform', productName: 'CSE Department Uniform', quantity: 1, unitPrice: 650 }] },
  { id: 'order-3', studentId: 'student-anjali', studentName: 'Anjali Nair', studentEmail: 'anjali@campusconnect.edu', orderNumber: 'CCS-24098', status: 'confirmed', paymentMethod: 'counter', totalAmount: 190, pickupToken: 'ST-B447', createdAt: isoDaysFromNow(-1), items: [{ productId: 'product-notebook', productName: 'Campus Notebook', quantity: 2, unitPrice: 95 }] },
];

let printJobs: PrintJob[] = [
  { id: 'print-1', jobNumber: 'CCP-1058', originalFilename: 'data-structures-assignment.pdf', pageCount: 12, copies: 1, color: false, duplex: true, paperSize: 'A4', amount: 11, status: 'ready', pickupToken: 'PR-B207', createdAt: isoDaysFromNow(-1), studentName: 'Maya Thomas' },
  { id: 'print-2', jobNumber: 'CCP-1061', originalFilename: 'project-review.pdf', pageCount: 28, copies: 2, color: true, duplex: true, paperSize: 'A4', amount: 252, status: 'queued', pickupToken: 'PR-C114', createdAt: isoDaysFromNow(0), studentName: 'Aditya Raj' },
];

const notificationsByUser: Record<string, Notification[]> = {
  'user-student': [
    { id: 'notification-student-1', title: 'Admission document review', message: 'Your marksheet is verified. The transfer certificate is still under review.', kind: 'admission', isRead: false, createdAt: isoDaysFromNow(-1) },
    { id: 'notification-student-2', title: 'Zoho drive closes soon', message: 'You are eligible. Applications close in four days.', kind: 'placement', isRead: false, createdAt: isoDaysFromNow(-1) },
    { id: 'notification-student-3', title: 'Print job is ready', message: 'Collect CCP-1058 from the campus store using token PR-B207.', kind: 'print', isRead: true, createdAt: isoDaysFromNow(-1) },
  ],
  'user-admissions': [
    { id: 'notification-admissions-1', title: 'Applications awaiting review', message: '12 submitted admission applications are ready for document verification.', kind: 'admission', isRead: false, createdAt: isoDaysFromNow(0) },
    { id: 'notification-admissions-2', title: 'Transfer certificate pending', message: 'Maya Thomas has one document awaiting verification.', kind: 'admission', isRead: false, createdAt: isoDaysFromNow(-1) },
  ],
  'user-placement': [
    { id: 'notification-placement-1', title: 'Zoho audience ready', message: 'Three students match the standard criteria and one qualifies for a skill exception review.', kind: 'placement', isRead: false, createdAt: isoDaysFromNow(0) },
    { id: 'notification-placement-2', title: 'Drive deadline approaching', message: 'Zoho applications close in four days. Review the matched audience before sending.', kind: 'placement', isRead: true, createdAt: isoDaysFromNow(-1) },
  ],
  'user-store': [
    { id: 'notification-store-1', title: 'Reservations need attention', message: 'Three active student reservations are awaiting preparation or pickup.', kind: 'store', isRead: false, createdAt: isoDaysFromNow(0) },
    { id: 'notification-store-2', title: 'Scientific Calculator is low', message: 'Only 3 units remain, below the configured threshold of 4.', kind: 'store', isRead: false, createdAt: isoDaysFromNow(-1) },
    { id: 'notification-store-3', title: 'Print queue updated', message: 'One print job is waiting to be processed.', kind: 'print', isRead: true, createdAt: isoDaysFromNow(-1) },
  ],
  'user-admin': [
    { id: 'notification-admin-1', title: 'Campus services summary', message: 'Admissions, placements, store reservations, inventory, and printing are operational.', kind: 'info', isRead: false, createdAt: isoDaysFromNow(0) },
  ],
};

let demoSession: User | null = null;
let hostedStudentSession = false;

function demoInbox(userId = demoSession?.id): Notification[] {
  if (!userId) return [];
  const inbox = notificationsByUser[userId] || [];
  return canReceiveDemoPlacementNotifications(userId)
    ? inbox
    : inbox.filter((notification) => notification.kind !== 'placement');
}

function canReceiveDemoPlacementNotifications(userId: string): boolean {
  const user = Object.values(demoUsers).find((candidate) => candidate.id === userId);
  const candidate = demoCandidateProfiles.find((profile) => profile.id === userId);
  if (user?.role && user.role !== 'student') return true;
  if (!user && !candidate) return true;
  return (user?.semester ?? candidate?.semester ?? 0) >= MINIMUM_PLACEMENT_SEMESTER;
}

function addDemoNotification(userId: string | undefined, notification: Pick<Notification, 'title' | 'message' | 'kind'>): void {
  if (!userId) return;
  if (notification.kind === 'placement' && !canReceiveDemoPlacementNotifications(userId)) return;
  notificationsByUser[userId] = [{ id: crypto.randomUUID(), ...notification, isRead: false, createdAt: new Date().toISOString() }, ...demoInbox(userId)];
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    credentials: 'include',
    headers: options.body instanceof FormData
      ? options.headers
      : { 'Content-Type': 'application/json', ...options.headers },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || 'Unable to complete the request.');
  return payload as T;
}

const wait = <T>(value: T, delay = 240) => new Promise<T>((resolve) => setTimeout(() => resolve(value), delay));

export const api = {
  demo: isDemo,
  hostedAuth: usesHostedBackend,

  async login(email: string, password: string): Promise<{ user: User }> {
    if (!isDemo) return request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (usesHostedBackend) {
      const result = await request<{ user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      demoSession = result.user;
      hostedStudentSession = true;
      return result;
    }
    const user = demoUsers[email.toLowerCase()];
    if (user && demoPasswords[email.toLowerCase()] === password) {
      demoSession = user;
      hostedStudentSession = false;
      return wait({ user });
    }
    throw new Error('Check the username and password supplied by the admissions office.');
  },

  async resetPassword(input: { email: string; dateOfBirth: string; phone: string; newPassword: string }): Promise<{ message: string }> {
    if (!isDemo || usesHostedBackend) return request('/auth/reset-password', { method: 'POST', body: JSON.stringify(input) });
    throw new Error('Password reset requires the connected CampusConnect backend.');
  },

  async logout(): Promise<void> {
    if (!isDemo || hostedStudentSession) await request('/auth/logout', { method: 'POST' });
    demoSession = null;
    hostedStudentSession = false;
  },

  async me(): Promise<{ user: User }> {
    if (!isDemo) return request('/auth/me');
    if (usesHostedBackend) {
      const result = await request<{ user: User }>('/auth/me');
      demoSession = result.user;
      hostedStudentSession = true;
      return result;
    }
    if (!demoSession) throw new Error('Not signed in');
    return wait({ user: demoSession }, 80);
  },

  async updateProfile(input: { fullName: string; phone: string; address: string }): Promise<{ user: User }> {
    if (!isDemo || hostedStudentSession) {
      const result = await request<{ user: User }>('/profile', { method: 'PATCH', body: JSON.stringify(input) });
      demoSession = result.user;
      return result;
    }
    if (!demoSession || demoSession.role !== 'student') throw new Error('Sign in to continue.');
    demoSession = { ...demoSession, ...input };
    demoUsers[demoSession.email.toLowerCase()] = demoSession;
    return wait({ user: demoSession });
  },

  async uploadProfilePhoto(photo: File): Promise<{ user: User }> {
    if (!isDemo || hostedStudentSession) {
      const form = new FormData();
      form.append('photo', photo);
      const result = await request<{ user: User }>('/profile/photo', { method: 'POST', body: form });
      demoSession = result.user;
      return result;
    }
    if (!demoSession || demoSession.role !== 'student') throw new Error('Sign in to continue.');
    demoSession = { ...demoSession, profilePhotoUrl: URL.createObjectURL(photo) };
    demoUsers[demoSession.email.toLowerCase()] = demoSession;
    return wait({ user: demoSession });
  },

  async changePassword(input: { currentPassword: string; newPassword: string }): Promise<{ message: string }> {
    if (!isDemo || hostedStudentSession) return request('/auth/change-password', { method: 'POST', body: JSON.stringify(input) });
    if (!demoSession || demoPasswords[demoSession.email.toLowerCase()] !== input.currentPassword) throw new Error('Your current password is incorrect.');
    demoPasswords[demoSession.email.toLowerCase()] = input.newPassword;
    return wait({ message: 'Password changed successfully.' });
  },

  async getCourses(): Promise<{ courses: Course[] }> {
    if (!isDemo) return request('/courses');
    return wait({ courses });
  },

  async getDashboard(): Promise<DashboardData> {
    if (!isDemo || hostedStudentSession) return request('/dashboard');
    return wait({ admission, upcomingDrives: drives.slice(0, 3), recentOrders: orders.filter((order) => order.studentId === demoSession?.id).slice(0, 2), recentPrintJobs: printJobs.filter((job) => job.studentName === demoSession?.fullName).slice(0, 2), notifications: demoInbox().slice(0, 4) });
  },

  async getAdmission(): Promise<{ application: Admission | null }> {
    if (!isDemo || hostedStudentSession) return request('/admissions/me');
    return wait({ application: admission });
  },

  async saveAdmission(input: Partial<Admission> & { submit?: boolean }): Promise<{ application: Admission }> {
    if (!isDemo || usesHostedBackend) return request('/admissions', { method: 'POST', body: JSON.stringify(input) });
    Object.assign(admission, input, { status: input.submit ? 'submitted' : admission.status });
    return wait({ application: admission });
  },

  async getAdmissionIntake(): Promise<{ submissions: AdmissionSubmission[]; links: AdmissionFormLink[] }> {
    if (!isDemo || usesHostedBackend) {
      const [initialSubmissions, links] = await Promise.all([
        request<{ submissions: AdmissionSubmission[] }>('/admin/admission-submissions'),
        request<{ links: AdmissionFormLink[] }>('/admin/admission-links'),
      ]);
      let submissions = initialSubmissions;
      if (usesHostedBackend && demoAdmissionSubmissions.length) {
        const registeredEmails = new Set(submissions.submissions.map((item) => item.email.toLowerCase()));
        const localOnly = demoAdmissionSubmissions.filter((item) => !registeredEmails.has(item.email.toLowerCase()));
        if (localOnly.length) {
          await request('/admin/admissions/import', { method: 'POST', body: JSON.stringify({ students: localOnly }) });
          submissions = await request<{ submissions: AdmissionSubmission[] }>('/admin/admission-submissions');
        }
      }
      return { submissions: submissions.submissions, links: links.links };
    }
    return wait({ submissions: demoAdmissionSubmissions, links: demoAdmissionLinks.map(({ token: _token, ...link }) => link) });
  },

  admissionDocumentUrl(id: string, index: number): string {
    return `${apiBase}/admin/admission-submissions/${encodeURIComponent(id)}/documents/${index}`;
  },

  async openAdmissionDocument(id: string, index: number): Promise<void> {
    if (isDemo && !usesHostedBackend) {
      const preview = window.open('about:blank', '_blank');
      if (!preview) throw new Error('Allow pop-ups for CampusConnect to view this PDF.');
      preview.opener = null;
      try {
        const file = demoAdmissionDocuments.get(id)?.[index] || await readDemoAdmissionDocument(id, index);
        if (!file) throw new Error('This demo document is unavailable. Ask the applicant to upload it again.');
        const url = URL.createObjectURL(file);
        preview.location.replace(url);
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (error) {
        preview.close();
        throw error;
      }
      return;
    }
    window.open(this.admissionDocumentUrl(id, index), '_blank', 'noopener,noreferrer');
  },

  async createAdmissionFormLink(): Promise<{ link: AdmissionFormLink; url: string }> {
    let link: AdmissionFormLink;
    let token: string;
    if (!isDemo || usesHostedBackend) {
      const result = await request<{ link: AdmissionFormLink; token: string }>('/admin/admission-links', { method: 'POST' });
      link = result.link;
      token = result.token;
    } else {
      token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
      link = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(), isActive: true };
      demoAdmissionLinks.unshift({ ...link, token });
      saveDemoAdmissionState();
    }
    const url = `${window.location.origin}/apply/${encodeURIComponent(token)}`;
    return wait({ link: { ...link, url }, url }, 200);
  },

  async getPublicAdmissionLink(token: string): Promise<{ expiresAt: string; courses: Course[] }> {
    if (!isDemo || usesHostedBackend) {
      const [result, courseResult] = await Promise.all([
        request<{ expiresAt: string }>(`/public/admission-links/${encodeURIComponent(token)}`),
        request<{ courses: Course[] }>('/courses'),
      ]);
      return { ...result, courses: courseResult.courses };
    }
    const link = demoAdmissionLinks.find((item) => item.token === token && item.isActive && Date.parse(item.expiresAt) > Date.now());
    const isPortableDemoToken = /^[0-9a-f]{64}$/i.test(token);
    if (!link && !isPortableDemoToken) throw new Error('This college application link has expired or is no longer active.');
    return wait({ expiresAt: link?.expiresAt ?? new Date(Date.now() + 30 * 86_400_000).toISOString(), courses });
  },

  async submitPublicAdmission(token: string, input: AdmissionSubmissionInput, files: File[]): Promise<{ applicationId: string }> {
    if (!isDemo || usesHostedBackend) {
      const form = new FormData();
      Object.entries(input).forEach(([key, value]) => form.append(key, String(value)));
      files.forEach((file) => form.append('documents', file));
      return request(`/public/admission-links/${encodeURIComponent(token)}/applications`, { method: 'POST', body: form });
    }
    const link = demoAdmissionLinks.find((item) => item.token === token && item.isActive && Date.parse(item.expiresAt) > Date.now());
    const isPortableDemoToken = /^[0-9a-f]{64}$/i.test(token);
    if (!link && !isPortableDemoToken) throw new Error('This college application link has expired or is no longer active.');
    if (demoAdmissionSubmissions.some((item) => item.email.toLowerCase() === input.email.toLowerCase())) throw new Error('An application already exists for this email.');
    const course = courses.find((item) => item.code.toUpperCase() === input.courseCode.toUpperCase());
    if (!course) throw new Error('Choose a valid course.');
    if (!files.length) throw new Error('Upload at least one PDF document.');
    const submission: AdmissionSubmission = {
      id: crypto.randomUUID(), ...input, courseName: course.name, status: 'submitted',
      documents: files.map((file) => ({ name: file.name, verified: false })), submittedAt: new Date().toISOString(),
    };
    demoAdmissionSubmissions = [submission, ...demoAdmissionSubmissions];
    demoAdmissionDocuments.set(submission.id, files);
    try {
      await saveDemoAdmissionDocuments(submission.id, files);
    } catch {
      // Keep preview available for the current session if IndexedDB is unavailable.
    }
    saveDemoAdmissionState();
    addDemoNotification('user-admissions', { title: 'New college application', message: `${submission.fullName} submitted an application for ${submission.courseCode}.`, kind: 'admission' });
    return wait({ applicationId: submission.id }, 350);
  },

  async importAdmissionCsv(students: AdmissionSubmissionInput[]): Promise<{ importedCount: number; skipped: Array<{ row: number; reason: string }> }> {
    if (!isDemo || usesHostedBackend) return request('/admin/admissions/import', { method: 'POST', body: JSON.stringify({ students }) });
    const imported: AdmissionSubmission[] = [];
    const skipped: Array<{ row: number; reason: string }> = [];
    students.forEach((student, index) => {
      const duplicate = demoAdmissionSubmissions.some((item) => item.email.toLowerCase() === student.email.toLowerCase())
        || Object.keys(demoUsers).some((email) => email.toLowerCase() === student.email.toLowerCase());
      const course = courses.find((item) => item.code.toUpperCase() === student.courseCode.toUpperCase());
      if (duplicate) skipped.push({ row: index + 2, reason: 'Email or admission number already exists.' });
      else if (!course) skipped.push({ row: index + 2, reason: `Course code ${student.courseCode} was not found.` });
      else imported.push({ id: crypto.randomUUID(), ...student, courseName: course.name, status: 'submitted', documents: [], submittedAt: new Date().toISOString() });
    });
    demoAdmissionSubmissions = [...imported, ...demoAdmissionSubmissions];
    saveDemoAdmissionState();
    return wait({ importedCount: imported.length, skipped });
  },

  async reviewAdmissionSubmission(id: string, input: { status: Exclude<AdmissionSubmissionStatus, 'submitted'>; reviewerNotes: string; documentsReviewed: boolean }): Promise<{ status: AdmissionSubmissionStatus; credentials?: AdmissionCredentials }> {
    if (!isDemo || usesHostedBackend) return request(`/admin/admission-submissions/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
    const submission = demoAdmissionSubmissions.find((item) => item.id === id);
    if (!submission) throw new Error('Admission application not found.');
    if (submission.status === 'approved') throw new Error('This student account has already been created.');
    if (input.status === 'approved' && !input.documentsReviewed) throw new Error('Confirm you reviewed the applicant details and documents before approval.');
    let credentials: AdmissionCredentials | undefined;
    if (input.status === 'approved') {
      const password = `Cc${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}!7`;
      const user: User = { id: crypto.randomUUID(), email: submission.email, fullName: submission.fullName, role: 'student', department: submission.department, semester: 1, cgpa: 0, activeBacklogs: 0, skills: [] };
      demoUsers[user.email.toLowerCase()] = user;
      demoPasswords[user.email.toLowerCase()] = password;
      demoCandidateProfiles.push({ id: user.id, fullName: user.fullName, email: user.email, department: submission.department, semester: 1, cgpa: 0, activeBacklogs: 0, skills: [] });
      credentials = { username: user.email, password, fullName: user.fullName, email: user.email };
    }
    demoAdmissionSubmissions = demoAdmissionSubmissions.map((item) => item.id === id ? { ...item, status: input.status, reviewerNotes: input.reviewerNotes, approvedUserId: credentials ? demoUsers[submission.email.toLowerCase()].id : item.approvedUserId } : item);
    saveDemoAdmissionState();
    return wait({ status: input.status, credentials }, 350);
  },

  async resetAdmissionCredentials(id: string): Promise<{ credentials: AdmissionCredentials }> {
    if (!isDemo || usesHostedBackend) return request(`/admin/admission-submissions/${id}/reset-credentials`, { method: 'POST' });
    const submission = demoAdmissionSubmissions.find((item) => item.id === id);
    if (!submission || submission.status !== 'approved') throw new Error('Approve this application before creating student credentials.');
    const user = demoUsers[submission.email.toLowerCase()];
    if (!user) throw new Error('This demo student account is unavailable.');
    const password = `Cc${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}!7`;
    demoPasswords[user.email.toLowerCase()] = password;
    return wait({ credentials: { username: user.email, password, fullName: user.fullName, email: user.email } }, 300);
  },

  async getPlacements(): Promise<{ drives: PlacementDrive[] }> {
    if (!isDemo || usesHostedBackend) {
      const result = await request<{ drives: PlacementDriveResponse[] }>('/placements');
      return { drives: result.drives.map(normalizePlacementDrive) };
    }
    return wait({ drives });
  },

  async applyToDrive(id: string): Promise<{ message: string }> {
    if (!isDemo || usesHostedBackend) return request(`/placements/${id}/apply`, { method: 'POST' });
    drives = drives.map((drive) => drive.id === id ? { ...drive, applied: true, applicationCount: (drive.applicationCount || 0) + 1 } : drive);
    return wait({ message: 'Application submitted successfully.' });
  },

  async createPlacementDrive(input: CreatePlacementDriveInput): Promise<{ drive: PlacementDrive }> {
    if (!isDemo || usesHostedBackend) {
      const result = await request<{ drive: PlacementDriveResponse }>('/admin/placements', { method: 'POST', body: JSON.stringify(input) });
      return { drive: normalizePlacementDrive(result.drive) };
    }
    const drive: PlacementDrive = {
      id: crypto.randomUUID(),
      ...input,
      eligible: true,
      applied: false,
      applicationCount: 0,
    };
    drives = [drive, ...drives];
    addDemoNotification('user-placement', { title: 'Placement drive published', message: `${drive.company} · ${drive.roleTitle} is now available for student matching.`, kind: 'placement' });
    addDemoNotification('user-admin', { title: 'New placement drive', message: `${demoSession?.fullName || 'Placement office'} published ${drive.company} · ${drive.roleTitle}.`, kind: 'placement' });
    return wait({ drive }, 400);
  },

  async getProducts(): Promise<{ products: Product[]; orders: StoreOrder[] }> {
    if (!isDemo || usesHostedBackend) return request('/store/products');
    return wait({ products, orders });
  },

  async placeOrder(items: Array<{ productId: string; quantity: number }>): Promise<{ order: StoreOrder }> {
    if (!isDemo || usesHostedBackend) return request('/store/orders', { method: 'POST', body: JSON.stringify({ items, paymentMethod: 'counter' }) });
    const orderItems = items.map((item) => {
      const product = products.find((entry) => entry.id === item.productId)!;
      return { productId: product.id, productName: product.name, quantity: item.quantity, unitPrice: product.price };
    });
    const order: StoreOrder = { id: crypto.randomUUID(), studentId: demoSession?.id, studentName: demoSession?.fullName || 'Student', studentEmail: demoSession?.email, orderNumber: `CCS-${Math.floor(10000 + Math.random() * 89999)}`, status: 'pending_payment', paymentMethod: 'counter', totalAmount: orderItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0), pickupToken: `ST-${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${Math.floor(100 + Math.random() * 899)}`, createdAt: new Date().toISOString(), items: orderItems };
    products = products.map((product) => ({ ...product, stock: product.stock - (items.find((item) => item.productId === product.id)?.quantity || 0) }));
    orders = [order, ...orders];
    addDemoNotification(order.studentId, { title: 'Store reservation created', message: `Pay at the counter and quote token ${order.pickupToken}.`, kind: 'store' });
    addDemoNotification('user-store', { title: 'New student reservation', message: `${order.studentName} reserved ${order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s) under token ${order.pickupToken}.`, kind: 'store' });
    return wait({ order });
  },

  async getPrintJobs(): Promise<{ jobs: PrintJob[] }> {
    if (!isDemo || usesHostedBackend) return request('/print/jobs');
    return wait({ jobs: printJobs.filter((job) => job.studentName === 'Maya Thomas') });
  },

  async createPrintJob(form: FormData): Promise<{ job: PrintJob }> {
    if (!isDemo || usesHostedBackend) return request('/print/jobs', { method: 'POST', body: form });
    const file = form.get('file') as File;
    const copies = Number(form.get('copies') || 1);
    const color = form.get('color') === 'true';
    const duplex = form.get('duplex') === 'true';
    const estimatedPages = Math.max(1, Math.min(80, Math.round(file.size / 18000)));
    const amount = Math.max(1, Math.round(estimatedPages * copies * (color ? 5 : 1) * (duplex && estimatedPages > 1 ? 0.9 : 1)));
    const job: PrintJob = { id: crypto.randomUUID(), jobNumber: `CCP-${Math.floor(1000 + Math.random() * 8999)}`, originalFilename: file.name, pageCount: estimatedPages, copies, color, duplex, paperSize: String(form.get('paperSize') || 'A4'), amount, status: 'queued', pickupToken: `PR-${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${Math.floor(100 + Math.random() * 899)}`, createdAt: new Date().toISOString(), studentName: 'Maya Thomas' };
    printJobs = [job, ...printJobs];
    addDemoNotification(demoSession?.id, { title: 'Print job queued', message: `${job.originalFilename} was added to the print queue with token ${job.pickupToken}.`, kind: 'print' });
    addDemoNotification('user-store', { title: 'New print job', message: `${job.studentName} submitted ${job.originalFilename} (${job.pageCount} pages).`, kind: 'print' });
    return wait({ job }, 500);
  },

  async getNotifications(): Promise<{ notifications: Notification[] }> {
    if (!isDemo || hostedStudentSession) return request('/notifications');
    return wait({ notifications: demoInbox() });
  },

  async markNotificationRead(id: string): Promise<void> {
    if (!isDemo || hostedStudentSession) await request(`/notifications/${id}/read`, { method: 'PATCH' });
    if (isDemo && demoSession) notificationsByUser[demoSession.id] = demoInbox().map((item) => item.id === id ? { ...item, isRead: true } : item);
  },

  async getPlacementAudience(driveId: string): Promise<PlacementAudience> {
    if (!isDemo || usesHostedBackend) {
      const result = await request<{
        drive: PlacementDriveResponse;
        candidates: PlacementCandidateResponse[];
        summary: { standard: number; skillException: number; ineligible: number };
      }>(`/admin/placements/${driveId}/candidates`);
      const candidates = result.candidates.map(normalizePlacementCandidate);
      return {
        drive: normalizePlacementDrive(result.drive),
        candidates,
        counts: {
          eligible: result.summary.standard,
          skillExceptions: result.summary.skillException,
          ineligible: result.summary.ineligible,
          alreadyNotified: candidates.filter((candidate) => candidate.notified).length,
        },
      };
    }
    const drive = drives.find((item) => item.id === driveId);
    if (!drive) throw new Error('Placement drive not found.');
    const candidates = demoCandidateProfiles
      .filter((candidate) => candidate.semester >= MINIMUM_PLACEMENT_SEMESTER)
      .map((candidate) => evaluateDemoCandidate(candidate, drive));
    return wait({
      drive,
      candidates,
      counts: {
        eligible: candidates.filter((candidate) => candidate.eligibility.status === 'eligible').length,
        skillExceptions: candidates.filter((candidate) => candidate.eligibility.status === 'skill_exception').length,
        ineligible: candidates.filter((candidate) => candidate.eligibility.status === 'ineligible').length,
        alreadyNotified: candidates.filter((candidate) => candidate.notified).length,
      },
    });
  },

  async sendPlacementNotifications(
    driveId: string,
    input: { studentIds: string[]; title: string; message: string },
  ): Promise<SendPlacementNotificationResult> {
    if (!isDemo || usesHostedBackend) {
      const result = await request<{ sentCount: number; duplicateStudentIds?: string[] }>(`/admin/placements/${driveId}/notifications`, { method: 'POST', body: JSON.stringify(input) });
      return {
        batchId: crypto.randomUUID(),
        requestedCount: input.studentIds.length,
        sentCount: result.sentCount,
        skipped: (result.duplicateStudentIds || []).map((studentId) => ({ studentId, reason: 'Student already received this notification.' })),
      };
    }
    const drive = drives.find((item) => item.id === driveId);
    if (!drive) throw new Error('Placement drive not found.');
    const selected = new Set(input.studentIds);
    const evaluated = demoCandidateProfiles
      .filter((candidate) => candidate.semester >= MINIMUM_PLACEMENT_SEMESTER)
      .map((candidate) => evaluateDemoCandidate(candidate, drive));
    const notified = demoNotifiedRecipients.get(driveId) || new Set<string>();
    const skipped: Array<{ studentId: string; reason: string }> = [];
    const sent: string[] = [];
    for (const studentId of selected) {
      const candidate = evaluated.find((item) => item.id === studentId);
      if (!candidate) {
        skipped.push({ studentId, reason: 'Student profile was not found.' });
      } else if (candidate.eligibility.status === 'ineligible') {
        skipped.push({ studentId, reason: 'Student is no longer eligible.' });
      } else if (notified.has(studentId)) {
        skipped.push({ studentId, reason: 'Student was already notified for this drive.' });
      } else {
        notified.add(studentId);
        sent.push(studentId);
      }
    }
    demoNotifiedRecipients.set(driveId, notified);
    sent.forEach((studentId) => addDemoNotification(studentId, { title: input.title, message: input.message, kind: 'placement' }));
    return wait({ batchId: crypto.randomUUID(), requestedCount: input.studentIds.length, sentCount: sent.length, skipped }, 500);
  },

  async getStaffOverview(): Promise<StaffOverview> {
    if (!isDemo || usesHostedBackend) {
      const result = await request<StaffOverview & { drives: PlacementDriveResponse[] }>('/admin/overview');
      return { ...result, drives: result.drives.map(normalizePlacementDrive) };
    }
    const role = demoSession?.role;
    const canViewAdmissions = role === 'admission_admin' || role === 'super_admin';
    const canViewPlacements = role === 'placement_officer' || role === 'super_admin';
    const canViewStore = role === 'store_manager' || role === 'super_admin';
    return wait({
      metrics: {
        pendingAdmissions: canViewAdmissions ? (admission.status === 'under_review' ? 12 : 11) : 0,
        activeDrives: canViewPlacements ? drives.length : 0,
        lowStockProducts: canViewStore ? products.filter((product) => product.stock <= product.lowStockThreshold).length : 0,
        queuedPrintJobs: canViewStore ? printJobs.filter((job) => ['queued', 'printing'].includes(job.status)).length : 0,
        pendingStoreOrders: canViewStore ? orders.filter((order) => ['pending_payment', 'confirmed', 'ready'].includes(order.status)).length : 0,
      },
      admissions: canViewAdmissions ? [admission, { ...admission, id: 'admission-2', studentId: 'student-2', studentName: 'Aaron George', email: 'aaron@campusconnect.edu', status: 'submitted', aggregatePercentage: 87.2, submittedAt: isoDaysFromNow(-1) }] : [],
      drives: canViewPlacements ? drives : [],
      products: canViewStore ? products : [],
      storeOrders: canViewStore ? orders : [],
      printJobs: canViewStore ? printJobs : [],
    });
  },

  async updateAdmission(id: string, status: AdmissionStatus, reviewerNotes: string): Promise<void> {
    if (!isDemo || usesHostedBackend) {
      await request(`/admin/admissions/${id}`, { method: 'PATCH', body: JSON.stringify({ status, reviewerNotes }) });
      return;
    }
    if (id === admission.id) {
      Object.assign(admission, { status, reviewerNotes });
      if (isDemo) addDemoNotification(admission.studentId, { title: `Admission ${titleForStatus(status)}`, message: reviewerNotes, kind: 'admission' });
    }
  },

  async updatePrintJob(id: string, status: string): Promise<void> {
    if (!isDemo || usesHostedBackend) {
      await request(`/admin/print-jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      return;
    }
    const job = printJobs.find((item) => item.id === id);
    printJobs = printJobs.map((item) => item.id === id ? { ...item, status } : item);
    if (isDemo && job?.studentName === 'Maya Thomas' && ['ready', 'collected'].includes(status)) addDemoNotification('user-student', { title: status === 'ready' ? 'Print job ready' : 'Print job collected', message: status === 'ready' ? `Collect ${job.jobNumber} using token ${job.pickupToken}.` : `${job.jobNumber} has been marked as collected.`, kind: 'print' });
  },

  async updateProductStock(id: string, stock: number): Promise<void> {
    if (!isDemo || usesHostedBackend) {
      await request(`/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify({ stock }) });
      return;
    }
    products = products.map((product) => product.id === id ? { ...product, stock } : product);
  },

  async updateStoreOrder(id: string, status: StoreOrderStatus): Promise<void> {
    if (!isDemo || usesHostedBackend) {
      await request(`/admin/store-orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      return;
    }
    const order = orders.find((item) => item.id === id);
    if (!order) throw new Error('Reservation not found.');
    const previousStatus = order.status;
    if (['completed', 'cancelled'].includes(previousStatus)) throw new Error('This reservation is already closed.');
    const validTransitions: Record<string, StoreOrderStatus[]> = {
      pending_payment: ['confirmed', 'cancelled'],
      confirmed: ['ready', 'cancelled'],
      ready: ['completed', 'cancelled'],
    };
    if (!validTransitions[previousStatus]?.includes(status)) throw new Error(`Cannot move this reservation from ${previousStatus} to ${status}.`);
    if (status === 'cancelled') {
      products = products.map((product) => {
        const reserved = order.items.find((item) => item.productId === product.id)?.quantity || 0;
        return reserved ? { ...product, stock: product.stock + reserved } : product;
      });
    }
    orders = orders.map((item) => item.id === id ? { ...item, status } : item);
    const studentMessages: Record<Exclude<StoreOrderStatus, 'pending_payment'>, { title: string; message: string }> = {
      confirmed: { title: 'Reservation accepted', message: `${order.orderNumber} is being prepared by the campus store.` },
      ready: { title: 'Reservation ready for pickup', message: `Collect ${order.orderNumber} using token ${order.pickupToken}.` },
      completed: { title: 'Reservation collected', message: `${order.orderNumber} has been marked as collected.` },
      cancelled: { title: 'Reservation cancelled', message: `${order.orderNumber} was cancelled and its reserved stock was released.` },
    };
    if (status !== 'pending_payment') addDemoNotification(order.studentId, { ...studentMessages[status], kind: 'store' });
  },
};

function titleForStatus(status: AdmissionStatus): string {
  return status.replaceAll('_', ' ');
}

export const roleLabel: Record<UserRole, string> = {
  student: 'Student',
  admission_admin: 'Admissions',
  placement_officer: 'Placement Cell',
  store_manager: 'Store & Print',
  super_admin: 'Administrator',
};
