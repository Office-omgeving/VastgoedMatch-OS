import { FormEvent, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, ShieldCheck, Smartphone, TestTube2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatLeadQualityResult } from "@/lib/lead-quality";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PhoneScreeningPreview = {
  aiConfidence: "low" | "medium" | "high" | null;
  blockDistribution: boolean;
  formatValid: boolean;
  normalizedPhone: string | null;
  phoneActive: boolean | null;
  phoneE164: string | null;
  phoneLineStatus: string | null;
  phoneLineType: string | null;
  result: string;
  reviewRecommended: boolean;
  score: number;
  summary: string;
  twilioErrorMessage: string | null;
  twilioLookupSuccess: boolean;
};

type ScreeningResponse = {
  entered_phone: string;
  screening: PhoneScreeningPreview;
  success: boolean;
};

async function invokePhoneTest(phone: string) {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/screen-lead-quality`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ action: "test_phone", phone }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = typeof body?.error === "string"
      ? body.error
      : typeof body?.message === "string"
        ? body.message
        : `Test mislukt (${response.status})`;
    throw new Error(message);
  }

  return response.json() as Promise<ScreeningResponse>;
}

function getPreviewStatus(screening: PhoneScreeningPreview) {
  if (screening.blockDistribution) {
    return {
      icon: ShieldAlert,
      label: "Zou blokkeren",
      tone: "destructive" as const,
    };
  }

  if (screening.reviewRecommended) {
    return {
      icon: AlertTriangle,
      label: "Review nodig",
      tone: "secondary" as const,
    };
  }

  return {
    icon: ShieldCheck,
    label: "Zou doorgaan",
    tone: "default" as const,
  };
}

export default function LeadScreeningTesterCard() {
  const [phone, setPhone] = useState("");

  const testMutation = useMutation({
    mutationFn: invokePhoneTest,
    onError: (error) => {
      toast({ title: "Test mislukt", description: error.message, variant: "destructive" });
    },
  });

  const screening = testMutation.data?.screening;
  const status = screening ? getPreviewStatus(screening) : null;
  const StatusIcon = status?.icon;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = phone.trim();
    if (!trimmed) {
      toast({ title: "Nummer ontbreekt", description: "Voer eerst een telefoonnummer in.", variant: "destructive" });
      return;
    }

    testMutation.mutate(trimmed);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TestTube2 className="h-4 w-4" /> Lead screening tester
        </CardTitle>
        <CardDescription>
          Test vooraf of een telefoonnummer door onze huidige lead screening geraakt, geblokkeerd of op review gezet zou worden.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="lead-screening-phone">Telefoonnummer</Label>
            <Input
              id="lead-screening-phone"
              placeholder="bv. 0470123456 of +32470123456"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Ondersteunt lokale en internationale schrijfwijzen voor BE/NL, zoals `04...`, `06...`, `+32...` en `+31...`.
            </p>
          </div>
          <Button type="submit" className="self-end gap-2" disabled={testMutation.isPending}>
            {testMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <TestTube2 className="h-4 w-4" />}
            Test nummer
          </Button>
        </form>

        {screening ? (
          <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={status?.tone}>{status?.label}</Badge>
              <Badge variant="outline">{formatLeadQualityResult(screening.result)}</Badge>
              {StatusIcon ? (
                <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                  <StatusIcon className="h-4 w-4" />
                  Score {screening.score}
                </span>
              ) : null}
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border bg-background p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Invoer</div>
                <div className="mt-2 break-all text-sm font-medium">{testMutation.data?.entered_phone}</div>
              </div>
              <div className="rounded-lg border bg-background p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Genormaliseerd</div>
                <div className="mt-2 break-all text-sm font-medium">{screening.normalizedPhone ?? "Onbekend"}</div>
              </div>
              <div className="rounded-lg border bg-background p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">E.164</div>
                <div className="mt-2 break-all text-sm font-medium">{screening.phoneE164 ?? "Niet beschikbaar"}</div>
              </div>
              <div className="rounded-lg border bg-background p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Formaat</div>
                <div className="mt-2 inline-flex items-center gap-2 text-sm font-medium">
                  {screening.formatValid ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <ShieldAlert className="h-4 w-4 text-destructive" />}
                  {screening.formatValid ? "Geldig" : "Ongeldig"}
                </div>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border bg-background p-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
                  <Smartphone className="h-3.5 w-3.5" />
                  OpenAI confidence
                </div>
                <div className="mt-2 text-sm font-medium">
                  {screening.aiConfidence === "high"
                    ? "Hoog"
                    : screening.aiConfidence === "medium"
                      ? "Gemiddeld"
                      : screening.aiConfidence === "low"
                        ? "Laag"
                        : "Onbekend"}
                </div>
              </div>
              <div className="rounded-lg border bg-background p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">OpenAI oordeel</div>
                <div className="mt-2 text-sm font-medium">{formatLeadQualityResult(screening.result)}</div>
              </div>
              <div className="rounded-lg border bg-background p-3">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Doorsturen</div>
                <div className="mt-2 text-sm font-medium">
                  {screening.blockDistribution ? "Nee, blokkeren" : screening.reviewRecommended ? "Alleen na review" : "Ja, toestaan"}
                </div>
              </div>
            </div>

            <div className="rounded-lg border bg-background p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Samenvatting</div>
              <p className="mt-2 text-sm">{screening.summary}</p>
            </div>

            {screening.twilioErrorMessage ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <div className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="h-4 w-4" />
                  Screening melding
                </div>
                <p className="mt-1">{screening.twilioErrorMessage}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
