import { ANCHOR_FORMAT } from '@/lib/anchors';
import { Flex } from '@/components/ui/Layout';
import { Input, Label } from '@/components/ui/Form';

const LEVELS = [
  { score: 1, hint: 'Needs work', example: 'Needs guidance' },
  { score: 3, hint: 'Meets expectations', example: 'Delivers independently' },
  { score: 5, hint: 'Outstanding', example: 'Sets technical direction' },
];

const compose = (parts: string[]) => `1: ${parts[0]}; 3: ${parts[1]}; 5: ${parts[2]}`;

function LevelInput({
  id,
  level,
  value,
  onChange,
}: {
  id: string;
  level: number;
  value: string;
  onChange: (level: number, text: string) => void;
}) {
  const { score, hint, example } = LEVELS[level];
  const handleLevelTextChange = (event: React.ChangeEvent<HTMLInputElement>) =>
    onChange(level, event.target.value);

  return (
    <Flex direction="col" gap="1">
      <Label htmlFor={id}>
        Rating {score} · {hint}
      </Label>
      <Input id={id} value={value} onChange={handleLevelTextChange} placeholder={example} size="sm" />
    </Flex>
  );
}

export function AnchorFields({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const match = ANCHOR_FORMAT.exec(value);
  const parts = match?.slice(1) ?? [];
  const handleLevelChange = (level: number, text: string) =>
    onChange(compose(parts.map((part, index) => (index === level ? text : part))));
  const handleFreeTextChange = (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.target.value);

  // Text written before these fields existed is left exactly as it was.
  if (!match) {
    return <Input aria-label="Rating guide" value={value} onChange={handleFreeTextChange} size="sm" />;
  }

  return (
    <Flex direction="col" gap="2">
      {LEVELS.map((level, index) => (
        <LevelInput
          key={level.score}
          id={`${id}-${level.score}`}
          level={index}
          value={parts[index]}
          onChange={handleLevelChange}
        />
      ))}
    </Flex>
  );
}
