/* Wordmark in the Evolmatic style (Inter Tight, ink) with the product name in the brand gradient.
   To use the official logo image instead, put it in /public/logo.png and swap the first span for an <img>. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex flex-col items-end leading-none">
      <span className={`font-display font-extrabold tracking-tight text-ink ${compact ? "text-2xl" : "text-3xl"}`}>evolmatic</span>
      <span className={`grad font-display font-extrabold ${compact ? "-mt-0.5 text-lg" : "-mt-0.5 text-2xl"}`}>PolicyPulse</span>
    </span>
  );
}
