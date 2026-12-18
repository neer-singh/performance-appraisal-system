import { Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Flex } from '@/components/ui/Layout';

const STAR_VALUES = [1, 2, 3, 4, 5];

function StarButton({
  value,
  filled,
  label,
  disabled,
  handlePickStar,
}: {
  value: number;
  filled: boolean;
  label: string;
  disabled: boolean;
  handlePickStar: (value: number) => void;
}) {
  const handleClickStar = () => {
    handlePickStar(value);
  };

  return (
    <Button
      type="button"
      variant="ghost"
      role="radio"
      aria-checked={filled}
      aria-label={`${value} out of 5 for ${label}`}
      disabled={disabled}
      onClick={handleClickStar}
      className="pp-star-btn"
    >
      <Star className={filled ? 'pp-star pp-star-filled' : 'pp-star'} />
    </Button>
  );
}

/** Five clickable stars. Pass `handlePickStar` to let the user rate; leave it out for a read-only display. */
export function StarRating({
  value,
  label,
  disabled = false,
  handlePickStar,
}: {
  value: number | null | undefined;
  label: string;
  disabled?: boolean;
  handlePickStar?: (value: number) => void;
}) {
  const current = value ?? 0;

  if (!handlePickStar) {
    return (
      <Flex direction="row" align="center" gap="1" role="img" aria-label={`${current} out of 5 stars`}>
        {STAR_VALUES.map((n) => (
          <Star key={n} className={n <= current ? 'pp-star pp-star-filled' : 'pp-star'} />
        ))}
        <span className="pp-star-text">{current} / 5</span>
      </Flex>
    );
  }

  return (
    <Flex direction="row" align="center" gap="0" role="radiogroup" aria-label={`Rating for ${label}`}>
      {STAR_VALUES.map((n) => (
        <StarButton
          key={n}
          value={n}
          filled={n <= current}
          label={label}
          disabled={disabled}
          handlePickStar={handlePickStar}
        />
      ))}
      <span className="pp-star-text">{current ? `${current} / 5` : 'Not rated'}</span>
    </Flex>
  );
}
