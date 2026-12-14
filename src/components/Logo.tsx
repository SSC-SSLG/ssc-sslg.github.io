import { cn } from "@/lib/utils";

/** iTALA mark: a check (attendance recorded) and a star ("tala" also means star). Same drawing as public/favicon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("h-8 w-8 shrink-0", className)}>
      <rect width="32" height="32" rx="8" fill="#0f172a" />
      <path d="M7 17.5l5 5 9-9.5" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path fill="#22c55e" d="M23.5 4.5q.55 3.45 4 4-3.45.55-4 4-.55-3.45-4-4 3.45-.55 4-4z" />
    </svg>
  );
}

/** Mark + wordmark. The text is real text, so screen readers read "iTALA". */
export default function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-lg font-extrabold tracking-tight", className)}>
      <LogoMark className={markClassName} />
      <span>
        <span className="text-green-600">i</span>TALA
      </span>
    </span>
  );
}
