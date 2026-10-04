import { describe, expect, it } from 'vitest';
import { calculatePrintCost, isPlacementEligible } from './pricing.js';

describe('print pricing', () => {
  it('calculates black-and-white single-sided jobs', () => {
    expect(calculatePrintCost({ pages: 10, copies: 2, color: false, duplex: false })).toBe(20);
  });

  it('applies the duplex discount', () => {
    expect(calculatePrintCost({ pages: 10, copies: 1, color: true, duplex: true })).toBe(45);
  });
});

describe('placement eligibility', () => {
  it('checks both CGPA and backlog thresholds', () => {
    expect(isPlacementEligible(8.2, 0, 7.5, 0)).toBe(true);
    expect(isPlacementEligible(7.2, 0, 7.5, 0)).toBe(false);
    expect(isPlacementEligible(8.2, 1, 7.5, 0)).toBe(false);
  });
});
