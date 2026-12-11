import type { ReactNode } from "react";

/** Every Coptic string goes through this: lang="cop", accessible label, no synthetic bold. */
export function Coptic({ text, label, className = "", children }: { text: string; label?: string; className?: string; children?: ReactNode }) {
  return (
    <span lang="cop" aria-label={label} className={className}>
      {children ?? text}
    </span>
  );
}
