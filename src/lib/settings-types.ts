export const TEMPLATE_KINDS = ["noc", "reminder", "renewed", "cancelled", "reinstated"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

export const TEMPLATE_TITLE: Record<TemplateKind, string> = {
  noc: "First notice (heads-up)",
  reminder: "Reminder",
  renewed: "Renewed",
  cancelled: "Cancelled",
  reinstated: "Reinstated",
};
export const TEMPLATE_HELP: Record<TemplateKind, string> = {
  noc: "Sent the first morning PolicyPulse sees a notice of cancellation.",
  reminder: "Sent on each reminder day (for example 7, 5, 3 and 1 days before the cancel date) while the invoice is unpaid.",
  renewed: "Sent when the invoice is paid before the cancel date.",
  cancelled: "Sent when the cancel date passes without payment.",
  reinstated: "Sent when payment arrives after a policy was cancelled.",
};

export const REMINDER_CHOICES = [10, 7, 5, 3, 2, 1] as const;
