import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "@/hooks/use-toast";
import { Copy, ExternalLink, Loader2, RefreshCw, Unplug } from "lucide-react";

type PartnerProductRow = Tables<"partner_products">;

type TeamleaderOption = {
  id: string;
  name: string;
};

type TeamleaderMetadata = {
  account: {
    email: string | null;
    name: string | null;
  };
  departments: TeamleaderOption[];
  phases: TeamleaderOption[];
  sources: TeamleaderOption[];
  users: TeamleaderOption[];
};

type TeamleaderConfigForm = {
  access_token: string;
  account_email: string;
  account_name: string;
  client_id: string;
  client_secret: string;
  connected_at: string;
  deal_title_template: string;
  department_id: string;
  enabled: boolean;
  phase_id: string;
  remarks_template: string;
  refresh_token: string;
  responsible_user_id: string;
  scopes: string[];
  source_id: string;
  source_label: string;
  token_expires_at: string;
};

const REQUIRED_SCOPES = ["contacts", "deals"] as const;

const LEGACY_DEFAULT_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "E-mail: {{email}}",
  "Telefoon: {{phone}}",
  "Postcode: {{postcode}}",
  "Product: {{product}}",
  "Campagnebron: {{campaign_source}}",
  "TestAannemer lead-ID: {{lead_id}}",
  "",
  "Extra info:",
  "{{housing_data}}",
  "",
  "Tracking:",
  "{{tracking_data}}",
].join("\n");

const PREVIOUS_DEFAULT_REMARKS_TEMPLATE = [
  "Contactgegevens",
  "Lead: {{name}}",
  "E-mail: {{email}}",
  "Telefoon: {{phone}}",
  "Postcode: {{postcode}}",
  "Product: {{product}}",
  "",
  "Woninggegevens",
  "{{housing_data}}",
  "",
  "Tracking",
  "{{tracking_data}}",
].join("\n");

const DEFAULT_REMARKS_TEMPLATE = [
  "Lead: {{name}}",
  "",
  "E-mail: {{email}}",
  "",
  "Telefoon: {{phone}}",
  "",
  "Postcode: {{postcode}}",
  "",
  "Product: {{product}}",
  "",
  "Woningdata:",
  "",
  "{{housing_data}}",
].join("\n");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRemarksTemplate(template: string | null | undefined) {
  const trimmed = template?.trim() ?? "";
  if (!trimmed) return null;
  if (trimmed === LEGACY_DEFAULT_REMARKS_TEMPLATE || trimmed === PREVIOUS_DEFAULT_REMARKS_TEMPLATE) {
    return DEFAULT_REMARKS_TEMPLATE;
  }
  return trimmed;
}

function parseConfig(value: Json): TeamleaderConfigForm {
  const record = isRecord(value) ? value : {};
  return {
    access_token: typeof record.access_token === "string" ? record.access_token : "",
    account_email: typeof record.account_email === "string" ? record.account_email : "",
    account_name: typeof record.account_name === "string" ? record.account_name : "",
    client_id: typeof record.client_id === "string" ? record.client_id : "",
    client_secret: typeof record.client_secret === "string" ? record.client_secret : "",
    connected_at: typeof record.connected_at === "string" ? record.connected_at : "",
    deal_title_template: typeof record.deal_title_template === "string" ? record.deal_title_template : "{{product}} lead - {{name}} - {{postcode}}",
    department_id: typeof record.department_id === "string" ? record.department_id : "",
    enabled: record.enabled === true,
    phase_id: typeof record.phase_id === "string" ? record.phase_id : "",
    remarks_template: normalizeRemarksTemplate(typeof record.remarks_template === "string" ? record.remarks_template : null) ?? DEFAULT_REMARKS_TEMPLATE,
    refresh_token: typeof record.refresh_token === "string" ? record.refresh_token : "",
    responsible_user_id: typeof record.responsible_user_id === "string" ? record.responsible_user_id : "",
    scopes: Array.isArray(record.scopes) ? record.scopes.filter((entry): entry is string => typeof entry === "string") : [...REQUIRED_SCOPES],
    source_id: typeof record.source_id === "string" ? record.source_id : "",
    source_label: typeof record.source_label === "string" ? record.source_label : "",
    token_expires_at: typeof record.token_expires_at === "string" ? record.token_expires_at : "",
  };
}

function serializeConfig(form: TeamleaderConfigForm): Json {
  return {
    access_token: form.access_token || null,
    account_email: form.account_email || null,
    account_name: form.account_name || null,
    client_id: form.client_id.trim() || null,
    client_secret: form.client_secret.trim() || null,
    connected_at: form.connected_at || null,
    deal_title_template: form.deal_title_template.trim() || null,
    department_id: form.department_id || null,
    enabled: form.enabled,
    phase_id: form.phase_id || null,
    remarks_template: form.remarks_template.trim() || null,
    refresh_token: form.refresh_token || null,
    responsible_user_id: form.responsible_user_id || null,
    scopes: form.scopes,
    source_id: form.source_id || null,
    source_label: form.source_label.trim() || null,
    token_expires_at: form.token_expires_at || null,
  };
}

function mergeEditableFields(base: TeamleaderConfigForm, form: TeamleaderConfigForm): TeamleaderConfigForm {
  return {
    ...base,
    client_id: form.client_id,
    client_secret: form.client_secret,
    deal_title_template: form.deal_title_template,
    department_id: form.department_id,
    enabled: form.enabled,
    phase_id: form.phase_id,
    remarks_template: form.remarks_template,
    responsible_user_id: form.responsible_user_id,
    scopes: form.scopes,
    source_id: form.source_id,
    source_label: form.source_label,
  };
}

function renderTemplatePreview(template: string, values: Record<string, string>) {
  let result = template;
  for (const [key, value] of Object.entries(values)) {
    result = result.replace(new RegExp(`{{\\s*${key}\\s*}}`, "gi"), value);
  }
  return result
    .replace(/{{\s*[^}]+\s*}}/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function TeamleaderStatusBadge({ form }: { form: TeamleaderConfigForm }) {
  if (!form.enabled) {
    return <Badge variant="secondary">Uit</Badge>;
  }
  if (form.access_token) {
    return <Badge>Verbonden</Badge>;
  }
  return <Badge variant="outline">Nog niet verbonden</Badge>;
}

export function TeamleaderConfigDialog({
  onOpenChange,
  open,
  product,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  product: PartnerProductRow | null;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<TeamleaderConfigForm>(() => parseConfig({} as Json));
  const [metadata, setMetadata] = useState<TeamleaderMetadata | null>(null);

  const redirectUri = useMemo(
    () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/teamleader-oauth?action=callback`,
    [],
  );
  const templatePreview = useMemo(() => {
    const template = form.deal_title_template || "{{product}} lead - {{name}} - {{postcode}}";
    return renderTemplatePreview(template, {
      campaign_source: "Campagne Voorjaar",
      lead_source: form.source_label || "TestAannemer",
      name: "Jan Jansen",
      partner: "Voorbeeldpartner",
      postcode: "9000",
      product: product?.product ?? "product",
    });
  }, [form.deal_title_template, form.source_label, product?.product]);
  const remarksPreview = useMemo(() => {
    const template = form.remarks_template;
    return renderTemplatePreview(template, {
      email: "jan@example.be",
      first_name: "Jan",
      housing_data: [
        "City: Berendrecht",
        "",
        "Ben Je De Eigenaar Van Het Pand: Eigenaar/projectverantwoordelijke",
        "",
        "Wat Is Het Meest Zichtbare Symptoom: Verf en/of pleister die los komt",
        "",
        "Wat Is De Leeftijd Van Het Te Behandelen Pand: Ouder dan 1980",
        "",
        "Waar Bevindt Zich Het Belangrijkste Vochtprobleem: Gelijkvloers",
      ].join("\n"),
      last_name: "Jansen",
      lead_id: "68a1b159-123c-4f6b-a274-ffc5d025efda",
      name: "Jan Jansen",
      partner: "Voorbeeldpartner",
      phone: "+32494906330",
      postcode: "2040",
      product: product?.product ?? "vochtbestrijding",
      tracking_data: "",
    });
  }, [form.remarks_template, product?.product]);

  const updateField = <K extends keyof TeamleaderConfigForm>(key: K, value: TeamleaderConfigForm[K]) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const loadCurrentConfig = async () => {
    if (!product) throw new Error("Geen partnerproduct geselecteerd");
    const { data, error } = await supabase
      .from("partner_products")
      .select("teamleader_config")
      .eq("id", product.id)
      .single();

    if (error) throw error;
    return parseConfig(data.teamleader_config);
  };

  const persistConfig = async () => {
    if (!product) throw new Error("Geen partnerproduct geselecteerd");
    const latestConfig = await loadCurrentConfig();
    const nextConfig = mergeEditableFields(latestConfig, form);

    const { error } = await supabase
      .from("partner_products")
      .update({ teamleader_config: serializeConfig(nextConfig) })
      .eq("id", product.id);

    if (error) throw error;

    setForm(nextConfig);
    return nextConfig;
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");
      if (form.enabled && (!form.client_id.trim() || !form.client_secret.trim())) {
        throw new Error("Client ID en Client Secret zijn verplicht zodra Teamleader actief is");
      }
      if (form.enabled && !REQUIRED_SCOPES.every((scope) => form.scopes.includes(scope))) {
        throw new Error("Selecteer minstens de scopes Contacts en Deals");
      }

      await persistConfig();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
      toast({ title: "Teamleader instellingen opgeslagen" });
    },
    onError: (error) => {
      toast({ title: "Opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const metadataMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");

      await persistConfig();

      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "metadata",
          partnerProductId: product.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as TeamleaderMetadata;
    },
    onSuccess: (data) => {
      setMetadata(data);
      void loadCurrentConfig().then(setForm).catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
      toast({ title: "Teamleader opties geladen" });
    },
    onError: (error) => {
      toast({ title: "Teamleader opties laden mislukt", description: error.message, variant: "destructive" });
    },
  });

  const connectMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");

      await persistConfig();

      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "start",
          partnerProductId: product.id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.authorize_url) throw new Error("Geen autorisatie-URL ontvangen");
      return data.authorize_url as string;
    },
    onSuccess: (authorizeUrl) => {
      window.open(authorizeUrl, "teamleader-oauth", "popup=yes,width=720,height=820");
    },
    onError: (error) => {
      toast({ title: "Teamleader koppeling starten mislukt", description: error.message, variant: "destructive" });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Geen partnerproduct geselecteerd");
      const { data, error } = await supabase.functions.invoke("teamleader-oauth", {
        body: {
          action: "disconnect",
          partnerProductId: product.id,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      setForm((current) => ({
        ...current,
        access_token: "",
        account_email: "",
        account_name: "",
        connected_at: "",
        refresh_token: "",
        token_expires_at: "",
      }));
      setMetadata(null);
      queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
      toast({ title: "Teamleader koppeling verbroken" });
    },
    onError: (error) => {
      toast({ title: "Loskoppelen mislukt", description: error.message, variant: "destructive" });
    },
  });

  useEffect(() => {
    if (!product) return;
    setForm(parseConfig(product.teamleader_config));
  }, [product]);

  useEffect(() => {
    if (!open) return;

    const handleMessage = (event: MessageEvent) => {
      if (!event.data || event.data.source !== "teamleader-oauth") return;
      if (event.data.status === "success") {
        toast({ title: "Teamleader verbonden" });
        queryClient.invalidateQueries({ queryKey: ["partner_products", product?.partner_id] });
        metadataMutation.mutate();
      } else if (event.data.status === "error") {
        toast({ title: "Teamleader koppeling mislukt", description: event.data.message ?? "Onbekende fout", variant: "destructive" });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [metadataMutation, open, product?.partner_id, queryClient]);

  if (!product) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Teamleader delivery voor {product.product.replaceAll("_", " ")}
            <TeamleaderStatusBadge form={form} />
          </DialogTitle>
          <DialogDescription>
            Configureer Teamleader als extra afleverkanaal. TestAannemer maakt dan een contact en deal aan voor deze partnersector.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
            <div className="space-y-1">
              <p className="font-medium">Teamleader delivery activeren</p>
              <p className="text-sm text-muted-foreground">
                Als dit aanstaat, proberen we naast webhook/mail ook een contact en deal in Teamleader aan te maken.
              </p>
            </div>
            <Switch checked={form.enabled} onCheckedChange={(checked) => updateField("enabled", checked)} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Client ID</Label>
              <Input value={form.client_id} onChange={(event) => updateField("client_id", event.target.value)} placeholder="901cb96e..." />
            </div>
            <div className="space-y-2">
              <Label>Client Secret</Label>
              <Input
                type="password"
                value={form.client_secret}
                onChange={(event) => updateField("client_secret", event.target.value)}
                placeholder="••••••••••••"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">OAuth redirect URI</p>
                <p className="text-sm text-muted-foreground">Gebruik exact deze URL in de Teamleader integratie-instellingen.</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(redirectUri);
                  toast({ title: "Redirect URI gekopieerd" });
                }}
              >
                <Copy className="mr-2 h-4 w-4" /> Kopieer
              </Button>
            </div>
            <Input readOnly value={redirectUri} className="font-mono text-xs" />
          </div>

          <div className="space-y-3">
            <div>
              <Label>Scopes</Label>
              <p className="text-sm text-muted-foreground">Voor deze flow zijn minstens Contacts en Deals nodig.</p>
            </div>
            <div className="flex flex-wrap gap-4">
              {REQUIRED_SCOPES.map((scope) => {
                const checked = form.scopes.includes(scope);
                return (
                  <label key={scope} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(next) => {
                        setForm((current) => ({
                          ...current,
                          scopes: next
                            ? Array.from(new Set([...current.scopes, scope]))
                            : current.scopes.filter((entry) => entry !== scope),
                        }));
                      }}
                    />
                    {scope === "contacts" ? "Contacts" : "Deals"}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 rounded-lg border p-4">
            <Button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Opslaan
            </Button>
            <Button type="button" variant="outline" onClick={() => connectMutation.mutate()} disabled={connectMutation.isPending}>
              {connectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-2 h-4 w-4" />}
              Verbinden met Teamleader
            </Button>
            <Button type="button" variant="outline" onClick={() => metadataMutation.mutate()} disabled={metadataMutation.isPending}>
              {metadataMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Teamleader opties laden
            </Button>
            <Button type="button" variant="outline" onClick={() => disconnectMutation.mutate()} disabled={disconnectMutation.isPending}>
              {disconnectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
              Loskoppelen
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Account</p>
              <p className="font-medium">{form.account_name || "Nog niet gekoppeld"}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">E-mail</p>
              <p className="font-medium">{form.account_email || "—"}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Verbonden sinds</p>
              <p className="font-medium">{form.connected_at ? new Date(form.connected_at).toLocaleString("nl-BE") : "—"}</p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label>Deal titel template</Label>
              <Input
                value={form.deal_title_template}
                onChange={(event) => updateField("deal_title_template", event.target.value)}
                placeholder="{{product}} lead - {{name}} - {{postcode}}"
              />
              <p className="text-xs text-muted-foreground">
                Beschikbare variabelen: <code>{`{{name}}`}</code>, <code>{`{{product}}`}</code>, <code>{`{{postcode}}`}</code>, <code>{`{{campaign_source}}`}</code>, <code>{`{{lead_source}}`}</code>, <code>{`{{partner}}`}</code>
              </p>
              <p className="text-xs text-muted-foreground">Preview: <span className="font-medium text-foreground">{templatePreview || "—"}</span></p>
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Opmerkingen template</Label>
              <Textarea
                value={form.remarks_template}
                onChange={(event) => updateField("remarks_template", event.target.value)}
                className="min-h-[220px] font-mono text-xs"
                placeholder={"Lead: {{name}}\nE-mail: {{email}}\nTelefoon: {{phone}}"}
              />
              <p className="text-xs text-muted-foreground">
                Beschikbare variabelen: <code>{`{{name}}`}</code>, <code>{`{{first_name}}`}</code>, <code>{`{{last_name}}`}</code>, <code>{`{{email}}`}</code>, <code>{`{{phone}}`}</code>, <code>{`{{postcode}}`}</code>, <code>{`{{product}}`}</code>, <code>{`{{campaign_source}}`}</code>, <code>{`{{lead_source}}`}</code>, <code>{`{{lead_id}}`}</code>, <code>{`{{external_lead_id}}`}</code>, <code>{`{{housing_data}}`}</code>, <code>{`{{tracking_data}}`}</code>, <code>{`{{partner}}`}</code>
              </p>
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <p className="text-xs font-medium text-muted-foreground">Preview opmerkingen</p>
                <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">{remarksPreview || "—"}</pre>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Deal fase</Label>
              <Select value={form.phase_id || "none"} onValueChange={(value) => updateField("phase_id", value === "none" ? "" : value)}>
                <SelectTrigger><SelectValue placeholder="Kies fase" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Geen vaste fase</SelectItem>
                  {(metadata?.phases ?? []).map((phase) => (
                    <SelectItem key={phase.id} value={phase.id}>{phase.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Lead source</Label>
              <Select value={form.source_id || "none"} onValueChange={(value) => updateField("source_id", value === "none" ? "" : value)}>
                <SelectTrigger><SelectValue placeholder="Kies bron" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Geen vaste bron</SelectItem>
                  {(metadata?.sources ?? []).map((source) => (
                    <SelectItem key={source.id} value={source.id}>{source.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Kies hier een bestaande Teamleader bron als die al in Teamleader bestaat.</p>
            </div>

            <div className="space-y-2">
              <Label>Vrije lead source label</Label>
              <Input
                value={form.source_label}
                onChange={(event) => updateField("source_label", event.target.value)}
                placeholder="TestAannemer"
              />
              <p className="text-xs text-muted-foreground">Vrije tekst die we meenemen in de deal/contact summary en als <code>{`{{lead_source}}`}</code> in de titeltemplate.</p>
            </div>

            <div className="space-y-2">
              <Label>Afdeling</Label>
              <Select value={form.department_id || "none"} onValueChange={(value) => updateField("department_id", value === "none" ? "" : value)}>
                <SelectTrigger><SelectValue placeholder="Kies afdeling" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Geen vaste afdeling</SelectItem>
                  {(metadata?.departments ?? []).map((department) => (
                    <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Verantwoordelijke gebruiker</Label>
              <Select value={form.responsible_user_id || "none"} onValueChange={(value) => updateField("responsible_user_id", value === "none" ? "" : value)}>
                <SelectTrigger><SelectValue placeholder="Kies gebruiker" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Geen vaste gebruiker</SelectItem>
                  {(metadata?.users ?? []).map((user) => (
                    <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
