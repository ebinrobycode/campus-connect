import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, CalendarDays, Check, Copy, ExternalLink, FileText, Link2, LoaderCircle, ShieldCheck, UploadCloud, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api';
import type { AdmissionCredentials, AdmissionFormLink, AdmissionSubmission, AdmissionSubmissionInput, Course } from '../types';

const csvHeaders = ['fullName', 'email', 'phone', 'dateOfBirth', 'department', 'courseCode', 'guardianName', 'guardianPhone', 'address', 'previousQualification', 'aggregatePercentage'];
const dateLabel = (value: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));

export function AdmissionPublicApplication({ token }: { token: string }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [expiresAt, setExpiresAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState('');
  const [error, setError] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  useEffect(() => {
    api.getPublicAdmissionLink(token).then((result) => {
      setCourses(result.courses);
      setExpiresAt(result.expiresAt);
    }).catch((reason) => setError(reason instanceof Error ? reason.message : 'This application link is unavailable.')).finally(() => setLoading(false));
  }, [token]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const course = courses.find((item) => item.id === selectedCourse);
    if (!course) return setError('Choose the course you are applying for.');
    if (!files.length) return setError('Upload at least one PDF document.');
    if (files.some((file) => file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024)) return setError('Upload PDF files only. Each file must be 10 MB or smaller.');
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const input: AdmissionSubmissionInput = {
      fullName: String(form.get('fullName') || ''), email: String(form.get('email') || ''), phone: String(form.get('phone') || ''),
      dateOfBirth: String(form.get('dateOfBirth') || ''), department: course.department,
      courseCode: course.code,
      guardianName: String(form.get('guardianName') || ''), guardianPhone: String(form.get('guardianPhone') || ''),
      address: String(form.get('address') || ''), previousQualification: String(form.get('previousQualification') || ''),
      aggregatePercentage: Number(form.get('aggregatePercentage')),
    };
    try {
      const result = await api.submitPublicAdmission(token, input, files);
      setSubmitted(result.applicationId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not submit the application. Please try again.');
    } finally { setBusy(false); }
  };

  if (loading) return <div className="public-admission-shell"><div className="public-admission-card admission-loading"><LoaderCircle className="spin" /><span>Opening the college application form…</span></div></div>;
  if (error && !courses.length) return <div className="public-admission-shell"><div className="public-admission-card admission-link-error"><span className="public-admission-icon"><X /></span><span className="eyebrow">CampusConnect admissions</span><h1>Application link unavailable</h1><p>{error}</p><small>Contact the admissions office for a current application link.</small></div></div>;
  if (submitted) return <div className="public-admission-shell"><div className="public-admission-card admission-success"><span className="public-admission-icon"><Check /></span><span className="eyebrow">Application received</span><h1>Thank you for applying.</h1><p>Your details and documents are with the admissions office for review. Keep this reference for your records.</p><div className="application-reference"><small>Application reference</small><strong>CC-APP-{submitted.slice(0, 8).toUpperCase()}</strong></div><small>The admissions officer will contact you after reviewing your application.</small></div></div>;

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const next = [...(event.target.files || [])];
    if (next.length > 5) setError('Choose up to five PDF documents.');
    else { setError(''); setFiles(next); }
  };

  return <div className="public-admission-shell">
    <header className="public-admission-top"><span className="public-brand-mark"><ShieldCheck size={20} /></span><div><strong>CampusConnect</strong><small>College admissions</small></div><span className="secure-form-badge"><ShieldCheck size={14} /> Secure form</span></header>
    <main className="public-admission-card">
      <span className="eyebrow">New student application</span><h1>Start your college journey.</h1><p className="public-admission-intro">Complete the form carefully and upload your supporting documents. The admissions office will review your details before creating your student account.</p>
      <div className="public-form-deadline"><FileText size={16} /> This link is available until {expiresAt ? dateLabel(expiresAt) : 'the expiry date shown by Admissions'}.</div>
      <form className="public-admission-form" onSubmit={submit}>
        <section><h2>Student details</h2><div className="intake-form-grid">
          <label><span>Full name</span><input name="fullName" autoComplete="name" minLength={2} maxLength={120} required /></label>
          <label><span>Email address</span><input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          <label><span>Phone number</span><input name="phone" type="tel" autoComplete="tel" minLength={7} maxLength={24} required /></label>
          <label className="intake-date-field"><span><CalendarDays size={13} /> Date of birth</span><input className="date-of-birth-input" id="student-date-of-birth" name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} aria-describedby="date-of-birth-hint" required /><small id="date-of-birth-hint">Choose the date shown on your birth certificate.</small></label>
          <label><span>Applying for</span><select value={selectedCourse} onChange={(event) => setSelectedCourse(event.target.value)} required><option value="">Choose a course</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.name} ({course.code})</option>)}</select></label>
          <label><span>Previous qualification</span><input name="previousQualification" placeholder="e.g. Higher Secondary (Science)" maxLength={160} required /></label>
          <label><span>Aggregate percentage</span><input name="aggregatePercentage" type="number" min="0" max="100" step="0.01" required /></label>
        </div></section>
        <section><h2>Parent or guardian</h2><div className="intake-form-grid"><label><span>Guardian name</span><input name="guardianName" minLength={2} maxLength={120} required /></label><label><span>Guardian phone</span><input name="guardianPhone" type="tel" minLength={7} maxLength={24} required /></label><label className="intake-full"><span>Home address</span><textarea name="address" rows={3} minLength={5} maxLength={500} required /></label></div></section>
        <section><h2>Supporting documents</h2><p className="intake-section-hint">Upload marksheets and other documents requested by the admissions office. PDF only, up to 10 MB each.</p><label className={`intake-upload ${files.length ? 'has-files' : ''}`}><input type="file" accept="application/pdf,.pdf" multiple onChange={onFiles} /><span className="intake-upload-icon"><UploadCloud /></span><strong>{files.length ? `${files.length} document${files.length === 1 ? '' : 's'} selected` : 'Choose PDF documents'}</strong><small>{files.length ? files.map((file) => file.name).join(' · ') : 'Select up to five files from this device'}</small></label></section>
        {error && <p className="intake-error" role="alert">{error}</p>}
        <div className="public-form-submit"><span><ShieldCheck size={15} /> Your account is created only after the admissions review.</span><button className="primary-button" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16} /> Submitting</> : <>Submit application <ArrowDownToLine size={16} /></>}</button></div>
      </form>
    </main>
    <footer className="public-admission-footer">Need help? Contact the admissions office that shared this link.</footer>
  </div>;
}

export function AdmissionIntakeWorkspace() {
  const [submissions, setSubmissions] = useState<AdmissionSubmission[]>([]);
  const [links, setLinks] = useState<AdmissionFormLink[]>([]);
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [selected, setSelected] = useState<AdmissionSubmission | null>(null);
  const [credentials, setCredentials] = useState<AdmissionCredentials | null>(null);
  const [csvRows, setCsvRows] = useState<AdmissionSubmissionInput[] | null>(null);
  const [csvName, setCsvName] = useState('');
  const [csvError, setCsvError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const csvInput = useRef<HTMLInputElement>(null);

  const load = async () => {
    const data = await api.getAdmissionIntake();
    setSubmissions(data.submissions);
    setLinks(data.links);
  };
  useEffect(() => { load().catch((error) => setMessage(error instanceof Error ? error.message : 'Could not load new student applications.')).finally(() => setLoading(false)); }, []);

  const createLink = async () => {
    setBusy(true); setMessage('');
    try { const result = await api.createAdmissionFormLink(); setGeneratedUrl(result.url); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not create a form link.'); }
    finally { setBusy(false); }
  };

  const handleCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCsvError(''); setMessage('');
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.length < 2) throw new Error('The CSV needs a header row and at least one student row.');
      const headers = parsed[0].map((header) => header.trim());
      const missing = csvHeaders.filter((header) => !headers.includes(header));
      if (missing.length) throw new Error(`Missing required columns: ${missing.join(', ')}.`);
      if (parsed.length - 1 > 500) throw new Error('Import up to 500 students per CSV.');
      const rows = parsed.slice(1).filter((row) => row.some((cell) => cell.trim())).map((cells, rowIndex) => {
        const record = Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']));
        const student: AdmissionSubmissionInput = {
          fullName: record.fullName.trim(), email: record.email.trim().toLowerCase(), phone: record.phone.trim(),
          dateOfBirth: record.dateOfBirth.trim(), department: record.department.trim(),
          courseCode: record.courseCode.trim().toUpperCase(), guardianName: record.guardianName.trim(), guardianPhone: record.guardianPhone.trim(),
          address: record.address.trim(), previousQualification: record.previousQualification.trim(), aggregatePercentage: Number(record.aggregatePercentage),
        };
        const parsedDate = new Date(`${student.dateOfBirth}T00:00:00Z`);
        const invalidDate = !/^\d{4}-\d{2}-\d{2}$/.test(student.dateOfBirth)
          || Number.isNaN(parsedDate.valueOf())
          || parsedDate.toISOString().slice(0, 10) !== student.dateOfBirth
          || student.dateOfBirth > new Date().toISOString().slice(0, 10);
        const invalid = !student.fullName || !student.email.includes('@') || !student.phone || invalidDate || !student.department || !student.courseCode
          || !student.guardianName || !student.guardianPhone || !student.address || !student.previousQualification
          || !Number.isFinite(student.aggregatePercentage) || student.aggregatePercentage < 0 || student.aggregatePercentage > 100;
        if (invalid) throw new Error(`Check the required information on CSV row ${rowIndex + 2}.`);
        return student;
      });
      if (!rows.length) throw new Error('No student rows were found in this CSV.');
      setCsvName(file.name); setCsvRows(rows);
    } catch (error) { setCsvRows(null); setCsvError(error instanceof Error ? error.message : 'Could not read this CSV.'); }
  };

  const importRows = async () => {
    if (!csvRows) return;
    setBusy(true); setCsvError('');
    try {
      const result = await api.importAdmissionCsv(csvRows);
      setMessage(`${result.importedCount} student application${result.importedCount === 1 ? '' : 's'} added to the review queue${result.skipped.length ? `; ${result.skipped.length} skipped` : ''}.`);
      if (result.skipped.length) setCsvError(result.skipped.slice(0, 6).map((item) => `CSV row ${item.row}: ${item.reason}`).join(' '));
      setCsvRows(null); await load();
    } catch (error) { setCsvError(error instanceof Error ? error.message : 'CSV import failed.'); }
    finally { setBusy(false); }
  };

  const updateReview = async (id: string, status: 'under_review' | 'approved' | 'rejected', reviewerNotes: string, documentsReviewed: boolean) => {
    setBusy(true); setMessage('');
    try {
      const result = await api.reviewAdmissionSubmission(id, { status, reviewerNotes, documentsReviewed });
      setSelected(null);
      if (result.credentials) setCredentials(result.credentials);
      else setMessage(`Application moved to ${status.replace('_', ' ')}.`);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not update this application.'); }
    finally { setBusy(false); }
  };

  const resetCredentials = async (id: string) => {
    setBusy(true); setMessage('');
    try {
      const result = await api.resetAdmissionCredentials(id);
      setSelected(null);
      setCredentials(result.credentials);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not create a new temporary password.'); }
    finally { setBusy(false); }
  };

  const copyText = async (value: string, success: string) => {
    try { await navigator.clipboard.writeText(value); setMessage(success); }
    catch { setMessage('Clipboard access is unavailable. Select and copy the text shown.'); }
  };

  const downloadTemplate = () => {
    const sample = [csvHeaders.join(','), 'Sam Student,sam.student@example.com,+919876543210,2008-04-12,Computer Science & Engineering,BTECH-CSE,Parent Name,+919876500000,"Kochi, Kerala",Higher Secondary (Science),92.5'].join('\n');
    const url = URL.createObjectURL(new Blob([sample], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'campusconnect-admissions-template.csv'; anchor.click(); URL.revokeObjectURL(url);
  };

  const pending = submissions.filter((item) => ['submitted', 'under_review'].includes(item.status)).length;

  return <section className="admission-intake-workspace" aria-label="New student admissions">
    <div className="intake-workspace-heading"><div><span className="eyebrow">New student intake</span><h2>Application links and review</h2><p>Share a public form, or add applicants from a CSV. Student accounts are created after approval.</p></div><div className="intake-workspace-actions"><input ref={csvInput} type="file" accept=".csv,text/csv" className="sr-only" onChange={handleCsv} /><button className="secondary-button" onClick={downloadTemplate}><ArrowDownToLine size={15} /> CSV template</button><button className="secondary-button" onClick={() => csvInput.current?.click()}><UploadCloud size={15} /> Import CSV</button><button className="primary-button" disabled={busy} onClick={createLink}><Link2 size={15} /> Create form link</button></div></div>
    {message && <p className="intake-feedback" role="status">{message}</p>}
    {generatedUrl && <div className="share-link-card"><span className="share-link-icon"><Link2 size={18} /></span><div><strong>Share this application form</strong><small>Anyone with this link can apply for 30 days. The link token is shown only once.</small><input aria-label="Shareable application link" readOnly value={generatedUrl} onFocus={(event) => event.currentTarget.select()} /></div><div className="share-link-actions"><a className="secondary-button" href={generatedUrl} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open form</a><button className="secondary-button" onClick={() => copyText(generatedUrl, 'Application link copied.') }><Copy size={15} /> Copy link</button></div></div>}
    {csvRows && <div className="csv-preview-card"><div><strong>Ready to import {csvRows.length} student rows</strong><small>{csvName} · applications will enter the review queue</small></div><div><button className="secondary-button" onClick={() => setCsvRows(null)}>Cancel</button><button className="primary-button" disabled={busy} onClick={importRows}>{busy ? 'Importing…' : 'Import students'}</button></div></div>}
    {csvError && <p className="intake-error" role="alert">{csvError}</p>}
    <div className="intake-stat-row"><div><strong>{pending}</strong><span>Awaiting review</span></div><div><strong>{submissions.length}</strong><span>Total applications</span></div><div><strong>{links.filter((link) => link.isActive && Date.parse(link.expiresAt) > Date.now()).length}</strong><span>Active links</span></div></div>
    {links.length > 0 && <details className="intake-links-list"><summary>Recent form links <span>{links.length}</span></summary><div>{links.slice(0, 5).map((link) => <div key={link.id}><Link2 size={14} /><span>Created {dateLabel(link.createdAt)}</span><small>{link.isActive && Date.parse(link.expiresAt) > Date.now() ? `Expires ${dateLabel(link.expiresAt)}` : 'Expired or inactive'}</small></div>)}</div></details>}
    <div className="intake-submissions-heading"><h3>Applications for review</h3><span>{loading ? 'Loading…' : `${submissions.length} records`}</span></div>
    {loading ? <div className="intake-loading"><LoaderCircle className="spin" /> Loading applications…</div> : <div className="intake-submissions-list">{submissions.length ? submissions.map((item) => <article key={item.id} className="intake-submission-row"><span className="intake-person-icon"><UserPlus size={17} /></span><div className="intake-submission-person"><strong>{item.fullName}</strong><small>{item.email} · DOB {item.dateOfBirth || 'not recorded'}</small></div><div className="intake-submission-course"><strong>{item.courseCode}</strong><small>{item.courseName} · {item.aggregatePercentage}%</small></div><span className={`intake-status ${item.status}`}>{item.status.replace('_', ' ')}</span><button className="secondary-button small" onClick={() => setSelected(item)}>{item.status === 'approved' ? 'View record' : 'Review'}</button></article>) : <div className="intake-empty"><FileText size={22} /><strong>No new applications yet</strong><span>Create a shareable link or import student rows to get started.</span></div>}</div>}
    {selected && <AdmissionReviewDialog submission={selected} busy={busy} onClose={() => setSelected(null)} onSave={(status, notes, documentsReviewed) => updateReview(selected.id, status, notes, documentsReviewed)} onResetCredentials={() => resetCredentials(selected.id)} onOpenDocument={(index) => { void api.openAdmissionDocument(selected.id, index).catch((error) => setMessage(error instanceof Error ? error.message : 'Could not open this PDF.')); }} />}
    {credentials && <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} onCopy={() => copyText(`CampusConnect student account\nTemporary ID: ${credentials.username}\nTemporary password: ${credentials.password}\nAccount email: ${credentials.email}\nSign in at ${window.location.origin}`, 'Temporary ID and password copied. Share them with the student through your official channel.')} />}
  </section>;
}

function AdmissionReviewDialog({ submission, busy, onClose, onSave, onResetCredentials, onOpenDocument }: { submission: AdmissionSubmission; busy: boolean; onClose: () => void; onSave: (status: 'under_review' | 'approved' | 'rejected', notes: string, documentsReviewed: boolean) => void; onResetCredentials: () => void; onOpenDocument: (index: number) => void }) {
  const [notes, setNotes] = useState(submission.reviewerNotes || '');
  const [documentsReviewed, setDocumentsReviewed] = useState(false);
  const isApproved = submission.status === 'approved';
  return <><button className="dialog-scrim" onClick={onClose} aria-label="Close applicant review" /><section className="stock-dialog intake-review-dialog" role="dialog" aria-modal="true" aria-labelledby="review-submission-title">
    <div className="dialog-header"><span className="dialog-icon"><UserPlus /></span><div><span className="eyebrow">Admissions review</span><h2 id="review-submission-title">{submission.fullName}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X /></button></div>
    <div className="stock-dialog-body review-submission-body"><div className="review-details-grid"><ReviewDetail label="Email" value={submission.email} /><ReviewDetail label="Phone" value={submission.phone} /><ReviewDetail label="Date of birth" value={submission.dateOfBirth || 'Not recorded'} /><ReviewDetail label="Course" value={`${submission.courseName} (${submission.courseCode})`} /><ReviewDetail label="Department" value={submission.department} /><ReviewDetail label="Aggregate" value={`${submission.aggregatePercentage}%`} /><ReviewDetail label="Previous qualification" value={submission.previousQualification} /><ReviewDetail label="Guardian" value={`${submission.guardianName} · ${submission.guardianPhone}`} /><ReviewDetail label="Address" value={submission.address} /></div>
      <div className="review-documents"><strong>Supporting documents</strong>{submission.documents.length ? submission.documents.map((document, index) => <button key={`${document.name}-${index}`} onClick={() => onOpenDocument(index)}><FileText size={16} /><span>{document.name}</span><ExternalLink size={14} /></button>) : <p>No PDF files were attached. Verify the records with the applicant before approval.</p>}</div>
      {!isApproved && <><label className="review-notes-field"><span>Reviewer notes</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={1000} placeholder="Record any review feedback for the student." /></label><label className="documents-reviewed-check"><input type="checkbox" checked={documentsReviewed} onChange={(event) => setDocumentsReviewed(event.target.checked)} /><span>I reviewed the student details and verified the required documents.</span></label></>}
    </div>
    {isApproved ? <div className="dialog-footer"><button className="secondary-button" onClick={onClose}>Close</button><button className="primary-button" onClick={onResetCredentials} disabled={busy}>{busy ? <><LoaderCircle className="spin" size={15} /> Creating…</> : <><ShieldCheck size={15} /> New temporary password</>}</button></div> : <div className="dialog-footer review-actions"><button className="secondary-button" onClick={() => onSave('under_review', notes, documentsReviewed)} disabled={busy}>Keep under review</button><button className="danger-button" onClick={() => onSave('rejected', notes, documentsReviewed)} disabled={busy}>Reject</button><button className="primary-button" onClick={() => onSave('approved', notes, documentsReviewed)} disabled={busy || !documentsReviewed}>{busy ? <><LoaderCircle className="spin" size={15} /> Saving</> : <><Check size={15} /> Approve and create account</>}</button></div>}
  </section></>;
}

function ReviewDetail({ label, value }: { label: string; value: string }) { return <div><small>{label}</small><strong>{value}</strong></div>; }

function CredentialsDialog({ credentials, onClose, onCopy }: { credentials: AdmissionCredentials; onClose: () => void; onCopy: () => void }) {
  return <><div className="dialog-scrim" aria-hidden="true" /><section className="stock-dialog credentials-dialog" role="dialog" aria-modal="true" aria-labelledby="credentials-title"><div className="dialog-header"><span className="dialog-icon"><Check /></span><div><span className="eyebrow">Student account created</span><h2 id="credentials-title">Temporary sign-in details</h2></div></div><div className="stock-dialog-body"><p className="dialog-copy"><strong>Save these details now.</strong> They are shown only to Admissions and the password cannot be viewed again after this dialog closes.</p><label className="credential-field"><span>Temporary ID</span><input readOnly value={credentials.username} onFocus={(event) => event.currentTarget.select()} /></label><label className="credential-field"><span>Temporary password</span><input readOnly value={credentials.password} onFocus={(event) => event.currentTarget.select()} /></label><small className="credential-account-email">Student account: {credentials.email}</small><div className="credential-security-note"><ShieldCheck size={15} /> These credentials are verified before display. Ask {credentials.fullName} to change the password after signing in.</div></div><div className="dialog-footer"><button className="secondary-button" onClick={onClose}>I saved these details</button><button className="primary-button" onClick={onCopy}><Copy size={15} /> Copy ID and password</button></div></section></>;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"' && quoted && source[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += character;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
