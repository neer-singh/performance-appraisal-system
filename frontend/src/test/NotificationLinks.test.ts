import { describe, expect, it } from '@jest/globals';
import { notificationPage, timeAgo } from '@/lib/notificationLinks';
import { NavTab } from '@/types/enums';

describe('notification links', () => {
  it('opens the page the notification is about', () => {
    expect(notificationPage('GoalSubmitted')).toBe(NavTab.TeamAlignment);
    expect(notificationPage('GoalApproved')).toBe(NavTab.OkrsGoals);
    expect(notificationPage('IdpSentBack')).toBe(NavTab.Idp);
    expect(notificationPage('Unknown')).toBeNull();
  });

  it('says how long ago it arrived', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    expect(timeAgo('2026-12-20T11:59:40Z', now)).toBe('Just now');
    expect(timeAgo('2026-12-20T10:00:00Z', now)).toBe('2 hours ago');
    expect(timeAgo('2026-12-19T10:00:00Z', now)).toBe('Yesterday');
    expect(timeAgo('2026-12-17T10:00:00Z', now)).toBe('3 days ago');
    expect(timeAgo('2026-11-01T10:00:00Z', now)).toBe('01 Nov 2026');
  });
});
