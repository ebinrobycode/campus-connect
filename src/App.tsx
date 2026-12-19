import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  Bell,
  AlertTriangle,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Camera,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  FileText,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  MessageCircleQuestion,
  Minus,
  Package,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Store,
  UploadCloud,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { api, roleLabel } from './lib/api';
import { HelpChat } from './components/HelpChat';
import { AdmissionIntakeWorkspace, AdmissionPublicApplication } from './components/AdmissionIntake';
import type {
  Admission,
  AdmissionStatus,
  CandidateEligibilityStatus,
  Course,
  CreatePlacementDriveInput,
  DashboardData,
  Notification,
  PlacementDrive,
  PlacementAudience,
  PlacementCandidate,
  PrintJob,
  Product,
  StaffOverview,
  StoreOrder,
  StoreOrderStatus,
  User,
} from './types';

type PageKey = 'overview' | 'admission' | 'profile' | 'placements' | 'store' | 'print' | 'operations';
type Toast = { tone: 'success' | 'error'; message: string } | null;
type StoreOrderActionStatus = Exclude<StoreOrderStatus, 'pending_payment'>;

const formatCurrency = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
const formatDate = (value?: string, options?: Intl.DateTimeFormatOptions) => value
  ? new Intl.DateTimeFormat('en-IN', options || { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
  : 'Not available';
const initials = (name: string) => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
const titleCase = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());
const storeStatusLabel = (value: string) => ({ pending_payment: 'New reservation', confirmed: 'Preparing', ready: 'Ready for pickup', completed: 'Collected', cancelled: 'Cancelled' })[value] || titleCase(value);

function App() {
  const admissionToken = window.location.pathname.match(/^\/apply\/([^/]+)\/?$/)?.[1];
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!api.demo || api.hostedAuth);

  useEffect(() => {
    if ((api.demo && !api.hostedAuth) || admissionToken) return;
    api.me().then(({ user: currentUser }) => setUser(currentUser)).catch(() => undefined).finally(() => setLoading(false));
  }, [admissionToken]);

  if (admissionToken) return <AdmissionPublicApplication token={decodeURIComponent(admissionToken)} />;
  if (loading) return <FullScreenLoader label="Opening your campus workspace" />;
  if (!user) return <LoginPage onSignedIn={setUser} />;
  return <Portal user={user} onUserChanged={setUser} onSignedOut={() => setUser(null)} />;
}

function LoginPage({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [email, setEmail] = useState('student@campusconnect.edu');
  const [password, setPassword] = useState('Campus@123');
  const [resetMode, setResetMode] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api.login(email, password);
      onSignedIn(result.user);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const selectAccount = (accountEmail: string) => {
    setEmail(accountEmail);
    setPassword('Campus@123');
    setError('');
  };

  const submitReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResetMessage('');
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get('newPassword') || '');
    if (newPassword !== String(form.get('confirmPassword') || '')) {
      setError('The new passwords do not match.');
      setBusy(false);
      return;
    }
    try {
      const result = await api.resetPassword({
        email: String(form.get('email') || ''),
        dateOfBirth: String(form.get('dateOfBirth') || ''),
        phone: String(form.get('phone') || ''),
        newPassword,
      });
      setEmail(String(form.get('email') || ''));
      setPassword('');
      setResetMessage(result.message);
      setResetMode(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to reset the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-story" aria-label="CampusConnect introduction">
        <div className="brand brand-light">
          <BrandMark />
          <span>CampusConnect</span>
        </div>
        <div className="login-story-copy">
          <span className="eyebrow eyebrow-light"><Sparkles size={14} /> Your campus, connected</span>
          <h1>One place for every important campus moment.</h1>
          <p>From an applicant's first form to a graduate's first offer, CampusConnect keeps college services moving with clarity.</p>
          <div className="story-points">
            <StoryPoint icon={FileCheck2} title="Admission without queues" copy="Applications, documents, fees, and decisions in one guided flow." />
            <StoryPoint icon={BriefcaseBusiness} title="Opportunity that finds you" copy="Personalized placement eligibility and timely drive alerts." />
            <StoryPoint icon={ShoppingBag} title="Campus essentials, ready" copy="Order supplies or send a PDF to print before reaching the counter." />
          </div>
        </div>
        <div className="story-orbit orbit-one" />
        <div className="story-orbit orbit-two" />
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="mobile-brand brand"><BrandMark /><span>CampusConnect</span></div>
          <span className="eyebrow">Welcome back</span>
          <h2>Sign in to your portal</h2>
          <p className="muted">Use your institutional account to continue.</p>

          {resetMode ? <form onSubmit={submitReset} className="login-form reset-password-form">
            <div className="reset-password-heading"><strong>Reset student password</strong><small>Use the same details provided in the approved application.</small></div>
            <label><span>Registered email</span><input name="email" type="email" defaultValue={email.includes('@campusconnect.edu') ? '' : email} autoComplete="email" required /></label>
            <label><span>Date of birth</span><input name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} required /></label>
            <label><span>Registered phone number</span><input name="phone" type="tel" autoComplete="tel" required /></label>
            <label><span>New password</span><input name="newPassword" type="password" autoComplete="new-password" minLength={12} required /><small>12+ characters with uppercase, lowercase, number, and symbol.</small></label>
            <label><span>Confirm new password</span><input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-button login-button" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={18} /> Resetting</> : 'Reset password'}</button>
            <button type="button" className="login-text-button" onClick={() => { setResetMode(false); setError(''); }}>Back to sign in</button>
          </form> : <form onSubmit={submit} className="login-form">
            <label>
              <span>Email or temporary ID</span>
              <input type="text" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" placeholder="name@college.edu or CC-TEMP-…" required />
            </label>
            <label>
              <span>Password</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" minLength={8} required />
            </label>
            {resetMessage && <div className="form-success" role="status">{resetMessage}</div>}
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-button login-button" disabled={busy}>
              {busy ? <><LoaderCircle className="spin" size={18} /> Signing in</> : <>Sign in <ChevronRight size={18} /></>}
            </button>
            {api.hostedAuth && <button type="button" className="login-text-button" onClick={() => { setResetMode(true); setError(''); setResetMessage(''); }}>Reset password</button>}
          </form>}

          {api.demo && !resetMode && (
            <div className="demo-accounts">
              <div className="demo-heading"><span>Explore the demo</span><span>Password: Campus@123</span></div>
              <div className="demo-grid">
                <DemoAccount label="Student" detail="Maya Thomas" active={email.startsWith('student')} onClick={() => selectAccount('student@campusconnect.edu')} />
                <DemoAccount label="Admissions" detail="Anita Joseph" active={email.startsWith('admissions')} onClick={() => selectAccount('admissions@campusconnect.edu')} />
                <DemoAccount label="Placement" detail="Rahul Menon" active={email.startsWith('placement')} onClick={() => selectAccount('placement@campusconnect.edu')} />
                <DemoAccount label="Store & Print" detail="Priya Nair" active={email.startsWith('store')} onClick={() => selectAccount('store@campusconnect.edu')} />
              </div>
            </div>
          )}
          <p className="login-footnote"><ShieldCheck size={15} /> Protected by secure institutional access</p>
        </div>
      </section>
    </main>
  );
}

function DemoAccount({ label, detail, active, onClick }: { label: string; detail: string; active: boolean; onClick: () => void }) {
  return <button type="button" className={`demo-account ${active ? 'active' : ''}`} onClick={onClick}><span>{label}</span><small>{detail}</small></button>;
}

function StoryPoint({ icon: Icon, title, copy }: { icon: LucideIcon; title: string; copy: string }) {
  return <div className="story-point"><span><Icon size={20} /></span><div><strong>{title}</strong><p>{copy}</p></div></div>;
}

function Portal({ user, onUserChanged, onSignedOut }: { user: User; onUserChanged: (user: User) => void; onSignedOut: () => void }) {
  const isStudent = user.role === 'student';
  const placementAvailable = isStudent && (user.semester ?? 0) >= 5;
  const [page, setPage] = useState<PageKey>(isStudent ? 'overview' : 'operations');
  const [mobileNav, setMobileNav] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [toast, setToast] = useState<Toast>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    api.getNotifications().then((data) => setNotifications(data.notifications)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!placementAvailable && page === 'placements') setPage('overview');
  }, [page, placementAvailable]);

  const navigate = (destination: PageKey) => {
    setPage(destination);
    setMobileNav(false);
  };

  const signOut = async () => {
    await api.logout();
    onSignedOut();
  };

  const unread = notifications.filter((notification) => !notification.isRead).length;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'mobile-open' : ''}`}>
        <div className="brand sidebar-brand"><BrandMark /><span>CampusConnect</span></div>
        <button className="mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X /></button>
        <div className="portal-label">{roleLabel[user.role]} portal</div>
        <nav aria-label="Main navigation">
          {isStudent ? (
            <>
              <NavItem icon={LayoutDashboard} label="Overview" active={page === 'overview'} onClick={() => navigate('overview')} />
              <NavItem icon={FileCheck2} label="Admission" active={page === 'admission'} onClick={() => navigate('admission')} />
              <NavItem icon={UserRound} label="My profile" active={page === 'profile'} onClick={() => navigate('profile')} />
              {placementAvailable && <NavItem icon={BriefcaseBusiness} label="Placements" active={page === 'placements'} onClick={() => navigate('placements')} />}
              <NavItem icon={Store} label="Campus store" active={page === 'store'} onClick={() => navigate('store')} />
              <NavItem icon={Printer} label="Print center" active={page === 'print'} onClick={() => navigate('print')} />
            </>
          ) : (
            <NavItem icon={LayoutDashboard} label="Operations" active={page === 'operations'} onClick={() => navigate('operations')} />
          )}
        </nav>
        <button className="sidebar-support" onClick={() => { setHelpOpen(true); setMobileNav(false); }}>
          <span className="support-icon"><MessageCircleQuestion size={19} /></span>
          <span><strong>Need help?</strong><p>Ask the Campus Guide</p></span>
          <ChevronRight size={15} />
        </button>
        <button className="sidebar-user" onClick={signOut}>
          <Avatar name={user.fullName} imageUrl={user.profilePhotoUrl} />
          <span><strong>{user.fullName}</strong><small>{roleLabel[user.role]}</small></span>
          <LogOut size={17} />
        </button>
      </aside>
      {mobileNav && <button className="nav-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation overlay" />}

      <div className="main-area">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu /></button>
          <div className="topbar-context">
            <span>{isStudent ? `${user.department || 'CampusConnect'} · Semester ${user.semester || '-'}` : 'Campus administration'}</span>
          </div>
          <div className="topbar-actions">
            {api.demo && <span className="demo-badge"><span /> Demo environment</span>}
            <button className="icon-button notification-button" onClick={() => setNotificationsOpen(true)} aria-label={`${unread} unread notifications`}>
              <Bell size={20} />{unread > 0 && <b>{unread}</b>}
            </button>
            <Avatar name={user.fullName} imageUrl={user.profilePhotoUrl} compact />
          </div>
        </header>

        <main className="page-content">
          {isStudent && page === 'overview' && <StudentOverview user={user} onNavigate={navigate} />}
          {isStudent && page === 'admission' && <AdmissionPage notify={notify} />}
          {isStudent && page === 'profile' && <ProfilePage user={user} notify={notify} onUserChanged={onUserChanged} />}
          {placementAvailable && page === 'placements' && <PlacementsPage user={user} notify={notify} />}
          {isStudent && page === 'store' && <StorePage notify={notify} />}
          {isStudent && page === 'print' && <PrintPage notify={notify} />}
          {!isStudent && <OperationsPage user={user} notify={notify} />}
        </main>
      </div>

      {notificationsOpen && <NotificationsDrawer notifications={notifications} onClose={() => setNotificationsOpen(false)} onRead={async (id) => { await api.markNotificationRead(id); setNotifications((items) => items.map((item) => item.id === id ? { ...item, isRead: true } : item)); }} />}
      {helpOpen && <HelpChat user={user} onClose={() => setHelpOpen(false)} />}
      {toast && <div className={`toast ${toast.tone}`} role="status">{toast.tone === 'success' ? <Check size={18} /> : <X size={18} />}{toast.message}</div>}
    </div>
  );
}

function ProfilePage({ user, notify, onUserChanged }: { user: User; notify: (message: string, tone?: 'success' | 'error') => void; onUserChanged: (user: User) => void }) {
  const [profileBusy, setProfileBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await api.updateProfile({
        fullName: String(form.get('fullName') || ''),
        phone: String(form.get('phone') || ''),
        address: String(form.get('address') || ''),
      });
      onUserChanged(result.user);
      notify('Profile details saved.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save your profile.', 'error');
    } finally { setProfileBusy(false); }
  };

  const uploadPhoto = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return notify('Use a JPG, PNG, or WebP image.', 'error');
    if (file.size > 5 * 1024 * 1024) return notify('Profile photos must be 5 MB or smaller.', 'error');
    setPhotoBusy(true);
    try {
      const result = await api.uploadProfilePhoto(file);
      onUserChanged(result.user);
      notify('Profile photo updated.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update your photo.', 'error');
    } finally { setPhotoBusy(false); }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const newPassword = String(form.get('newPassword') || '');
    if (newPassword !== String(form.get('confirmPassword') || '')) return notify('The new passwords do not match.', 'error');
    setPasswordBusy(true);
    try {
      const result = await api.changePassword({ currentPassword: String(form.get('currentPassword') || ''), newPassword });
      formElement.reset();
      notify(result.message);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not change your password.', 'error');
    } finally { setPasswordBusy(false); }
  };

  return <>
    <PageHeader eyebrow="Student account" title="Your profile" description="Keep your contact details, profile photo, and password up to date." />
    <div className="profile-layout">
      <aside className="panel profile-card">
        <div className="profile-photo-wrap"><Avatar name={user.fullName} imageUrl={user.profilePhotoUrl} large /></div>
        <h2>{user.fullName}</h2>
        <p>{user.email}</p>
        <span className="profile-semester">Semester {user.semester || 1}</span>
        <label className={`secondary-button profile-photo-button ${photoBusy ? 'disabled' : ''}`}>
          {photoBusy ? <LoaderCircle className="spin" size={17} /> : <Camera size={17} />}
          {photoBusy ? 'Uploading photo' : 'Change profile photo'}
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={(event) => { void uploadPhoto(event.target.files?.[0]); event.target.value = ''; }} />
        </label>
        <small>JPG, PNG, or WebP · maximum 5 MB</small>
      </aside>

      <div className="profile-settings">
        <section className="panel profile-section">
          <PanelHeader title="Personal details" action="Student-editable" />
          <form className="profile-form" onSubmit={saveProfile}>
            <label><span>Full name</span><input name="fullName" defaultValue={user.fullName} minLength={2} maxLength={200} required /></label>
            <label><span>Phone number</span><input name="phone" type="tel" defaultValue={user.phone || ''} pattern="[+()\- 0-9]{7,50}" required /></label>
            <label className="profile-full"><span>Current address</span><textarea name="address" defaultValue={user.address || ''} minLength={5} maxLength={1000} rows={4} required /></label>
            <div className="profile-readonly"><div><small>Email address</small><strong>{user.email}</strong></div><div><small>Department</small><strong>{user.department || 'Not assigned'}</strong></div></div>
            <div className="profile-form-actions"><button className="primary-button" disabled={profileBusy}>{profileBusy ? <><LoaderCircle className="spin" size={16} /> Saving</> : 'Save profile'}</button></div>
          </form>
        </section>

        <section className="panel profile-section">
          <PanelHeader title="Change password" action="Security" />
          <form className="profile-form password-change-form" onSubmit={changePassword}>
            <div className="password-guidance"><LockKeyhole size={19} /><span><strong>Use a strong password</strong><small>At least 12 characters with uppercase, lowercase, number, and symbol.</small></span></div>
            <label><span>Current password</span><input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <label><span>New password</span><input name="newPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            <label><span>Confirm new password</span><input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            <div className="profile-form-actions"><button className="primary-button" disabled={passwordBusy}>{passwordBusy ? <><LoaderCircle className="spin" size={16} /> Changing</> : 'Change password'}</button></div>
          </form>
        </section>
      </div>
    </div>
  </>;
}

function NavItem({ icon: Icon, label, active, onClick }: { icon: LucideIcon; label: string; active: boolean; onClick: () => void }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}><Icon size={20} /><span>{label}</span>{active && <ChevronRight size={16} />}</button>;
}

function StudentOverview({ user, onNavigate }: { user: User; onNavigate: (page: PageKey) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  useEffect(() => { api.getDashboard().then(setData); }, []);
  if (!data) return <ContentLoader />;
  const placementAvailable = (user.semester ?? 0) >= 5;
  const progress = data.admission?.documents.filter((document) => document.verified).length || 0;
  const totalDocs = data.admission?.documents.length || 1;

  return (
    <>
      <PageHeader eyebrow="Student dashboard" title={`Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}, ${user.fullName.split(' ')[0]}.`} description="Here is what needs your attention across campus today." />
      {placementAvailable ? (
        <section className="hero-strip">
          <div>
            <span className="eyebrow eyebrow-light"><Sparkles size={14} /> Your next step</span>
            <h2>You're eligible for {data.upcomingDrives.filter((drive) => drive.eligible).length} upcoming placement drives.</h2>
            <p>Your verified academic profile is used to match you with active drives.</p>
            <button className="light-button" onClick={() => onNavigate('placements')}>Explore drives <ChevronRight size={17} /></button>
          </div>
          <div className="hero-score"><span>{user.cgpa?.toFixed(2)}</span><small>Current CGPA</small><div><Check size={14} /> Placement profile active</div></div>
        </section>
      ) : (
        <section className="hero-strip early-student-hero">
          <div>
            <span className="eyebrow eyebrow-light"><Sparkles size={14} /> Welcome to CampusConnect</span>
            <h2>Your student account is ready.</h2>
            <p>Track your admission, use campus services, and keep your details up to date.</p>
            <button className="light-button" onClick={() => onNavigate('admission')}>View admission <ChevronRight size={17} /></button>
          </div>
          <div className="hero-score"><span>{user.semester || 1}</span><small>Current semester</small><div><Check size={14} /> Getting started</div></div>
        </section>
      )}

      <section className="metric-grid student-metrics">
        <MetricCard icon={FileCheck2} tone="sage" label="Admission" value={titleCase(data.admission?.status || 'Not started')} detail={`${progress} of ${totalDocs} documents verified`} onClick={() => onNavigate('admission')} />
        {placementAvailable && <MetricCard icon={BriefcaseBusiness} tone="blue" label="Placement" value={`${data.upcomingDrives.filter((drive) => drive.eligible).length} eligible drives`} detail={`${data.upcomingDrives.filter((drive) => drive.applied).length} application submitted`} onClick={() => onNavigate('placements')} />}
        <MetricCard icon={ShoppingBag} tone="amber" label="Store order" value={data.recentOrders[0]?.pickupToken || 'No active order'} detail={data.recentOrders[0] ? `Status: ${titleCase(data.recentOrders[0].status)}` : 'Campus essentials are in stock'} onClick={() => onNavigate('store')} />
        <MetricCard icon={Printer} tone="violet" label="Print center" value={data.recentPrintJobs[0]?.pickupToken || 'No active job'} detail={data.recentPrintJobs[0] ? `${titleCase(data.recentPrintJobs[0].status)} · ${data.recentPrintJobs[0].pageCount} pages` : 'Upload a PDF to get started'} onClick={() => onNavigate('print')} />
      </section>

      <div className="dashboard-columns">
        {placementAvailable && <section className="panel">
          <PanelHeader title="Upcoming placement drives" action="View all" onAction={() => onNavigate('placements')} />
          <div className="drive-mini-list">
            {data.upcomingDrives.slice(0, 3).map((drive) => <DriveMini key={drive.id} drive={drive} />)}
          </div>
        </section>}
        <section className={`panel ${placementAvailable ? '' : 'dashboard-wide-panel'}`}>
          <PanelHeader title="Recent updates" action={`${data.notifications.filter((item) => !item.isRead).length} unread`} />
          <div className="updates-list">
            {data.notifications.slice(0, 4).map((item) => <UpdateItem key={item.id} item={item} />)}
          </div>
        </section>
      </div>
    </>
  );
}

function AdmissionPage({ notify }: { notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [application, setApplication] = useState<Admission | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.getAdmission(), api.getCourses()]).then(([admissionData, courseData]) => {
      setApplication(admissionData.application);
      setCourses(courseData.courses);
    });
  }, []);

  if (!application) return <ContentLoader />;
  const selectedCourse = courses.find((course) => course.id === application.courseId);
  const decisionMade = application.status === 'approved' || application.status === 'rejected';
  const steps = [
    { label: 'Application submitted', state: 'done' as const },
    { label: 'Documents received', state: 'done' as const },
    { label: 'Verification in progress', state: decisionMade ? 'done' as const : application.status === 'under_review' ? 'active' as const : 'pending' as const },
    { label: 'Admission decision', state: decisionMade ? 'done' as const : 'pending' as const },
  ];
  const statusDetails = application.status === 'approved'
    ? { title: 'Your admission is approved', description: 'Your admission is confirmed. Sign in with the credentials shared by the admissions office.' }
    : application.status === 'rejected'
      ? { title: 'Your application was not approved', description: application.reviewerNotes || 'Contact the admissions office if you have questions about this decision.' }
      : application.status === 'submitted'
        ? { title: 'Your application has been submitted', description: 'We have received your details and documents. The admissions team will begin verification soon.' }
        : { title: 'Your application is under review', description: 'Our admission team is checking your documents. We will notify you as soon as the review is complete.' };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await api.saveAdmission({
        guardianName: String(form.get('guardianName')),
        guardianPhone: String(form.get('guardianPhone')),
        address: String(form.get('address')),
        previousQualification: String(form.get('previousQualification')),
        aggregatePercentage: Number(form.get('aggregatePercentage')),
      });
      setApplication(result.application);
      setEditing(false);
      notify('Application details saved.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the application.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader eyebrow="Admissions" title="Your admission journey" description="Track verification, review your details, and keep every document in one place." actions={<button className="secondary-button" onClick={() => setEditing(!editing)}>{editing ? 'Cancel editing' : 'Edit details'}</button>} />
      <section className="status-banner">
        <div className="status-banner-icon"><Clock3 /></div>
        <div><StatusPill value={application.status} /><h2>{statusDetails.title}</h2><p>{statusDetails.description}</p></div>
        <div className="reference"><small>Application ID</small><strong>CC-ADM-{application.id.slice(-4).toUpperCase()}</strong><small>Submitted {formatDate(application.submittedAt)}</small></div>
      </section>

      <section className="panel application-progress">
        <PanelHeader title="Application progress" action="Usually completed in 3–5 working days" />
        <div className="progress-steps">
          {steps.map((step, index) => <div key={step.label} className={`progress-step ${step.state}`}><span>{step.state === 'done' ? <Check size={16} /> : index + 1}</span><div><strong>{step.label}</strong><small>{step.state === 'done' ? 'Completed' : step.state === 'active' ? 'In progress' : 'Pending'}</small></div></div>)}
        </div>
      </section>

      <div className="admission-layout">
        <section className="panel">
          <PanelHeader title="Application details" action={editing ? 'Editing' : 'Verified profile'} />
          {editing ? (
            <form className="details-form" onSubmit={save}>
              <label><span>Guardian name</span><input name="guardianName" defaultValue={application.guardianName} required /></label>
              <label><span>Guardian phone</span><input name="guardianPhone" defaultValue={application.guardianPhone} required /></label>
              <label className="full"><span>Address</span><textarea name="address" defaultValue={application.address} rows={3} required /></label>
              <label><span>Previous qualification</span><input name="previousQualification" defaultValue={application.previousQualification} required /></label>
              <label><span>Aggregate percentage</span><input name="aggregatePercentage" type="number" min="0" max="100" step="0.01" defaultValue={application.aggregatePercentage} required /></label>
              <div className="form-actions full"><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
            </form>
          ) : (
            <div className="detail-grid">
              <Detail label="Selected course" value={application.courseName} />
              <Detail label="Course code" value={application.courseCode} />
              <Detail label="Guardian" value={application.guardianName} />
              <Detail label="Guardian phone" value={application.guardianPhone} />
              <Detail label="Previous qualification" value={application.previousQualification} />
              <Detail label="Aggregate" value={`${application.aggregatePercentage}%`} />
              <Detail label="Address" value={application.address} wide />
            </div>
          )}
        </section>
        <aside className="panel fee-card">
          <PanelHeader title="Course & fee" />
          <div className="course-monogram">{selectedCourse?.code.split('-')[1]}</div>
          <h3>{selectedCourse?.name}</h3>
          <p>{selectedCourse?.durationYears} years · {selectedCourse?.seats} seats</p>
          <div className="fee-row"><span>Annual tuition fee</span><strong>{formatCurrency(selectedCourse?.annualFee || 0)}</strong></div>
          <small>{selectedCourse?.eligibility}</small>
        </aside>
      </div>

      <section className="panel documents-panel">
        <PanelHeader title="Submitted documents" action={`${application.documents.filter((item) => item.verified).length} of ${application.documents.length} verified`} />
        <div className="document-list">
          {application.documents.map((document) => <div className="document-row" key={document.name}><span className="file-icon"><FileText size={20} /></span><div><strong>{document.name}</strong><small>PDF document</small></div><StatusPill value={document.verified ? 'verified' : 'under_review'} /></div>)}
        </div>
        {application.reviewerNotes && <div className="reviewer-note"><ClipboardCheck size={18} /><div><strong>Admission team note</strong><p>{application.reviewerNotes}</p></div></div>}
      </section>
    </>
  );
}

function PlacementsPage({ user, notify }: { user: User; notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [drives, setDrives] = useState<PlacementDrive[]>([]);
  const [query, setQuery] = useState('');
  const [eligibilityOnly, setEligibilityOnly] = useState(true);
  const [busyId, setBusyId] = useState('');
  useEffect(() => { api.getPlacements().then((data) => setDrives(data.drives)); }, []);
  const filtered = drives.filter((drive) => (!eligibilityOnly || drive.eligible) && `${drive.company} ${drive.roleTitle} ${drive.location}`.toLowerCase().includes(query.toLowerCase()));

  const apply = async (drive: PlacementDrive) => {
    setBusyId(drive.id);
    try {
      const result = await api.applyToDrive(drive.id);
      setDrives((items) => items.map((item) => item.id === drive.id ? { ...item, applied: true } : item));
      notify(result.message);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not submit the application.', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <>
      <PageHeader eyebrow="Placement cell" title="Find your next opportunity" description="Your eligibility is calculated automatically from verified academic records." />
      <section className="eligibility-card">
        <div className="eligibility-icon"><GraduationCap /></div>
        <div><span className="eyebrow"><Check size={14} /> Profile verified</span><h2>You are placement-ready</h2><p>Your CGPA and backlog status meet the requirements for {drives.filter((drive) => drive.eligible).length} active drives.</p></div>
        <div className="eligibility-stats"><span><strong>{user.cgpa?.toFixed(2)}</strong><small>CGPA</small></span><span><strong>{user.activeBacklogs}</strong><small>Backlogs</small></span><span><strong>{drives.filter((drive) => drive.applied).length}</strong><small>Applied</small></span></div>
      </section>
      <div className="toolbar">
        <label className="search-field"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search company, role, or location" /></label>
        <label className="switch-label"><input type="checkbox" checked={eligibilityOnly} onChange={(event) => setEligibilityOnly(event.target.checked)} /><span /> Eligible for me</label>
      </div>
      <section className="drive-grid">
        {filtered.map((drive) => (
          <article className="drive-card" key={drive.id}>
            <div className="drive-card-top"><CompanyMark company={drive.company} /><div className="drive-tags"><StatusPill value={drive.eligible ? 'eligible' : 'not_eligible'} />{drive.applied && <StatusPill value="applied" />}</div></div>
            <div><small className="company-name">{drive.company}</small><h3>{drive.roleTitle}</h3><p>{drive.description}</p></div>
            <div className="drive-facts"><span><Building2 size={16} />{drive.location}</span><span><IndianRupee size={16} />{drive.packageLpa.toFixed(1)} LPA</span><span><CalendarDays size={16} />{formatDate(drive.driveDate, { day: 'numeric', month: 'short' })}</span></div>
            <div className="requirements"><span>CGPA ≥ {drive.minimumCgpa}</span><span>Backlogs ≤ {drive.maximumBacklogs}</span></div>
            <div className="drive-card-footer"><span><Clock3 size={15} /> Apply by {formatDate(drive.applicationDeadline, { day: 'numeric', month: 'short' })}</span><button className={drive.applied ? 'secondary-button applied' : 'primary-button'} disabled={!drive.eligible || drive.applied || busyId === drive.id} onClick={() => apply(drive)}>{drive.applied ? <><Check size={16} /> Applied</> : busyId === drive.id ? 'Applying…' : 'Apply now'}</button></div>
          </article>
        ))}
      </section>
      {!filtered.length && <EmptyState icon={BriefcaseBusiness} title="No matching drives" copy="Try a different search or turn off the eligibility filter." />}
    </>
  );
}

function StorePage({ notify }: { notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.getProducts().then((data) => { setProducts(data.products); setOrders(data.orders); }); }, []);
  const categories = ['All', ...new Set(products.map((product) => product.category))];
  const visible = products.filter((product) => (category === 'All' || product.category === category) && `${product.name} ${product.description}`.toLowerCase().includes(query.toLowerCase()));
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const cartTotal = Object.entries(cart).reduce((sum, [id, quantity]) => sum + (products.find((product) => product.id === id)?.price || 0) * quantity, 0);
  const activeOrder = orders.find((order) => !['completed', 'cancelled'].includes(order.status));

  const changeQuantity = (id: string, amount: number) => setCart((current) => {
    const next = Math.max(0, (current[id] || 0) + amount);
    const updated = { ...current, [id]: next };
    if (!next) delete updated[id];
    return updated;
  });

  const checkout = async () => {
    setBusy(true);
    try {
      const result = await api.placeOrder(Object.entries(cart).map(([productId, quantity]) => ({ productId, quantity })));
      setOrders((items) => [result.order, ...items]);
      setCart({});
      setCartOpen(false);
      notify(`Order created. Pickup token: ${result.order.pickupToken}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not place the order.', 'error');
    } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader eyebrow="Campus store" title="Everything you need, without the queue" description="Reserve campus essentials online and pay when you collect them." actions={<button className="cart-button" onClick={() => setCartOpen(true)}><ShoppingBag size={18} /> Cart <b>{cartCount}</b></button>} />
      {activeOrder && <section className="pickup-banner"><span><Package /></span><div><small>Active pickup</small><h3>{activeOrder.pickupToken}</h3><p>{activeOrder.orderNumber} · {titleCase(activeOrder.status)}</p></div><div className="pickup-total"><small>Pay at counter</small><strong>{formatCurrency(activeOrder.totalAmount)}</strong></div></section>}
      <div className="store-toolbar">
        <div className="category-tabs">{categories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
        <label className="search-field compact"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search store" /></label>
      </div>
      <section className="product-grid">
        {visible.map((product) => {
          const Icon = product.icon === 'Shirt' ? Shirt : product.icon === 'BookOpen' ? BookOpen : product.icon === 'Calculator' ? ClipboardCheck : Package;
          const inCart = cart[product.id] || 0;
          return <article className="product-card" key={product.id}><div className={`product-visual tone-${product.category.toLowerCase()}`}><Icon /><span>{product.category}</span></div><div className="product-copy"><h3>{product.name}</h3><p>{product.description}</p><div className="stock-line"><span className={product.stock <= product.lowStockThreshold ? 'low-stock' : ''}>{product.stock <= product.lowStockThreshold ? `Only ${product.stock} left` : `${product.stock} in stock`}</span><small>{product.sku}</small></div><div className="product-footer"><strong>{formatCurrency(product.price)}</strong>{inCart ? <QuantityControl value={inCart} onMinus={() => changeQuantity(product.id, -1)} onPlus={() => changeQuantity(product.id, 1)} disabled={inCart >= product.stock} /> : <button className="add-button" onClick={() => changeQuantity(product.id, 1)} disabled={!product.stock}>Add <ShoppingBag size={16} /></button>}</div></div></article>;
        })}
      </section>
      {cartOpen && <CartDrawer products={products} cart={cart} total={cartTotal} busy={busy} onClose={() => setCartOpen(false)} onChange={changeQuantity} onCheckout={checkout} />}
    </>
  );
}

function PrintPage({ notify }: { notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [copies, setCopies] = useState(1);
  const [color, setColor] = useState(false);
  const [duplex, setDuplex] = useState(true);
  const [paperSize, setPaperSize] = useState('A4');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.getPrintJobs().then((data) => setJobs(data.jobs)); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return notify('Choose a PDF before submitting.', 'error');
    if (file.type !== 'application/pdf') return notify('Only PDF files are accepted.', 'error');
    setBusy(true);
    const form = new FormData();
    form.append('file', file);
    form.append('copies', String(copies));
    form.append('color', String(color));
    form.append('duplex', String(duplex));
    form.append('paperSize', paperSize);
    try {
      const result = await api.createPrintJob(form);
      setJobs((items) => [result.job, ...items]);
      setFile(null);
      notify(`Print job queued. Pickup token: ${result.job.pickupToken}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not create the print job.', 'error');
    } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader eyebrow="Print center" title="Send it now. Pick it up later." description="Upload a PDF, choose your print settings, and skip the counter queue." />
      <div className="print-layout">
        <form className="panel print-form" onSubmit={submit}>
          <PanelHeader title="New print job" action="PDF · Maximum 10 MB" />
          <label className={`upload-zone ${file ? 'has-file' : ''}`}>
            <input type="file" accept="application/pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            {file ? <><span className="upload-icon success"><FileCheck2 /></span><strong>{file.name}</strong><small>{(file.size / 1024 / 1024).toFixed(2)} MB · Ready to upload</small></> : <><span className="upload-icon"><UploadCloud /></span><strong>Choose a PDF to print</strong><small>Click to browse from this device</small></>}
          </label>
          <div className="print-options">
            <label><span>Copies</span><div className="number-stepper"><button type="button" onClick={() => setCopies(Math.max(1, copies - 1))}><Minus size={15} /></button><strong>{copies}</strong><button type="button" onClick={() => setCopies(Math.min(20, copies + 1))}>+</button></div></label>
            <label><span>Paper size</span><select value={paperSize} onChange={(event) => setPaperSize(event.target.value)}><option>A4</option><option>A3</option></select></label>
            <label className="option-toggle"><input type="checkbox" checked={color} onChange={(event) => setColor(event.target.checked)} /><span><b>Color print</b><small>{color ? '₹5 per page' : 'Black & white · ₹1 per page'}</small></span></label>
            <label className="option-toggle"><input type="checkbox" checked={duplex} onChange={(event) => setDuplex(event.target.checked)} /><span><b>Print both sides</b><small>Save paper and 10%</small></span></label>
          </div>
          <div className="print-form-footer"><span><ShieldCheck size={16} /> Files are stored privately</span><button className="primary-button" disabled={busy || !file}>{busy ? <><LoaderCircle className="spin" size={17} /> Processing PDF</> : <>Create print job <Printer size={17} /></>}</button></div>
        </form>
        <aside className="panel how-it-works">
          <PanelHeader title="How it works" />
          <ol><li><span>1</span><div><strong>Upload your PDF</strong><p>We securely count the pages.</p></div></li><li><span>2</span><div><strong>Get your exact cost</strong><p>Pay at the store counter.</p></div></li><li><span>3</span><div><strong>Track the queue</strong><p>We'll alert you when it is ready.</p></div></li><li><span>4</span><div><strong>Show your token</strong><p>Collect without waiting.</p></div></li></ol>
        </aside>
      </div>
      <section className="panel jobs-panel"><PanelHeader title="Your print jobs" action={`${jobs.filter((job) => job.status !== 'collected').length} active`} /><div className="jobs-table-wrap"><table><thead><tr><th>Document</th><th>Details</th><th>Amount</th><th>Status</th><th>Pickup token</th></tr></thead><tbody>{jobs.map((job) => <tr key={job.id}><td><div className="table-document"><FileText size={19} /><span><strong>{job.originalFilename}</strong><small>{job.jobNumber} · {formatDate(job.createdAt)}</small></span></div></td><td>{job.pageCount} pages · {job.copies} {job.copies === 1 ? 'copy' : 'copies'}<small className="table-subtext">{job.color ? 'Color' : 'B&W'} · {job.duplex ? 'Duplex' : 'Single side'}</small></td><td><strong>{formatCurrency(job.amount)}</strong></td><td><StatusPill value={job.status} /></td><td><span className="token-chip">{job.pickupToken}</span></td></tr>)}</tbody></table></div></section>
    </>
  );
}

function OperationsPage({ user, notify }: { user: User; notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [overview, setOverview] = useState<StaffOverview | null>(null);
  const [tab, setTab] = useState<'admissions' | 'placements' | 'reservations' | 'inventory' | 'printing'>(user.role === 'placement_officer' ? 'placements' : user.role === 'store_manager' ? 'reservations' : 'admissions');
  const [query, setQuery] = useState('');
  const [notificationDrive, setNotificationDrive] = useState<PlacementDrive | null>(null);
  const [createDriveOpen, setCreateDriveOpen] = useState(false);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [reservationToCancel, setReservationToCancel] = useState<StoreOrder | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => api.getStaffOverview().then(setOverview), []);
  useEffect(() => { load(); }, [load]);
  if (!overview) return <ContentLoader />;
  const allowedTabs = user.role === 'super_admin' ? ['admissions', 'placements', 'reservations', 'inventory', 'printing'] as const : user.role === 'admission_admin' ? ['admissions'] as const : user.role === 'placement_officer' ? ['placements'] as const : ['reservations', 'inventory', 'printing'] as const;

  const updateAdmission = async (item: Admission, status: AdmissionStatus) => {
    await api.updateAdmission(item.id, status, status === 'approved' ? 'Application and submitted documents approved.' : 'Please review the updated admission decision.');
    notify(`Application ${titleCase(status)}.`);
    await load();
  };
  const updateJob = async (item: PrintJob, status: string) => { await api.updatePrintJob(item.id, status); notify(`Print job moved to ${titleCase(status)}.`); await load(); };
  const updateStock = async (stock: number) => {
    if (!stockProduct) return;
    setSaving(true);
    try {
      await api.updateProductStock(stockProduct.id, stock);
      notify(`${stockProduct.name} stock updated to ${stock}.`);
      setStockProduct(null);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update inventory.', 'error');
    } finally { setSaving(false); }
  };
  const updateReservation = async (item: StoreOrder, status: StoreOrderActionStatus) => {
    setSaving(true);
    try {
      await api.updateStoreOrder(item.id, status);
      notify(status === 'cancelled' ? 'Reservation cancelled and inventory restored.' : `Reservation moved to ${storeStatusLabel(status)}.`);
      setReservationToCancel(null);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update this reservation.', 'error');
    } finally { setSaving(false); }
  };
  const createPlacementDrive = async (input: CreatePlacementDriveInput) => {
    setSaving(true);
    try {
      const { drive } = await api.createPlacementDrive(input);
      notify(`${drive.company} placement drive published.`);
      setCreateDriveOpen(false);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not create the placement drive.', 'error');
    } finally { setSaving(false); }
  };

  return (
    <>
      <PageHeader eyebrow={`${roleLabel[user.role]} workspace`} title={`Welcome, ${user.fullName.split(' ')[0]}`} description="Review the campus services that need attention today." actions={<div className="page-action-group">{(user.role === 'placement_officer' || user.role === 'super_admin') && <button className="primary-button add-drive-button" onClick={() => setCreateDriveOpen(true)}><Building2 size={16} /> Add company drive</button>}<span className="live-status"><span /> Systems operational</span></div>} />
      <section className="metric-grid operations-metrics">
        {(user.role === 'admission_admin' || user.role === 'super_admin') && <MetricCard icon={UsersRound} tone="sage" label="Admissions waiting" value={String(overview.metrics.pendingAdmissions)} detail="Awaiting document review" onClick={() => setTab('admissions')} />}
        {(user.role === 'placement_officer' || user.role === 'super_admin') && <MetricCard icon={BriefcaseBusiness} tone="blue" label="Active drives" value={String(overview.metrics.activeDrives)} detail="Published to eligible students" onClick={() => setTab('placements')} />}
        {(user.role === 'store_manager' || user.role === 'super_admin') && <MetricCard icon={Package} tone="amber" label="Low stock" value={String(overview.metrics.lowStockProducts)} detail="Products below threshold" onClick={() => setTab('inventory')} />}
        {(user.role === 'store_manager' || user.role === 'super_admin') && <MetricCard icon={ShoppingBag} tone="sage" label="Active reservations" value={String(overview.metrics.pendingStoreOrders)} detail="Awaiting preparation or pickup" onClick={() => setTab('reservations')} />}
        {(user.role === 'store_manager' || user.role === 'super_admin') && <MetricCard icon={Printer} tone="violet" label="Print queue" value={String(overview.metrics.queuedPrintJobs)} detail="Queued or printing" onClick={() => setTab('printing')} />}
      </section>
      <section className="panel operations-panel">
        <div className="operations-tabs"><div className="operations-tab-scroller">{allowedTabs.map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{titleCase(item)}</button>)}</div><label className="search-field compact"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${tab}`} /></label></div>
        {tab === 'admissions' && <><AdmissionsQueue items={overview.admissions.filter((item) => `${item.studentName} ${item.email} ${item.courseName}`.toLowerCase().includes(query.toLowerCase()))} onUpdate={updateAdmission} /><AdmissionIntakeWorkspace /></>}
        {tab === 'placements' && <DrivesTable items={overview.drives.filter((item) => `${item.company} ${item.roleTitle}`.toLowerCase().includes(query.toLowerCase()))} onNotify={setNotificationDrive} />}
        {tab === 'reservations' && <StoreReservationsTable items={overview.storeOrders.filter((item) => `${item.orderNumber} ${item.pickupToken} ${item.studentName} ${item.studentEmail} ${item.items.map((orderItem) => orderItem.productName).join(' ')}`.toLowerCase().includes(query.toLowerCase()))} onUpdate={updateReservation} onCancel={setReservationToCancel} />}
        {tab === 'inventory' && <InventoryTable items={overview.products.filter((item) => `${item.name} ${item.sku}`.toLowerCase().includes(query.toLowerCase()))} onUpdate={setStockProduct} />}
        {tab === 'printing' && <PrintQueue items={overview.printJobs.filter((item) => `${item.originalFilename} ${item.studentName} ${item.pickupToken}`.toLowerCase().includes(query.toLowerCase()))} onUpdate={updateJob} />}
      </section>
      {notificationDrive && <PlacementNotificationDrawer drive={notificationDrive} onClose={() => setNotificationDrive(null)} notify={notify} />}
      {createDriveOpen && <PlacementDriveDialog busy={saving} onClose={() => setCreateDriveOpen(false)} onSave={createPlacementDrive} />}
      {stockProduct && <StockUpdateDialog product={stockProduct} busy={saving} onClose={() => setStockProduct(null)} onSave={updateStock} />}
      {reservationToCancel && <ReservationCancelDialog order={reservationToCancel} busy={saving} onClose={() => setReservationToCancel(null)} onConfirm={() => updateReservation(reservationToCancel, 'cancelled')} />}
    </>
  );
}

function AdmissionsQueue({ items, onUpdate }: { items: Admission[]; onUpdate: (item: Admission, status: AdmissionStatus) => void }) {
  return <div className="admin-table-wrap"><table className="admin-responsive-table"><thead><tr><th>Applicant</th><th>Course</th><th>Academic score</th><th>Submitted</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td data-label="Applicant"><div className="table-person"><Avatar name={item.studentName || 'Student'} compact /><span><strong>{item.studentName}</strong><small>{item.email}</small></span></div></td><td data-label="Course">{item.courseCode}<small className="table-subtext">{item.courseName}</small></td><td data-label="Academic score">{item.aggregatePercentage}%</td><td data-label="Submitted">{formatDate(item.submittedAt)}</td><td data-label="Status"><StatusPill value={item.status} /></td><td data-label="Actions"><div className="table-actions"><button className="approve-button" onClick={() => onUpdate(item, 'approved')}><Check size={15} /> Approve</button><button className="icon-button" onClick={() => onUpdate(item, 'rejected')} aria-label={`Reject ${item.studentName}`}><X size={17} /></button></div></td></tr>)}</tbody></table>{!items.length && <EmptyState icon={UsersRound} title="No matching applications" copy="New and matching admission applications will appear here." />}</div>;
}

function DrivesTable({ items, onNotify }: { items: PlacementDrive[]; onNotify: (drive: PlacementDrive) => void }) {
  return <div className="admin-table-wrap"><table className="admin-responsive-table"><thead><tr><th>Company & role</th><th>Package</th><th>Criteria</th><th>Required skills</th><th>Applicants</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td data-label="Company & role"><strong>{item.company}</strong><small className="table-subtext">{item.roleTitle} · Apply by {formatDate(item.applicationDeadline)}</small></td><td data-label="Package">{item.packageLpa.toFixed(1)} LPA</td><td data-label="Criteria">CGPA ≥ {item.minimumCgpa}<small className="table-subtext">Backlogs ≤ {item.maximumBacklogs} · {item.minimumSkillMatches} skill match{item.minimumSkillMatches === 1 ? '' : 'es'}</small></td><td data-label="Required skills"><div className="skill-chip-row">{item.requiredSkills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div>{item.allowSkillException && <small className="table-subtext">Skill exception up to {item.skillExceptionCgpaDelta.toFixed(2)} CGPA</small>}</td><td data-label="Applicants"><strong>{item.applicationCount || 0}</strong></td><td data-label="Actions"><button className="primary-button notify-drive-button" onClick={() => onNotify(item)}><Bell size={15} /> Notify students</button></td></tr>)}</tbody></table>{!items.length && <EmptyState icon={BriefcaseBusiness} title="No matching drives" copy="Published placement drives will appear here." />}</div>;
}

function PlacementDriveDialog({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (input: CreatePlacementDriveInput) => void }) {
  const dateAfter = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const departmentOptions = ['Computer Science & Engineering', 'Electronics & Communication', 'Mechanical Engineering'];
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [packageLpa, setPackageLpa] = useState('6');
  const [minimumCgpa, setMinimumCgpa] = useState('7');
  const [maximumBacklogs, setMaximumBacklogs] = useState('0');
  const [departments, setDepartments] = useState<string[]>([departmentOptions[0]]);
  const [skillsText, setSkillsText] = useState('');
  const [minimumSkillMatches, setMinimumSkillMatches] = useState('1');
  const [allowSkillException, setAllowSkillException] = useState(false);
  const [skillExceptionCgpaDelta, setSkillExceptionCgpaDelta] = useState('0.5');
  const [applicationDeadline, setApplicationDeadline] = useState(dateAfter(14));
  const [driveDate, setDriveDate] = useState(dateAfter(21));
  const [error, setError] = useState('');

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [busy, onClose]);

  const toggleDepartment = (department: string) => setDepartments((current) => current.includes(department) ? current.filter((item) => item !== department) : [...current, department]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const requiredSkills = [...new Set(skillsText.split(',').map((skill) => skill.trim()).filter(Boolean))];
    const packageValue = Number(packageLpa);
    const cgpaValue = Number(minimumCgpa);
    const backlogValue = Number(maximumBacklogs);
    const matchValue = Number(minimumSkillMatches);
    const exceptionValue = Number(skillExceptionCgpaDelta);
    if (!departments.length) return setError('Select at least one eligible department.');
    if (!requiredSkills.length) return setError('Add at least one required skill.');
    if (!Number.isFinite(packageValue) || packageValue <= 0) return setError('Enter a valid package in LPA.');
    if (cgpaValue < 0 || cgpaValue > 10) return setError('CGPA must be between 0 and 10.');
    if (!Number.isInteger(backlogValue) || backlogValue < 0) return setError('Maximum backlogs must be a whole number of zero or more.');
    if (!Number.isInteger(matchValue) || matchValue < 1 || matchValue > requiredSkills.length) return setError(`Required skill matches must be between 1 and ${requiredSkills.length}.`);
    if (allowSkillException && (!Number.isFinite(exceptionValue) || exceptionValue <= 0 || exceptionValue > 0.5)) return setError('The skill exception may relax CGPA by at most 0.50.');
    if (new Date(driveDate) <= new Date(applicationDeadline)) return setError('Drive date must be after the application deadline.');
    setError('');
    onSave({
      company: company.trim(), roleTitle: roleTitle.trim(), description: description.trim(), location: location.trim(), employmentType,
      packageLpa: packageValue, minimumCgpa: cgpaValue, maximumBacklogs: backlogValue, eligibleDepartments: departments,
      requiredSkills, minimumSkillMatches: matchValue, allowSkillException,
      skillExceptionCgpaDelta: allowSkillException ? exceptionValue : 0,
      applicationDeadline: new Date(`${applicationDeadline}T23:59:00`).toISOString(),
      driveDate: new Date(`${driveDate}T09:00:00`).toISOString(),
    });
  };

  return <><button className="dialog-scrim" onClick={busy ? undefined : onClose} aria-label="Close company drive form" /><form className="placement-drive-dialog" role="dialog" aria-modal="true" aria-labelledby="create-drive-title" onSubmit={submit}>
    <div className="dialog-header"><span className="dialog-icon"><Building2 /></span><div><span className="eyebrow">Placement opportunity</span><h2 id="create-drive-title">Add a company drive</h2></div><button type="button" className="icon-button" onClick={onClose} disabled={busy} aria-label="Close"><X /></button></div>
    <div className="drive-form-body">
      <section className="drive-form-section"><div className="form-section-heading"><strong>Company and role</strong><span>What opportunity should students see?</span></div><div className="drive-form-grid"><label><span>Company</span><input value={company} onChange={(event) => setCompany(event.target.value)} minLength={2} maxLength={120} placeholder="e.g. Infosys" required autoFocus /></label><label><span>Role title</span><input value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} minLength={2} maxLength={120} placeholder="e.g. Systems Engineer" required /></label><label><span>Location</span><input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={120} placeholder="e.g. Bengaluru / Hybrid" required /></label><label><span>Employment type</span><select value={employmentType} onChange={(event) => setEmploymentType(event.target.value)}><option>Full-time</option><option>Internship</option><option>Internship + PPO</option></select></label><label><span>Package (LPA)</span><input type="number" min="0.1" max="100" step="0.1" value={packageLpa} onChange={(event) => setPackageLpa(event.target.value)} required /></label><label className="full-field"><span>Description</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} minLength={10} maxLength={800} rows={3} placeholder="Describe the role, team, and opportunity." required /></label></div></section>
      <section className="drive-form-section"><div className="form-section-heading"><strong>Eligibility rules</strong><span>These rules are re-checked before every notification.</span></div><div className="drive-form-grid"><label><span>Minimum CGPA</span><input type="number" min="0" max="10" step="0.01" value={minimumCgpa} onChange={(event) => setMinimumCgpa(event.target.value)} required /></label><label><span>Maximum active backlogs</span><input type="number" min="0" max="20" step="1" value={maximumBacklogs} onChange={(event) => setMaximumBacklogs(event.target.value)} required /></label><fieldset className="full-field department-fieldset"><legend>Eligible departments</legend><div className="department-options">{departmentOptions.map((department) => <label key={department} className={departments.includes(department) ? 'selected' : ''}><input type="checkbox" checked={departments.includes(department)} onChange={() => toggleDepartment(department)} /><span>{department}</span></label>)}</div></fieldset><label className="full-field"><span>Required skills <small>Comma separated</small></span><input value={skillsText} onChange={(event) => setSkillsText(event.target.value)} placeholder="React, Node.js, SQL" required /></label><label><span>Minimum skill matches</span><input type="number" min="1" step="1" value={minimumSkillMatches} onChange={(event) => setMinimumSkillMatches(event.target.value)} required /></label><label className="exception-toggle"><input type="checkbox" checked={allowSkillException} onChange={(event) => setAllowSkillException(event.target.checked)} /><span><strong>Allow skill exception</strong><small>Only CGPA can be relaxed; department and backlog rules remain mandatory.</small></span></label>{allowSkillException && <label><span>Maximum CGPA relaxation</span><input type="number" min="0.01" max="0.5" step="0.05" value={skillExceptionCgpaDelta} onChange={(event) => setSkillExceptionCgpaDelta(event.target.value)} required /></label>}</div></section>
      <section className="drive-form-section"><div className="form-section-heading"><strong>Schedule</strong><span>Set the application window and campus drive date.</span></div><div className="drive-form-grid"><label><span>Application deadline</span><input type="date" min={dateAfter(1)} value={applicationDeadline} onChange={(event) => setApplicationDeadline(event.target.value)} required /></label><label><span>Drive date</span><input type="date" min={applicationDeadline} value={driveDate} onChange={(event) => setDriveDate(event.target.value)} required /></label></div></section>
      {error && <p className="drive-form-error" role="alert">{error}</p>}
    </div>
    <div className="dialog-footer drive-dialog-footer"><span><ShieldCheck size={15} /> Published drives are visible to eligible students immediately.</span><div><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancel</button><button className="primary-button" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16} /> Publishing</> : <><Building2 size={16} /> Publish drive</>}</button></div></div>
  </form></>;
}

function PlacementNotificationDrawer({ drive, onClose, notify }: { drive: PlacementDrive; onClose: () => void; notify: (message: string, tone?: 'success' | 'error') => void }) {
  const [audience, setAudience] = useState<PlacementAudience | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | CandidateEligibilityStatus>('all');
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState(`${drive.company}: ${drive.roleTitle} drive`);
  const [message, setMessage] = useState(`You match the verified eligibility criteria for ${drive.company}'s ${drive.roleTitle} placement drive. Apply by ${formatDate(drive.applicationDeadline)}.`);
  const [busy, setBusy] = useState(false);

  const loadAudience = useCallback(async () => {
    const data = await api.getPlacementAudience(drive.id);
    setAudience(data);
    setSelected(new Set(data.candidates.filter((candidate) => candidate.eligibility.status === 'eligible' && !candidate.notified).map((candidate) => candidate.id)));
  }, [drive.id]);

  useEffect(() => { loadAudience().catch((error) => notify(error instanceof Error ? error.message : 'Could not load candidates.', 'error')); }, [loadAudience, notify]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const toggle = (candidate: PlacementCandidate) => {
    if (candidate.notified || candidate.eligibility.status === 'ineligible') return;
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(candidate.id)) next.delete(candidate.id); else next.add(candidate.id);
      return next;
    });
  };

  const selectStatus = (status: 'eligible' | 'skill_exception') => {
    if (!audience) return;
    setSelected((current) => {
      const next = new Set(current);
      audience.candidates.filter((candidate) => candidate.eligibility.status === status && !candidate.notified).forEach((candidate) => next.add(candidate.id));
      return next;
    });
  };

  const visibleCandidates = (audience?.candidates || []).filter((candidate) => {
    const matchesFilter = filter === 'all' || candidate.eligibility.status === filter;
    const matchesQuery = `${candidate.fullName} ${candidate.admissionNumber} ${candidate.skills.join(' ')}`.toLowerCase().includes(query.toLowerCase());
    return matchesFilter && matchesQuery;
  });

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected.size) return notify('Select at least one eligible student.', 'error');
    setBusy(true);
    try {
      const result = await api.sendPlacementNotifications(drive.id, { studentIds: [...selected], title: title.trim(), message: message.trim() });
      notify(`Notification sent to ${result.sentCount} student${result.sentCount === 1 ? '' : 's'}${result.skipped.length ? `; ${result.skipped.length} skipped after re-checking eligibility` : ''}.`);
      await loadAudience();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not send the notifications.', 'error');
    } finally { setBusy(false); }
  };

  return <><button className="drawer-scrim" onClick={onClose} aria-label="Close placement notification composer" /><aside className="placement-notify-drawer" role="dialog" aria-modal="true" aria-labelledby="placement-notify-title">
    <div className="drawer-header"><div><span className="eyebrow">Placement audience</span><h2 id="placement-notify-title">Notify matched students</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X /></button></div>
    {!audience ? <ContentLoader /> : <form className="placement-notify-form" onSubmit={send}>
      <div className="drive-audience-header"><CompanyMark company={drive.company} /><div><small>{drive.company}</small><h3>{drive.roleTitle}</h3><p>CGPA ≥ {drive.minimumCgpa} · Backlogs ≤ {drive.maximumBacklogs} · {drive.minimumSkillMatches} of {drive.requiredSkills.length} skills</p></div></div>
      <div className="audience-summary" aria-label="Candidate counts">
        <button type="button" className={filter === 'eligible' ? 'active' : ''} onClick={() => setFilter(filter === 'eligible' ? 'all' : 'eligible')}><strong>{audience.counts.eligible}</strong><span>Standard eligible</span></button>
        <button type="button" className={`exception ${filter === 'skill_exception' ? 'active' : ''}`} onClick={() => setFilter(filter === 'skill_exception' ? 'all' : 'skill_exception')}><strong>{audience.counts.skillExceptions}</strong><span>Skill exceptions</span></button>
        <button type="button" className={filter === 'ineligible' ? 'active' : ''} onClick={() => setFilter(filter === 'ineligible' ? 'all' : 'ineligible')}><strong>{audience.counts.ineligible}</strong><span>Ineligible</span></button>
      </div>
      <div className="exception-policy"><AlertTriangle size={17} /><div><strong>Skill exception policy</strong><p>Only CGPA may be relaxed by up to {drive.skillExceptionCgpaDelta.toFixed(2)}. Department and backlog rules still apply, and every required skill must be verified.</p></div></div>
      <div className="audience-tools"><label className="search-field compact"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search students or skills" /></label><div><button type="button" onClick={() => selectStatus('eligible')}>Select standard</button>{audience.counts.skillExceptions > 0 && <button type="button" className="exception-action" onClick={() => selectStatus('skill_exception')}>Include exceptions</button>}</div></div>
      <div className="candidate-list">
        {visibleCandidates.map((candidate) => <CandidateRow key={candidate.id} candidate={candidate} selected={selected.has(candidate.id)} onToggle={() => toggle(candidate)} />)}
        {!visibleCandidates.length && <EmptyState icon={UsersRound} title="No students in this view" copy="Change the filter or search term to see more candidates." />}
      </div>
      <div className="notification-composer"><label><span>Notification title</span><input value={title} onChange={(event) => setTitle(event.target.value)} minLength={3} maxLength={120} required /></label><label><span>Message</span><textarea value={message} onChange={(event) => setMessage(event.target.value)} minLength={10} maxLength={500} rows={3} required /></label></div>
      <div className="composer-footer"><span><ShieldCheck size={16} /> Eligibility is checked again before delivery</span><button className="primary-button" disabled={busy || !selected.size}>{busy ? <><LoaderCircle className="spin" size={17} /> Re-checking</> : <><Send size={17} /> Send to {selected.size} student{selected.size === 1 ? '' : 's'}</>}</button></div>
    </form>}
  </aside></>;
}

function CandidateRow({ candidate, selected, onToggle }: { candidate: PlacementCandidate; selected: boolean; onToggle: () => void }) {
  const status = candidate.eligibility.status;
  const disabled = status === 'ineligible' || candidate.notified;
  return <label className={`candidate-row ${selected ? 'selected' : ''}`} data-status={status}>
    <input type="checkbox" checked={selected} disabled={disabled} onChange={onToggle} />
    <Avatar name={candidate.fullName} compact />
    <span className="candidate-main"><strong>{candidate.fullName}</strong><small>{candidate.admissionNumber} · {candidate.department}</small><span className="candidate-skills">{candidate.eligibility.matchedSkills.map((skill) => <i key={skill}>{skill}</i>)}{candidate.eligibility.missingSkills.map((skill) => <i className="missing" key={skill}>{skill}</i>)}</span></span>
    <span className="candidate-score"><strong>{candidate.cgpa.toFixed(2)}</strong><small>CGPA · {candidate.activeBacklogs} backlog{candidate.activeBacklogs === 1 ? '' : 's'}</small></span>
    <span className="candidate-decision">{candidate.notified ? <StatusPill value="notified" /> : status === 'eligible' ? <span className="decision-standard"><CheckCircle2 size={15} /> Eligible</span> : status === 'skill_exception' ? <span className="decision-exception"><Sparkles size={15} /> Skill exception</span> : <span className="decision-ineligible"><X size={15} /> Ineligible</span>}<small>{candidate.eligibility.reasons[0]}</small></span>
  </label>;
}

function InventoryTable({ items, onUpdate }: { items: Product[]; onUpdate: (item: Product) => void }) {
  return <div className="admin-table-wrap"><table className="admin-responsive-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Available stock</th><th>Stock health</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td data-label="Product"><strong>{item.name}</strong><small className="table-subtext">{item.sku}</small></td><td data-label="Category">{item.category}</td><td data-label="Price">{formatCurrency(item.price)}</td><td data-label="Available stock"><strong>{item.stock}</strong> units</td><td data-label="Stock health"><StatusPill value={item.stock <= item.lowStockThreshold ? 'low_stock' : 'healthy'} /></td><td data-label="Actions"><button className="secondary-button small" onClick={() => onUpdate(item)}>Update stock</button></td></tr>)}</tbody></table>{!items.length && <EmptyState icon={Package} title="No matching products" copy="Try a different product name, SKU, or category." />}</div>;
}

function StoreReservationsTable({ items, onUpdate, onCancel }: { items: StoreOrder[]; onUpdate: (item: StoreOrder, status: StoreOrderActionStatus) => void; onCancel: (item: StoreOrder) => void }) {
  const nextAction: Partial<Record<StoreOrderStatus, { status: StoreOrderActionStatus; label: string }>> = {
    pending_payment: { status: 'confirmed', label: 'Accept reservation' },
    confirmed: { status: 'ready', label: 'Mark ready' },
    ready: { status: 'completed', label: 'Complete pickup' },
  };
  return <div className="admin-table-wrap"><table className="admin-responsive-table"><thead><tr><th>Reservation</th><th>Student</th><th>Reserved items</th><th>Payment</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map((item) => { const action = nextAction[item.status]; return <tr key={item.id}><td data-label="Reservation"><strong className="pickup-token-large">{item.pickupToken}</strong><small className="table-subtext">{item.orderNumber} · {formatDate(item.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></td><td data-label="Student"><div className="table-person"><Avatar name={item.studentName || 'Student'} compact /><span><strong>{item.studentName || 'Student'}</strong><small>{item.studentEmail || item.studentId}</small></span></div></td><td data-label="Reserved items"><div className="reservation-items">{item.items.map((orderItem) => <span key={`${item.id}-${orderItem.productName}`}>{orderItem.quantity}× {orderItem.productName}</span>)}</div></td><td data-label="Payment"><strong>{formatCurrency(item.totalAmount)}</strong><small className="table-subtext">Pay at counter</small></td><td data-label="Status"><StatusPill value={item.status} /></td><td data-label="Actions"><div className="table-actions">{action && <button className="primary-button reservation-action" onClick={() => onUpdate(item, action.status)}>{action.label}</button>}{!['completed', 'cancelled'].includes(item.status) && <button className="icon-button cancel-reservation" onClick={() => onCancel(item)} aria-label={`Cancel reservation ${item.orderNumber}`}><X size={16} /></button>}</div></td></tr>; })}</tbody></table>{!items.length && <EmptyState icon={ShoppingBag} title="No matching reservations" copy="Student reservations will appear here as soon as they are placed." />}</div>;
}

function StockUpdateDialog({ product, busy, onClose, onSave }: { product: Product; busy: boolean; onClose: () => void; onSave: (stock: number) => void }) {
  const [value, setValue] = useState(String(product.stock));
  const stock = Number(value);
  const valid = Number.isInteger(stock) && stock >= 0;
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [busy, onClose]);
  return <><button className="dialog-scrim" onClick={busy ? undefined : onClose} aria-label="Close stock editor" /><form className="stock-dialog" role="dialog" aria-modal="true" aria-labelledby="stock-dialog-title" onSubmit={(event) => { event.preventDefault(); if (valid) onSave(stock); }}>
    <div className="dialog-header"><span className="dialog-icon"><Package /></span><div><span className="eyebrow">Inventory control</span><h2 id="stock-dialog-title">Update available stock</h2></div><button type="button" className="icon-button" onClick={onClose} disabled={busy} aria-label="Close"><X /></button></div>
    <div className="stock-dialog-body"><div className="stock-product"><div><strong>{product.name}</strong><small>{product.sku} · {product.category}</small></div><StatusPill value={product.stock <= product.lowStockThreshold ? 'low_stock' : 'healthy'} /></div><label htmlFor="stock-quantity"><span>Available units</span><input id="stock-quantity" type="number" inputMode="numeric" min="0" step="1" value={value} onChange={(event) => setValue(event.target.value)} autoFocus aria-invalid={!valid} /><small>Current stock: {product.stock} · Low-stock threshold: {product.lowStockThreshold}</small></label>{!valid && <p className="dialog-error">Enter a whole number of zero or more.</p>}<div className="stock-preview"><span>After update</span><strong>{valid ? `${stock} units` : '—'}</strong><small>{valid && stock <= product.lowStockThreshold ? 'This item will remain flagged as low stock.' : 'This item will be marked healthy.'}</small></div></div>
    <div className="dialog-footer"><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancel</button><button className="primary-button" disabled={!valid || busy}>{busy ? <><LoaderCircle className="spin" size={16} /> Saving</> : 'Save stock'}</button></div>
  </form></>;
}

function ReservationCancelDialog({ order, busy, onClose, onConfirm }: { order: StoreOrder; busy: boolean; onClose: () => void; onConfirm: () => void }) {
  return <><button className="dialog-scrim" onClick={busy ? undefined : onClose} aria-label="Close cancellation confirmation" /><section className="stock-dialog compact-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cancel-reservation-title">
    <div className="dialog-header"><span className="dialog-icon warning"><AlertTriangle /></span><div><span className="eyebrow">Release reserved stock</span><h2 id="cancel-reservation-title">Cancel {order.orderNumber}?</h2></div><button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close"><X /></button></div>
    <div className="stock-dialog-body"><p className="dialog-copy">This cancels {order.studentName}'s reservation and returns every reserved item to available inventory exactly once.</p><div className="cancel-order-summary"><strong>{order.pickupToken}</strong><span>{order.items.map((item) => `${item.quantity}× ${item.productName}`).join(' · ')}</span></div></div>
    <div className="dialog-footer"><button className="secondary-button" onClick={onClose} disabled={busy}>Keep reservation</button><button className="danger-button" onClick={onConfirm} disabled={busy}>{busy ? <><LoaderCircle className="spin" size={16} /> Cancelling</> : 'Cancel reservation'}</button></div>
  </section></>;
}

function PrintQueue({ items, onUpdate }: { items: PrintJob[]; onUpdate: (item: PrintJob, status: string) => void }) {
  return <div className="admin-table-wrap"><table className="admin-responsive-table"><thead><tr><th>Job</th><th>Student</th><th>Print details</th><th>Amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td data-label="Job"><div className="table-document"><FileText size={18} /><span><strong>{item.originalFilename}</strong><small>{item.jobNumber} · {item.pickupToken}</small></span></div></td><td data-label="Student">{item.studentName}</td><td data-label="Print details">{item.pageCount} pages × {item.copies}<small className="table-subtext">{item.color ? 'Color' : 'B&W'} · {item.duplex ? 'Duplex' : 'Single side'}</small></td><td data-label="Amount">{formatCurrency(item.amount)}</td><td data-label="Status"><StatusPill value={item.status} /></td><td data-label="Actions"><button className="secondary-button small" onClick={() => onUpdate(item, item.status === 'queued' ? 'printing' : item.status === 'printing' ? 'ready' : 'collected')} disabled={item.status === 'collected'}>{item.status === 'queued' ? 'Start printing' : item.status === 'printing' ? 'Mark ready' : item.status === 'ready' ? 'Collected' : 'Complete'}</button></td></tr>)}</tbody></table>{!items.length && <EmptyState icon={Printer} title="No matching print jobs" copy="Queued student print jobs will appear here." />}</div>;
}

function NotificationsDrawer({ notifications, onClose, onRead }: { notifications: Notification[]; onClose: () => void; onRead: (id: string) => void }) {
  return <><button className="drawer-scrim" onClick={onClose} aria-label="Close notifications" /><aside className="notification-drawer"><div className="drawer-header"><div><span className="eyebrow">Inbox</span><h2>Notifications</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X /></button></div><div className="notification-list">{notifications.map((item) => <button key={item.id} className={`notification-item ${item.isRead ? '' : 'unread'}`} onClick={() => onRead(item.id)}><span className={`notification-kind ${item.kind}`}><Bell size={17} /></span><div><strong>{item.title}</strong><p>{item.message}</p><small>{formatDate(item.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div>{!item.isRead && <i />}</button>)}</div></aside></>;
}

function CartDrawer({ products, cart, total, busy, onClose, onChange, onCheckout }: { products: Product[]; cart: Record<string, number>; total: number; busy: boolean; onClose: () => void; onChange: (id: string, amount: number) => void; onCheckout: () => void }) {
  const entries = Object.entries(cart);
  return <><button className="drawer-scrim" onClick={onClose} aria-label="Close cart" /><aside className="cart-drawer"><div className="drawer-header"><div><span className="eyebrow">Campus store</span><h2>Your cart</h2></div><button className="icon-button" onClick={onClose}><X /></button></div>{entries.length ? <><div className="cart-items">{entries.map(([id, quantity]) => { const product = products.find((item) => item.id === id)!; return <div className="cart-item" key={id}><span className="cart-item-icon"><Package /></span><div><strong>{product.name}</strong><small>{formatCurrency(product.price)} each</small><QuantityControl value={quantity} onMinus={() => onChange(id, -1)} onPlus={() => onChange(id, 1)} disabled={quantity >= product.stock} /></div><b>{formatCurrency(product.price * quantity)}</b></div>; })}</div><div className="cart-summary"><div><span>Subtotal</span><strong>{formatCurrency(total)}</strong></div><div><span>Payment method</span><strong>Campus counter</strong></div><p><ShieldCheck size={16} /> No online payment is required. Pay when you collect.</p><button className="primary-button checkout-button" onClick={onCheckout} disabled={busy}>{busy ? 'Creating order…' : <>Reserve order <ChevronRight size={17} /></>}</button></div></> : <EmptyState icon={ShoppingBag} title="Your cart is empty" copy="Add an item from the campus store to get started." />}</aside></>;
}

function QuantityControl({ value, onMinus, onPlus, disabled }: { value: number; onMinus: () => void; onPlus: () => void; disabled: boolean }) {
  return <div className="quantity-control"><button onClick={onMinus} aria-label="Decrease quantity"><Minus size={14} /></button><span>{value}</span><button onClick={onPlus} disabled={disabled} aria-label="Increase quantity">+</button></div>;
}

function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return <header className="page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions && <div className="page-actions">{actions}</div>}</header>;
}

function MetricCard({ icon: Icon, tone, label, value, detail, onClick }: { icon: LucideIcon; tone: string; label: string; value: string; detail: string; onClick?: () => void }) {
  return <button className="metric-card" onClick={onClick}><span className={`metric-icon ${tone}`}><Icon size={21} /></span><span className="metric-copy"><small>{label}</small><strong>{value}</strong><span>{detail}</span></span>{onClick && <ChevronRight className="metric-arrow" size={18} />}</button>;
}

function PanelHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return <div className="panel-header"><h2>{title}</h2>{action && (onAction ? <button onClick={onAction}>{action}<ChevronRight size={16} /></button> : <span>{action}</span>)}</div>;
}

function DriveMini({ drive }: { drive: PlacementDrive }) {
  return <div className="drive-mini"><CompanyMark company={drive.company} compact /><div><strong>{drive.company}</strong><span>{drive.roleTitle}</span><small><CalendarDays size={13} /> {formatDate(drive.applicationDeadline, { day: 'numeric', month: 'short' })}</small></div><StatusPill value={drive.applied ? 'applied' : 'eligible'} /></div>;
}

function CompanyMark({ company, compact = false }: { company: string; compact?: boolean }) {
  return <span className={`company-mark ${compact ? 'compact' : ''}`}>{company.split(' ').map((word) => word[0]).slice(0, 2).join('')}</span>;
}

function UpdateItem({ item }: { item: Notification }) {
  return <div className={`update-item ${item.isRead ? '' : 'unread'}`}><span className={`update-icon ${item.kind}`}><Bell size={17} /></span><div><strong>{item.title}</strong><p>{item.message}</p><small>{formatDate(item.createdAt, { day: 'numeric', month: 'short' })}</small></div></div>;
}

function Detail({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={wide ? 'wide' : ''}><small>{label}</small><strong>{value}</strong></div>;
}

function StatusPill({ value }: { value: string }) {
  const positive = ['approved', 'verified', 'eligible', 'applied', 'ready', 'healthy', 'published', 'completed', 'collected'].includes(value);
  const warning = ['under_review', 'submitted', 'queued', 'printing', 'pending_payment', 'low_stock'].includes(value);
  return <span className={`status-pill ${positive ? 'positive' : warning ? 'warning' : 'neutral'}`}><i />{storeStatusLabel(value)}</span>;
}

function Avatar({ name, imageUrl, compact = false, large = false }: { name: string; imageUrl?: string; compact?: boolean; large?: boolean }) {
  return <span className={`avatar ${compact ? 'compact' : ''} ${large ? 'large' : ''}`} aria-hidden="true"><span>{initials(name)}</span>{imageUrl && <img src={imageUrl} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}</span>;
}

function BrandMark() {
  return <span className="brand-mark"><GraduationCap size={22} /></span>;
}

function EmptyState({ icon: Icon, title, copy }: { icon: LucideIcon; title: string; copy: string }) {
  return <div className="empty-state"><span><Icon /></span><h3>{title}</h3><p>{copy}</p></div>;
}

function ContentLoader() {
  return <div className="content-loader"><LoaderCircle className="spin" /><span>Loading your workspace…</span></div>;
}

function FullScreenLoader({ label }: { label: string }) {
  return <div className="full-loader"><BrandMark /><LoaderCircle className="spin" /><span>{label}</span></div>;
}

export default App;
