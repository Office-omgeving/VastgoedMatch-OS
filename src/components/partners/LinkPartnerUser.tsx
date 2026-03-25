import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link2, Copy, Loader2 } from "lucide-react";

interface LinkPartnerUserProps {
  partnerId: string;
}

type OnboardingResponse = {
  onboarding_link: string;
  partner_name: string;
  status?: OnboardingStatusResponse;
  token: string;
};

type OnboardingStatusResponse = {
  follow_up_description: string;
  follow_up_label: string;
  follow_up_status: "already_connected" | "connected" | "connected_after_link" | "link_expired" | "link_replaced" | "not_started" | "waiting_for_customer";
  latest_link: {
    created_at: string;
    expires_at: string;
    is_active: boolean;
    onboarding_link: string | null;
    revoked_at: string | null;
  } | null;
  partner_name: string;
  teamleader: {
    account_email: string | null;
    account_name: string | null;
    connected_at: string | null;
    has_credentials: boolean;
    has_token: boolean;
    health_status: "account_conflict" | "healthy" | "reauth_required" | "refresh_failed" | null;
    last_token_error: string | null;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeOnboardingStatusResponse(value: unknown): OnboardingStatusResponse | null {
  if (!isRecord(value)) return null;
  if (!isRecord(value.teamleader)) return null;

  const latestLink = isRecord(value.latest_link) ? value.latest_link : null;
  const teamleader = value.teamleader;

  const followUpStatus = value.follow_up_status;
  const normalizedFollowUpStatus =
    followUpStatus === "already_connected" ||
    followUpStatus === "connected" ||
    followUpStatus === "connected_after_link" ||
    followUpStatus === "link_expired" ||
    followUpStatus === "link_replaced" ||
    followUpStatus === "not_started" ||
    followUpStatus === "waiting_for_customer"
      ? followUpStatus
      : "not_started";

  const healthStatus = teamleader.health_status;
  const normalizedHealthStatus =
    healthStatus === "account_conflict" ||
    healthStatus === "healthy" ||
    healthStatus === "reauth_required" ||
    healthStatus === "refresh_failed"
      ? healthStatus
      : null;

  return {
    follow_up_description: typeof value.follow_up_description === "string"
      ? value.follow_up_description
      : "Nog geen opvolgstatus beschikbaar.",
    follow_up_label: typeof value.follow_up_label === "string"
      ? value.follow_up_label
      : "Onbekend",
    follow_up_status: normalizedFollowUpStatus,
    latest_link: latestLink
      ? {
          created_at: typeof latestLink.created_at === "string" ? latestLink.created_at : "",
          expires_at: typeof latestLink.expires_at === "string" ? latestLink.expires_at : "",
          is_active: latestLink.is_active === true,
          onboarding_link: typeof latestLink.onboarding_link === "string" ? latestLink.onboarding_link : null,
          revoked_at: typeof latestLink.revoked_at === "string" ? latestLink.revoked_at : null,
        }
      : null,
    partner_name: typeof value.partner_name === "string" ? value.partner_name : "",
    teamleader: {
      account_email: typeof teamleader.account_email === "string" ? teamleader.account_email : null,
      account_name: typeof teamleader.account_name === "string" ? teamleader.account_name : null,
      connected_at: typeof teamleader.connected_at === "string" ? teamleader.connected_at : null,
      has_credentials: teamleader.has_credentials === true,
      has_token: teamleader.has_token === true,
      health_status: normalizedHealthStatus,
      last_token_error: typeof teamleader.last_token_error === "string" ? teamleader.last_token_error : null,
    },
  };
}

function formatDateTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("nl-BE");
}

function getStatusVariant(status: OnboardingStatusResponse["follow_up_status"], healthStatus: OnboardingStatusResponse["teamleader"]["health_status"]) {
  if (healthStatus === "account_conflict" || healthStatus === "refresh_failed" || healthStatus === "reauth_required") {
    return "destructive" as const;
  }

  if (status === "connected" || status === "connected_after_link" || status === "already_connected") {
    return "default" as const;
  }

  if (status === "waiting_for_customer") {
    return "outline" as const;
  }

  return "secondary" as const;
}

export function LinkPartnerUser({ partnerId }: LinkPartnerUserProps) {
  const [latestLink, setLatestLink] = useState("");
  const queryClient = useQueryClient();

  const onboardingStatusQuery = useQuery({
    queryKey: ["partner-onboarding-status", partnerId],
    enabled: Boolean(partnerId),
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("generate-partner-onboarding-link", {
        body: {
          action: "status",
          partner_id: partnerId,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return normalizeOnboardingStatusResponse(data);
    },
    refetchInterval: 60_000,
  });

  const createOnboardingLinkMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("generate-partner-onboarding-link", {
        body: { action: "generate", partner_id: partnerId },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as OnboardingResponse;
    },
    onSuccess: (data) => {
      setLatestLink(data.onboarding_link);
      const normalizedStatus = normalizeOnboardingStatusResponse(data.status);
      if (normalizedStatus) {
        queryClient.setQueryData(["partner-onboarding-status", partnerId], normalizedStatus);
      } else {
        queryClient.invalidateQueries({ queryKey: ["partner-onboarding-status", partnerId] });
      }
      toast({ title: "Kopieerbare onboardinglink klaar" });
    },
    onError: (error) => {
      toast({ title: "Onboarding link genereren mislukt", description: error.message, variant: "destructive" });
    },
  });

  const statusData = onboardingStatusQuery.data;
  const visibleLink = latestLink || statusData?.latest_link?.onboarding_link || "";
  const statusVariant = statusData ? getStatusVariant(statusData.follow_up_status, statusData.teamleader.health_status) : "secondary";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Link2 className="h-4 w-4" /> Partner Onboarding
        </CardTitle>
        <CardDescription>
          Maak een algemene onboardinglink die je zelf kunt kopieren en rechtstreeks naar de klant kunt sturen.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {onboardingStatusQuery.isLoading ? (
          <div className="flex items-center gap-2 rounded-lg border p-3 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Opvolgstatus laden...
          </div>
        ) : statusData ? (
          <div className="space-y-3 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">Opvolgstatus</p>
                <p className="text-sm text-muted-foreground">{statusData.follow_up_description}</p>
              </div>
              <Badge variant={statusVariant}>{statusData.follow_up_label}</Badge>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Laatste onboardinglink</p>
                <p className="mt-1 font-medium">{statusData.latest_link ? formatDateTime(statusData.latest_link.created_at) : "Nog geen link gemaakt"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {statusData.latest_link
                    ? statusData.latest_link.is_active
                      ? "Actief zonder vervaldatum"
                      : statusData.latest_link.revoked_at
                        ? `Vervangen op ${formatDateTime(statusData.latest_link.revoked_at)}`
                        : `Verlopen op ${formatDateTime(statusData.latest_link.expires_at)}`
                    : "Maak hieronder een eerste onboardinglink."}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Teamleader koppeling</p>
                <p className="mt-1 font-medium">{statusData.teamleader.account_name ?? "Nog niet gekoppeld"}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Verbonden sinds: {formatDateTime(statusData.teamleader.connected_at)}
                </p>
              </div>
            </div>

            {statusData.teamleader.last_token_error ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {statusData.teamleader.last_token_error}
              </div>
            ) : null}
          </div>
        ) : null}

        <Button
          type="button"
          onClick={() => createOnboardingLinkMutation.mutate()}
          disabled={createOnboardingLinkMutation.isPending}
        >
          <Link2 className="mr-2 h-4 w-4" />
          {createOnboardingLinkMutation.isPending ? "Link maken..." : "Maak algemene onboardinglink"}
        </Button>

        <p className="text-xs text-muted-foreground">
          Deze link is niet aan een specifiek e-mailadres gebonden. De klant opent de onboardingpagina en klikt daar zelf op
          `Verbinden met Teamleader`.
        </p>

        {visibleLink ? (
          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">Onboarding link</p>
            <div className="flex gap-2">
              <Input readOnly value={visibleLink} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={async () => {
                  await navigator.clipboard.writeText(visibleLink);
                  toast({ title: "Onboarding link gekopieerd" });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
