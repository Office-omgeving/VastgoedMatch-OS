import {
  APP_AUTH_STORAGE_KEY,
  APP_DATABASE_SCHEMA,
  APP_EDGE_FUNCTION_PREFIX,
  APP_ENV_PREFIX,
  APP_RECORD_NAMESPACE,
  APP_REALTIME_PREFIX,
  APP_SUPABASE_PROJECT_ID,
  APP_STORAGE_PREFIX,
  LEGACY_RECORD_NAMESPACE,
  getAppRoundRobinKey,
  getNamespacedEdgeFunctionName,
  getNamespacedEnvVarName,
  getNamespacedRealtimeChannelName,
  getNamespacedStorageBucketName,
  withAppNamespace,
} from "@/lib/supabase-namespace";

describe("supabase namespace guardrails", () => {
  it("pins this repo to the dedicated VastgoedMatch Supabase project", () => {
    expect(APP_SUPABASE_PROJECT_ID).toBe("owqvxyzyouvmlsfizulq");
  });

  it("uses a dedicated database schema for new app-specific objects", () => {
    expect(APP_DATABASE_SCHEMA).toBe("vastgoedmatch_os");
  });

  it("uses a dedicated auth storage key", () => {
    expect(APP_AUTH_STORAGE_KEY).toBe("sb-vastgoedmatch-os-auth");
  });

  it("pins shared-table records to the VastgoedMatch namespace", () => {
    expect(APP_RECORD_NAMESPACE).toBe("vastgoedmatch_os");
    expect(LEGACY_RECORD_NAMESPACE).toBe("testaannemer");
    expect(getAppRoundRobinKey("dakwerken")).toBe("vastgoedmatch_os:dakwerken");
    expect(withAppNamespace({ name: "Demo" })).toEqual({
      app_namespace: "vastgoedmatch_os",
      name: "Demo",
    });
  });

  it("prefixes new edge functions", () => {
    expect(APP_EDGE_FUNCTION_PREFIX).toBe("vastgoedmatch");
    expect(getNamespacedEdgeFunctionName("receive-lead")).toBe("vastgoedmatch-receive-lead");
  });

  it("prefixes new storage buckets", () => {
    expect(APP_STORAGE_PREFIX).toBe("vastgoedmatch-os");
    expect(getNamespacedStorageBucketName("attachments")).toBe("vastgoedmatch-os-attachments");
  });

  it("prefixes realtime channels", () => {
    expect(APP_REALTIME_PREFIX).toBe("vastgoedmatch");
    expect(getNamespacedRealtimeChannelName("lead-updates")).toBe("vastgoedmatch:lead-updates");
  });

  it("prefixes project-specific env vars", () => {
    expect(APP_ENV_PREFIX).toBe("VITE_VASTGOEDMATCH");
    expect(getNamespacedEnvVarName("API_KEY")).toBe("VITE_VASTGOEDMATCH_API_KEY");
  });
});
