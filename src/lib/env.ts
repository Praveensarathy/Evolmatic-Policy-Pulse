function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example`);
  return v;
}

export const env = {
  get supabaseUrl() {
    return need("NEXT_PUBLIC_SUPABASE_URL");
  },
  get anonKey() {
    return need("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  },
  /** Server only. Never import this file's serviceKey from client code. */
  get serviceKey() {
    return need("SUPABASE_SERVICE_ROLE_KEY");
  },
  get databaseUrl() {
    return need("DATABASE_URL");
  },
};
