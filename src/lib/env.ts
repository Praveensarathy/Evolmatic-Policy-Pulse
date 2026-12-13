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
  /** Email service (Milestone 6). Optional: without them sends are logged as failed ("not set up"). */
  get resendKey(): string | undefined {
    return process.env.RESEND_API_KEY || undefined;
  },
  /** An address on the verified sending domain, e.g. notices@your-domain.com. */
  get emailFromAddress(): string | undefined {
    return process.env.EMAIL_FROM_ADDRESS || undefined;
  },
  get databaseUrl() {
    return need("DATABASE_URL");
  },
};
