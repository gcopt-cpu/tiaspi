"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSettings } from "@/lib/settings";

const LINKS = [
  { href: "/", label: "Path" },
  { href: "/practice/", label: "Practice" },
  { href: "/liturgy/", label: "Liturgy" },
  { href: "/dictionary/", label: "Dictionary" },
  { href: "/review/", label: "Review", reviewerOnly: true },
  { href: "/settings/", label: "Settings" },
];

export function Nav() {
  const path = usePathname();
  const [settings] = useSettings();
  return (
    <header className="site-header border-b border-rule">
      <div className="mx-auto flex max-w-[64rem] items-baseline justify-between gap-4 px-5 py-3">
        <Link href="/" className="wordmark text-xl tracking-wide text-rubric no-underline">
          Tiaspi
        </Link>
        <nav aria-label="Main" className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-[0.95rem]">
          {LINKS.filter((l) => !l.reviewerOnly || settings.preview).map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={`nav-link ${active ? "text-rubric underline underline-offset-4" : "text-ink no-underline hover:underline"}`}>
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
      {settings.preview && (
        <p className="bg-paper-2 px-5 py-1.5 text-center label">
          Reviewer preview: unreviewed content is shown and marked. Learners see approved content only.
        </p>
      )}
    </header>
  );
}
