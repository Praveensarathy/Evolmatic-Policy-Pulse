import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client, types } from "pg";

types.setTypeParser(1082, (v: string) => v); // dates as plain strings, same as the app

const ROOT = join(__dirname, "..", "..");
export const PG_PORT = Number(process.env.PP_PGPORT ?? 54329);

export function connect(database: string) {
  return new Client({ host: "127.0.0.1", port: PG_PORT, user: "postgres", database });
}

export function migrationFiles(): string[] {
  const dir = join(ROOT, "supabase", "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8"));
}

/** Creates a fresh empty database with the Supabase stand-in applied. */
export async function createFreshDb(name: string) {
  const admin = connect("postgres");
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();
  const c = connect(name);
  await c.connect();
  await c.query(readFileSync(join(ROOT, "tests", "support", "supabase-stub.sql"), "utf8"));
  return c;
}

export async function applyMigrations(c: Client) {
  for (const sql of migrationFiles()) await c.query(sql);
}

export async function dropDb(name: string) {
  const admin = connect("postgres");
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.end();
}

/** Runs queries as a signed-in user (RLS applies). userId = auth user id. */
export async function asUser<T>(c: Client, userId: string, fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const r = await fn();
    await c.query("rollback");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

/** Like asUser, but COMMITS. Used to set up shared test data through the real app functions. */
export async function asUserCommit<T>(c: Client, userId: string, fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const r = await fn();
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}
