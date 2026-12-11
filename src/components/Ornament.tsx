/** Band ornament used sparingly as a divider (BRIEF.md 10.2). Original interlace drawn as a repeating path. */
export function Ornament({ className = "" }: { className?: string }) {
  return (
    <svg className={`ornament block h-3 w-full ${className}`} aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 240 12">
      <defs>
        <pattern id="interlace" width="24" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 6 C 6 0, 12 0, 12 6 S 18 12, 24 6" fill="none" stroke="var(--rubric)" strokeWidth="1.2" />
          <path d="M0 6 C 6 12, 12 12, 12 6 S 18 0, 24 6" fill="none" stroke="var(--ink-2)" strokeWidth="0.9" />
        </pattern>
      </defs>
      <rect width="240" height="12" fill="url(#interlace)" />
    </svg>
  );
}

export function Rule() {
  return <hr className="my-6 border-0 border-t border-rule" />;
}
