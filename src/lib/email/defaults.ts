import type { TemplateKind } from "../settings-types";

/** The standard texts. They must match what the database gives a new agency (a test checks this). */
export const DEFAULT_TEMPLATES: Record<TemplateKind, { subject: string; body: string }> = {
  noc: {
    subject: "Important: your {{policy_type}} policy ends on {{cancel_date}} unless payment is received",
    body: "Hello {{first_name}},\n\nWe have received a notice of cancellation for your {{policy_type}} policy {{policy_no}}. Your policy will end on {{cancel_date}} unless we receive your payment of {{amount_due}}.\n\nTo keep your cover, please pay now or contact customer service at {{agency_phone}}.\n\n{{agency_name}}",
  },
  reminder: {
    subject: "Reminder: your policy ends in {{days_left}}",
    body: "Hello {{first_name}},\n\nYour {{policy_type}} policy {{policy_no}} ends in {{days_left}}, on {{cancel_date}}. We have not yet received your payment of {{amount_due}}.\n\nPlease pay or call customer service at {{agency_phone}} so you stay covered.\n\n{{agency_name}}",
  },
  renewed: {
    subject: "Thank you: your {{policy_type}} policy is renewed",
    body: "Hello {{first_name}},\n\nCongratulations, we received your payment. Your {{policy_type}} policy {{policy_no}} is renewed and you are covered until {{next_term_end}}.\n\nThank you for staying with us.\n\n{{agency_name}}",
  },
  cancelled: {
    subject: "Your {{policy_type}} policy has been cancelled",
    body: "Hello {{first_name}},\n\nYour {{policy_type}} policy {{policy_no}} ended on {{cancel_date}} because we did not receive payment.\n\nPlease visit customer service or call {{agency_phone}} to talk about getting covered again.\n\n{{agency_name}}",
  },
  reinstated: {
    subject: "Your {{policy_type}} policy has been reinstated",
    body: "Hello {{first_name}},\n\nWe received your payment. Your {{policy_type}} policy {{policy_no}} has been reinstated and you are covered until {{next_term_end}}.\n\n{{agency_name}}",
  },
};
