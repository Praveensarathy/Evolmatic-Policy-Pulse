// Which screens exist and who may open them (docs/PRODUCT.md section 1). Pure code, unit tested.
export type Role = "admin" | "csr" | "platform_admin";

export type Screen = {
  slug: string;
  label: string;
  roles: Role[];
  milestone: number;
  blurb: string;
};

export const SCREENS: Screen[] = [
  { slug: "today", label: "Today", roles: ["admin", "csr"], milestone: 8, blurb: "Counters, what needs attention, next follow-ups and past follow-ups." },
  { slug: "policies", label: "Policies", roles: ["admin", "csr"], milestone: 2, blurb: "Every policy with a status filter, plus add and edit forms for the mini CRM." },
  { slug: "invoices", label: "Invoices", roles: ["admin", "csr"], milestone: 2, blurb: "The invoice list, where staff mark an invoice paid." },
  { slug: "emails", label: "Emails", roles: ["admin", "csr"], milestone: 8, blurb: "Every email with its full text, and approval of cancellation emails." },
  { slug: "import", label: "Import", roles: ["admin"], milestone: 3, blurb: "Upload an Excel or CSV file, map its columns and check it before saving." },
  { slug: "templates", label: "Templates", roles: ["admin"], milestone: 4, blurb: "Edit the five emails with a live preview." },
  { slug: "settings", label: "Settings", roles: ["admin"], milestone: 4, blurb: "Reminder days, switches, agency details and live sending." },
  { slug: "reports", label: "Reports", roles: ["admin"], milestone: 8, blurb: "Monthly counts and the policies-kept number." },
];

export const HOME: Record<Role, string> = {
  admin: "/today",
  csr: "/today",
  platform_admin: "/admin",
};

export function screensFor(role: Role): Screen[] {
  return SCREENS.filter((s) => s.roles.includes(role));
}

export function findScreen(slug: string): Screen | undefined {
  return SCREENS.find((s) => s.slug === slug);
}

export function canOpen(role: Role, slug: string): boolean {
  const s = findScreen(slug);
  return !!s && s.roles.includes(role);
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Agency admin",
  csr: "Customer service rep",
  platform_admin: "Platform admin",
};
