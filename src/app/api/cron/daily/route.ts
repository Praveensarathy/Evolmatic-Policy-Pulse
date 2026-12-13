import { timingSafeEqual } from "node:crypto";
import { withService } from "@/lib/db";
import { runDueAgencies, type Tx } from "@/lib/engine";
import { getProvider } from "@/lib/email/provider-env";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // no secret set: the route is closed
  const given = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Called every hour by the scheduler. Runs the morning (from 8:00) and evening (23:00) checks that are due, in each agency's own time zone. */
export async function GET(req: Request) {
  if (!authorised(req)) return new Response("Not allowed", { status: 401 });
  const sender = getProvider();
  const tx: Tx = (fn) => withService((c) => fn(c));
  const runs = await runDueAgencies(tx, sender, new Date());
  return Response.json({
    ranAgencies: runs.length,
    runs: runs.map((r) => ({ kind: r.kind, date: r.runDate, looked: r.looked, actions: r.actions, errors: r.errors.length })),
  });
}
