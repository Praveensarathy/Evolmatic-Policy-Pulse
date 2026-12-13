export type PolicyStatus = "active" | "noc_issued" | "renewed" | "cancelled" | "reinstated";

export const STATUSES: PolicyStatus[] = ["active", "noc_issued", "renewed", "cancelled", "reinstated"];

export const STATUS_LABEL: Record<PolicyStatus, string> = {
  active: "Active",
  noc_issued: "NOC issued",
  renewed: "Renewed",
  cancelled: "Cancelled",
  reinstated: "Reinstated",
};

export const STATUS_TONE: Record<PolicyStatus, "slate" | "amber" | "green" | "red" | "violet"> = {
  active: "slate",
  noc_issued: "amber",
  renewed: "green",
  cancelled: "red",
  reinstated: "violet",
};

export const EMAIL_KIND_LABEL: Record<string, string> = {
  noc: "NOC heads-up",
  reminder: "Reminder",
  renewed: "Renewed",
  cancelled: "Cancelled",
  reinstated: "Reinstated",
};
