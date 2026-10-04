export const STORE_ORDER_STATUSES = [
  'pending_payment',
  'confirmed',
  'ready',
  'completed',
  'cancelled',
] as const;

export const STORE_ORDER_ACTION_STATUSES = ['confirmed', 'ready', 'completed', 'cancelled'] as const;

export type StoreOrderStatus = (typeof STORE_ORDER_STATUSES)[number];
export type StoreOrderActionStatus = (typeof STORE_ORDER_ACTION_STATUSES)[number];

const allowedTransitions: Record<StoreOrderStatus, readonly StoreOrderActionStatus[]> = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function isStoreOrderTransitionAllowed(
  currentStatus: StoreOrderStatus,
  requestedStatus: StoreOrderActionStatus,
): boolean {
  return allowedTransitions[currentStatus].includes(requestedStatus);
}

export function describeStoreOrderTransitionError(
  currentStatus: StoreOrderStatus,
  requestedStatus: StoreOrderActionStatus,
): string {
  if (currentStatus === 'completed' || currentStatus === 'cancelled') {
    return `This reservation is already ${currentStatus} and cannot be changed.`;
  }
  return `Cannot move this reservation from ${currentStatus} to ${requestedStatus}.`;
}
