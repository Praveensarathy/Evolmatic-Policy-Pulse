import "server-only";
import { env } from "../env";
import { ResendProvider, type EmailProvider } from "./provider";

/** The real provider, or null while the key and sending address are not set on the server. */
export function getProvider(): { provider: EmailProvider; fromAddress: string } | null {
  const key = env.resendKey;
  const from = env.emailFromAddress;
  if (!key || !from) return null;
  return { provider: new ResendProvider(key), fromAddress: from };
}
