import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Our type utilities are sizes; without this a colour class would silently replace them.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['metric', 'caption', 'eyebrow'] }] } },
});

/** Merges Tailwind class lists cleanly using shadcn/ui standard helpers. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Rounds a numeric value to the requested decimal places using epsilon compensation. */
export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Formats a numeric score (default 2 decimals) or returns an em-dash placeholder. */
export function formatScore(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return roundTo(value, decimals).toFixed(decimals);
}

/** Formats a percentage value with fixed decimal places. */
export function formatPercent(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '0.00%';
  }
  return `${roundTo(value, decimals).toFixed(decimals)}%`;
}

/** Clamps a number inclusively between min and max bounds. */
export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Formats an ISO timestamp into a short readable local date/time string. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Formats an ISO timestamp into a short date string. */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

/** "Sep 2025" style month and year, for review periods. */
export function formatMonthYear(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/** Safely extracts a user-facing message from an unknown error instance. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** "SelfSubmitted" → "Self submitted". */
export function formatStatus(status: string): string {
  const words = status.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatReviewPeriod(cycle: {
  name: string;
  reviewPeriodStart?: string | null;
  reviewPeriodEnd?: string | null;
}): string {
  return cycle.reviewPeriodStart
    ? `${formatMonthYear(cycle.reviewPeriodStart)} to ${formatMonthYear(cycle.reviewPeriodEnd)}`
    : cycle.name;
}
