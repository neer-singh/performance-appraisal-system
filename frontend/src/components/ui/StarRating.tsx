import { Button } from '@/components/ui/Button';
import { Flex } from '@/components/ui/Layout';
import { PERFORMANCE_BANDS } from '@/lib/appraisalUtils';

const SCALE = PERFORMANCE_BANDS.map(({ label }) => label);
const FIVE_STARS = '★★★★★';

/** Read-only rating: five stars filled up to the value (a decimal fills part of a star). */
export function Stars({
  value,
  label,
  names = SCALE,
  showValue = false,
}: {
  value: number | null | undefined;
  label: string;
  names?: string[];
  showValue?: boolean;
}) {
  if (!value) return <span aria-label={`Not rated: ${label}`}>—</span>;
  const shown = Number(value.toFixed(2));
  return (
    <span
      role="img"
      aria-label={`${shown} out of 5 for ${label}`}
      title={`${shown} · ${names[Math.round(value) - 1] ?? ''}`}
      className="pp-stars-row"
    >
      <span className="pp-stars">
        {FIVE_STARS}
        <span className="pp-stars-fill" style={{ width: `${Math.min(value, 5) * 20}%` }}>
          {FIVE_STARS}
        </span>
      </span>
      {showValue && <span className="pp-stars-value">{shown}</span>}
    </span>
  );
}

function StarButton({
  value,
  current,
  label,
  title,
  disabled,
  handlePickStar,
}: {
  value: number;
  current: number;
  label: string;
  title: string;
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
      aria-checked={value === current}
      aria-label={`${value} out of 5 for ${label}`}
      title={title}
      disabled={disabled}
      onClick={handleClickStar}
      className={value <= current ? 'pp-star-btn pp-star-on' : 'pp-star-btn'}
    >
      ★
    </Button>
  );
}

/** The 1 to 5 scale as stars. Pass `handlePickStar` to let the user rate; leave it out to only show. */
export function StarRating({
  value,
  label,
  disabled = false,
  compact = false,
  names = SCALE,
  emptyText = 'Not rated',
  handlePickStar,
}: {
  compact?: boolean;
  value: number | null | undefined;
  label: string;
  disabled?: boolean;
  names?: string[];
  emptyText?: string;
  handlePickStar?: (value: number) => void;
}) {
  if (!handlePickStar) return <Stars value={value} label={label} names={names} />;
  const current = value ?? 0;

  return (
    <Flex direction="row" align="center" wrap="wrap" gap="2">
      <Flex direction="row" wrap="nowrap" gap="0" role="radiogroup" aria-label={`Rating for ${label}`}>
        {names.map((name, index) => (
          <StarButton
            key={name}
            value={index + 1}
            current={current}
            label={label}
            title={`${index + 1} · ${name}`}
            disabled={disabled}
            handlePickStar={handlePickStar}
          />
        ))}
      </Flex>
      {!compact && (
        <span className="pp-muted-xs">{current ? `${current} · ${names[current - 1]}` : emptyText}</span>
      )}
    </Flex>
  );
}
