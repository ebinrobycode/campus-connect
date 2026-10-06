export type AdmissionWorkflowStatus = 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';
export type PrintJobWorkflowStatus = 'queued' | 'printing' | 'ready' | 'collected' | 'cancelled';

const admissionTransitions: Record<AdmissionWorkflowStatus, AdmissionWorkflowStatus[]> = {
  draft: ['submitted'],
  submitted: ['under_review', 'approved', 'rejected'],
  under_review: ['approved', 'rejected'],
  approved: [],
  rejected: [],
};

const printJobTransitions: Record<PrintJobWorkflowStatus, PrintJobWorkflowStatus[]> = {
  queued: ['printing', 'cancelled'],
  printing: ['ready', 'cancelled'],
  ready: ['collected', 'cancelled'],
  collected: [],
  cancelled: [],
};

export function isAdmissionTransitionAllowed(from: AdmissionWorkflowStatus, to: AdmissionWorkflowStatus): boolean {
  return admissionTransitions[from].includes(to);
}

export function describeAdmissionTransitionError(from: AdmissionWorkflowStatus, to: AdmissionWorkflowStatus): string {
  if (from === 'approved' || from === 'rejected') return `This admission is already ${from} and cannot be changed.`;
  return `Cannot move this admission from ${from.replace('_', ' ')} to ${to.replace('_', ' ')}.`;
}

export function isPrintJobTransitionAllowed(from: PrintJobWorkflowStatus, to: PrintJobWorkflowStatus): boolean {
  return printJobTransitions[from].includes(to);
}

export function describePrintJobTransitionError(from: PrintJobWorkflowStatus, to: PrintJobWorkflowStatus): string {
  if (from === 'collected' || from === 'cancelled') return `This print job is already ${from} and cannot be changed.`;
  return `Cannot move this print job from ${from} to ${to}.`;
}
