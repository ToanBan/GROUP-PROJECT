import type { AppConfig } from "../config/env";

/** True when invitation emails have a way out: SMTP or the Gmail API. */
export function hasEmailTransport(config: AppConfig): boolean {
  return Boolean(config.smtpFrom && (config.smtpHost || config.gmail));
}
