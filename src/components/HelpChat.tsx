import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Bot, MessageCircleQuestion, Send, Sparkles, UserRound, X } from 'lucide-react';
import type { User, UserRole } from '../types';
import './help-chat.css';

type HelpChatProps = {
  user: User;
  onClose: () => void;
};

type ChatMessage = {
  id: number;
  author: 'assistant' | 'user';
  text: string;
};

const quickQuestions: Record<UserRole, string[]> = {
  student: [
    'How do I check my admission?',
    'Am I eligible for a placement?',
    'How do store reservations work?',
    'How do I submit a print job?',
  ],
  admission_admin: [
    'How do I review an admission?',
    'How do I verify documents?',
    'How do I update an application?',
    'What can admissions staff manage?',
  ],
  placement_officer: [
    'How do I add a company drive?',
    'How is eligibility calculated?',
    'How do I notify eligible students?',
    'How do I review applicants?',
  ],
  store_manager: [
    'How do I manage reservations?',
    'How do I update inventory?',
    'How do I manage print jobs?',
    'How do pickup tokens work?',
  ],
  super_admin: [
    'How do I manage admissions?',
    'How do I create placement drives?',
    'How do I manage store inventory?',
    'How do I manage printing?',
  ],
};

const greetingFor = (user: User) => {
  const firstName = user.fullName.trim().split(/\s+/)[0] || 'there';

  switch (user.role) {
    case 'student':
      return (user.semester ?? 0) >= 5
        ? `Hi, ${firstName}! I can help with admissions, placements, store orders, and printing. What would you like to know?`
        : `Hi, ${firstName}! I can help with admissions, store orders, and printing. Placement services begin in semester 5.`;
    case 'admission_admin':
      return `Hi, ${firstName}! I can guide you through admission reviews, document checks, and application updates.`;
    case 'placement_officer':
      return `Hi, ${firstName}! I can help you create company drives, set eligibility, review candidates, and send notifications.`;
    case 'store_manager':
      return `Hi, ${firstName}! I can help with store reservations, inventory, pickup tokens, and the print queue.`;
    case 'super_admin':
      return `Hi, ${firstName}! I can guide you across admissions, placements, store operations, printing, and administration.`;
  }
};

const includesAny = (value: string, terms: string[]) => terms.some((term) => value.includes(term));

const studentReply = (question: string, semester = 0) => {
  if (includesAny(question, ['admission', 'application', 'document', 'guardian', 'qualification', 'fee'])) {
    return 'Open Admission to view your application status, course details, document checks, and reviewer notes. Complete any missing fields before submitting changes.';
  }

  if (includesAny(question, ['placement', 'drive', 'job', 'company', 'eligible', 'eligibility', 'cgpa', 'backlog', 'skill', 'apply'])) {
    if (semester < 5) return 'Placement services and notifications become available from semester 5. They will not appear in your portal before then.';
    return 'Open Placements to see matched drives. Eligibility uses your department, CGPA, active backlogs, and skills; eligible drives show an Apply action before the deadline.';
  }

  if (includesAny(question, ['store', 'order', 'cart', 'reserve', 'reservation', 'stock', 'pickup', 'token', 'product'])) {
    return 'In Campus store, add in-stock items to your cart and confirm the reservation. Track its status and show the pickup token when your order is ready.';
  }

  if (includesAny(question, ['print', 'pdf', 'page', 'copies', 'copy', 'duplex', 'colour', 'color', 'paper'])) {
    return 'Open Print center, upload a PDF, choose copies, colour, duplex, and paper size, then submit. Use the generated token to collect the finished job.';
  }

  if (includesAny(question, ['admin', 'approve', 'manage', 'inventory'])) {
    return 'Administrative actions are available only to authorised campus staff. Contact the relevant office if you need a record changed.';
  }

  return semester >= 5
    ? 'I can help with your admission, placement eligibility and applications, store reservations, or print jobs. Try one of the suggested questions below.'
    : 'I can help with your admission, store reservations, or print jobs. Placement services begin in semester 5.';
};

const staffReply = (question: string, role: UserRole) => {
  const canManageAdmissions = role === 'admission_admin' || role === 'super_admin';
  const canManagePlacements = role === 'placement_officer' || role === 'super_admin';
  const canManageStoreAndPrint = role === 'store_manager' || role === 'super_admin';

  if (includesAny(question, ['admission', 'application', 'document', 'review', 'approve', 'reject'])) {
    return canManageAdmissions
      ? 'In Operations, open Admissions, select an application, verify its documents and details, add reviewer notes, then approve or reject it when the review is complete.'
      : 'Admission reviews are handled by admissions staff or a super admin. Your Operations workspace shows the tools assigned to your role.';
  }

  if (includesAny(question, ['company', 'create drive', 'add a drive', 'new drive', 'placement drive'])) {
    return canManagePlacements
      ? 'Open Operations, choose Placements, then Create drive. Add the company, role, package, location, criteria, skills, application deadline, and drive date before publishing.'
      : 'Placement drive creation is available to placement officers and super admins.';
  }

  if (includesAny(question, ['eligible', 'eligibility', 'cgpa', 'backlog', 'department', 'skill', 'audience', 'candidate'])) {
    return canManagePlacements
      ? 'Drive eligibility checks department, minimum CGPA, maximum active backlogs, and required skill matches. Preview the candidate audience before notifying students.'
      : 'Placement eligibility is configured by placement officers or a super admin.';
  }

  if (includesAny(question, ['notify', 'notification', 'applicant', 'students'])) {
    return canManagePlacements
      ? 'Open a placement drive, review its eligible audience, select the intended candidates, and send the notification. Already-notified students are identified in the list.'
      : 'Placement notifications are managed by placement officers or a super admin.';
  }

  if (includesAny(question, ['inventory', 'stock', 'product', 'low stock'])) {
    return canManageStoreAndPrint
      ? 'Open Operations and select Store. Find the product, update its stock quantity, and save; low-stock items are highlighted in the overview.'
      : 'Inventory updates are available to store managers and super admins.';
  }

  if (includesAny(question, ['reservation', 'store order', 'order', 'pickup', 'token'])) {
    return canManageStoreAndPrint
      ? 'In Store operations, open the reservation and move it through confirmed, ready, and completed as it is prepared and collected. Match the pickup token before handover.'
      : 'Store reservations are managed by store managers and super admins.';
  }

  if (includesAny(question, ['print', 'pdf', 'queue', 'copies', 'duplex'])) {
    return canManageStoreAndPrint
      ? 'Open Print operations to review queued jobs, their PDF settings, page count, and pickup token. Update the job status as it moves through printing and collection.'
      : 'The print queue is available to store managers and super admins.';
  }

  if (includesAny(question, ['admin', 'permission', 'access', 'manage'])) {
    return role === 'super_admin'
      ? 'Your super admin workspace covers admissions, placements, store inventory and reservations, and printing. Use the Operations tabs to switch services.'
      : 'Your workspace only exposes actions authorised for your role. Ask a super admin if you need broader access.';
  }

  return 'I can explain the workflows available in your Operations workspace. Ask about admissions, placement drives and eligibility, store reservations and inventory, or printing.';
};

const replyFor = (question: string, user: User) => {
  const normalized = question.toLocaleLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

  if (includesAny(normalized, ['hello', 'hi ', 'hey', 'good morning', 'good afternoon']) || normalized === 'hi') {
    return 'Hello! Choose a suggested question or tell me which CampusConnect service you need help with.';
  }

  return user.role === 'student' ? studentReply(normalized, user.semester) : staffReply(normalized, user.role);
};

export function HelpChat({ user, onClose }: HelpChatProps) {
  const suggestedQuestions = user.role === 'student' && (user.semester ?? 0) < 5
    ? quickQuestions.student.filter((question) => !question.toLowerCase().includes('placement'))
    : quickQuestions[user.role];
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, author: 'assistant', text: greetingFor(user) },
  ]);
  const [draft, setDraft] = useState('');
  const nextMessageId = useRef(1);
  const dialogRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);

  useEffect(() => {
    const handleDialogKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleDialogKeys);
    return () => window.removeEventListener('keydown', handleDialogKeys);
  }, [onClose]);

  const ask = (question: string) => {
    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;

    const userMessage: ChatMessage = {
      id: nextMessageId.current++,
      author: 'user',
      text: cleanQuestion,
    };
    const assistantMessage: ChatMessage = {
      id: nextMessageId.current++,
      author: 'assistant',
      text: replyFor(cleanQuestion, user),
    };

    setMessages((current) => [...current, userMessage, assistantMessage]);
    setDraft('');
    inputRef.current?.focus();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    ask(draft);
  };

  return (
    <div className="help-chat-layer">
      <button className="help-chat-backdrop" type="button" onClick={onClose} aria-label="Close campus help" tabIndex={-1} />
      <section ref={dialogRef} className="help-chat" role="dialog" aria-modal="true" aria-labelledby="help-chat-title" aria-describedby="help-chat-description">
        <header className="help-chat__header">
          <span className="help-chat__brand" aria-hidden="true"><MessageCircleQuestion size={21} /></span>
          <div>
            <div className="help-chat__title-row">
              <h2 id="help-chat-title">Campus Guide</h2>
              <span className="help-chat__status"><i /> Ready</span>
            </div>
            <p id="help-chat-description">Instant help for your CampusConnect workspace</p>
          </div>
          <button className="help-chat__close" type="button" onClick={onClose} aria-label="Close help chat">
            <X size={19} />
          </button>
        </header>

        <div className="help-chat__messages" role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversation">
          <div className="help-chat__welcome-label"><Sparkles size={13} /> CampusConnect help</div>
          {messages.map((message) => (
            <div className={`help-chat__message help-chat__message--${message.author}`} key={message.id}>
              <span className="help-chat__avatar" aria-hidden="true">
                {message.author === 'assistant' ? <Bot size={15} /> : <UserRound size={15} />}
              </span>
              <div>
                <span className="help-chat__sr-only">{message.author === 'assistant' ? 'Campus Guide' : 'You'}: </span>
                {message.text}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        <div className="help-chat__suggestions" aria-label="Suggested questions">
          <span>Popular questions</span>
          <div>
            {suggestedQuestions.map((question) => (
              <button type="button" key={question} onClick={() => ask(question)}>{question}</button>
            ))}
          </div>
        </div>

        <form className="help-chat__composer" onSubmit={submit}>
          <label htmlFor="help-chat-question" className="help-chat__sr-only">Ask Campus Guide a question</label>
          <input
            id="help-chat-question"
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask about a campus service…"
            autoComplete="off"
            maxLength={300}
          />
          <button type="submit" disabled={!draft.trim()} aria-label="Send question">
            <Send size={17} />
          </button>
        </form>
        <p className="help-chat__note">Answers are based on CampusConnect workflows.</p>
      </section>
    </div>
  );
}
