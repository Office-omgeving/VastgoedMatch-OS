export const APP_SUPABASE_PROJECT_ID = "owqvxyzyouvmlsfizulq" as const;
export const APP_DATABASE_SCHEMA = "vastgoedmatch_os" as const;
export const APP_RECORD_NAMESPACE = "vastgoedmatch_os" as const;
export const LEGACY_RECORD_NAMESPACE = "testaannemer" as const;
export const APP_AUTH_STORAGE_KEY = "sb-vastgoedmatch-os-auth" as const;
export const APP_EDGE_FUNCTION_PREFIX = "vastgoedmatch" as const;
export const APP_STORAGE_PREFIX = "vastgoedmatch-os" as const;
export const APP_REALTIME_PREFIX = "vastgoedmatch" as const;
export const APP_ENV_PREFIX = "VITE_VASTGOEDMATCH" as const;

export const getNamespacedEdgeFunctionName = (name: string) =>
  `${APP_EDGE_FUNCTION_PREFIX}-${name}`;

export const getNamespacedStorageBucketName = (name: string) =>
  `${APP_STORAGE_PREFIX}-${name}`;

export const getNamespacedRealtimeChannelName = (name: string) =>
  `${APP_REALTIME_PREFIX}:${name}`;

export const getNamespacedEnvVarName = (name: string) =>
  `${APP_ENV_PREFIX}_${name}`;

export const getAppRoundRobinKey = (product: string) =>
  `${APP_RECORD_NAMESPACE}:${product}`;

export const withAppNamespace = <T extends Record<string, unknown>>(payload: T) => ({
  ...payload,
  app_namespace: APP_RECORD_NAMESPACE,
});
