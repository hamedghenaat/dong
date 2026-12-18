const glyphs = {
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-9h.01" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  dark: <path d="M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z" />,
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </>
  ),
  back: <path d="M5 12h14m-6-6 6 6-6 6" />,
  chevron: <path d="m15 6-6 6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  share: <path d="M12 15V3m-4 4 4-4 4 4M7 10H5v11h14V10h-2" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 19v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1M16 5a3 3 0 0 1 0 6m5 8v-1a4 4 0 0 0-3-3.87" />
    </>
  ),
  receipt: <path d="M5 3v18l3.5-2 3.5 2 3.5-2 3.5 2V3l-3.5 2L12 3 8.5 5 5 3Zm4 7h6m-6 4h6" />,
  history: (
    <>
      <path d="M3 11a9 9 0 1 1 2.64 7.36M3 11V5m0 6h6" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  refresh: (
    <path d="M21 5v5h-5m5 0-2.65-2.65a8 8 0 0 0-13.1 2.8M3 19v-5h5m-5 0 2.65 2.65a8 8 0 0 0 13.1-2.8" />
  ),
  settings: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <path d="M8 4v4m8 2v4m-6 2v4" strokeWidth="3" />
    </>
  ),
  trash: <path d="M4 6h16M9 6V3h6v3m3 0-.8 14H6.8L6 6m4 4v6m4-6v6" />,
  shield: (
    <>
      <path d="m12 3 7 3v5c0 4.5-2.6 7.6-7 10-4.4-2.4-7-5.5-7-10V6l7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  popout: <path d="M13 4h7v7m0-7-9 9m-3-8H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2" />,
  split: <path d="M12 20v-6a5 5 0 0 1 5-5h3m-8 7v-2a5 5 0 0 0-5-5H4m3-3L4 9l3 3m10-6 3 3-3 3" />,
  cart: (
    <>
      <path d="M2 4h3l3 11h10l3-8H6" />
      <circle cx="9" cy="19" r="1" />
      <circle cx="17" cy="19" r="1" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </>
  ),
  warning: (
    <>
      <path d="M10.3 4.4a2 2 0 0 1 3.4 0l7.1 12.1a2 2 0 0 1-1.7 3H4.9a2 2 0 0 1-1.7-3l7.1-12.1Z" />
      <path d="M12 9v4m0 3h.01" />
    </>
  ),
};

export type IconName = keyof typeof glyphs;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="sd-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {glyphs[name]}
    </svg>
  );
}
