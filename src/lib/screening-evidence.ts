import { getNamespacedStorageBucketName } from "./supabase-namespace.ts";

export const SCREENING_EVIDENCE_BUCKET = getNamespacedStorageBucketName("screening-evidence");

export const SCREENING_EVIDENCE_STATUSES = ["pending", "capturing", "captured", "failed"] as const;

export type ScreeningEvidenceStatus = (typeof SCREENING_EVIDENCE_STATUSES)[number];

function sanitizeSegment(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function buildScreeningEvidenceBasePath(params: {
  matchId: string;
  partnerId: string;
  runId: string;
}) {
  const partnerSegment = sanitizeSegment(params.partnerId) || "partner";
  const runSegment = sanitizeSegment(params.runId) || "run";
  const matchSegment = sanitizeSegment(params.matchId) || "match";

  return `${partnerSegment}/${runSegment}/${matchSegment}`;
}

export function buildScreeningEvidencePaths(params: {
  matchId: string;
  partnerId: string;
  runId: string;
}) {
  const basePath = buildScreeningEvidenceBasePath(params);

  return {
    basePath,
    focusPath: `${basePath}/focus.png`,
    fullPagePath: `${basePath}/full-page.png`,
  };
}
