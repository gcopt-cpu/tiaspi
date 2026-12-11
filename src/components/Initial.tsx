/**
 * Enlarged initial (BRIEF.md 10.2). Original artwork drawn here, inspired by framed and
 * ornamented initials: a double-ruled frame with knotted corners. The letter itself is real text.
 */
export function Initial({ letter, label }: { letter: string; label: string }) {
  return (
    <span className="initial relative inline-grid h-[5.5rem] w-[5.5rem] shrink-0 place-items-center" role="img" aria-label={label}>
      <svg viewBox="0 0 88 88" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g className="initial-a" fill="none" stroke="var(--rubric)" strokeWidth="1.4">
          <rect x="6" y="6" width="76" height="76" />
          <rect x="10" y="10" width="68" height="68" strokeWidth="0.8" />
          {[
            [6, 6],
            [82, 6],
            [6, 82],
            [82, 82],
          ].map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <circle cx={x} cy={y} r="4.2" fill="var(--paper)" />
              <path d={`M${x - 4} ${y} q4 -5 8 0 q-4 5 -8 0z`} />
              <path d={`M${x} ${y - 4} q5 4 0 8 q-5 -4 0 -8z`} />
            </g>
          ))}
        </g>
      </svg>
      <span lang="cop" aria-hidden="true" className="initial-letter relative text-[3.1rem] leading-none text-rubric">
        {letter}
      </span>
    </span>
  );
}
