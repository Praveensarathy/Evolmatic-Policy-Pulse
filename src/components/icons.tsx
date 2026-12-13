// Small line icons in the same style as evolmatic.com (24px grid, 1.8 stroke).
const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

const paths: Record<string, React.ReactNode> = {
  today: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2.5v3M16 2.5v3" /><path d="M8 14h3" /></>,
  policies: <><path d="M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
  invoices: <><rect x="3" y="6" width="18" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.5" /><path d="M6.5 9.5v.01M17.5 14.5v.01" /></>,
  emails: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3.5 7.5l8.5 6 8.5-6" /></>,
  import: <><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M4 18v1.5A1.5 1.5 0 005.5 21h13a1.5 1.5 0 001.5-1.5V18" /></>,
  templates: <><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M3 9h18M9 9v11" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 14.5a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-1.8-.3 1.6 1.6 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.6 1.6 0 00-1-1.5 1.6 1.6 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.6 1.6 0 00.3-1.8 1.6 1.6 0 00-1.5-1H3a2 2 0 110-4h.1a1.6 1.6 0 001.5-1 1.6 1.6 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.6 1.6 0 001.8.3h0a1.6 1.6 0 001-1.5V3a2 2 0 114 0v.1a1.6 1.6 0 001 1.5 1.6 1.6 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 00-.3 1.8v0a1.6 1.6 0 001.5 1H21a2 2 0 110 4h-.1a1.6 1.6 0 00-1.5 1z" /></>,
  reports: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  signout: <><path d="M9 21H5.5A1.5 1.5 0 014 19.5v-15A1.5 1.5 0 015.5 3H9M16 17l5-5-5-5M21 12H9" /></>,
  "shield-check": <><path d="M12 3l8 3v6c0 5-3.500 8.500-8 9.500C7.500 20.500 4 17 4 12V6z" /><path d="M8.500 12l2.500 2.500L15.500 10" /></>,
  "shield-alert": <><path d="M12 3l8 3v6c0 5-3.500 8.500-8 9.500C7.500 20.500 4 17 4 12V6z" /><path d="M12 8.500v4M12 15.800v.01" /></>,
  "shield-x": <><path d="M12 3l8 3v6c0 5-3.500 8.500-8 9.500C7.500 20.500 4 17 4 12V6z" /><path d="M9.500 9.500l5 5M14.500 9.500l-5 5" /></>,
  "shield-refresh": <><path d="M12 3l8 3v6c0 5-3.500 8.500-8 9.500C7.500 20.500 4 17 4 12V6z" /><path d="M15 10.500a3.200 3.200 0 00-5.700-.8M9 13.500a3.200 3.200 0 005.700.8M9.400 8.500v1.400h1.400M14.600 15.500v-1.400h-1.400" /></>,
  "shield-clock": <><path d="M12 3l8 3v6c0 5-3.500 8.500-8 9.500C7.500 20.500 4 17 4 12V6z" /><path d="M12 8v4.200l2.500 1.500" /></>,
  shield: <><path d="M12 3l8 3v6c0 5-3.5 8.5-8 9.5C7.5 20.5 4 17 4 12V6z" /><path d="M8.5 12l2.5 2.5L15.5 10" /></>,
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return <svg {...base} width={size} height={size}>{paths[name] ?? paths.policies}</svg>;
}
