import { describe, expect, it } from "vitest";

import {
  buildTeamleaderAccountConflictMessage,
  markTeamleaderConnectionConflict,
  markTeamleaderConnectionHealthy,
  mergeTeamleaderConfigs,
} from "../../supabase/functions/_shared/teamleader.ts";
import { getTeamleaderConnectionSummary } from "../lib/teamleader-config";

describe("teamleader account conflicts", () => {
  it("markeert een conflict met context voor interne opvolging", () => {
    const conflict = markTeamleaderConnectionConflict(
      {
        account_uuid: "acc-1",
        access_token: "token",
      },
      {
        account_uuid: "acc-1",
        conflicting_partner_id: "partner-2",
        conflicting_partner_name: "Tectura",
        conflicting_product: "dakwerken",
      },
      "2026-03-20T10:00:00.000Z",
    );

    expect(conflict.health_status).toBe("account_conflict");
    expect(conflict.conflict_partner_name).toBe("Tectura");
    expect(conflict.conflict_partner_product).toBe("dakwerken");
    expect(conflict.last_token_error).toBe(buildTeamleaderAccountConflictMessage({
      account_uuid: "acc-1",
      conflicting_partner_id: "partner-2",
      conflicting_partner_name: "Tectura",
      conflicting_product: "dakwerken",
    }));
  });

  it("wist conflictmetadata zodra de koppeling opnieuw gezond is", () => {
    const healthy = markTeamleaderConnectionHealthy(
      {
        account_uuid: "acc-1",
        conflict_account_uuid: "acc-1",
        conflict_detected_at: "2026-03-20T10:00:00.000Z",
        conflict_partner_id: "partner-2",
        conflict_partner_name: "Tectura",
        conflict_partner_product: "dakwerken",
        health_status: "account_conflict",
        last_token_error: "conflict",
      },
      { checkedAt: "2026-03-20T10:05:00.000Z" },
    );

    expect(healthy.health_status).toBe("healthy");
    expect(healthy.conflict_account_uuid).toBeNull();
    expect(healthy.conflict_partner_name).toBeNull();
    expect(healthy.last_token_error).toBeNull();
  });

  it("maakt conflictinfo beschikbaar in de frontend summary", () => {
    const summary = getTeamleaderConnectionSummary({
      account_name: "Aquavent Teamleader",
      conflict_partner_name: "Tectura",
      conflict_partner_product: "dakwerken",
      health_status: "account_conflict",
      last_token_error: "Teamleader-accountconflict: deze account is al gekoppeld aan Tectura (dakwerken).",
    });

    expect(summary.healthStatus).toBe("account_conflict");
    expect(summary.conflictPartnerName).toBe("Tectura");
    expect(summary.conflictPartnerProduct).toBe("dakwerken");
    expect(summary.lastTokenError).toContain("Teamleader-accountconflict");
  });

  it("laat gedeelde partnercredentials staan wanneer productconfig legacy null-velden bevat", () => {
    const merged = mergeTeamleaderConfigs(
      {
        client_id: "partner-client",
        client_secret: "partner-secret",
        access_token: "partner-token",
      },
      {
        client_id: null,
        client_secret: null,
        access_token: null,
        enabled: true,
        scopes: ["contacts", "deals"],
      },
    );

    expect(merged.client_id).toBe("partner-client");
    expect(merged.client_secret).toBe("partner-secret");
    expect(merged.access_token).toBe("partner-token");
    expect(merged.enabled).toBe(true);
  });
});
