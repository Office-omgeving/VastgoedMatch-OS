import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { Copy, Loader2, TestTube2 } from "lucide-react";

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

type OnboardingDetails = {
  partner: {
    id: string;
    name: string;
  };
  products: Array<{
    id: string;
    product: string;
    enabled: boolean;
  }>;
  teamleader: {
    account_email: string | null;
    account_name: string | null;
    client_id: string | null;
    connected_at: string | null;
    health_status: "healthy" | "refresh_failed" | "reauth_required" | "account_conflict" | null;
    has_credentials: boolean;
    has_client_secret: boolean;
    has_token: boolean;
    public_status_message: string | null;
  };
  teamleader_setup: {
    developer_portal_url: string;
    marketplace_url: string;
    redirect_uri: string;
    recommended_scopes: string[];
  };
};

type TeamleaderOnboardingTestResult = {
  contact_id: string | null;
  created_scopes: string[];
  deal_id: string | null;
  product: string;
  success: boolean;
  test_lead: {
    email: string | null;
    name: string;
    phone: string | null;
    postcode: string;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeOnboardingDetails(value: unknown): OnboardingDetails {
  const record = isRecord(value) ? value : {};
  const partner = isRecord(record.partner) ? record.partner : {};
  const teamleader = isRecord(record.teamleader) ? record.teamleader : {};
  const setup = isRecord(record.teamleader_setup) ? record.teamleader_setup : {};
  const redirectUri = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/teamleader-oauth?action=callback`;

  return {
    partner: {
      id: typeof partner.id === "string" ? partner.id : "",
      name: typeof partner.name === "string" ? partner.name : "Partner",
    },
    products: Array.isArray(record.products)
      ? record.products.map((product) => {
          const entry = isRecord(product) ? product : {};
          return {
            id: typeof entry.id === "string" ? entry.id : crypto.randomUUID(),
            product: typeof entry.product === "string" ? entry.product : "",
            enabled: entry.enabled === true,
          };
        })
      : [],
    teamleader: {
      account_email: typeof teamleader.account_email === "string" ? teamleader.account_email : null,
      account_name: typeof teamleader.account_name === "string" ? teamleader.account_name : null,
      client_id: typeof teamleader.client_id === "string" ? teamleader.client_id : null,
      connected_at: typeof teamleader.connected_at === "string" ? teamleader.connected_at : null,
      health_status:
        teamleader.health_status === "healthy" ||
          teamleader.health_status === "refresh_failed" ||
          teamleader.health_status === "reauth_required" ||
          teamleader.health_status === "account_conflict"
          ? teamleader.health_status
          : null,
      has_credentials: teamleader.has_credentials === true,
      has_client_secret: teamleader.has_client_secret === true,
      has_token: teamleader.has_token === true,
      public_status_message: typeof teamleader.public_status_message === "string" ? teamleader.public_status_message : null,
    },
    teamleader_setup: {
      developer_portal_url: typeof setup.developer_portal_url === "string"
        ? setup.developer_portal_url
        : "https://developer.focus.teamleader.eu/integrations",
      marketplace_url: typeof setup.marketplace_url === "string"
        ? setup.marketplace_url
        : "https://marketplace.focus.teamleader.eu/be/nl/ontwikkel/integraties",
      redirect_uri: typeof setup.redirect_uri === "string" ? setup.redirect_uri : redirectUri,
      recommended_scopes: Array.isArray(setup.recommended_scopes)
        ? setup.recommended_scopes.filter((scope): scope is string => typeof scope === "string" && scope.length > 0)
        : ["contacts", "deals"],
    },
  };
}

async function invokePublicPartnerOnboarding(body: Record<string, unknown>) {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/partner-onboarding`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === "string"
      ? payload.error
      : "Onbekende fout";
    throw new Error(message);
  }

  if (isRecord(payload) && typeof payload.error === "string") {
    throw new Error(payload.error);
  }

  return payload;
}

export default function PartnerOnboarding() {
  const { token } = useParams<{ token: string }>();
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [testResult, setTestResult] = useState<TeamleaderOnboardingTestResult | null>(null);

  const detailsQuery = useQuery({
    queryKey: ["partner-onboarding", token],
    enabled: Boolean(token),
    queryFn: async () => {
      const data = await invokePublicPartnerOnboarding({
        action: "details",
        token,
      });
      return normalizeOnboardingDetails(data);
    },
  });

  useEffect(() => {
    if (!detailsQuery.data) return;
    setClientId(detailsQuery.data.teamleader.client_id ?? "");
    setClientSecret("");
    setTestResult(null);
    setSelectedProductId((current) => {
      const enabledProducts = detailsQuery.data.products.filter((product) => product.enabled);
      if (!enabledProducts.length) return "";
      if (enabledProducts.some((product) => product.id === current)) return current;
      return enabledProducts[0].id;
    });
  }, [detailsQuery.data]);

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: `${label} gekopieerd` });
    } catch (error) {
      toast({
        title: `${label} kopiëren mislukt`,
        description: error instanceof Error ? error.message : "Onbekende fout",
        variant: "destructive",
      });
    }
  };

  const saveCredentialsMutation = useMutation({
    mutationFn: async () => {
      const data = await invokePublicPartnerOnboarding({
        action: "save_teamleader_credentials",
        client_id: clientId,
        client_secret: clientSecret,
        token,
      });
      return data as { success: boolean };
    },
    onSuccess: async () => {
      toast({ title: "Credentials opgeslagen", description: "Klik nu op Verbinden met Teamleader." });
      setClientSecret("");
      await detailsQuery.refetch();
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      const data = await invokePublicPartnerOnboarding({
        action: "start_teamleader",
        token,
      });
      if (!data?.authorize_url) throw new Error("Geen Teamleader autorisatie-URL ontvangen");
      return data.authorize_url as string;
    },
    onSuccess: (authorizeUrl) => {
      const popup = window.open(authorizeUrl, "teamleader-oauth", "popup=yes,width=720,height=820");
      if (!popup) {
        toast({
          title: "Popup geblokkeerd",
          description: "Sta pop-ups tijdelijk toe en klik opnieuw op Verbinden met Teamleader.",
          variant: "destructive",
        });
      }
    },
    onError: (error) => {
      toast({ title: "Teamleader koppeling starten mislukt", description: error.message, variant: "destructive" });
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      const data = await invokePublicPartnerOnboarding({
        action: "test_teamleader_delivery",
        partner_product_id: selectedProductId,
        token,
      });
      return data as TeamleaderOnboardingTestResult;
    },
    onSuccess: (result) => {
      setTestResult(result);
      toast({
        title: result.deal_id ? "Teamleader test gelukt" : "Teamleader testcontact aangemaakt",
        description: result.deal_id
          ? `Contact ${result.contact_id} en deal ${result.deal_id}`
          : `Contact ${result.contact_id}`,
      });
    },
    onError: (error) => {
      toast({ title: "Teamleader test mislukt", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || event.data.source !== "teamleader-oauth") return;
      if (event.data.status === "success") {
        toast({ title: "Teamleader verbonden", description: "Kies nu een sector en klik op Test je koppeling." });
        detailsQuery.refetch();
      } else if (event.data.status === "error") {
        if (event.data.code === "account_conflict") {
          detailsQuery.refetch();
        }
        toast({
          title: "Teamleader koppeling mislukt",
          description: event.data.message ?? "Onbekende fout",
          variant: "destructive",
        });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [detailsQuery]);

  const savedClientId = detailsQuery.data?.teamleader.client_id?.trim() ?? "";
  const currentClientId = clientId.trim();
  const currentClientSecret = clientSecret.trim();
  const hasSavedCredentials = detailsQuery.data?.teamleader.has_credentials ?? false;
  const hasUnsavedCredentials = Boolean(detailsQuery.data) && (
    currentClientId !== savedClientId ||
    currentClientSecret.length > 0
  );
  const canSaveCredentials = Boolean(detailsQuery.data) &&
    currentClientId.length > 0 &&
    (currentClientSecret.length > 0 || detailsQuery.data?.teamleader.has_client_secret === true);
  const hasConnection = detailsQuery.data?.teamleader.has_token ?? false;
  const enabledProducts = detailsQuery.data?.products.filter((product) => product.enabled) ?? [];

  let nextStepTitle = "Stap 8: sla eerst je credentials op";
  let nextStepDescription = "Plak je Client ID en Client Secret hieronder en klik op Credentials opslaan.";

  if (hasSavedCredentials && hasUnsavedCredentials) {
    nextStepTitle = "Sla je aangepaste credentials opnieuw op";
    nextStepDescription = "Je hebt een nieuwe Client ID of Client Secret ingevuld. Sla die eerst op voordat je opnieuw verbindt.";
  } else if (hasSavedCredentials && !hasConnection) {
    nextStepTitle = "Stap 9: verbind met Teamleader";
    nextStepDescription = "Klik op Verbinden met Teamleader, keur de koppeling goed in Teamleader en keer daarna terug naar deze pagina.";
  } else if (hasConnection) {
    nextStepTitle = "Stap 10: test je koppeling";
    nextStepDescription = "Kies hieronder een actieve sector en klik op Test je koppeling. Controleer daarna in Teamleader of het testcontact en eventueel de testdeal in de juiste account staan.";
  }

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center gap-3">
          <BrandLogo className="h-10 w-10" />
          <div>
            <h1 className="text-2xl font-semibold">Partner onboarding</h1>
            <p className="text-sm text-muted-foreground">
              Verbind hier veilig Teamleader voor jouw partneraccount.
            </p>
          </div>
        </div>

        {detailsQuery.isLoading ? (
          <Card>
            <CardContent className="flex min-h-[180px] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </CardContent>
          </Card>
        ) : detailsQuery.isError ? (
          <Card>
            <CardHeader>
              <CardTitle>Onboardinglink niet beschikbaar</CardTitle>
              <CardDescription>
                {(detailsQuery.error as Error).message}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : detailsQuery.data ? (
          <>
            <Card>
              <CardHeader>
                <CardTitle>{detailsQuery.data.partner.name}</CardTitle>
                <CardDescription>
                  Doorloop hieronder alle Teamleader-stappen tot en met verbinden en testen. Daarna gebruiken alle actieve sectoren dezelfde Teamleader-account.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={detailsQuery.data.teamleader.health_status === "account_conflict"
                      ? "destructive"
                      : detailsQuery.data.teamleader.has_token
                        ? "default"
                        : "secondary"}
                  >
                    {detailsQuery.data.teamleader.health_status === "account_conflict"
                      ? "Accountconflict"
                      : detailsQuery.data.teamleader.has_token
                        ? "Teamleader verbonden"
                        : "Nog niet verbonden"}
                  </Badge>
                  {detailsQuery.data.teamleader.account_name ? (
                    <span className="text-sm text-muted-foreground">
                      {detailsQuery.data.teamleader.account_name}
                    </span>
                  ) : null}
                </div>

                {detailsQuery.data.teamleader.health_status === "account_conflict" && detailsQuery.data.teamleader.public_status_message ? (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    {detailsQuery.data.teamleader.public_status_message}
                  </div>
                ) : null}

                <div className="rounded-lg border bg-muted/40 p-4 text-sm">
                  <p className="font-medium">Zo stel je Teamleader volledig zelf in</p>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">
                    <li>
                      Open de Teamleader developerflow via{" "}
                      <a
                        className="font-medium text-primary underline underline-offset-4"
                        href={detailsQuery.data.teamleader_setup.marketplace_url}
                        rel="noreferrer"
                        target="_blank"
                      >
                        Marketplace &gt; Bouw &gt; Jouw integraties
                      </a>
                      .
                    </li>
                    <li>
                      Klik op <span className="font-medium text-foreground">Ga naar het Dev Portal</span> en daarna op{" "}
                      <a
                        className="font-medium text-primary underline underline-offset-4"
                        href={detailsQuery.data.teamleader_setup.developer_portal_url}
                        rel="noreferrer"
                        target="_blank"
                      >
                        Create integration
                      </a>
                      .
                    </li>
                    <li>Geef je integratie een herkenbare naam, bijvoorbeeld <span className="font-medium text-foreground">VastgoedMatch OS</span>.</li>
                    <li>Vul onder <span className="font-medium text-foreground">Marketplace</span> bij <span className="font-medium text-foreground">Short description</span> en <span className="font-medium text-foreground">Long description</span> gewoon iets eenvoudigs in, bijvoorbeeld <span className="font-medium text-foreground">VastgoedMatch OS</span>.</li>
                    <li>Gebruik exact onderstaande Redirect URI bij <span className="font-medium text-foreground">Valid Redirect URIs</span>.</li>
                    <li>Zet minimaal deze OAuth scopes aan: <span className="font-medium text-foreground">{detailsQuery.data.teamleader_setup.recommended_scopes.join(", ")}</span>.</li>
                    <li>Kopieer in Teamleader je <span className="font-medium text-foreground">Client ID</span> en <span className="font-medium text-foreground">Client Secret</span>.</li>
                    <li>Plak die hieronder in deze pagina en klik op <span className="font-medium text-foreground">Credentials opslaan</span>.</li>
                    <li>Klik daarna op <span className="font-medium text-foreground">Verbinden met Teamleader</span> en keur de koppeling goed in Teamleader.</li>
                    <li>Klik na de bevestiging hieronder op <span className="font-medium text-foreground">Test je koppeling</span> en controleer of het testcontact en eventueel de testdeal in de juiste Teamleader-account verschijnen.</li>
                  </ol>
                </div>

                <div className="rounded-lg border border-primary/20 bg-primary/10 p-4 text-sm text-primary">
                  <p className="font-medium">Veiligheid van de koppeling</p>
                  <p className="mt-2 text-primary/90">
                    We vragen alleen de OAuth scopes <span className="font-medium">Contacts</span> en <span className="font-medium">Deals</span>.
                    Daarmee kunnen we enkel nieuwe contacten en deals aanmaken in Teamleader. We kunnen geen bestaande gegevens bekijken,
                    aanpassen of verwijderen.
                  </p>
                </div>

                <div className="space-y-2 rounded-lg border p-4">
                  <div className="space-y-1">
                    <p className="font-medium">Stap 5: OAuth Redirect URI</p>
                    <p className="text-sm text-muted-foreground">
                      Kopieer exact deze URL naar <span className="font-medium text-foreground">Valid Redirect URIs</span> in Teamleader.
                    </p>
                  </div>
                  <Label htmlFor="redirect-uri">OAuth Redirect URI</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="redirect-uri"
                      readOnly
                      value={detailsQuery.data.teamleader_setup.redirect_uri}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => copyToClipboard(detailsQuery.data.teamleader_setup.redirect_uri, "Redirect URI")}
                    >
                      <Copy className="mr-2 h-4 w-4" />
                      Kopieer
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Gebruik exact deze URL in Teamleader, anders kan de koppeling niet afronden.
                  </p>
                </div>

                <div className="space-y-3 rounded-lg border p-4">
                  <div className="space-y-1">
                    <p className="font-medium">Stap 7: Client ID en Client Secret</p>
                    <p className="text-sm text-muted-foreground">
                      Kopieer deze waarden uit Teamleader en plak ze hieronder.
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="client-id">Client ID</Label>
                    <Input
                      id="client-id"
                      autoComplete="off"
                      placeholder="Plak hier je Client ID"
                      value={clientId}
                      onChange={(event) => setClientId(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="client-secret">Client Secret</Label>
                    <Input
                      id="client-secret"
                      autoComplete="off"
                      placeholder={detailsQuery.data.teamleader.has_client_secret ? "Laat leeg om de huidige te behouden" : "Plak hier je Client Secret"}
                      type="password"
                      value={clientSecret}
                      onChange={(event) => setClientSecret(event.target.value)}
                    />
                  </div>
                </div>
                </div>

                <div className="rounded-lg border p-4">
                  <p className="font-medium">{nextStepTitle}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{nextStepDescription}</p>

                  {!hasSavedCredentials || hasUnsavedCredentials ? (
                    <Button
                      type="button"
                      className="mt-4"
                      onClick={() => saveCredentialsMutation.mutate()}
                      disabled={saveCredentialsMutation.isPending || !canSaveCredentials}
                    >
                      {saveCredentialsMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Credentials opslaan
                    </Button>
                  ) : !hasConnection ? (
                    <Button
                      type="button"
                      className="mt-4"
                      onClick={() => connectMutation.mutate()}
                      disabled={connectMutation.isPending}
                    >
                      {connectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Verbinden met Teamleader
                    </Button>
                  ) : (
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Badge variant="outline">Koppeling klaar om te testen</Badge>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => connectMutation.mutate()}
                        disabled={connectMutation.isPending}
                        className="sm:ml-auto"
                      >
                        {connectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Opnieuw verbinden met Teamleader
                      </Button>
                    </div>
                  )}
                </div>

                {hasConnection ? (
                  <div className="rounded-lg border bg-muted/20 p-4">
                    <div className="space-y-1">
                      <p className="font-medium">Test je koppeling</p>
                      <p className="text-sm text-muted-foreground">
                        Hiermee maken we direct een testcontact en, als Deals actief is, ook een testdeal aan in Teamleader.
                      </p>
                    </div>

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="w-full sm:max-w-xs">
                        <Label htmlFor="test-product">Testsector</Label>
                        <Select value={selectedProductId} onValueChange={(value) => {
                          setSelectedProductId(value);
                          setTestResult(null);
                        }}>
                          <SelectTrigger id="test-product" className="mt-2">
                            <SelectValue placeholder="Kies een sector" />
                          </SelectTrigger>
                          <SelectContent>
                            {enabledProducts.map((product) => (
                                <SelectItem key={product.id} value={product.id}>
                                  {productLabels[product.product] ?? product.product}
                                </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => testMutation.mutate()}
                        disabled={testMutation.isPending || !selectedProductId}
                      >
                        {testMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TestTube2 className="mr-2 h-4 w-4" />}
                        Test je koppeling
                      </Button>
                    </div>

                    {testResult ? (
                      <div className="mt-4 rounded-md border bg-background p-4 text-sm">
                        <p className="font-medium">{productLabels[testResult.product] ?? testResult.product}</p>
                        <p className="mt-2 text-muted-foreground">
                          Aangemaakte scopes: {testResult.created_scopes.join(", ")}
                        </p>
                        <p className="text-muted-foreground">
                          Contact ID: {testResult.contact_id ?? "niet aangemaakt"} · Deal ID: {testResult.deal_id ?? "niet aangemaakt"}
                        </p>
                        <p className="mt-2">Naam: {testResult.test_lead.name}</p>
                        <p className="text-muted-foreground">
                          E-mail: {testResult.test_lead.email ?? "—"} · Telefoon: {testResult.test_lead.phone ?? "—"} · Postcode: {testResult.test_lead.postcode}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Actieve sectoren</CardTitle>
                <CardDescription>
                  Dit zijn de sectoren die op dit partneraccount geconfigureerd staan.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {detailsQuery.data.products.map((product) => (
                  <Badge key={product.id} variant={product.enabled ? "default" : "secondary"}>
                    {productLabels[product.product] ?? product.product}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
