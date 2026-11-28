/**
 * Render's free web services spin down after ~15 minutes without inbound traffic.
 * Pinging our own public URL every 10 minutes goes through Render's proxy, counts as
 * traffic and keeps the instance (and the in-process email worker) awake.
 *
 * Enabled when KEEP_ALIVE_URL is set, or automatically on Render through the
 * RENDER_EXTERNAL_URL variable Render injects. Set KEEP_ALIVE_URL=off to disable.
 */
const intervalMs = 10 * 60 * 1000;

export function startKeepAlive(environment: NodeJS.ProcessEnv = process.env): (() => void) | null {
  const configured = environment.KEEP_ALIVE_URL ?? environment.RENDER_EXTERNAL_URL;
  if (!configured || configured === "off") return null;

  const target = new URL("/health", configured).toString();
  const ping = async () => {
    try {
      const response = await fetch(target, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) console.warn({ event: "keep_alive.failed", status: response.status });
    } catch (error) {
      console.warn({ event: "keep_alive.failed", error: error instanceof Error ? error.message : String(error) });
    }
  };

  const timer = setInterval(() => void ping(), intervalMs);
  timer.unref();
  console.info({ event: "keep_alive.started", target, everyMinutes: intervalMs / 60_000 });
  return () => clearInterval(timer);
}
