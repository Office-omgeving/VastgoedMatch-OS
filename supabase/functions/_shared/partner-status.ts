export type PartnerStatus = "active" | "paused" | "blocked" | null | undefined;

export function partnerCanReceiveLeads(status: PartnerStatus): status is "active" {
  return status === "active";
}

export function getPartnerStatusBlockReason(status: PartnerStatus): string {
  if (status === "paused") {
    return "Partner is gepauzeerd en kan geen leads ontvangen.";
  }

  if (status === "blocked") {
    return "Partner is geblokkeerd en kan geen leads ontvangen.";
  }

  return "Partner is niet actief en kan geen leads ontvangen.";
}
