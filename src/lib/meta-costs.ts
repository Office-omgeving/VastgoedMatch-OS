import type { Json } from "@/integrations/supabase/types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getMetaCampaignId(extraConfig: unknown) {
  if (!isRecord(extraConfig)) return null;
  const value = extraConfig.meta_campaign_id;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

export function setMetaCampaignId(extraConfig: unknown, campaignId: string): Json {
  const nextConfig = isRecord(extraConfig) ? { ...extraConfig } : {};
  const trimmed = campaignId.trim();

  if (trimmed) {
    nextConfig.meta_campaign_id = trimmed;
  } else {
    delete nextConfig.meta_campaign_id;
  }

  return nextConfig as Json;
}

export function normalizeMetaAdAccountId(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("act_") ? trimmed : `act_${trimmed.replace(/^act_/i, "")}`;
}
