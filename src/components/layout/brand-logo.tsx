import Link from "next/link";

export function BrandLogo({
  href = "/",
  size = "md",
}: {
  href?: string;
  size?: "sm" | "md";
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
    >
      <span
        className={`flex items-center justify-center rounded-xl bg-indigo-900 text-white shadow-sm dark:bg-indigo-600 ${
          size === "sm" ? "h-8 w-8" : "h-9 w-9"
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
          <path d="M11 8v6" />
          <path d="M8 11h6" className="text-teal-300" stroke="currentColor" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
          Campus Find
        </span>
        <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
          AI Lost &amp; Found
        </span>
      </span>
    </Link>
  );
}
