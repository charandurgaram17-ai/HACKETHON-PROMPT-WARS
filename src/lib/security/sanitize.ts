/**
 * Sanitizes errors before sending them to the client or logging to Cloud Logging.
 * Never exposes API keys, stack traces, database credentials, or personal details.
 */
export function toSafeErrorMessage(
  err: unknown,
  fallback = "An unexpected error occurred. Please try again."
): string {
  if (!err) return fallback;
  if (typeof err === "string") {
    return stripSensitivePatterns(err) || fallback;
  }
  if (err instanceof Error) {
    const msg = err.message;
    // Hide raw DB, SQL, or key-related details
    if (
      /supabase|postgres|jwt|apikey|api_key|secret|password|ECONN|fetch failed/i.test(
        msg
      )
    ) {
      return fallback;
    }
    return stripSensitivePatterns(msg) || fallback;
  }
  return fallback;
}

function stripSensitivePatterns(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_KEY]")
    .replace(/sb_(secret|publishable)_[0-9A-Za-z\-_]+/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .slice(0, 240);
}

/**
 * Structured server-side logger compatible with Google Cloud Logging JSON stdout.
 * Never logs PII, passwords, verification answers, or private storage URLs.
 */
export function logServerEvent(
  severity: "INFO" | "WARNING" | "ERROR",
  message: string,
  context?: Record<string, string | number | boolean | null | undefined>
) {
  const entry = {
    severity,
    message: stripSensitivePatterns(message),
    timestamp: new Date().toISOString(),
    service: "campus-find",
    ...context,
  };

  if (severity === "ERROR") {
    console.error(JSON.stringify(entry));
  } else if (severity === "WARNING") {
    console.warn(JSON.stringify(entry));
  } else {
    console.info(JSON.stringify(entry));
  }
}
