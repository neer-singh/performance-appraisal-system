/** Where something stands in a fixed series of stages. Display only. */
export function Steps({ steps, current, label }: { steps: string[]; current: number; label: string }) {
  return (
    <ol className="pp-tabs self-start" aria-label={label}>
      {steps.map((step, index) => (
        <li
          key={step}
          className="pp-tab"
          data-state={index === current ? 'active' : 'inactive'}
          aria-current={index === current ? 'step' : undefined}
        >
          {step}
        </li>
      ))}
    </ol>
  );
}
