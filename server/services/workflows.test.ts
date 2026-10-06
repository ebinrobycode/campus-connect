import { describe, expect, it } from 'vitest';
import {
  describeAdmissionTransitionError,
  describePrintJobTransitionError,
  isAdmissionTransitionAllowed,
  isPrintJobTransitionAllowed,
} from './workflows.js';

describe('admission workflow', () => {
  it('allows review decisions only from open applications', () => {
    expect(isAdmissionTransitionAllowed('submitted', 'under_review')).toBe(true);
    expect(isAdmissionTransitionAllowed('under_review', 'approved')).toBe(true);
    expect(isAdmissionTransitionAllowed('under_review', 'rejected')).toBe(true);
    expect(isAdmissionTransitionAllowed('approved', 'rejected')).toBe(false);
  });

  it('explains terminal decisions', () => {
    expect(describeAdmissionTransitionError('approved', 'rejected')).toContain('already approved');
  });
});

describe('print job workflow', () => {
  it('enforces queue progression', () => {
    expect(isPrintJobTransitionAllowed('queued', 'printing')).toBe(true);
    expect(isPrintJobTransitionAllowed('printing', 'ready')).toBe(true);
    expect(isPrintJobTransitionAllowed('ready', 'collected')).toBe(true);
    expect(isPrintJobTransitionAllowed('queued', 'collected')).toBe(false);
  });

  it('keeps completed jobs closed', () => {
    expect(isPrintJobTransitionAllowed('collected', 'printing')).toBe(false);
    expect(describePrintJobTransitionError('collected', 'printing')).toContain('already collected');
  });
});
