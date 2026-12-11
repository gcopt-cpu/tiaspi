import type { ReviewStatus } from "@/lib/content-types";

export function StatusFlag({ status }: { status: ReviewStatus }) {
  if (status === "approved") return null;
  return <span className="preview-flag">{status === "in_review" ? "In review" : "Not yet reviewed"}</span>;
}

export function AudioComing() {
  return (
    <p className="label flex items-center gap-2" role="note">
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M2 5h3l4-3v10L5 9H2z" fill="none" stroke="currentColor" strokeWidth="1.2" />
      </svg>
      Audio coming. A real recording will be added once a reader has recorded it.
    </p>
  );
}

export function Credit({ children }: { children: React.ReactNode }) {
  return <p className="label mt-3">Source: {children}</p>;
}
