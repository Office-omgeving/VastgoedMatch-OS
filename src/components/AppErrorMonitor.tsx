import { useEffect } from "react";

import { reportClientError } from "@/lib/error-reporting";

export function AppErrorMonitor() {
  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      reportClientError({
        context: {
          column: event.colno ?? null,
          filename: event.filename ?? null,
          line: event.lineno ?? null,
        },
        error: event.error ?? event.message,
        tags: { type: "window.error" },
        title: "Uncaught frontend error",
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      reportClientError({
        error: event.reason,
        tags: { type: "unhandledrejection" },
        title: "Unhandled promise rejection",
      });
    };

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleUnhandledRejection);

    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleUnhandledRejection);
    };
  }, []);

  return null;
}
