import { AppraisalReviewStatus, BadgeTone, GoalStatus } from '@/types/enums';
import type { TeamGoalRowDto, TeamReviewStatusDto } from '@/types/api';

export interface TeamReviewLabel {
  text: string;
  tone: BadgeTone;
}

/** Where one person's review stands, seen by this manager (direct or senior). */
export function teamReviewLabel(person: TeamGoalRowDto, review?: TeamReviewStatusDto): TeamReviewLabel {
  if (person.status !== GoalStatus.Approved && person.status !== GoalStatus.Locked) {
    return { text: 'Goals not approved yet', tone: BadgeTone.Slate };
  }
  const senior = person.relationship.startsWith('Skip-Level');
  switch (review?.status) {
    case AppraisalReviewStatus.SelfSubmitted:
      return senior
        ? { text: 'With the direct manager', tone: BadgeTone.Slate }
        : { text: 'Waiting for you', tone: BadgeTone.Crimson };
    case AppraisalReviewStatus.L1Submitted:
      return senior
        ? { text: 'Waiting for you', tone: BadgeTone.Crimson }
        : { text: 'With the senior manager', tone: BadgeTone.Slate };
    case AppraisalReviewStatus.L2Submitted:
    case AppraisalReviewStatus.Calibrated:
      return { text: 'Done', tone: BadgeTone.Emerald };
    default:
      return { text: 'Self-appraisal not submitted', tone: BadgeTone.Amber };
  }
}
