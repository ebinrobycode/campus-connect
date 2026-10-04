export interface PrintOptions {
  pages: number;
  copies: number;
  color: boolean;
  duplex: boolean;
}

export function calculatePrintCost({ pages, copies, color, duplex }: PrintOptions): number {
  const baseRate = color ? 5 : 1;
  const sides = pages * copies;
  const duplexDiscount = duplex && pages > 1 ? 0.9 : 1;
  return Math.max(1, Math.round(sides * baseRate * duplexDiscount * 100) / 100);
}

export function isPlacementEligible(
  cgpa: number,
  activeBacklogs: number,
  minimumCgpa: number,
  maximumBacklogs: number,
): boolean {
  return cgpa >= minimumCgpa && activeBacklogs <= maximumBacklogs;
}
