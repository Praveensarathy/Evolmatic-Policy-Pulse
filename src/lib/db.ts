import "server-only";
import { Pool, types, type PoolClient } from "pg";
import { env } from "./env";

// Dates stay plain "YYYY-MM-DD" strings. The default would turn them into local-time Dates,
// which can shift by a day depending on the server's time zone.
types.setTypeParser(1082, (v: string) => v);

// One pool per server process. Next.js dev reloads modules, so keep it on globalThis.
const g = globalThis as unknown as { __ppPool?: Pool };
function pool(): Pool {
  if (!g.__ppPool) g.__ppPool = new Pool({ connectionString: env.databaseUrl, max: 5 });
  return g.__ppPool;
}

async function inTransaction<T>(prepare: (c: PoolClient) => Promise<void>, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("begin");
    await prepare(c);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Runs database work AS a signed-in user. The database security rules (Row-Level Security)
 * apply, so the user can only touch their own agency's rows. This is the default for every screen.
 */
export function withUser<T>(userId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(async (c) => {
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  }, fn);
}

/**
 * Runs database work with the service role (bypasses the security rules).
 * Only for server code that has already checked who the caller is: the platform admin page
 * and the daily engine. Never call this from a screen for ordinary staff.
 */
export function withService<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  return inTransaction(async (c) => {
    await c.query("set local role service_role");
  }, fn);
}
