import { supabase } from "@/integrations/supabase/client";

type ClientErrorPayload = {
  context?: Record<string, unknown>;
  error?: unknown;
  severity?: "error" | "warning";
  tags?: Record<string, string>;
  title: string;
};

const recentErrorFingerprints = new Map<string, number>();
const DEDUPE_WINDOW_MS = 30_000;

function serializeError(error: unknown) {
  if (error instanceof Error) {
    return {
      message: error.message,
      name: error.name,
      stack: error.stack ?? null,
    };
  }

  if (typeof error === "string") {
    return { message: error };
  }

  return error;
}

function buildFingerprint(title: string, error: unknown) {
  const serialized = serializeError(error);
  return JSON.stringify({
    message: typeof serialized === "object" && serialized !== null && "message" in serialized ? serialized.message : String(serialized),
    path: window.location.pathname,
    title,
  });
}

export async function reportClientError(payload: ClientErrorPayload) {
  const fingerprint = buildFingerprint(payload.title, payload.error);
  const now = Date.now();
  const previous = recentErrorFingerprints.get(fingerprint);

  if (previous && now - previous < DEDUPE_WINDOW_MS) {
    return;
  }

  recentErrorFingerprints.set(fingerprint, now);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;

    await supabase.functions.invoke("report-app-error", {
      body: {
        context: {
          ...payload.context,
          current_url: window.location.href,
          pathname: window.location.pathname,
          user_agent: navigator.userAgent,
          user_email: session?.user?.email ?? null,
          user_id: session?.user?.id ?? null,
        },
        error: serializeError(payload.error),
        function_name: "frontend",
        severity: payload.severity ?? "error",
        source: "frontend",
        tags: payload.tags ?? {},
        title: payload.title,
      },
    });
  } catch (reportingError) {
    console.error("Client error reporting failed:", reportingError);
  }
}
