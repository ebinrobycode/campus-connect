const STATIC_ASSETS = __CAMPUSCONNECT_STATIC_ASSETS__;
const LEGACY_FORM_TOKEN_HASHES = new Set(['9cd5bac49d63d0d6429817914d9e3773cd50130b3a1122938bd00c49e0dc9ba3']);
const SESSION_COOKIE = 'cc_hosted_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const COURSES = [
  { id: 'course-cse', code: 'BTECH-CSE', name: 'B.Tech Computer Science & Engineering', department: 'Computer Science & Engineering', durationYears: 4, annualFee: 85000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-ece', code: 'BTECH-ECE', name: 'B.Tech Electronics & Communication', department: 'Electronics & Communication', durationYears: 4, annualFee: 78000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-me', code: 'BTECH-ME', name: 'B.Tech Mechanical Engineering', department: 'Mechanical Engineering', durationYears: 4, annualFee: 72000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
];

const STAFF_ACCOUNTS = [
  { id: 'user-admissions', email: 'admissions@campusconnect.edu', fullName: 'Anita Joseph', role: 'admission_admin' },
  { id: 'user-placement', email: 'placement@campusconnect.edu', fullName: 'Rahul Menon', role: 'placement_officer' },
  { id: 'user-store', email: 'store@campusconnect.edu', fullName: 'Priya Nair', role: 'store_manager' },
  { id: 'user-admin', email: 'admin@campusconnect.edu', fullName: 'Campus Administrator', role: 'super_admin' },
];
const DEMO_PASSWORD = 'Campus@123';
const MINIMUM_PLACEMENT_SEMESTER = 5;

const parseJson = (value, fallback = []) => {
  try { return JSON.parse(value || JSON.stringify(fallback)); } catch { return fallback; }
};

const futureIso = (days) => new Date(Date.now() + days * 86400000).toISOString();

async function ensureSeedData(env) {
  const marker = await env.DB.prepare("SELECT id FROM hosted_students WHERE id = 'user-admin' LIMIT 1").first();
  if (!marker) {
    const salt = randomHex(16);
    const passwordHash = await hashPassword(DEMO_PASSWORD, salt);
    await env.DB.batch(STAFF_ACCOUNTS.map((account) => env.DB.prepare(`INSERT OR IGNORE INTO hosted_students
      (id, email, full_name, department, semester, password_salt, password_hash, created_at, role)
      VALUES (?, ?, ?, '', 1, ?, ?, ?, ?)`)
      .bind(account.id, account.email, account.fullName, salt, passwordHash, new Date().toISOString(), account.role)));
  }

  const demoStudent = await env.DB.prepare("SELECT id FROM hosted_students WHERE id = 'user-student' LIMIT 1").first();
  if (!demoStudent) {
    const salt = randomHex(16);
    const passwordHash = await hashPassword(DEMO_PASSWORD, salt);
    await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO hosted_students
        (id, email, full_name, department, semester, password_salt, password_hash, created_at, role,
         admission_number, phone, address, cgpa, active_backlogs, skills_json, verified_skills_json)
        VALUES ('user-student', 'student@campusconnect.edu', 'Maya Thomas', 'Computer Science & Engineering', 7,
          ?, ?, ?, 'student', 'CC23CSE142', '+91 98765 43210', 'Kochi, Kerala', 8.42, 0, ?, ?)`)
        .bind(salt, passwordHash, new Date().toISOString(), JSON.stringify(['React', 'TypeScript', 'Node.js', 'SQL', 'Python']), JSON.stringify(['React', 'TypeScript', 'Node.js', 'SQL'])),
      env.DB.prepare(`INSERT OR IGNORE INTO admission_submissions
        (id, full_name, email, phone, date_of_birth, department, course_code, course_name, guardian_name,
         guardian_phone, address, previous_qualification, aggregate_percentage, status, documents_json,
         reviewer_notes, submitted_at, approved_user_id)
        VALUES ('demo-admission-student', 'Maya Thomas', 'student@campusconnect.edu', '+91 98765 43210', '2003-04-12',
          'Computer Science & Engineering', 'BTECH-CSE', 'B.Tech Computer Science & Engineering', 'Thomas Mathew',
          '+91 98760 12345', 'Kochi, Kerala', 'Higher Secondary (Science)', 91.4, 'approved',
          '[{"name":"Class 12 marksheet.pdf","verified":true},{"name":"Transfer certificate.pdf","verified":true}]',
          'Application and submitted documents approved.', ?, 'user-student')`)
        .bind(new Date(Date.now() - 2 * 86400000).toISOString()),
    ]);
  }

  const product = await env.DB.prepare('SELECT id FROM products LIMIT 1').first();
  if (!product) {
    const rows = [
      ['product-uniform', 'UNI-CSE-M', 'CSE Department Uniform', 'Uniforms', 'Official navy department shirt, size M.', 650, 22, 5, 'Shirt'],
      ['product-notebook', 'NOTE-A4-200', 'Campus Notebook', 'Stationery', 'A4 ruled notebook with 200 pages.', 95, 48, 10, 'Notebook'],
      ['product-calculator', 'CALC-SCI', 'Scientific Calculator', 'Electronics', 'Approved non-programmable scientific calculator.', 820, 9, 4, 'Calculator'],
      ['product-record', 'LAB-REC-CSE', 'CSE Lab Record', 'Academic', 'Department-standard bound laboratory record.', 120, 31, 8, 'BookOpen'],
    ];
    await env.DB.batch(rows.map((row) => env.DB.prepare(`INSERT OR IGNORE INTO products
      (id, sku, name, category, description, price, stock, low_stock_threshold, icon)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...row)));
  }

  const drive = await env.DB.prepare('SELECT id FROM placement_drives LIMIT 1').first();
  if (!drive) {
    const createdAt = new Date().toISOString();
    const rows = [
      ['drive-tcs', 'Tata Consultancy Services', 'Graduate Engineer Trainee', 'Build and support enterprise digital platforms with structured training and mentorship.', 'Kochi / Hybrid', 7.2, 7, 0, ['Computer Science & Engineering', 'Electronics & Communication'], ['Java', 'SQL'], 1, 0, 0, futureIso(8), futureIso(16)],
      ['drive-zoho', 'Zoho', 'Software Developer', 'Work on cloud products used by businesses worldwide across the full development lifecycle.', 'Chennai', 10.5, 8, 0, ['Computer Science & Engineering'], ['React', 'Node.js', 'SQL'], 2, 1, 0.5, futureIso(4), futureIso(12)],
      ['drive-bosch', 'Bosch', 'Associate Engineer', 'Join the connected mobility engineering team working on embedded and cloud systems.', 'Bengaluru', 8.4, 7.5, 1, ['Computer Science & Engineering', 'Electronics & Communication', 'Mechanical Engineering'], ['Python', 'C++', 'Embedded Systems'], 1, 1, 0.3, futureIso(13), futureIso(22)],
    ];
    await env.DB.batch(rows.map((row) => env.DB.prepare(`INSERT OR IGNORE INTO placement_drives
      (id, company, role_title, description, location, employment_type, package_lpa, minimum_cgpa,
       maximum_backlogs, eligible_departments_json, required_skills_json, minimum_skill_matches,
       allow_skill_exception, skill_exception_cgpa_delta, application_deadline, drive_date, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, 'Full-time', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user-placement', ?)`)
      .bind(row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], JSON.stringify(row[8]), JSON.stringify(row[9]), row[10], row[11], row[12], row[13], row[14], createdAt)));
  }
}

const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
});

const randomHex = (bytes = 32) => [...crypto.getRandomValues(new Uint8Array(bytes))]
  .map((value) => value.toString(16).padStart(2, '0')).join('');

const hashToken = async (token) => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, '0')).join('');
};

const hexBytes = (value) => Uint8Array.from(value.match(/.{1,2}/g) || [], (byte) => Number.parseInt(byte, 16));

const hashPassword = async (password, salt) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hexBytes(salt), iterations: 100000 }, key, 256);
  return [...new Uint8Array(bits)].map((value) => value.toString(16).padStart(2, '0')).join('');
};

const secureEqual = (left, right) => {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
};

const validPassword = (value) => typeof value === 'string'
  && value.length >= 12
  && value.length <= 128
  && /[a-z]/.test(value)
  && /[A-Z]/.test(value)
  && /\d/.test(value)
  && /[^A-Za-z0-9]/.test(value);

const cookieValue = (request, name) => {
  const cookies = request.headers.get('cookie') || '';
  for (const part of cookies.split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === name) return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return '';
};

const sessionCookie = (token, maxAge = SESSION_MAX_AGE_SECONDS) => `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);

const parseDocuments = (value) => {
  try { return JSON.parse(value || '[]'); } catch { return []; }
};

const submissionFromRow = (row) => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  phone: row.phone,
  dateOfBirth: row.date_of_birth,
  department: row.department,
  courseCode: row.course_code,
  courseName: row.course_name,
  guardianName: row.guardian_name,
  guardianPhone: row.guardian_phone,
  address: row.address,
  previousQualification: row.previous_qualification,
  aggregatePercentage: Number(row.aggregate_percentage),
  status: row.status,
  documents: parseDocuments(row.documents_json).map(({ name, verified }) => ({ name, verified: Boolean(verified) })),
  reviewerNotes: row.reviewer_notes || undefined,
  submittedAt: row.submitted_at,
  approvedUserId: row.approved_user_id || undefined,
});

const studentFromRow = (row) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
  role: row.role || 'student',
  admissionNumber: row.admission_number || undefined,
  department: row.department,
  semester: Number(row.semester),
  phone: row.phone || '',
  address: row.address || '',
  profilePhotoUrl: row.profile_photo_key ? `/api/profile/photo?v=${encodeURIComponent(row.profile_photo_updated_at || '')}` : undefined,
  cgpa: Number(row.cgpa || 0),
  activeBacklogs: Number(row.active_backlogs || 0),
  skills: parseJson(row.skills_json),
});

const admissionFromRow = (row) => row ? ({
  id: row.id,
  studentId: row.approved_user_id,
  studentName: row.full_name,
  email: row.email,
  courseId: COURSES.find((course) => course.code === row.course_code)?.id || row.course_code,
  courseName: row.course_name,
  courseCode: row.course_code,
  status: row.status,
  guardianName: row.guardian_name,
  guardianPhone: row.guardian_phone,
  address: row.address,
  previousQualification: row.previous_qualification,
  aggregatePercentage: Number(row.aggregate_percentage),
  documents: parseDocuments(row.documents_json).map(({ name, verified }) => ({ name, verified: Boolean(verified) })),
  reviewerNotes: row.reviewer_notes || undefined,
  submittedAt: row.submitted_at,
}) : null;

async function authenticatedStudent(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;
  return env.DB.prepare(`SELECT student.* FROM hosted_student_sessions session
    JOIN hosted_students student ON student.id = session.student_id
    WHERE session.token_hash = ? AND session.expires_at > ? AND student.is_active = 1 LIMIT 1`)
    .bind(await hashToken(token), new Date().toISOString()).first();
}

async function requireRole(request, env, roles) {
  const user = await authenticatedStudent(request, env);
  if (!user) return { error: json({ message: 'Sign in to continue.' }, 401) };
  if (!roles.includes(user.role || 'student')) return { error: json({ message: 'You do not have permission to perform this action.' }, 403) };
  return { user };
}

async function provisionStudent(env, row, requestedId) {
  const existing = await env.DB.prepare('SELECT id FROM hosted_students WHERE email = ? LIMIT 1').bind(row.email).first();
  const studentId = existing?.id || requestedId || crypto.randomUUID();
  const temporaryLoginId = `CC-TEMP-${randomHex(4).toUpperCase()}`;
  const password = `Cc${randomHex(8)}!7`;
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  await env.DB.prepare(`INSERT INTO hosted_students
    (id, email, full_name, phone, address, department, semester, password_salt, password_hash, created_at, role, admission_number, temporary_login_id)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'student', ?, ?)
    ON CONFLICT(email) DO UPDATE SET
      full_name = excluded.full_name,
      phone = excluded.phone,
      address = excluded.address,
      department = excluded.department,
      role = 'student',
      admission_number = COALESCE(hosted_students.admission_number, excluded.admission_number),
      temporary_login_id = excluded.temporary_login_id,
      password_salt = excluded.password_salt,
      password_hash = excluded.password_hash,
      session_version = hosted_students.session_version + 1`)
    .bind(studentId, row.email, row.full_name, row.phone || '', row.address || '', row.department, salt, passwordHash, new Date().toISOString(), `CC${String(new Date().getUTCFullYear()).slice(-2)}${randomHex(3).toUpperCase()}`, temporaryLoginId).run();
  const saved = await env.DB.prepare('SELECT password_salt, password_hash FROM hosted_students WHERE id = ? LIMIT 1').bind(studentId).first();
  if (!saved || !secureEqual(await hashPassword(password, saved.password_salt), saved.password_hash)) {
    throw new Error('Temporary credentials could not be verified. Please create them again.');
  }
  return {
    studentId,
    credentials: { username: temporaryLoginId, password, fullName: row.full_name, email: row.email },
  };
}

async function login(request, env) {
  const input = await request.json();
  const identifier = clean(input.email, 200);
  const password = String(input.password || '');
  const row = identifier ? await env.DB.prepare(`SELECT * FROM hosted_students
    WHERE LOWER(email) = LOWER(?) OR UPPER(temporary_login_id) = UPPER(?) LIMIT 1`).bind(identifier, identifier).first() : null;
  if (!row || !password || !secureEqual(await hashPassword(password, row.password_salt), row.password_hash)) {
    return json({ message: 'Check the username and temporary password supplied by the admissions office.' }, 401);
  }
  const token = randomHex(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM hosted_student_sessions WHERE expires_at <= ?').bind(now.toISOString()),
    env.DB.prepare(`INSERT INTO hosted_student_sessions (token_hash, student_id, created_at, expires_at)
      VALUES (?, ?, ?, ?)`).bind(await hashToken(token), row.id, now.toISOString(), expiresAt),
  ]);
  return json({ user: studentFromRow(row) }, 200, { 'set-cookie': sessionCookie(token) });
}

async function logout(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token) await env.DB.prepare('DELETE FROM hosted_student_sessions WHERE token_hash = ?').bind(await hashToken(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
}

async function resetPassword(request, env) {
  const input = await request.json();
  const email = clean(input.email, 200).toLowerCase();
  const dateOfBirth = clean(input.dateOfBirth, 20);
  const phone = clean(input.phone, 50);
  const newPassword = String(input.newPassword || '');
  if (!email || !dateOfBirth || !phone) return json({ message: 'Enter the email, date of birth, and phone number used in your application.' }, 400);
  if (!validPassword(newPassword)) {
    return json({ message: 'Use 12 or more characters with uppercase, lowercase, a number, and a symbol.' }, 400);
  }
  const admission = await env.DB.prepare(`SELECT * FROM admission_submissions
    WHERE email = ? AND date_of_birth = ? AND phone = ? AND status = 'approved' LIMIT 1`)
    .bind(email, dateOfBirth, phone).first();
  if (!admission) return json({ message: 'We could not match an approved student account with those details.' }, 404);

  const existing = await env.DB.prepare('SELECT id FROM hosted_students WHERE email = ? LIMIT 1').bind(email).first();
  const studentId = existing?.id || admission.approved_user_id || crypto.randomUUID();
  const salt = randomHex(16);
  const passwordHash = await hashPassword(newPassword, salt);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO hosted_students
      (id, email, full_name, phone, address, department, semester, password_salt, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        full_name = excluded.full_name,
        phone = excluded.phone,
        address = excluded.address,
        department = excluded.department,
        password_salt = excluded.password_salt,
        password_hash = excluded.password_hash,
        temporary_login_id = NULL,
        session_version = hosted_students.session_version + 1`)
      .bind(studentId, email, admission.full_name, admission.phone || '', admission.address || '', admission.department, salt, passwordHash, new Date().toISOString()),
    env.DB.prepare('UPDATE admission_submissions SET approved_user_id = ? WHERE id = ?').bind(studentId, admission.id),
    env.DB.prepare('DELETE FROM hosted_student_sessions WHERE student_id = ?').bind(studentId),
  ]);
  return json({ message: 'Password reset. You can now sign in with your new password.' });
}

async function updateStudentProfile(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return json({ message: 'Sign in to continue.' }, 401);
  if ((student.role || 'student') !== 'student') return json({ message: 'Student access is required.' }, 403);
  const input = await request.json();
  const fullName = clean(input.fullName, 200);
  const phone = clean(input.phone, 50);
  const address = clean(input.address, 1000);
  if (fullName.length < 2) return json({ message: 'Enter your full name.' }, 400);
  if (!/^[+()\-\s0-9]{7,50}$/.test(phone)) return json({ message: 'Enter a valid phone number.' }, 400);
  if (address.length < 5) return json({ message: 'Enter your current address.' }, 400);
  await env.DB.batch([
    env.DB.prepare('UPDATE hosted_students SET full_name = ?, phone = ?, address = ? WHERE id = ?')
      .bind(fullName, phone, address, student.id),
    env.DB.prepare('UPDATE admission_submissions SET full_name = ?, phone = ?, address = ? WHERE approved_user_id = ?')
      .bind(fullName, phone, address, student.id),
  ]);
  const updated = await env.DB.prepare('SELECT * FROM hosted_students WHERE id = ? LIMIT 1').bind(student.id).first();
  return json({ user: studentFromRow(updated) });
}

async function changeStudentPassword(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return json({ message: 'Sign in to continue.' }, 401);
  const input = await request.json();
  const currentPassword = String(input.currentPassword || '');
  const newPassword = String(input.newPassword || '');
  if (!currentPassword || !secureEqual(await hashPassword(currentPassword, student.password_salt), student.password_hash)) {
    return json({ message: 'Your current password is incorrect.' }, 400);
  }
  if (!validPassword(newPassword)) {
    return json({ message: 'Use 12 or more characters with uppercase, lowercase, a number, and a symbol.' }, 400);
  }
  if (secureEqual(await hashPassword(newPassword, student.password_salt), student.password_hash)) {
    return json({ message: 'Choose a password different from your current password.' }, 400);
  }
  const salt = randomHex(16);
  const passwordHash = await hashPassword(newPassword, salt);
  const currentTokenHash = await hashToken(cookieValue(request, SESSION_COOKIE));
  await env.DB.batch([
    env.DB.prepare('UPDATE hosted_students SET password_salt = ?, password_hash = ? WHERE id = ?')
      .bind(salt, passwordHash, student.id),
    env.DB.prepare('UPDATE hosted_students SET temporary_login_id = NULL, session_version = session_version + 1 WHERE id = ?')
      .bind(student.id),
    env.DB.prepare('DELETE FROM hosted_student_sessions WHERE student_id = ? AND token_hash <> ?')
      .bind(student.id, currentTokenHash),
  ]);
  return json({ message: 'Password changed successfully.' });
}

async function uploadProfilePhoto(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return json({ message: 'Sign in to continue.' }, 401);
  if ((student.role || 'student') !== 'student') return json({ message: 'Student access is required.' }, 403);
  const form = await request.formData();
  const photo = form.get('photo');
  const allowedTypes = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ]);
  if (!photo || typeof photo.arrayBuffer !== 'function') return json({ message: 'Choose a profile photo.' }, 400);
  if (!allowedTypes.has(photo.type)) return json({ message: 'Use a JPG, PNG, or WebP image.' }, 400);
  if (photo.size < 1 || photo.size > 5 * 1024 * 1024) return json({ message: 'Profile photos must be 5 MB or smaller.' }, 400);
  const key = `student-profiles/${student.id}/${randomHex(12)}.${allowedTypes.get(photo.type)}`;
  await env.BUCKET.put(key, await photo.arrayBuffer(), {
    httpMetadata: { contentType: photo.type },
    customMetadata: { studentId: student.id },
  });
  const updatedAt = new Date().toISOString();
  await env.DB.prepare(`UPDATE hosted_students
    SET profile_photo_key = ?, profile_photo_content_type = ?, profile_photo_updated_at = ? WHERE id = ?`)
    .bind(key, photo.type, updatedAt, student.id).run();
  if (student.profile_photo_key && student.profile_photo_key !== key) {
    await env.BUCKET.delete(student.profile_photo_key).catch(() => undefined);
  }
  const updated = await env.DB.prepare('SELECT * FROM hosted_students WHERE id = ? LIMIT 1').bind(student.id).first();
  return json({ user: studentFromRow(updated) });
}

async function profilePhoto(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return new Response('Sign in to continue.', { status: 401 });
  if (!student.profile_photo_key) return new Response('Profile photo not found.', { status: 404 });
  const object = await env.BUCKET.get(student.profile_photo_key);
  if (!object) return new Response('Profile photo not found.', { status: 404 });
  return new Response(object.body, { headers: {
    'content-type': student.profile_photo_content_type || object.httpMetadata?.contentType || 'image/jpeg',
    'cache-control': 'private, no-store',
  } });
}

async function studentAdmission(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return json({ message: 'Sign in to continue.' }, 401);
  if ((student.role || 'student') !== 'student') return json({ message: 'Student access is required.' }, 403);
  const admission = await env.DB.prepare('SELECT * FROM admission_submissions WHERE approved_user_id = ? LIMIT 1').bind(student.id).first();
  return { student, admission };
}

async function saveStudentAdmission(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const row = await env.DB.prepare('SELECT * FROM admission_submissions WHERE approved_user_id = ? LIMIT 1').bind(auth.user.id).first();
  if (!row) return json({ message: 'Admission application not found.' }, 404);
  const guardianName = clean(input.guardianName, 200);
  const guardianPhone = clean(input.guardianPhone, 50);
  const address = clean(input.address, 1000);
  const previousQualification = clean(input.previousQualification, 300);
  const aggregatePercentage = Number(input.aggregatePercentage);
  if (guardianName.length < 2 || guardianPhone.length < 7 || address.length < 5 || previousQualification.length < 2
    || !Number.isFinite(aggregatePercentage) || aggregatePercentage < 0 || aggregatePercentage > 100) {
    return json({ message: 'Enter valid admission details.' }, 400);
  }
  await env.DB.prepare(`UPDATE admission_submissions SET guardian_name = ?, guardian_phone = ?, address = ?,
    previous_qualification = ?, aggregate_percentage = ? WHERE id = ?`)
    .bind(guardianName, guardianPhone, address, previousQualification, aggregatePercentage, row.id).run();
  const updated = await env.DB.prepare('SELECT * FROM admission_submissions WHERE id = ? LIMIT 1').bind(row.id).first();
  return json({ application: admissionFromRow(updated) });
}

async function activeLink(env, token) {
  if (!/^[0-9a-f]{64}$/i.test(token)) return null;
  const tokenHash = await hashToken(token);
  let link = await env.DB.prepare(`SELECT id, expires_at FROM admission_links
    WHERE token_hash = ? AND is_active = 1 AND expires_at > ? LIMIT 1`)
    .bind(tokenHash, new Date().toISOString()).first();
  if (!link && LEGACY_FORM_TOKEN_HASHES.has(tokenHash)) {
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
    await env.DB.prepare(`INSERT OR IGNORE INTO admission_links
      (id, token_hash, created_at, expires_at, is_active) VALUES (?, ?, ?, ?, 1)`)
      .bind(crypto.randomUUID(), tokenHash, createdAt, expiresAt).run();
    link = await env.DB.prepare(`SELECT id, expires_at FROM admission_links
      WHERE token_hash = ? AND is_active = 1 AND expires_at > ? LIMIT 1`)
      .bind(tokenHash, new Date().toISOString()).first();
  }
  return link;
}

async function createLink(env) {
  const token = randomHex();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
  await env.DB.prepare(`INSERT INTO admission_links
    (id, token_hash, created_at, expires_at, is_active) VALUES (?, ?, ?, ?, 1)`)
    .bind(id, await hashToken(token), createdAt, expiresAt).run();
  return json({ link: { id, createdAt, expiresAt, isActive: true }, token }, 201);
}

async function listLinks(env) {
  const { results = [] } = await env.DB.prepare(`SELECT id, created_at, expires_at, is_active
    FROM admission_links ORDER BY created_at DESC LIMIT 100`).all();
  return json({ links: results.map((row) => ({
    id: row.id, createdAt: row.created_at, expiresAt: row.expires_at, isActive: Boolean(row.is_active),
  })) });
}

async function listSubmissions(env) {
  const { results = [] } = await env.DB.prepare(`SELECT * FROM admission_submissions
    ORDER BY submitted_at DESC LIMIT 500`).all();
  return json({ submissions: results.map(submissionFromRow) });
}

async function submitApplication(request, env, token) {
  if (!await activeLink(env, token)) return json({ message: 'This college application link has expired or is no longer active.' }, 404);
  const form = await request.formData();
  const email = clean(form.get('email'), 200).toLowerCase();
  const courseCode = clean(form.get('courseCode'), 40).toUpperCase();
  const course = COURSES.find((item) => item.code === courseCode);
  if (!email || !course) return json({ message: 'Enter a valid email and choose a valid course.' }, 400);
  const duplicate = await env.DB.prepare('SELECT id FROM admission_submissions WHERE email = ? LIMIT 1').bind(email).first();
  if (duplicate) return json({ message: 'An application already exists for this email.' }, 409);

  const files = form.getAll('documents').filter((item) => item && typeof item.arrayBuffer === 'function');
  if (!files.length) return json({ message: 'Upload at least one PDF document.' }, 400);
  if (files.length > 5 || files.some((file) => file.type !== 'application/pdf' || file.size > 4 * 1024 * 1024)) {
    return json({ message: 'Upload up to five PDF files, no larger than 4 MB each.' }, 400);
  }

  const id = crypto.randomUUID();
  const documents = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const key = `admissions/${id}/${index}`;
    await env.BUCKET.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: 'application/pdf' } });
    documents.push({ name: clean(file.name, 200) || `document-${index + 1}.pdf`, verified: false, key });
  }

  const submittedAt = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO admission_submissions
    (id, full_name, email, phone, date_of_birth, department, course_code, course_name,
     guardian_name, guardian_phone, address, previous_qualification, aggregate_percentage,
     status, documents_json, submitted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`)
    .bind(
      id, clean(form.get('fullName'), 200), email, clean(form.get('phone'), 50),
      clean(form.get('dateOfBirth'), 20), clean(form.get('department'), 200), course.code, course.name,
      clean(form.get('guardianName'), 200), clean(form.get('guardianPhone'), 50), clean(form.get('address'), 1000),
      clean(form.get('previousQualification'), 300), Number(form.get('aggregatePercentage') || 0),
      JSON.stringify(documents), submittedAt,
    ).run();
  await addNotification(env, { audienceRole: 'admission_admin', title: 'New college application', message: `${clean(form.get('fullName'), 200)} submitted an application for ${course.code}.`, kind: 'admission' });
  return json({ applicationId: id }, 201);
}

async function reviewSubmission(request, env, id) {
  const input = await request.json();
  const allowed = new Set(['under_review', 'approved', 'rejected']);
  if (!allowed.has(input.status)) return json({ message: 'Choose a valid application status.' }, 400);
  const row = await env.DB.prepare('SELECT * FROM admission_submissions WHERE id = ? LIMIT 1').bind(id).first();
  if (!row) return json({ message: 'Admission application not found.' }, 404);
  if (row.status === 'approved') return json({ message: 'This student account has already been created.' }, 409);
  if (input.status === 'approved' && !input.documentsReviewed) {
    return json({ message: 'Confirm you reviewed the applicant details and documents before approval.' }, 400);
  }
  const documents = parseDocuments(row.documents_json).map((item) => ({ ...item, verified: Boolean(input.documentsReviewed) }));
  let credentials;
  let approvedUserId = row.approved_user_id;
  if (input.status === 'approved') {
    const provisioned = await provisionStudent(env, row, crypto.randomUUID());
    approvedUserId = provisioned.studentId;
    credentials = provisioned.credentials;
  }
  await env.DB.prepare(`UPDATE admission_submissions
    SET status = ?, reviewer_notes = ?, documents_json = ?, approved_user_id = ? WHERE id = ?`)
    .bind(input.status, clean(input.reviewerNotes, 2000), JSON.stringify(documents), approvedUserId || null, id).run();
  if (input.status === 'approved' && approvedUserId) {
    await addNotification(env, { userId: approvedUserId, title: 'Admission approved', message: 'Your admission has been approved. Sign in with the credentials supplied by the admissions office.', kind: 'admission' });
  }
  return json({ status: input.status, ...(credentials ? { credentials } : {}) });
}

async function resetStudentCredentials(env, id) {
  const row = await env.DB.prepare('SELECT * FROM admission_submissions WHERE id = ? LIMIT 1').bind(id).first();
  if (!row) return json({ message: 'Admission application not found.' }, 404);
  if (row.status !== 'approved') return json({ message: 'Approve this application before creating student credentials.' }, 409);
  const provisioned = await provisionStudent(env, row, row.approved_user_id || crypto.randomUUID());
  if (row.approved_user_id !== provisioned.studentId) {
    await env.DB.prepare('UPDATE admission_submissions SET approved_user_id = ? WHERE id = ?').bind(provisioned.studentId, id).run();
  }
  await env.DB.prepare('DELETE FROM hosted_student_sessions WHERE student_id = ?').bind(provisioned.studentId).run();
  return json({ credentials: provisioned.credentials });
}

async function importAdmissions(request, env) {
  const body = await request.json();
  const students = Array.isArray(body.students) ? body.students.slice(0, 500) : [];
  let importedCount = 0;
  const skipped = [];
  for (let index = 0; index < students.length; index += 1) {
    const student = students[index];
    const email = clean(student.email, 200).toLowerCase();
    const course = COURSES.find((item) => item.code === clean(student.courseCode, 40).toUpperCase());
    const duplicate = email ? await env.DB.prepare('SELECT id FROM admission_submissions WHERE email = ? LIMIT 1').bind(email).first() : true;
    if (duplicate) { skipped.push({ row: index + 2, reason: 'Email already exists.' }); continue; }
    if (!course) { skipped.push({ row: index + 2, reason: `Course code ${student.courseCode || ''} was not found.` }); continue; }
    await env.DB.prepare(`INSERT INTO admission_submissions
      (id, full_name, email, phone, date_of_birth, department, course_code, course_name,
       guardian_name, guardian_phone, address, previous_qualification, aggregate_percentage,
       status, documents_json, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', '[]', ?)`)
      .bind(
        crypto.randomUUID(), clean(student.fullName, 200), email, clean(student.phone, 50),
        clean(student.dateOfBirth, 20), clean(student.department, 200), course.code, course.name,
        clean(student.guardianName, 200), clean(student.guardianPhone, 50), clean(student.address, 1000),
        clean(student.previousQualification, 300), Number(student.aggregatePercentage || 0), new Date().toISOString(),
      ).run();
    importedCount += 1;
  }
  return json({ importedCount, skipped });
}

async function openDocument(env, id, index) {
  const row = await env.DB.prepare('SELECT documents_json FROM admission_submissions WHERE id = ? LIMIT 1').bind(id).first();
  const document = row ? parseDocuments(row.documents_json)[Number(index)] : null;
  if (!document?.key) return new Response('Document not found', { status: 404 });
  const object = await env.BUCKET.get(document.key);
  if (!object) return new Response('Document not found', { status: 404 });
  return new Response(object.body, { headers: {
    'content-type': object.httpMetadata?.contentType || 'application/pdf',
    'content-disposition': `inline; filename="${String(document.name).replace(/["\\]/g, '')}"`,
    'cache-control': 'private, no-store',
  } });
}

const driveFromRow = (row, applied = false) => ({
  id: row.id,
  company: row.company,
  roleTitle: row.role_title,
  description: row.description,
  location: row.location,
  employmentType: row.employment_type,
  packageLpa: Number(row.package_lpa),
  minimumCgpa: Number(row.minimum_cgpa),
  maximumBacklogs: Number(row.maximum_backlogs),
  eligibleDepartments: parseJson(row.eligible_departments_json),
  requiredSkills: parseJson(row.required_skills_json),
  minimumSkillMatches: Number(row.minimum_skill_matches),
  allowSkillException: Boolean(row.allow_skill_exception),
  skillExceptionCgpaDelta: Number(row.skill_exception_cgpa_delta),
  applicationDeadline: row.application_deadline,
  driveDate: row.drive_date,
  eligible: true,
  applied: Boolean(applied || row.applied),
  applicationCount: Number(row.application_count || 0),
});

const productFromRow = (row) => ({
  id: row.id, sku: row.sku, name: row.name, category: row.category, description: row.description,
  price: Number(row.price), stock: Number(row.stock), lowStockThreshold: Number(row.low_stock_threshold), icon: row.icon,
});

const orderFromRow = (row) => ({
  id: row.id,
  studentId: row.student_id,
  studentName: row.student_name,
  studentEmail: row.student_email,
  orderNumber: row.order_number,
  status: row.status,
  paymentMethod: row.payment_method,
  totalAmount: Number(row.total_amount),
  pickupToken: row.pickup_token,
  createdAt: row.created_at,
  items: parseJson(row.items_json),
});

const printJobFromRow = (row) => ({
  id: row.id, jobNumber: row.job_number, originalFilename: row.original_filename,
  pageCount: Number(row.page_count), copies: Number(row.copies), color: Boolean(row.color), duplex: Boolean(row.duplex),
  paperSize: row.paper_size, amount: Number(row.amount), status: row.status, pickupToken: row.pickup_token,
  createdAt: row.created_at, studentName: row.student_name,
});

const notificationFromRow = (row) => ({
  id: row.id, title: row.title, message: row.message, kind: row.kind,
  isRead: Boolean(row.is_read), createdAt: row.created_at,
});

async function addNotification(env, { userId = null, audienceRole = null, title, message, kind = 'info' }) {
  await env.DB.prepare(`INSERT INTO notifications
    (id, user_id, audience_role, title, message, kind, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), userId, audienceRole, clean(title, 120), clean(message, 1000), kind, new Date().toISOString()).run();
}

async function listNotifications(env, user) {
  const { results = [] } = await env.DB.prepare(`SELECT n.*,
      EXISTS(SELECT 1 FROM notification_reads r WHERE r.notification_id = n.id AND r.user_id = ?) AS is_read
    FROM notifications n
    WHERE n.user_id = ? OR n.audience_role = ?
    ORDER BY n.created_at DESC LIMIT 100`)
    .bind(user.id, user.id, user.role || 'student').all();
  return results.map(notificationFromRow);
}

async function notificationsEndpoint(request, env) {
  const auth = await requireRole(request, env, ['student', 'admission_admin', 'placement_officer', 'store_manager', 'super_admin']);
  if (auth.error) return auth.error;
  return json({ notifications: await listNotifications(env, auth.user) });
}

async function markNotificationRead(request, env, id) {
  const auth = await requireRole(request, env, ['student', 'admission_admin', 'placement_officer', 'store_manager', 'super_admin']);
  if (auth.error) return auth.error;
  const exists = await env.DB.prepare(`SELECT id FROM notifications WHERE id = ? AND (user_id = ? OR audience_role = ?) LIMIT 1`)
    .bind(id, auth.user.id, auth.user.role || 'student').first();
  if (!exists) return json({ message: 'Notification not found.' }, 404);
  await env.DB.prepare(`INSERT OR REPLACE INTO notification_reads
    (notification_id, user_id, read_at) VALUES (?, ?, ?)`)
    .bind(id, auth.user.id, new Date().toISOString()).run();
  return json({ ok: true });
}

async function listPlacementRows(env, studentId) {
  const { results = [] } = await env.DB.prepare(`SELECT d.*,
      EXISTS(SELECT 1 FROM placement_applications a WHERE a.drive_id = d.id AND a.student_id = ?) AS applied,
      (SELECT COUNT(*) FROM placement_applications a WHERE a.drive_id = d.id) AS application_count
    FROM placement_drives d WHERE d.application_deadline >= ? ORDER BY d.application_deadline`)
    .bind(studentId || '', new Date().toISOString()).all();
  return results;
}

function evaluateCandidate(user, drive) {
  const departments = parseJson(drive.eligible_departments_json);
  const required = parseJson(drive.required_skills_json);
  const verified = parseJson(user.verified_skills_json);
  const normalized = new Set(verified.map((skill) => String(skill).toLowerCase()));
  const matched = required.filter((skill) => normalized.has(String(skill).toLowerCase()));
  const missing = required.filter((skill) => !normalized.has(String(skill).toLowerCase()));
  const departmentPassed = !departments.length || departments.includes(user.department);
  const backlogPassed = Number(user.active_backlogs || 0) <= Number(drive.maximum_backlogs);
  const actualCgpa = Number(user.cgpa || 0);
  const cgpaPassed = actualCgpa >= Number(drive.minimum_cgpa);
  const skillPassed = matched.length >= Number(drive.minimum_skill_matches || 0);
  const gap = Math.max(0, Number(drive.minimum_cgpa) - actualCgpa);
  const exception = Boolean(drive.allow_skill_exception) && departmentPassed && backlogPassed && !cgpaPassed
    && required.length > 0 && matched.length === required.length && gap <= Number(drive.skill_exception_cgpa_delta);
  const eligibilityType = departmentPassed && backlogPassed && cgpaPassed && skillPassed
    ? 'standard' : exception ? 'skill_exception' : 'ineligible';
  return {
    eligibilityType,
    reasons: {
      profile: { passed: Boolean(user.department) },
      cgpa: { passed: cgpaPassed, actual: actualCgpa, minimum: Number(drive.minimum_cgpa), gap },
      backlogs: { passed: backlogPassed, actual: Number(user.active_backlogs || 0), maximum: Number(drive.maximum_backlogs) },
      department: { passed: departmentPassed, actual: user.department || null, eligibleDepartments: departments },
      skills: { passed: skillPassed, minimumVerifiedMatches: Number(drive.minimum_skill_matches || 0), matchedVerifiedSkills: matched, missingVerifiedSkills: missing },
      skillException: { maximumCgpaGap: Number(drive.skill_exception_cgpa_delta), allRequiredSkillsVerified: required.length > 0 && matched.length === required.length },
    },
  };
}

async function placementsEndpoint(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  if (Number(auth.user.semester) < MINIMUM_PLACEMENT_SEMESTER) return json({ drives: [] });
  const rows = await listPlacementRows(env, auth.user.id);
  return json({ drives: rows.map((row) => {
    const drive = driveFromRow(row);
    const evaluation = evaluateCandidate(auth.user, row);
    return { ...drive, eligible: evaluation.eligibilityType !== 'ineligible' };
  }) });
}

async function applyPlacement(request, env, id) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  if (Number(auth.user.semester) < MINIMUM_PLACEMENT_SEMESTER) return json({ message: 'Placement services are available from semester 5.' }, 403);
  const drive = await env.DB.prepare('SELECT * FROM placement_drives WHERE id = ? LIMIT 1').bind(id).first();
  if (!drive) return json({ message: 'Placement drive not found.' }, 404);
  if (new Date(drive.application_deadline) < new Date()) return json({ message: 'Applications for this drive are closed.' }, 409);
  if (evaluateCandidate(auth.user, drive).eligibilityType === 'ineligible') return json({ message: 'Your profile does not meet this drive’s eligibility rules.' }, 403);
  await env.DB.prepare(`INSERT OR IGNORE INTO placement_applications (drive_id, student_id, created_at) VALUES (?, ?, ?)`)
    .bind(id, auth.user.id, new Date().toISOString()).run();
  return json({ message: 'Application submitted successfully.' });
}

async function createPlacement(request, env) {
  const auth = await requireRole(request, env, ['placement_officer', 'super_admin']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const id = crypto.randomUUID();
  const row = {
    id, company: clean(input.company, 120), role_title: clean(input.roleTitle, 120), description: clean(input.description, 1000),
    location: clean(input.location, 120), employment_type: clean(input.employmentType, 60) || 'Full-time',
    package_lpa: Number(input.packageLpa), minimum_cgpa: Number(input.minimumCgpa), maximum_backlogs: Number(input.maximumBacklogs),
    eligible_departments_json: JSON.stringify(input.eligibleDepartments || []), required_skills_json: JSON.stringify(input.requiredSkills || []),
    minimum_skill_matches: Number(input.minimumSkillMatches || 0), allow_skill_exception: input.allowSkillException ? 1 : 0,
    skill_exception_cgpa_delta: Number(input.skillExceptionCgpaDelta || 0), application_deadline: input.applicationDeadline,
    drive_date: input.driveDate,
  };
  if (!row.company || !row.role_title || !row.application_deadline || !row.drive_date) return json({ message: 'Complete all required drive details.' }, 400);
  await env.DB.prepare(`INSERT INTO placement_drives
    (id, company, role_title, description, location, employment_type, package_lpa, minimum_cgpa, maximum_backlogs,
     eligible_departments_json, required_skills_json, minimum_skill_matches, allow_skill_exception,
     skill_exception_cgpa_delta, application_deadline, drive_date, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, row.company, row.role_title, row.description, row.location, row.employment_type, row.package_lpa, row.minimum_cgpa,
      row.maximum_backlogs, row.eligible_departments_json, row.required_skills_json, row.minimum_skill_matches,
      row.allow_skill_exception, row.skill_exception_cgpa_delta, row.application_deadline, row.drive_date, auth.user.id, new Date().toISOString()).run();
  await addNotification(env, { audienceRole: 'placement_officer', title: 'Placement drive published', message: `${row.company} · ${row.role_title} is now available for student matching.`, kind: 'placement' });
  return json({ drive: driveFromRow(row) }, 201);
}

async function placementCandidates(request, env, id) {
  const auth = await requireRole(request, env, ['placement_officer', 'super_admin']);
  if (auth.error) return auth.error;
  const drive = await env.DB.prepare('SELECT * FROM placement_drives WHERE id = ? LIMIT 1').bind(id).first();
  if (!drive) return json({ message: 'Placement drive not found.' }, 404);
  const { results = [] } = await env.DB.prepare(`SELECT student.*,
      EXISTS(SELECT 1 FROM placement_notification_sends sent WHERE sent.drive_id = ? AND sent.student_id = student.id) AS notified
    FROM hosted_students student WHERE student.role = 'student' AND student.is_active = 1 AND student.semester >= ?
    ORDER BY student.full_name`).bind(id, MINIMUM_PLACEMENT_SEMESTER).all();
  const candidates = results.map((student) => {
    const evaluation = evaluateCandidate(student, drive);
    return {
      userId: student.id, fullName: student.full_name, email: student.email, admissionNumber: student.admission_number,
      department: student.department, semester: Number(student.semester), cgpa: Number(student.cgpa || 0),
      activeBacklogs: Number(student.active_backlogs || 0), skills: parseJson(student.skills_json), notified: Boolean(student.notified),
      ...evaluation,
    };
  });
  return json({
    drive: driveFromRow(drive), candidates,
    summary: {
      standard: candidates.filter((item) => item.eligibilityType === 'standard').length,
      skillException: candidates.filter((item) => item.eligibilityType === 'skill_exception').length,
      ineligible: candidates.filter((item) => item.eligibilityType === 'ineligible').length,
    },
  });
}

async function sendPlacementNotifications(request, env, id) {
  const auth = await requireRole(request, env, ['placement_officer', 'super_admin']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const studentIds = [...new Set(Array.isArray(input.studentIds) ? input.studentIds : [])].slice(0, 250);
  if (!studentIds.length || clean(input.title, 120).length < 3 || clean(input.message, 1000).length < 3) return json({ message: 'Choose recipients and enter a title and message.' }, 400);
  const drive = await env.DB.prepare('SELECT * FROM placement_drives WHERE id = ? LIMIT 1').bind(id).first();
  if (!drive) return json({ message: 'Placement drive not found.' }, 404);
  const duplicateStudentIds = [];
  let sentCount = 0;
  for (const studentId of studentIds) {
    const student = await env.DB.prepare("SELECT * FROM hosted_students WHERE id = ? AND role = 'student' LIMIT 1").bind(studentId).first();
    const sent = student ? await env.DB.prepare('SELECT 1 FROM placement_notification_sends WHERE drive_id = ? AND student_id = ?').bind(id, studentId).first() : null;
    if (!student || sent || evaluateCandidate(student, drive).eligibilityType === 'ineligible') { duplicateStudentIds.push(studentId); continue; }
    await env.DB.batch([
      env.DB.prepare('INSERT INTO placement_notification_sends (drive_id, student_id, created_at) VALUES (?, ?, ?)').bind(id, studentId, new Date().toISOString()),
      env.DB.prepare(`INSERT INTO notifications (id, user_id, title, message, kind, created_at) VALUES (?, ?, ?, ?, 'placement', ?)`)
        .bind(crypto.randomUUID(), studentId, clean(input.title, 120), clean(input.message, 1000), new Date().toISOString()),
    ]);
    sentCount += 1;
  }
  return json({ sentCount, duplicateStudentIds });
}

async function productsEndpoint(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  const [productResult, orderResult] = await Promise.all([
    env.DB.prepare('SELECT * FROM products ORDER BY category, name').all(),
    env.DB.prepare(`SELECT orders.*, student.full_name AS student_name, student.email AS student_email
      FROM store_orders orders JOIN hosted_students student ON student.id = orders.student_id
      WHERE orders.student_id = ? ORDER BY orders.created_at DESC`).bind(auth.user.id).all(),
  ]);
  return json({ products: (productResult.results || []).map(productFromRow), orders: (orderResult.results || []).map(orderFromRow) });
}

async function createStoreOrder(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const requested = Array.isArray(input.items) ? input.items.slice(0, 20) : [];
  if (!requested.length) return json({ message: 'Choose at least one item.' }, 400);
  const items = [];
  let total = 0;
  for (const item of requested) {
    const quantity = Number(item.quantity);
    const product = await env.DB.prepare('SELECT * FROM products WHERE id = ? LIMIT 1').bind(item.productId).first();
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) return json({ message: 'One or more store items are invalid.' }, 400);
    if (Number(product.stock) < quantity) return json({ message: `${product.name} does not have enough stock.` }, 409);
    items.push({ productId: product.id, productName: product.name, quantity, unitPrice: Number(product.price) });
    total += Number(product.price) * quantity;
  }
  const id = crypto.randomUUID();
  const suffix = randomHex(3).toUpperCase();
  const createdAt = new Date().toISOString();
  await env.DB.batch([
    ...items.map((item) => env.DB.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').bind(item.quantity, item.productId, item.quantity)),
    env.DB.prepare(`INSERT INTO store_orders
      (id, student_id, order_number, status, payment_method, total_amount, pickup_token, items_json, created_at)
      VALUES (?, ?, ?, 'pending_payment', 'counter', ?, ?, ?, ?)`)
      .bind(id, auth.user.id, `CCS-${suffix}`, total, `ST-${suffix}`, JSON.stringify(items), createdAt),
  ]);
  await addNotification(env, { userId: auth.user.id, title: 'Store reservation created', message: `Pay at the counter and quote token ST-${suffix}.`, kind: 'store' });
  await addNotification(env, { audienceRole: 'store_manager', title: 'New student reservation', message: `${auth.user.full_name} reserved ${items.reduce((sum, item) => sum + item.quantity, 0)} item(s).`, kind: 'store' });
  return json({ order: orderFromRow({ id, student_id: auth.user.id, student_name: auth.user.full_name, student_email: auth.user.email, order_number: `CCS-${suffix}`, status: 'pending_payment', payment_method: 'counter', total_amount: total, pickup_token: `ST-${suffix}`, items_json: JSON.stringify(items), created_at: createdAt }) }, 201);
}

async function printJobsEndpoint(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  const { results = [] } = await env.DB.prepare(`SELECT jobs.*, student.full_name AS student_name
    FROM print_jobs jobs JOIN hosted_students student ON student.id = jobs.student_id
    WHERE jobs.student_id = ? ORDER BY jobs.created_at DESC`).bind(auth.user.id).all();
  return json({ jobs: results.map(printJobFromRow) });
}

async function createPrintJob(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function' || file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) return json({ message: 'Upload one PDF file no larger than 10 MB.' }, 400);
  const copies = Math.max(1, Math.min(20, Number(form.get('copies') || 1)));
  const color = form.get('color') === 'true';
  const duplex = form.get('duplex') === 'true';
  const paperSize = ['A4', 'A3'].includes(String(form.get('paperSize'))) ? String(form.get('paperSize')) : 'A4';
  const pageCount = Math.max(1, Math.min(200, Math.round(file.size / 18000)));
  const amount = Math.max(1, Math.round(pageCount * copies * (color ? 5 : 1) * (paperSize === 'A3' ? 2 : 1) * (duplex && pageCount > 1 ? 0.9 : 1)));
  const id = crypto.randomUUID();
  const suffix = randomHex(3).toUpperCase();
  const storageKey = `print-jobs/${auth.user.id}/${id}.pdf`;
  await env.BUCKET.put(storageKey, await file.arrayBuffer(), { httpMetadata: { contentType: 'application/pdf' } });
  const createdAt = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO print_jobs
    (id, job_number, student_id, original_filename, storage_key, page_count, copies, color, duplex, paper_size, amount, status, pickup_token, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)`)
    .bind(id, `CCP-${suffix}`, auth.user.id, clean(file.name, 200), storageKey, pageCount, copies, color ? 1 : 0, duplex ? 1 : 0, paperSize, amount, `PR-${suffix}`, createdAt).run();
  await addNotification(env, { userId: auth.user.id, title: 'Print job queued', message: `${file.name} was added to the print queue with token PR-${suffix}.`, kind: 'print' });
  await addNotification(env, { audienceRole: 'store_manager', title: 'New print job', message: `${auth.user.full_name} submitted ${file.name} (${pageCount} pages).`, kind: 'print' });
  return json({ job: printJobFromRow({ id, job_number: `CCP-${suffix}`, original_filename: file.name, page_count: pageCount, copies, color: color ? 1 : 0, duplex: duplex ? 1 : 0, paper_size: paperSize, amount, status: 'queued', pickup_token: `PR-${suffix}`, created_at: createdAt, student_name: auth.user.full_name }) }, 201);
}

const admissionOverviewFromRow = (row) => admissionFromRow(row) || null;

async function staffOverview(request, env) {
  const auth = await requireRole(request, env, ['admission_admin', 'placement_officer', 'store_manager', 'super_admin']);
  if (auth.error) return auth.error;
  const role = auth.user.role;
  const canAdmissions = role === 'admission_admin' || role === 'super_admin';
  const canPlacement = role === 'placement_officer' || role === 'super_admin';
  const canStore = role === 'store_manager' || role === 'super_admin';
  const [admissionsResult, driveResult, productResult, orderResult, printResult] = await Promise.all([
    canAdmissions ? env.DB.prepare('SELECT * FROM admission_submissions ORDER BY submitted_at DESC LIMIT 100').all() : { results: [] },
    canPlacement ? env.DB.prepare(`SELECT d.*, (SELECT COUNT(*) FROM placement_applications a WHERE a.drive_id = d.id) AS application_count FROM placement_drives d ORDER BY d.application_deadline`).all() : { results: [] },
    canStore ? env.DB.prepare('SELECT * FROM products ORDER BY category, name').all() : { results: [] },
    canStore ? env.DB.prepare(`SELECT orders.*, student.full_name AS student_name, student.email AS student_email FROM store_orders orders JOIN hosted_students student ON student.id = orders.student_id ORDER BY orders.created_at DESC`).all() : { results: [] },
    canStore ? env.DB.prepare(`SELECT jobs.*, student.full_name AS student_name FROM print_jobs jobs JOIN hosted_students student ON student.id = jobs.student_id ORDER BY jobs.created_at DESC`).all() : { results: [] },
  ]);
  const admissions = (admissionsResult.results || []).map(admissionOverviewFromRow).filter(Boolean);
  const drives = (driveResult.results || []).map(driveFromRow);
  const products = (productResult.results || []).map(productFromRow);
  const storeOrders = (orderResult.results || []).map(orderFromRow);
  const printJobs = (printResult.results || []).map(printJobFromRow);
  return json({
    metrics: {
      pendingAdmissions: admissions.filter((item) => ['submitted', 'under_review'].includes(item.status)).length,
      activeDrives: drives.length,
      lowStockProducts: products.filter((item) => item.stock <= item.lowStockThreshold).length,
      queuedPrintJobs: printJobs.filter((item) => ['queued', 'printing'].includes(item.status)).length,
      pendingStoreOrders: storeOrders.filter((item) => ['pending_payment', 'confirmed', 'ready'].includes(item.status)).length,
    },
    admissions, drives, products, storeOrders, printJobs,
  });
}

async function updateAdmissionOverview(request, env, id) {
  const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
  if (auth.error) return auth.error;
  const input = await request.json();
  if (!['under_review', 'approved', 'rejected'].includes(input.status)) return json({ message: 'Choose a valid admission status.' }, 400);
  await env.DB.prepare('UPDATE admission_submissions SET status = ?, reviewer_notes = ? WHERE id = ?')
    .bind(input.status, clean(input.reviewerNotes, 1000), id).run();
  return json({ ok: true });
}

async function updatePrintJob(request, env, id) {
  const auth = await requireRole(request, env, ['store_manager', 'super_admin']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const allowed = ['queued', 'printing', 'ready', 'collected', 'cancelled'];
  if (!allowed.includes(input.status)) return json({ message: 'Choose a valid print status.' }, 400);
  const job = await env.DB.prepare('SELECT * FROM print_jobs WHERE id = ? LIMIT 1').bind(id).first();
  if (!job) return json({ message: 'Print job not found.' }, 404);
  const transitions = { queued: ['printing', 'cancelled'], printing: ['ready', 'cancelled'], ready: ['collected'], collected: [], cancelled: [] };
  if (!transitions[job.status]?.includes(input.status)) return json({ message: `Cannot move this print job from ${job.status} to ${input.status}.` }, 409);
  await env.DB.prepare('UPDATE print_jobs SET status = ? WHERE id = ?').bind(input.status, id).run();
  if (['ready', 'collected'].includes(input.status)) await addNotification(env, { userId: job.student_id, title: input.status === 'ready' ? 'Print job ready' : 'Print job collected', message: input.status === 'ready' ? `Collect ${job.job_number} using token ${job.pickup_token}.` : `${job.job_number} has been collected.`, kind: 'print' });
  return json({ ok: true });
}

async function updateProduct(request, env, id) {
  const auth = await requireRole(request, env, ['store_manager', 'super_admin']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const stock = Number(input.stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > 100000) return json({ message: 'Enter a valid stock quantity.' }, 400);
  await env.DB.prepare('UPDATE products SET stock = ? WHERE id = ?').bind(stock, id).run();
  return json({ ok: true });
}

async function updateStoreOrder(request, env, id) {
  const auth = await requireRole(request, env, ['store_manager', 'super_admin']);
  if (auth.error) return auth.error;
  const input = await request.json();
  const order = await env.DB.prepare('SELECT * FROM store_orders WHERE id = ? LIMIT 1').bind(id).first();
  if (!order) return json({ message: 'Reservation not found.' }, 404);
  const transitions = { pending_payment: ['confirmed', 'cancelled'], confirmed: ['ready', 'cancelled'], ready: ['completed', 'cancelled'], completed: [], cancelled: [] };
  if (!transitions[order.status]?.includes(input.status)) return json({ message: `Cannot move this reservation from ${order.status} to ${input.status}.` }, 409);
  const operations = [env.DB.prepare('UPDATE store_orders SET status = ? WHERE id = ?').bind(input.status, id)];
  if (input.status === 'cancelled') {
    for (const item of parseJson(order.items_json)) operations.push(env.DB.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').bind(item.quantity, item.productId));
  }
  await env.DB.batch(operations);
  await addNotification(env, { userId: order.student_id, title: `Store reservation ${String(input.status).replaceAll('_', ' ')}`, message: `${order.order_number} is now ${String(input.status).replaceAll('_', ' ')}.`, kind: 'store' });
  return json({ ok: true });
}

async function dashboardEndpoint(request, env) {
  const auth = await requireRole(request, env, ['student']);
  if (auth.error) return auth.error;
  const admission = await env.DB.prepare('SELECT * FROM admission_submissions WHERE approved_user_id = ? LIMIT 1').bind(auth.user.id).first();
  const [drives, orders, jobs, notifications] = await Promise.all([
    Number(auth.user.semester) >= MINIMUM_PLACEMENT_SEMESTER ? listPlacementRows(env, auth.user.id) : [],
    env.DB.prepare(`SELECT orders.*, student.full_name AS student_name, student.email AS student_email FROM store_orders orders JOIN hosted_students student ON student.id = orders.student_id WHERE orders.student_id = ? ORDER BY orders.created_at DESC LIMIT 3`).bind(auth.user.id).all(),
    env.DB.prepare(`SELECT jobs.*, student.full_name AS student_name FROM print_jobs jobs JOIN hosted_students student ON student.id = jobs.student_id WHERE jobs.student_id = ? ORDER BY jobs.created_at DESC LIMIT 3`).bind(auth.user.id).all(),
    listNotifications(env, auth.user),
  ]);
  return json({
    admission: admissionFromRow(admission),
    upcomingDrives: drives.slice(0, 5).map((row) => ({ ...driveFromRow(row), eligible: evaluateCandidate(auth.user, row).eligibilityType !== 'ineligible' })),
    recentOrders: (orders.results || []).map(orderFromRow),
    recentPrintJobs: (jobs.results || []).map(printJobFromRow),
    notifications: notifications.slice(0, 10),
  });
}

function serveAsset(pathname) {
  const asset = STATIC_ASSETS[pathname] || ((pathname.startsWith('/apply/') || !pathname.includes('.')) ? STATIC_ASSETS['/index.html'] : null);
  if (!asset) return new Response('Not found', { status: 404 });
  return new Response(asset.body, { headers: { 'content-type': asset.type, 'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' } });
}

export default {
  async fetch(request, env) {
    try {
      await ensureSeedData(env);
      const url = new URL(request.url);
      const path = url.pathname;
      if (path === '/api/courses' && request.method === 'GET') return json({ courses: COURSES });
      if (path === '/api/auth/login' && request.method === 'POST') return login(request, env);
      if (path === '/api/auth/logout' && request.method === 'POST') return logout(request, env);
      if (path === '/api/auth/reset-password' && request.method === 'POST') return resetPassword(request, env);
      if (path === '/api/auth/change-password' && request.method === 'POST') return changeStudentPassword(request, env);
      if (path === '/api/auth/me' && request.method === 'GET') {
        const student = await authenticatedStudent(request, env);
        return student ? json({ user: studentFromRow(student) }) : json({ message: 'Sign in to continue.' }, 401);
      }
      if (path === '/api/admissions/me' && request.method === 'GET') {
        const result = await studentAdmission(request, env);
        return result instanceof Response ? result : json({ application: admissionFromRow(result.admission) });
      }
      if (path === '/api/admissions' && request.method === 'POST') return saveStudentAdmission(request, env);
      if (path === '/api/profile' && request.method === 'PATCH') return updateStudentProfile(request, env);
      if (path === '/api/profile/photo' && request.method === 'POST') return uploadProfilePhoto(request, env);
      if (path === '/api/profile/photo' && request.method === 'GET') return profilePhoto(request, env);
      if (path === '/api/dashboard' && request.method === 'GET') return dashboardEndpoint(request, env);
      if (path === '/api/notifications' && request.method === 'GET') return notificationsEndpoint(request, env);
      if (path === '/api/placements' && request.method === 'GET') return placementsEndpoint(request, env);
      if (path === '/api/store/products' && request.method === 'GET') return productsEndpoint(request, env);
      if (path === '/api/store/orders' && request.method === 'POST') return createStoreOrder(request, env);
      if (path === '/api/print/jobs' && request.method === 'GET') return printJobsEndpoint(request, env);
      if (path === '/api/print/jobs' && request.method === 'POST') return createPrintJob(request, env);
      if (path === '/api/admin/overview' && request.method === 'GET') return staffOverview(request, env);
      if (path === '/api/admin/placements' && request.method === 'POST') return createPlacement(request, env);
      if (path === '/api/admin/admission-links' && request.method === 'POST') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || createLink(env);
      }
      if (path === '/api/admin/admission-links' && request.method === 'GET') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || listLinks(env);
      }
      if (path === '/api/admin/admission-submissions' && request.method === 'GET') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || listSubmissions(env);
      }
      if (path === '/api/admin/admissions/import' && request.method === 'POST') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || importAdmissions(request, env);
      }

      let match = path.match(/^\/api\/public\/admission-links\/([^/]+)$/);
      if (match && request.method === 'GET') {
        const link = await activeLink(env, decodeURIComponent(match[1]));
        return link ? json({ expiresAt: link.expires_at }) : json({ message: 'This college application link has expired or is no longer active.' }, 404);
      }
      match = path.match(/^\/api\/public\/admission-links\/([^/]+)\/applications$/);
      if (match && request.method === 'POST') return submitApplication(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/admission-submissions\/([^/]+)$/);
      if (match && request.method === 'PATCH') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || reviewSubmission(request, env, decodeURIComponent(match[1]));
      }
      match = path.match(/^\/api\/admin\/admission-submissions\/([^/]+)\/reset-credentials$/);
      if (match && request.method === 'POST') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || resetStudentCredentials(env, decodeURIComponent(match[1]));
      }
      match = path.match(/^\/api\/admin\/admission-submissions\/([^/]+)\/documents\/(\d+)$/);
      if (match && request.method === 'GET') {
        const auth = await requireRole(request, env, ['admission_admin', 'super_admin']);
        return auth.error || openDocument(env, decodeURIComponent(match[1]), match[2]);
      }
      match = path.match(/^\/api\/placements\/([^/]+)\/apply$/);
      if (match && request.method === 'POST') return applyPlacement(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/notifications\/([^/]+)\/read$/);
      if (match && request.method === 'PATCH') return markNotificationRead(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/admissions\/([^/]+)$/);
      if (match && request.method === 'PATCH') return updateAdmissionOverview(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/print-jobs\/([^/]+)$/);
      if (match && request.method === 'PATCH') return updatePrintJob(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/products\/([^/]+)$/);
      if (match && request.method === 'PATCH') return updateProduct(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/store-orders\/([^/]+)$/);
      if (match && request.method === 'PATCH') return updateStoreOrder(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/placements\/([^/]+)\/candidates$/);
      if (match && request.method === 'GET') return placementCandidates(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/placements\/([^/]+)\/notifications$/);
      if (match && request.method === 'POST') return sendPlacementNotifications(request, env, decodeURIComponent(match[1]));
      if (path.startsWith('/api/')) return json({ message: 'Not found.' }, 404);
      return serveAsset(path);
    } catch (error) {
      console.error('CampusConnect admissions request failed', error);
      return json({ message: 'Admissions is temporarily unavailable. Please try again.' }, 500);
    }
  },
};
