/** The columns PolicyPulse understands (decision B1). Everything else in a sheet is ignored. */
export const FIELDS = [
  { key: "firstName", label: "First name", required: true, aliases: ["first name", "firstname", "first", "given name", "customer first name", "insured first name"] },
  { key: "lastName", label: "Last name", required: true, aliases: ["last name", "lastname", "last", "surname", "family name", "customer last name", "insured last name"] },
  { key: "email", label: "Email", required: false, aliases: ["email", "email address", "e-mail", "customer email", "insured email"] },
  { key: "policyNo", label: "Policy number", required: true, aliases: ["policy number", "policy no", "policy #", "policy", "policy num", "policynumber", "policyno"] },
  { key: "type", label: "Type (auto or home)", required: true, aliases: ["type", "policy type", "line of business", "lob", "product"] },
  { key: "nextTermEnd", label: "Next term end", required: true, aliases: ["next term end", "term end", "expiration date", "expiry date", "expiration", "next term ends", "renewal date"] },
  { key: "cancelDate", label: "Cancel date", required: false, aliases: ["cancel date", "cancellation date", "cancel", "noc date", "notice cancel date", "cancel effective date"] },
  { key: "amount", label: "Amount due", required: true, aliases: ["amount due", "amount", "balance", "premium due", "balance due", "invoice amount"] },
  { key: "paid", label: "Paid (yes or no)", required: false, aliases: ["paid", "is paid", "paid?", "payment received"] },
  { key: "paidOn", label: "Paid on", required: false, aliases: ["paid on", "paid date", "payment date", "date paid"] },
] as const;

export type FieldKey = (typeof FIELDS)[number]["key"];
export const REQUIRED = FIELDS.filter((f) => f.required).map((f) => f.key);

/** The exact header row of the template file. */
export const TEMPLATE_HEADERS = [
  "First name", "Last name", "Email", "Policy number", "Type", "Next term end",
  "Cancel date", "Amount due", "Paid", "Paid on",
];

export const LIMITS = { maxBytes: 2 * 1024 * 1024, maxRows: 5000, maxColumns: 60, maxCell: 300 };
