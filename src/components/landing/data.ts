export const BOOKING_URL = "https://calendly.com/evolmatic/30min";

export const SCREENS = [
  { key: "today", label: "Today", cap: "What needs attention today, the next follow-ups and the past ones, with a counter for every policy status." },
  { key: "policies", label: "Policies", cap: "Every policy with its status and invoice, searchable, with the full history of changes and emails behind it." },
  { key: "emails", label: "Emails", cap: "Every email with its full text, who it went to and its state. Cancellation emails can wait for approval." },
  { key: "templates", label: "Templates", cap: "The five emails, edited with a live preview filled from a real policy. A wrong field is caught before saving." },
  { key: "reports", label: "Reports", cap: "Monthly counts of reminders, renewals, reinstatements and cancellations, and the policies kept." },
] as const;

export const SCENARIOS = [
  {
    label: "Customer pays on a reminder day",
    steps: [
      { status: "NOC issued", text: "The morning check sees the notice of cancellation and moves the policy to NOC issued.", email: "Heads-up email" },
      { status: "NOC issued", text: "The 7-day mark arrives and the invoice is unpaid.", email: "Reminder email" },
      { status: "NOC issued", text: "Your team marks the invoice paid.", email: null },
      { status: "Renewed", text: "At the next check, payment is seen first. No further reminder goes out.", email: "Renewed email" },
    ],
    outcome: "Renewed. The reminders stop and the customer is thanked.",
  },
  {
    label: "Customer pays after the cancel date",
    steps: [
      { status: "NOC issued", text: "Heads-up, then reminders on the 7th, 5th, 3rd and 1st day before the cancel date.", email: "Heads-up and reminders" },
      { status: "Cancelled", text: "The cancel date passes without payment. The status changes at the end of that day, and the email can wait for your approval.", email: "Cancelled email" },
      { status: "Reinstated", text: "Payment arrives later. At the next morning check the policy is reinstated.", email: "Reinstated email" },
    ],
    outcome: "Reinstated. A late payment is never missed.",
  },
  {
    label: "The notice is withdrawn",
    steps: [
      { status: "NOC issued", text: "A notice was entered and the customer was told.", email: "Heads-up email" },
      { status: "Active", text: "The cancel date is removed. The policy returns to Active, reminders stop and a note is written to the history.", email: null },
    ],
    outcome: "Active again. No further emails, and the history shows why.",
  },
] as const;
