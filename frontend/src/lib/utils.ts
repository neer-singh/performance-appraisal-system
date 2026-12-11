import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merges Tailwind class lists cleanly using shadcn/ui standard helpers. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
