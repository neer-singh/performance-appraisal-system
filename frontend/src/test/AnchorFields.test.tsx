import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { AnchorFields } from '@/components/ui/AnchorFields';
import { hasAllAnchors } from '@/lib/anchors';

describe('rating guide fields', () => {
  it('needs all three levels but accepts older free text', () => {
    expect(hasAllAnchors('1: a; 3: b; 5: c')).toBe(true);
    expect(hasAllAnchors('1: a; 3: ; 5: c')).toBe(false);
    expect(hasAllAnchors('Shows ownership')).toBe(true);
    expect(hasAllAnchors('  ')).toBe(false);
  });

  it('keeps older free text in a single box', () => {
    const handleGuideTextChange = jest.fn();
    render(<AnchorFields id="a" value="Shows ownership" onChange={handleGuideTextChange} />);
    fireEvent.change(screen.getByLabelText('Rating guide'), { target: { value: 'Owns outcomes' } });
    expect(handleGuideTextChange).toHaveBeenCalledWith('Owns outcomes');
  });
});
