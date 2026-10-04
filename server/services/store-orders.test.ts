import { describe, expect, it } from 'vitest';
import {
  describeStoreOrderTransitionError,
  isStoreOrderTransitionAllowed,
  type StoreOrderActionStatus,
  type StoreOrderStatus,
} from './store-orders.js';

describe('store reservation transitions', () => {
  it.each([
    ['pending_payment', 'confirmed'],
    ['confirmed', 'ready'],
    ['ready', 'completed'],
  ] as Array<[StoreOrderStatus, StoreOrderActionStatus]>)('allows %s → %s', (current, requested) => {
    expect(isStoreOrderTransitionAllowed(current, requested)).toBe(true);
  });

  it.each(['pending_payment', 'confirmed', 'ready'] as StoreOrderStatus[])(
    'allows cancellation from active state %s',
    (current) => expect(isStoreOrderTransitionAllowed(current, 'cancelled')).toBe(true),
  );

  it('does not allow skipped or backward workflow transitions', () => {
    expect(isStoreOrderTransitionAllowed('pending_payment', 'ready')).toBe(false);
    expect(isStoreOrderTransitionAllowed('ready', 'confirmed')).toBe(false);
  });

  it('keeps completed and cancelled reservations immutable', () => {
    expect(isStoreOrderTransitionAllowed('completed', 'cancelled')).toBe(false);
    expect(isStoreOrderTransitionAllowed('cancelled', 'confirmed')).toBe(false);
    expect(describeStoreOrderTransitionError('completed', 'cancelled')).toContain('cannot be changed');
  });
});
