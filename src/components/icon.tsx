import type { SVGProps } from "react";

export type IconName =
  | "overview"
  | "live"
  | "pages"
  | "visits"
  | "funnels"
  | "people"
  | "events"
  | "business"
  | "content"
  | "site"
  | "settings"
  | "logout"
  | "globe"
  | "monitor"
  | "tablet"
  | "mobile"
  | "eye"
  | "clock"
  | "lock"
  | "shield"
  | "search"
  | "filter"
  | "arrow-left"
  | "arrow-right"
  | "arrow-up-right"
  | "external"
  | "download"
  | "refresh"
  | "check"
  | "alert"
  | "mail"
  | "cursor"
  | "spark"
  | "code";

const PATHS: Record<IconName, string[]> = {
  overview: ["M3 3h7v9H3z", "M14 3h7v5h-7z", "M14 12h7v9h-7z", "M3 16h7v5H3z"],
  live: ["M22 12h-4l-3 9L9 3l-3 9H2"],
  pages: ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", "M14 2v5h6", "M8 13h8", "M8 17h5"],
  visits: ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5", "M12 7v5l3 2"],
  funnels: ["M3 4h18l-7 8v6l-4 2v-8Z"],
  people: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    "M22 21v-2a4 4 0 0 0-3-3.87",
    "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  events: ["M3 12h4l3-9 4 18 3-9h4"],
  business: ["M3 3v18h18", "m7 15 4-4 3 3 5-6"],
  content: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z", "M14 2v6h6", "M8 13h8", "M8 17h6"],
  site: ["M4 4h16v6H4z", "M4 14h16v6H4z", "M8 7h.01", "M8 17h.01"],
  settings: [
    "M4 21v-7",
    "M4 10V3",
    "M12 21v-9",
    "M12 8V3",
    "M20 21v-5",
    "M20 12V3",
    "M1 14h6",
    "M9 8h6",
    "M17 16h6",
  ],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"],
  globe: [
    "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
    "M2 12h20",
    "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z",
  ],
  monitor: ["M2 3h20v14H2z", "M8 21h8", "M12 17v4"],
  tablet: ["M4 2h16v20H4z", "M12 18h.01"],
  mobile: ["M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z", "M12 18h.01"],
  eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"],
  clock: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z", "M12 6v6l4 2"],
  lock: ["M5 11h14v10H5z", "M8 11V7a4 4 0 0 1 8 0v4"],
  shield: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z", "m9 12 2 2 4-4"],
  search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "m21 21-4.3-4.3"],
  filter: ["M4 6h16", "M7 12h10", "M10 18h4"],
  "arrow-left": ["M19 12H5", "m12 19-7-7 7-7"],
  "arrow-right": ["M5 12h14", "m13 6 6 6-6 6"],
  "arrow-up-right": ["M7 17 17 7", "M7 7h10v10"],
  external: ["M15 3h6v6", "M10 14 21 3", "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"],
  download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5", "M12 15V3"],
  refresh: ["M21 12a9 9 0 0 1-15.5 6.4L3 16", "M3 12a9 9 0 0 1 15.5-6.4L21 8", "M21 3v5h-5", "M3 21v-5h5"],
  check: ["m5 12 5 5L20 7"],
  alert: ["M12 3 2 21h20L12 3Z", "M12 9v5", "M12 17h.01"],
  mail: ["M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z", "m22 7-10 6L2 7"],
  cursor: ["m4 4 7 17 2.5-7.5L21 11 4 4Z"],
  spark: ["m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"],
  code: ["m8 6-6 6 6 6", "m16 6 6 6-6 6", "m14 4-4 16"],
};

export function Icon({ name, className, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? "size-4"}
      {...props}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className ?? "size-5"}>
      <path d="M12 2.7 20 12l-8 9.3L4 12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 7.2v9.6M8.2 12h7.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
