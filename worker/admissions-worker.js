const STATIC_ASSETS = __CAMPUSCONNECT_STATIC_ASSETS__;
const LEGACY_FORM_TOKEN_HASHES = new Set(['9cd5bac49d63d0d6429817914d9e3773cd50130b3a1122938bd00c49e0dc9ba3']);

const COURSES = [
  { id: 'course-cse', code: 'BTECH-CSE', name: 'B.Tech Computer Science & Engineering', department: 'Computer Science & Engineering', durationYears: 4, annualFee: 85000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-ece', code: 'BTECH-ECE', name: 'B.Tech Electronics & Communication', department: 'Electronics & Communication', durationYears: 4, annualFee: 78000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
  { id: 'course-me', code: 'BTECH-ME', name: 'B.Tech Mechanical Engineering', department: 'Mechanical Engineering', durationYears: 4, annualFee: 72000, seats: 60, eligibility: 'Minimum 50% in Physics, Chemistry and Mathematics' },
];

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const randomHex = (bytes = 32) => [...crypto.getRandomValues(new Uint8Array(bytes))]
  .map((value) => value.toString(16).padStart(2, '0')).join('');

const hashToken = async (token) => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(bytes)].map((value) => value.toString(16).padStart(2, '0')).join('');
};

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
  const approvedUserId = input.status === 'approved' ? crypto.randomUUID() : row.approved_user_id;
  await env.DB.prepare(`UPDATE admission_submissions
    SET status = ?, reviewer_notes = ?, documents_json = ?, approved_user_id = ? WHERE id = ?`)
    .bind(input.status, clean(input.reviewerNotes, 2000), JSON.stringify(documents), approvedUserId || null, id).run();
  const credentials = input.status === 'approved' ? {
    username: row.email,
    password: `Cc${randomHex(8)}!7`,
    fullName: row.full_name,
    email: row.email,
  } : undefined;
  return json({ status: input.status, ...(credentials ? { credentials } : {}) });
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
