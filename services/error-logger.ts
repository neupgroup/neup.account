import "server-only";

import { logger } from "@neup/logica/logger";

type LogType =
  "ai" | "database" | "validation" | "auth" | "unknown" | "webhook";
type ReportType = "auto" | "submitted";

/** Convert thrown values into a stable message for the shared logger. */
function normalizeError(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return { message: error.message, stack: error.stack };
  }

  if (typeof error === "string") return { message: error };

  try {
    return { message: JSON.stringify(error) ?? String(error) };
  } catch {
    return { message: String(error) };
  }
}

/** Send a structured error to the shared Logica logger. */
export async function logError(
  type: LogType,
  error: unknown,
  context: string = "No context",
  reportType: ReportType = "auto",
): Promise<void> {
  const normalized = normalizeError(error);

  try {
    const response = await logger()
      .type(type)
      .data({
        message: normalized.message,
        stack: normalized.stack,
        context,
        reportType,
        timestamp: new Date().toISOString(),
      })
      .log();

    if (!response.ok) {
      console.error(
        "[error-logger] Logica logger rejected the error log.",
        response.body,
      );
    }
  } catch (loggerError) {
    console.error(
      "[error-logger] Could not send error log to Logica logger.",
      loggerError,
    );
    console.error("[error-logger] Original error:", {
      type,
      context,
      ...normalized,
    });
  }
}
