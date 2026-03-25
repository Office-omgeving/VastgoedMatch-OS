export type LeadQualityStatus = "pending" | "passed" | "review" | "failed";

export const leadQualityStatusMap: Record<
  LeadQualityStatus,
  { description: string; label: string; variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  pending: {
    description: "Nog niet gecontroleerd",
    label: "Nog te screenen",
    variant: "outline",
  },
  passed: {
    description: "Klaar voor distributie",
    label: "Goedgekeurd",
    variant: "default",
  },
  review: {
    description: "Controle aanbevolen",
    label: "Review nodig",
    variant: "secondary",
  },
  failed: {
    description: "Geblokkeerd voor distributie",
    label: "Geblokkeerd",
    variant: "destructive",
  },
};

export function getLeadQualityStatusMeta(status: string | null | undefined) {
  return leadQualityStatusMap[(status as LeadQualityStatus) || "pending"] ?? leadQualityStatusMap.pending;
}

export function getLeadQualityScoreAccent(score: number | null | undefined) {
  const safeScore = score ?? 0;
  if (safeScore >= 75) return "text-primary";
  if (safeScore >= 50) return "text-amber-600";
  return "text-destructive";
}

export function formatLeadQualityLineStatus(value: string | null | undefined) {
  if (!value) return "Niet gecontroleerd";

  const normalized = value.toLowerCase().replace(/_/g, " ");
  if (normalized === "in use") return "In gebruik";
  if (normalized === "not in use") return "Niet in gebruik";
  if (normalized === "reachable") return "Bereikbaar";
  if (normalized === "unreachable") return "Niet bereikbaar";
  if (normalized === "active") return "Actief";
  if (normalized === "inactive") return "Inactief";
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function formatLeadQualityLineType(value: string | null | undefined) {
  if (!value) return "Onbekend";

  const normalized = value.toLowerCase();
  if (normalized === "mobile") return "Mobiel";
  if (normalized === "landline") return "Vast nummer";
  if (normalized === "fixed_voip") return "VoIP (vast)";
  if (normalized === "non_fixed_voip") return "VoIP";
  if (normalized === "voip") return "VoIP";
  return normalized.replace(/_/g, " ");
}

export function formatLeadQualityResult(value: string | null | undefined) {
  switch (value) {
    case "complete":
      return "Volledig";
    case "partial":
      return "Deels ingevuld";
    case "suspicious":
      return "Verdacht";
    case "business":
      return "Zakelijk/geldig";
    case "generic":
      return "Geldig privé-adres";
    case "disposable":
      return "Wegwerpmail";
    case "invalid":
      return "Ongeldig";
    case "missing":
      return "Ontbreekt";
    case "invalid_format":
      return "Ongeldig formaat";
    case "suspicious_pattern":
      return "Verdacht nummerpatroon";
    case "sequence_pattern":
      return "Eenvoudige cijferreeks";
    case "openai_plausible":
      return "OpenAI: plausibel";
    case "openai_review":
      return "OpenAI: review nodig";
    case "openai_suspicious":
      return "OpenAI: verdacht";
    case "openai_unavailable":
      return "OpenAI niet beschikbaar";
    case "override":
      return "Manuele override";
    default:
      return value ? value.replace(/_/g, " ") : "Onbekend";
  }
}
