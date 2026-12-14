import { render, screen } from '@testing-library/react';
import { describe, expect, it } from '@jest/globals';
import { Input } from '@/components/ui/Form';

describe('Input suffix', () => {
  it('shows the suffix visually without adding it to the value', () => {
    render(<Input aria-label="weightage" type="number" defaultValue="40" suffix="%" />);
    const input = screen.getByLabelText('weightage') as HTMLInputElement;
    expect(input.value).toBe('40');
    expect(screen.getByText('%')).toBeInTheDocument();
    expect(screen.getByText('%')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders a plain input when no suffix is given', () => {
    const { container } = render(<Input aria-label="plain" />);
    expect(container.querySelector('span.relative')).toBeNull();
  });
});
