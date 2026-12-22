export const BOOKING_URL = "https://calendly.com/evolmatic/30min";
// The cost calculator on the Evolmatic website (insurance page).
export const CALCULATOR_URL = "https://evolmatic.com/industries/insurance?from=policypulse#calculator";

export const SCREENS = [
  { key: "today", label: "Today", cap: "What needs attention today, with upcoming and past follow-ups and the number of policies in each status." },
  { key: "policies", label: "Policies", cap: "Every policy with its status, its invoice and a full history of changes and emails." },
  { key: "emails", label: "Emails", cap: "Every email with its full text, its recipient and its status. Cancellation emails can wait for approval." },
  { key: "templates", label: "Templates", cap: "Edit the wording of all five emails and preview each one with policy details before saving." },
  { key: "reports", label: "Reports", cap: "Reminders, renewals, reinstatements and cancellations by month, and the policies retained." },
] as const;

export const SCENARIOS = [
  {
    label: "Customer pays on a reminder day",
    steps: [
      { status: "NOC issued", text: "The morning check finds the notice of cancellation (NOC) and marks it as issued.", email: "First email" },
      { status: "NOC issued", text: "Seven days before the cancel date, the invoice is still unpaid.", email: "Reminder email" },
      { status: "NOC issued", text: "Your team marks the invoice paid.", email: null },
      { status: "Renewed", text: "The next check finds the payment, and no further reminder is sent.", email: "Renewed email" },
    ],
    outcome: "Renewed. Reminders stop and the customer receives a confirmation.",
  },
  {
    label: "Customer pays after the cancel date",
    steps: [
      { status: "NOC issued", text: "The customer receives a first email, then reminders 7, 5, 3 and 1 days before the cancel date.", email: "First email and reminders" },
      { status: "Cancelled", text: "The cancel date passes without payment. The status changes at the end of that day, and the email can wait for your approval.", email: "Cancelled email" },
      { status: "Reinstated", text: "Payment arrives later. At the next morning check the policy is reinstated.", email: "Reinstated email" },
    ],
    outcome: "Reinstated. The late payment is recorded and the customer is informed.",
  },
  {
    label: "The notice is withdrawn",
    steps: [
      { status: "NOC issued", text: "A notice was entered and the customer was told.", email: "First email" },
      { status: "Active", text: "The cancel date is removed. The policy returns to Active, reminders stop and the change is recorded.", email: null },
    ],
    outcome: "Active again. No further emails are sent, and the history shows the reason.",
  },
] as const;
