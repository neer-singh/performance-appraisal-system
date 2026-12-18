export const OVERALL_RATINGS = [
  'Outstanding',
  'Exceeds Expectations',
  'Meets Expectations',
  'Needs Improvement',
  'Unsatisfactory',
] as const;

export type OverallRating = (typeof OVERALL_RATINGS)[number];

/** Suggests the closing rating label from the 1 to 5 score. The manager can change it. */
export function suggestOverallRating(score: number | null | undefined): OverallRating | null {
  if (score == null || Number.isNaN(score) || score <= 0) return null;
  if (score >= 4.5) return 'Outstanding';
  if (score >= 3.5) return 'Exceeds Expectations';
  if (score >= 2.5) return 'Meets Expectations';
  if (score >= 1.5) return 'Needs Improvement';
  return 'Unsatisfactory';
}
