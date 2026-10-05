const STATIC_ASSETS = __CAMPUSCONNECT_STATIC_ASSETS__;
const LEGACY_FORM_TOKEN_HASHES = new Set(['9cd5bac49d63d0d6429817914d9e3773cd50130b3a1122938bd00c49e0dc9ba3']);
const SESSION_COOKIE = 'cc_hosted_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const COURSES = [
  { id: 'course-cse', code: 'BTECH-CSE', name: 'B.Tech Computer Science & Engineering', department: 'Computer Science & Engineering', durationYears: 4, annualFee: 85000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-ece', code: 'BTECH-ECE', name: 'B.Tech Electronics & Communication', department: 'Electronics & Communication', durationYears: 4, annualFee: 78000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-me', code: 'BTECH-ME', name: 'B.Tech Mechanical Engineering', department: 'Mechanical Engineering', durationYears: 4, annualFee: 72000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
];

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
  role: 'student',
  department: row.department,
  semester: Number(row.semester),
  phone: row.phone || '',
  address: row.address || '',
  profilePhotoUrl: row.profile_photo_key ? `/api/profile/photo?v=${encodeURIComponent(row.profile_photo_updated_at || '')}` : undefined,
  cgpa: 0,
  activeBacklogs: 0,
  skills: [],
});

const admissionFromRow = (row) => row ? ({
  id: row.id,
  studentId: row.approved_user_id,
  studentName: row.full_name,
  email: row.email,
  courseId: row.course_code,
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
    WHERE session.token_hash = ? AND session.expires_at > ? LIMIT 1`)
    .bind(await hashToken(token), new Date().toISOString()).first();
}

async function provisionStudent(env, row, requestedId) {
  const existing = await env.DB.prepare('SELECT id FROM hosted_students WHERE email = ? LIMIT 1').bind(row.email).first();
  const studentId = existing?.id || requestedId || crypto.randomUUID();
  const password = `Cc${randomHex(8)}!7`;
  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  await env.DB.prepare(`INSERT INTO hosted_students
    (id, email, full_name, phone, address, department, semester, password_salt, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET
      full_name = excluded.full_name,
      phone = excluded.phone,
      address = excluded.address,
      department = excluded.department,
      password_salt = excluded.password_salt,
      password_hash = excluded.password_hash`)
    .bind(studentId, row.email, row.full_name, row.phone || '', row.address || '', row.department, salt, passwordHash, new Date().toISOString()).run();
  return {
    studentId,
    credentials: { username: row.email, password, fullName: row.full_name, email: row.email },
  };
}

async function login(request, env) {
  const input = await request.json();
  const email = clean(input.email, 200).toLowerCase();
  const password = String(input.password || '');
  const row = email ? await env.DB.prepare('SELECT * FROM hosted_students WHERE email = ? LIMIT 1').bind(email).first() : null;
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
        password_hash = excluded.password_hash`)
      .bind(studentId, email, admission.full_name, admission.phone || '', admission.address || '', admission.department, salt, passwordHash, new Date().toISOString()),
    env.DB.prepare('UPDATE admission_submissions SET approved_user_id = ? WHERE id = ?').bind(studentId, admission.id),
    env.DB.prepare('DELETE FROM hosted_student_sessions WHERE student_id = ?').bind(studentId),
  ]);
  return json({ message: 'Password reset. You can now sign in with your new password.' });
}

async function updateStudentProfile(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return json({ message: 'Sign in to continue.' }, 401);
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
    env.DB.prepare('DELETE FROM hosted_student_sessions WHERE student_id = ? AND token_hash <> ?')
      .bind(student.id, currentTokenHash),
  ]);
  return json({ message: 'Password changed successfully.' });
}

async function uploadProfilePhoto(request, env) {
  const student = await authenticatedStudent(request, env);
  if (!student) return json({ message: 'Sign in to continue.' }, 401);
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
  const admission = await env.DB.prepare('SELECT * FROM admission_submissions WHERE approved_user_id = ? LIMIT 1').bind(student.id).first();
  return { student, admission };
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

function serveAsset(pathname) {
  const asset = STATIC_ASSETS[pathname] || ((pathname.startsWith('/apply/') || !pathname.includes('.')) ? STATIC_ASSETS['/index.html'] : null);
  if (!asset) return new Response('Not found', { status: 404 });
  return new Response(asset.body, { headers: { 'content-type': asset.type, 'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' } });
}

export default {
  async fetch(request, env) {
    try {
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
      if (path === '/api/profile' && request.method === 'PATCH') return updateStudentProfile(request, env);
      if (path === '/api/profile/photo' && request.method === 'POST') return uploadProfilePhoto(request, env);
      if (path === '/api/profile/photo' && request.method === 'GET') return profilePhoto(request, env);
      if (path === '/api/dashboard' && request.method === 'GET') {
        const result = await studentAdmission(request, env);
        return result instanceof Response ? result : json({
          admission: admissionFromRow(result.admission),
          upcomingDrives: [],
          recentOrders: [],
          recentPrintJobs: [],
          notifications: [],
        });
      }
      if (path === '/api/notifications' && request.method === 'GET') {
        const student = await authenticatedStudent(request, env);
        return student ? json({ notifications: [] }) : json({ message: 'Sign in to continue.' }, 401);
      }
      if (path === '/api/admin/admission-links' && request.method === 'POST') return createLink(env);
      if (path === '/api/admin/admission-links' && request.method === 'GET') return listLinks(env);
      if (path === '/api/admin/admission-submissions' && request.method === 'GET') return listSubmissions(env);
      if (path === '/api/admin/admissions/import' && request.method === 'POST') return importAdmissions(request, env);

      let match = path.match(/^\/api\/public\/admission-links\/([^/]+)$/);
      if (match && request.method === 'GET') {
        const link = await activeLink(env, decodeURIComponent(match[1]));
        return link ? json({ expiresAt: link.expires_at }) : json({ message: 'This college application link has expired or is no longer active.' }, 404);
      }
      match = path.match(/^\/api\/public\/admission-links\/([^/]+)\/applications$/);
      if (match && request.method === 'POST') return submitApplication(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/admission-submissions\/([^/]+)$/);
      if (match && request.method === 'PATCH') return reviewSubmission(request, env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/admission-submissions\/([^/]+)\/reset-credentials$/);
      if (match && request.method === 'POST') return resetStudentCredentials(env, decodeURIComponent(match[1]));
      match = path.match(/^\/api\/admin\/admission-submissions\/([^/]+)\/documents\/(\d+)$/);
      if (match && request.method === 'GET') return openDocument(env, decodeURIComponent(match[1]), match[2]);
      if (path.startsWith('/api/')) return json({ message: 'Not found.' }, 404);
      return serveAsset(path);
    } catch (error) {
      console.error('CampusConnect admissions request failed', error);
      return json({ message: 'Admissions is temporarily unavailable. Please try again.' }, 500);
    }
  },
};
