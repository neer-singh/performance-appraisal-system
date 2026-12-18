import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { BrandTriangleMark, DesktopBrandPill, MobileBrandLockup } from '@/components/ui/BrandLockup';
import { Drawer } from '@/components/ui/Drawer';
import { FieldError, LoadingSkeleton } from '@/components/ui/Feedback';
import { Modal } from '@/components/ui/Modal';
import {
  computeWeightedKraAverage,
  getManagerReviewLevel,
  isGoalApprovedOrLocked,
} from '@/lib/appraisalUtils';
import { formatDateTime, formatShortDate, roundTo } from '@/lib/utils';
import { GoalStatus, ReviewLevel } from '@/types/enums';

describe('shared UI states', () => {
  it('renders all brand lockups and their optional sizing', () => {
    const { container } = render(
      <>
        <BrandTriangleMark className="custom-mark" />
        <DesktopBrandPill />
        <MobileBrandLockup />
      </>,
    );

    expect(container.querySelector('svg.custom-mark')).toBeInTheDocument();
    expect(screen.getAllByAltText('AndorTech')).toHaveLength(2);
    expect(screen.getAllByText('PEOPLEPULSE')).toHaveLength(1);
  });

  it('renders optional field errors and skeleton class overrides', () => {
    const { rerender } = render(
      <>
        <FieldError />
        <LoadingSkeleton className="custom-height" />
      </>,
    );

    expect(screen.queryByText(/required/i)).not.toBeInTheDocument();
    expect(document.querySelector('.custom-height')).toHaveClass('animate-pulse');

    rerender(<FieldError message="A title is required" />);
    expect(screen.getByText('A title is required')).toBeInTheDocument();
  });

  it('closes drawers and modals from their close controls and Escape, one layer at a time', () => {
    const handleDrawerClose = jest.fn();
    const handleModalClose = jest.fn();
    const drawerView = render(
      <Drawer open onClose={handleDrawerClose} title="Team" subtitle="Reviewers">
        Team content
      </Drawer>,
    );
    expect(screen.getByRole('dialog', { name: 'Team' })).toHaveTextContent('Reviewers');
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(handleDrawerClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close drawer' }));
    expect(handleDrawerClose).toHaveBeenCalledTimes(2);
    drawerView.unmount();

    const { rerender } = render(
      <Modal
        open
        onClose={handleModalClose}
        title="Confirm"
        description="Check details"
        maxWidthClass="max-w-2xl"
      >
        Modal content
      </Modal>,
    );
    expect(screen.getByRole('dialog', { name: 'Confirm' })).toHaveAccessibleDescription('Check details');
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(handleModalClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(handleModalClose).toHaveBeenCalledTimes(2);

    rerender(
      <Modal open={false} onClose={handleModalClose} title="Confirm">
        Modal content
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('shared utility edge cases', () => {
  it('handles empty and zero-weight Goal lists and all goal lock states', () => {
    expect(computeWeightedKraAverage([])).toBe(0);
    expect(computeWeightedKraAverage([{ score: 5, weightage: 0 }])).toBe(0);
    expect(isGoalApprovedOrLocked(GoalStatus.Approved)).toBe(true);
    expect(isGoalApprovedOrLocked(GoalStatus.Locked)).toBe(true);
    expect(isGoalApprovedOrLocked(GoalStatus.Draft)).toBe(false);
    expect(getManagerReviewLevel('Skip-Level Manager')).toBe(ReviewLevel.L2);
    expect(getManagerReviewLevel('Direct Manager')).toBe(ReviewLevel.L1);
  });

  it('formats valid, invalid, and missing dates consistently', () => {
    const date = '2026-03-05T13:04:00.000Z';
    expect(formatDateTime(date)).not.toBe('—');
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('not-a-date')).toBe('not-a-date');
    expect(formatShortDate(date)).not.toBe('—');
    expect(formatShortDate(undefined)).toBe('—');
    expect(formatShortDate('not-a-date')).toBe('not-a-date');
    expect(roundTo(2.345, 2)).toBe(2.35);
  });
});
