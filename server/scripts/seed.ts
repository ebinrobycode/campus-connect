import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { pool } from '../db.js';

const DEMO_PASSWORD = 'Campus@123';

async function upsertUser(email: string, fullName: string, role: string, passwordHash: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (email, full_name, role, password_hash)
     VALUES ($1, $2, $3::user_role, $4)
     ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, role = EXCLUDED.role
     RETURNING id`,
    [email, fullName, role, passwordHash],
  );
  return result.rows[0].id;
}

interface DemoStudentProfile {
  admissionNumber: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  department: string;
  semester: number;
  cgpa: number;
  activeBacklogs: number;
  skills: string[];
  verifiedSkills: string[];
}

async function upsertStudentProfile(userId: string, profile: DemoStudentProfile): Promise<void> {
  await pool.query(
    `INSERT INTO student_profiles (
       user_id, admission_number, phone, date_of_birth, address, department, semester, cgpa, active_backlogs, skills, verified_skills
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::text[], $11::text[])
     ON CONFLICT (user_id) DO UPDATE SET
       admission_number = EXCLUDED.admission_number,
       phone = EXCLUDED.phone,
       date_of_birth = EXCLUDED.date_of_birth,
       address = EXCLUDED.address,
       department = EXCLUDED.department,
       semester = EXCLUDED.semester,
       cgpa = EXCLUDED.cgpa,
       active_backlogs = EXCLUDED.active_backlogs,
       skills = EXCLUDED.skills,
       verified_skills = EXCLUDED.verified_skills,
       updated_at = NOW()`,
    [
      userId,
      profile.admissionNumber,
      profile.phone,
      profile.dateOfBirth,
      profile.address,
      profile.department,
      profile.semester,
      profile.cgpa,
      profile.activeBacklogs,
      profile.skills,
      profile.verifiedSkills,
    ],
  );
}

async function seed(): Promise<void> {
  if (!config.SEED_DEMO_DATA) {
    console.log('Demo seed skipped because SEED_DEMO_DATA=false');
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const studentId = await upsertUser('student@campusconnect.edu', 'Maya Thomas', 'student', passwordHash);
  const arjunId = await upsertUser('arjun@campusconnect.edu', 'Arjun Nair', 'student', passwordHash);
  const fathimaId = await upsertUser('fathima@campusconnect.edu', 'Fathima Rahman', 'student', passwordHash);
  const neerajId = await upsertUser('neeraj@campusconnect.edu', 'Neeraj Kumar', 'student', passwordHash);
  const diyaId = await upsertUser('diya@campusconnect.edu', 'Diya Mathew', 'student', passwordHash);
  const josephId = await upsertUser('joseph@campusconnect.edu', 'Joseph George', 'student', passwordHash);
  const admissionAdminId = await upsertUser('admissions@campusconnect.edu', 'Anita Joseph', 'admission_admin', passwordHash);
  const placementOfficerId = await upsertUser('placement@campusconnect.edu', 'Rahul Menon', 'placement_officer', passwordHash);
  await upsertUser('store@campusconnect.edu', 'Priya Nair', 'store_manager', passwordHash);
  await upsertUser('admin@campusconnect.edu', 'Campus Administrator', 'super_admin', passwordHash);

  await Promise.all([
    upsertStudentProfile(studentId, {
      admissionNumber: 'CC23CSE142', phone: '+91 98765 43210', dateOfBirth: '2003-04-12', address: 'Kochi, Kerala', department: 'Computer Science & Engineering',
      semester: 7, cgpa: 8.42, activeBacklogs: 0,
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'SQL'],
      verifiedSkills: ['TypeScript', 'React', 'Node.js', 'SQL'],
    }),
    upsertStudentProfile(arjunId, {
      admissionNumber: 'CC23CSE118', phone: '+91 98765 43118', dateOfBirth: '2003-08-19', address: 'Thrissur, Kerala', department: 'Computer Science & Engineering',
      semester: 7, cgpa: 7.35, activeBacklogs: 0,
      skills: ['Java', 'Spring Boot', 'SQL', 'Docker'], verifiedSkills: ['Java', 'SQL'],
    }),
    upsertStudentProfile(fathimaId, {
      admissionNumber: 'CC23ECE086', phone: '+91 98765 43086', dateOfBirth: '2003-02-08', address: 'Kozhikode, Kerala', department: 'Electronics & Communication',
      semester: 7, cgpa: 6.75, activeBacklogs: 0,
      skills: ['Java', 'SQL', 'Python'], verifiedSkills: ['Java', 'SQL'],
    }),
    upsertStudentProfile(neerajId, {
      admissionNumber: 'CC23CSE167', phone: '+91 98765 43167', dateOfBirth: '2003-11-23', address: 'Alappuzha, Kerala', department: 'Computer Science & Engineering',
      semester: 7, cgpa: 7.62, activeBacklogs: 0,
      skills: ['TypeScript', 'React', 'Node.js', 'Git'], verifiedSkills: ['TypeScript', 'React', 'Node.js'],
    }),
    upsertStudentProfile(diyaId, {
      admissionNumber: 'CC23ECE104', phone: '+91 98765 43104', dateOfBirth: '2003-06-17', address: 'Kottayam, Kerala', department: 'Electronics & Communication',
      semester: 7, cgpa: 8.10, activeBacklogs: 2,
      skills: ['C++', 'Embedded Systems', 'Python'], verifiedSkills: ['C++', 'Embedded Systems'],
    }),
    upsertStudentProfile(josephId, {
      admissionNumber: 'CC23ME074', phone: '+91 98765 43074', dateOfBirth: '2003-01-29', address: 'Ernakulam, Kerala', department: 'Mechanical Engineering',
      semester: 7, cgpa: 7.85, activeBacklogs: 0,
      skills: ['C++', 'Embedded Systems', 'CAD'], verifiedSkills: ['C++', 'Embedded Systems'],
    }),
  ]);

  await pool.query(`
    INSERT INTO courses (code, name, department, duration_years, annual_fee, seats, eligibility)
    VALUES
      ('BTECH-CSE', 'B.Tech Computer Science & Engineering', 'Computer Science & Engineering', 4, 85000, 60, 'Minimum 50% in Physics, Chemistry and Mathematics'),
      ('BTECH-ECE', 'B.Tech Electronics & Communication', 'Electronics & Communication', 4, 78000, 60, 'Minimum 50% in Physics, Chemistry and Mathematics'),
      ('BTECH-ME', 'B.Tech Mechanical Engineering', 'Mechanical Engineering', 4, 72000, 60, 'Minimum 50% in Physics, Chemistry and Mathematics')
    ON CONFLICT (code) DO UPDATE SET annual_fee = EXCLUDED.annual_fee, seats = EXCLUDED.seats
  `);

  const course = await pool.query<{ id: string }>("SELECT id FROM courses WHERE code = 'BTECH-CSE'");
  await pool.query(
    `INSERT INTO admission_applications (
       student_id, course_id, status, guardian_name, guardian_phone, address,
       previous_qualification, aggregate_percentage, documents, submitted_at
     ) VALUES ($1, $2, 'under_review', 'Thomas Mathew', '+91 98760 12345', 'Kochi, Kerala',
       'Higher Secondary (Science)', 91.4, '[{"name":"marksheet.pdf","verified":true},{"name":"transfer-certificate.pdf","verified":false}]', NOW() - INTERVAL '2 days')
     ON CONFLICT (student_id) DO NOTHING`,
    [studentId, course.rows[0].id],
  );

  await pool.query(
    `WITH seed_drives (
       company, role_title, description, location, package_lpa, minimum_cgpa, maximum_backlogs,
       eligible_departments, required_skills, minimum_verified_skill_matches,
       allow_skill_based_cgpa_exception, skill_exception_max_cgpa_gap, deadline_days, drive_days
     ) AS (VALUES
       ('Tata Consultancy Services', 'Graduate Engineer Trainee', 'Build and support enterprise digital platforms with structured training and mentorship.', 'Kochi / Hybrid', 7.20, 7.0, 0, ARRAY['Computer Science & Engineering','Electronics & Communication'], ARRAY['Java','SQL'], 1, TRUE, 0.50, 8, 16),
       ('Zoho', 'Software Developer', 'Work on cloud products used by businesses worldwide across the full development lifecycle.', 'Chennai', 10.50, 8.0, 0, ARRAY['Computer Science & Engineering'], ARRAY['TypeScript','React','Node.js'], 2, TRUE, 0.50, 4, 12),
       ('Bosch', 'Associate Engineer', 'Join the connected mobility engineering team working on embedded and cloud systems.', 'Bengaluru', 8.40, 7.5, 1, ARRAY['Computer Science & Engineering','Electronics & Communication','Mechanical Engineering'], ARRAY['C++','Embedded Systems'], 1, TRUE, 0.50, 13, 22)
     ), updated AS (
       UPDATE placement_drives AS drive SET
         description = seed.description,
         location = seed.location,
         package_lpa = seed.package_lpa,
         minimum_cgpa = seed.minimum_cgpa,
         maximum_backlogs = seed.maximum_backlogs,
         eligible_departments = seed.eligible_departments,
         required_skills = seed.required_skills,
         minimum_verified_skill_matches = seed.minimum_verified_skill_matches,
         allow_skill_based_cgpa_exception = seed.allow_skill_based_cgpa_exception,
         skill_exception_max_cgpa_gap = seed.skill_exception_max_cgpa_gap
       FROM seed_drives AS seed
       WHERE drive.company = seed.company
         AND drive.role_title = seed.role_title
         AND drive.application_deadline >= NOW()
       RETURNING drive.id
     )
     INSERT INTO placement_drives (
       company, role_title, description, location, package_lpa, minimum_cgpa, maximum_backlogs,
       eligible_departments, required_skills, minimum_verified_skill_matches,
       allow_skill_based_cgpa_exception, skill_exception_max_cgpa_gap,
       application_deadline, drive_date, created_by
     )
     SELECT seed.company, seed.role_title, seed.description, seed.location, seed.package_lpa,
            seed.minimum_cgpa, seed.maximum_backlogs, seed.eligible_departments, seed.required_skills,
            seed.minimum_verified_skill_matches, seed.allow_skill_based_cgpa_exception,
            seed.skill_exception_max_cgpa_gap, NOW() + make_interval(days => seed.deadline_days),
            NOW() + make_interval(days => seed.drive_days), $1
       FROM seed_drives AS seed
      WHERE NOT EXISTS (
        SELECT 1 FROM placement_drives AS drive
         WHERE drive.company = seed.company
           AND drive.role_title = seed.role_title
           AND drive.application_deadline >= NOW()
      )`,
    [placementOfficerId],
  );

  await pool.query(`
    INSERT INTO products (sku, name, category, description, price, stock, low_stock_threshold, icon)
    VALUES
      ('UNI-CSE-S', 'CSE Department Uniform', 'Uniforms', 'Official navy department shirt, size S.', 650, 14, 5, 'Shirt'),
      ('UNI-CSE-M', 'CSE Department Uniform', 'Uniforms', 'Official navy department shirt, size M.', 650, 22, 5, 'Shirt'),
      ('NOTE-A4-200', 'Campus Notebook', 'Stationery', 'A4 ruled notebook with 200 pages.', 95, 48, 10, 'Notebook'),
      ('CALC-SCI', 'Scientific Calculator', 'Electronics', 'Approved non-programmable scientific calculator.', 820, 9, 4, 'Calculator'),
      ('LAB-REC-CSE', 'CSE Lab Record', 'Academic', 'Department-standard bound laboratory record.', 120, 31, 8, 'BookOpen')
    ON CONFLICT (sku) DO UPDATE SET price = EXCLUDED.price, stock = EXCLUDED.stock
  `);

  await pool.query(
    `INSERT INTO notifications (user_id, title, message, kind)
     SELECT $1, 'Admission document review', 'Your marksheet is verified. The transfer certificate is still under review.', 'admission'
     WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'Admission document review')`,
    [studentId],
  );

  await pool.query(
    `INSERT INTO notifications (audience_role, title, message, kind)
     SELECT 'student', 'Zoho drive closes soon', 'Eligible students can apply until the published deadline.', 'placement'
     WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE title = 'Zoho drive closes soon')`,
  );

  await pool.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, metadata)
     VALUES ($1, 'demo_seed_completed', 'system', jsonb_build_object('studentId', $2::text))`,
    [admissionAdminId, studentId],
  );

  console.log(`Demo data seeded. Sign in with student@campusconnect.edu / ${DEMO_PASSWORD}`);
}

seed()
  .then(() => pool.end())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
    void pool.end();
  });
