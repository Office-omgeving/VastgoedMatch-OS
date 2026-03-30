import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, ShieldCheck, Shuffle, BarChart3, ArrowUpDown, Ban } from "lucide-react";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import SectorStrategyCard from "@/components/settings/SectorStrategyCard";
import LeadScreeningTesterCard from "@/components/settings/LeadScreeningTesterCard";
import LeadSourcesCard from "@/components/settings/LeadSourcesCard";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen & Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const strategyLabels: Record<string, { label: string; description: string; icon: typeof Shuffle }> = {
  priority: {
    label: "Prioriteit",
    description: "Partners met de hoogste prioriteitsscore krijgen voorrang",
    icon: ArrowUpDown,
  },
  round_robin: {
    label: "Round-robin",
    description: "Partners worden beurtelings geselecteerd in een vaste volgorde",
    icon: Shuffle,
  },
  capacity_first: {
    label: "Capaciteit-eerst",
    description: "Partners met de meeste resterende capaciteit krijgen voorrang",
    icon: BarChart3,
  },
};

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Instellingen</h1>
        <p className="text-muted-foreground">Beheer routing rules en platform instellingen</p>
      </div>
      <LeadSourcesCard />
      <LeadScreeningTesterCard />
      <CreditSettingsCard />
      <SectorStrategyCard />
      <RoutingRulesTab />
    </div>
  );
}

function CreditSettingsCard() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ["credit-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_settings")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .limit(1)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: Record<string, any>) => {
      if (!settings) return;
      const { error } = await supabase
        .from("credit_settings")
        .update(updates)
        .eq("id", settings.id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["credit-settings"] });
      toast({ title: "Credit instellingen opgeslagen" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex h-24 items-center justify-center">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </CardContent>
      </Card>
    );
  }

  if (!settings) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4" /> Automatische Crediteringen
        </CardTitle>
        <CardDescription>
          Regels om crediteringen automatisch goed te keuren of af te wijzen
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Cross-partner validation */}
        <div className="flex items-start justify-between gap-8 rounded-lg border p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">Cross-partner validatie</p>
            <p className="text-xs text-muted-foreground">
              Als voldoende andere partners dezelfde lead accepteren (niet crediteren), wordt een creditering automatisch afgewezen.
            </p>
            {settings.cross_partner_enabled && (
              <div className="pt-3 space-y-2">
                <Label className="text-xs">Min. acceptatie-ratio van andere partners: <strong>{Math.round(Number(settings.cross_partner_min_accept_ratio) * 100)}%</strong></Label>
                <Slider
                  value={[Number(settings.cross_partner_min_accept_ratio) * 100]}
                  onValueCommit={([v]) => updateMutation.mutate({ cross_partner_min_accept_ratio: v / 100 })}
                  min={25}
                  max={100}
                  step={5}
                  className="max-w-xs"
                />
                <p className="text-xs text-muted-foreground">
                  Voorbeeld: bij 50% en 3 partners → als 2 van de 3 partners de lead niet crediteren, mag de derde dat ook niet.
                </p>
              </div>
            )}
          </div>
          <Switch
            checked={settings.cross_partner_enabled}
            onCheckedChange={(v) => updateMutation.mutate({ cross_partner_enabled: v })}
          />
        </div>

        {/* Max credit % enforcement */}
        <div className="flex items-start justify-between gap-8 rounded-lg border p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">Max credit % handhaving</p>
            <p className="text-xs text-muted-foreground">
              Als een partner boven zijn ingestelde max credit percentage zit (per sector), wordt de creditering automatisch afgewezen. Het percentage wordt berekend over de afgelopen 30 dagen.
            </p>
          </div>
          <Switch
            checked={settings.max_credit_enforcement}
            onCheckedChange={(v) => updateMutation.mutate({ max_credit_enforcement: v })}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function RoutingRulesTab() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [product, setProduct] = useState<string>("");
  const [maxDist, setMaxDist] = useState("3");
  const [cooldown, setCooldown] = useState("0");
  const [strategy, setStrategy] = useState<string>("priority");
  const [crossProductDedup, setCrossProductDedup] = useState(false);

  const { data: rules, isLoading } = useQuery({
    queryKey: ["routing-rules"],
    queryFn: async () => {
      const { data, error } = await supabase.from("routing_rules").select("*").eq("app_namespace", APP_RECORD_NAMESPACE).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Naam is verplicht");
      const { error } = await supabase.from("routing_rules").insert(withAppNamespace({
        name: name.trim(),
        product: product && product !== "all" ? product : null,
        max_distributions_per_lead: parseInt(maxDist) || 3,
        cooldown_minutes: parseInt(cooldown) || 0,
        strategy,
        cross_product_dedup: crossProductDedup,
      } as any));
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
      setName(""); setProduct(""); setMaxDist("3"); setCooldown("0");
      setStrategy("priority"); setCrossProductDedup(false);
      toast({ title: "Routing regel toegevoegd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("routing_rules").update({ is_active }).eq("id", id).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("routing_rules").delete().eq("id", id).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
      toast({ title: "Regel verwijderd" });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Routing Regels</CardTitle>
        <CardDescription>Configureer hoe leads verdeeld worden over partners. Sector-specifieke regels krijgen voorrang op generieke regels.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Add new rule form */}
        <div className="space-y-3 rounded-lg border p-4 bg-muted/30">
          <p className="text-sm font-medium">Nieuwe regel toevoegen</p>
          <div className="flex items-end gap-3 flex-wrap">
            <div className="flex-1 min-w-[150px]">
              <Label className="text-xs">Naam</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Standaard regel" className="mt-1" />
            </div>
            <div className="w-48">
              <Label className="text-xs">Sector</Label>
              <Select value={product} onValueChange={setProduct}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Alle sectoren" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle sectoren</SelectItem>
                  {Object.entries(productLabels).map(([val, label]) => (
                    <SelectItem key={val} value={val}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-48">
              <Label className="text-xs">Toewijzingsstrategie</Label>
              <Select value={strategy} onValueChange={setStrategy}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(strategyLabels).map(([val, { label, description }]) => (
                    <SelectItem key={val} value={val}>
                      <div className="flex flex-col">
                        <span>{label}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-end gap-3 flex-wrap">
            <div className="w-28">
              <Label className="text-xs">Max dist/lead</Label>
              <Input type="number" value={maxDist} onChange={(e) => setMaxDist(e.target.value)} className="mt-1" />
            </div>
            <div className="w-28">
              <Label className="text-xs">Cooldown (min)</Label>
              <Input type="number" value={cooldown} onChange={(e) => setCooldown(e.target.value)} className="mt-1" />
            </div>
            <div className="flex items-center gap-2 pb-1">
              <Switch checked={crossProductDedup} onCheckedChange={setCrossProductDedup} id="cross-dedup" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Label htmlFor="cross-dedup" className="text-xs cursor-pointer flex items-center gap-1">
                    <Ban className="h-3.5 w-3.5" /> Cross-product dedup
                  </Label>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[280px]">
                  <p className="text-xs">
                    Als een partner al een lead van dezelfde persoon heeft ontvangen voor een ander product
                    (bijv. dakwerken), wordt die partner uitgesloten voor dit product (bijv. gevelwerken).
                    Matching op basis van email/telefoon + postcode.
                  </p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending}>
              <Plus className="mr-1 h-3.5 w-3.5" /> Toevoegen
            </Button>
          </div>
        </div>

        {/* Strategy explanation */}
        <div className="grid gap-3 md:grid-cols-3">
          {Object.entries(strategyLabels).map(([key, { label, description, icon: Icon }]) => (
            <div key={key} className="flex items-start gap-2 rounded-md border p-3">
              <Icon className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" />
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Rules table */}
        {isLoading ? (
          <div className="flex h-12 items-center justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !rules?.length ? (
          <p className="text-sm text-muted-foreground">Nog geen routing regels.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Naam</TableHead>
                <TableHead>Sector</TableHead>
                <TableHead>Strategie</TableHead>
                <TableHead className="text-right">Max dist/lead</TableHead>
                <TableHead className="text-right">Cooldown</TableHead>
                <TableHead>Cross-product</TableHead>
                <TableHead>Actief</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => {
                const ruleProduct = (r as any).product as string | null;
                const ruleStrategy = (r as any).strategy as string ?? "priority";
                const ruleCrossDedup = (r as any).cross_product_dedup as boolean ?? false;
                const strategyInfo = strategyLabels[ruleStrategy] ?? strategyLabels.priority;
                const StrategyIcon = strategyInfo.icon;

                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>
                      {ruleProduct ? (
                        <Badge variant="secondary">{productLabels[ruleProduct] || ruleProduct}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">Alle</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="gap-1">
                        <StrategyIcon className="h-3 w-3" />
                        {strategyInfo.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{r.max_distributions_per_lead}</TableCell>
                    <TableCell className="text-right">{r.cooldown_minutes} min</TableCell>
                    <TableCell>
                      {ruleCrossDedup ? (
                        <Badge variant="default" className="text-xs gap-1"><Ban className="h-3 w-3" /> Aan</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">Uit</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Switch checked={r.is_active} onCheckedChange={(v) => toggleMutation.mutate({ id: r.id, is_active: v })} />
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate(r.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
