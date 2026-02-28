import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Settings2, ShieldCheck, FileText, Pencil } from "lucide-react";
import { useState } from "react";
import { format } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Instellingen</h1>
        <p className="text-muted-foreground">Beheer routing rules, contracts en platform instellingen</p>
      </div>

      <Tabs defaultValue="routing">
        <TabsList>
          <TabsTrigger value="routing"><Settings2 className="mr-1.5 h-3.5 w-3.5" />Routing Regels</TabsTrigger>
          <TabsTrigger value="contracts"><FileText className="mr-1.5 h-3.5 w-3.5" />Contracts</TabsTrigger>
        </TabsList>

        <TabsContent value="routing" className="mt-4">
          <RoutingRulesTab />
        </TabsContent>
        <TabsContent value="contracts" className="mt-4">
          <ContractsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function RoutingRulesTab() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [product, setProduct] = useState<string>("");
  const [maxDist, setMaxDist] = useState("3");
  const [cooldown, setCooldown] = useState("0");

  const productLabels: Record<string, string> = {
    thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
    gevelwerken: "Gevelwerken",
    dakwerken: "Dakwerken",
    ramen_en_deuren: "Ramen & Deuren",
    vochtbestrijding: "Vochtbestrijding",
    vastgoed: "Vastgoed",
  };

  const { data: rules, isLoading } = useQuery({
    queryKey: ["routing-rules"],
    queryFn: async () => {
      const { data, error } = await supabase.from("routing_rules").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Naam is verplicht");
      const { error } = await supabase.from("routing_rules").insert({
        name: name.trim(),
        product: product || null,
        max_distributions_per_lead: parseInt(maxDist) || 3,
        cooldown_minutes: parseInt(cooldown) || 0,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
      setName(""); setProduct(""); setMaxDist("3"); setCooldown("0");
      toast({ title: "Routing regel toegevoegd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("routing_rules").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("routing_rules").delete().eq("id", id);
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
        <CardDescription>Configureer hoe leads verdeeld worden over partners</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
          <div className="w-28">
            <Label className="text-xs">Max dist/lead</Label>
            <Input type="number" value={maxDist} onChange={(e) => setMaxDist(e.target.value)} className="mt-1" />
          </div>
          <div className="w-28">
            <Label className="text-xs">Cooldown (min)</Label>
            <Input type="number" value={cooldown} onChange={(e) => setCooldown(e.target.value)} className="mt-1" />
          </div>
          <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Toevoegen
          </Button>
        </div>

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
                <TableHead className="text-right">Max dist/lead</TableHead>
                <TableHead className="text-right">Cooldown</TableHead>
                <TableHead>Actief</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => {
                const ruleProduct = (r as any).product as string | null;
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
                  <TableCell className="text-right">{r.max_distributions_per_lead}</TableCell>
                  <TableCell className="text-right">{r.cooldown_minutes} min</TableCell>
                  <TableCell>
                    <Switch checked={r.is_active} onCheckedChange={(v) => toggleMutation.mutate({ id: r.id, is_active: v })} />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate(r.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>);
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function ContractsTab() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [partnerId, setPartnerId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [terms, setTerms] = useState("");

  const { data: partners } = useQuery({
    queryKey: ["partners-list"],
    queryFn: async () => {
      const { data, error } = await supabase.from("partners").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: contracts, isLoading } = useQuery({
    queryKey: ["contracts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select("*, partners:partner_id (name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!partnerId) throw new Error("Selecteer een partner");
      if (!startDate) throw new Error("Startdatum is verplicht");
      const { error } = await supabase.from("contracts").insert({
        partner_id: partnerId,
        start_date: startDate,
        end_date: endDate || null,
        terms: terms ? { notes: terms } : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
      setShowForm(false);
      setPartnerId("");
      setStartDate("");
      setEndDate("");
      setTerms("");
      toast({ title: "Contract aangemaakt" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("contracts").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["contracts"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contracts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contracts"] });
      toast({ title: "Contract verwijderd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">Contracten</CardTitle>
          <CardDescription>Overzicht en beheer van partner contracten</CardDescription>
        </div>
        {!showForm && (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Contract Toevoegen
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {showForm && (
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <p className="text-sm font-medium">Nieuw contract</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2">
                <Label className="text-xs">Partner *</Label>
                <Select value={partnerId} onValueChange={setPartnerId}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Selecteer partner..." /></SelectTrigger>
                  <SelectContent>
                    {partners?.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Startdatum *</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Einddatum</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Voorwaarden / Notities</Label>
              <Textarea
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="Bijv. minimale afname, betalingsvoorwaarden, SLA..."
                className="mt-1"
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => { setShowForm(false); setPartnerId(""); setStartDate(""); setEndDate(""); setTerms(""); }}>
                Annuleren
              </Button>
              <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending || !partnerId || !startDate}>
                {addMutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex h-12 items-center justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !contracts?.length ? (
          <p className="text-sm text-muted-foreground">Nog geen contracten aangemaakt.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Partner</TableHead>
                <TableHead>Startdatum</TableHead>
                <TableHead>Einddatum</TableHead>
                <TableHead>Voorwaarden</TableHead>
                <TableHead>Actief</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {contracts.map((c) => {
                const partner = c.partners as any;
                const contractTerms = c.terms as any;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{partner?.name || "—"}</TableCell>
                    <TableCell>{format(new Date(c.start_date), "dd-MM-yyyy")}</TableCell>
                    <TableCell>{c.end_date ? format(new Date(c.end_date), "dd-MM-yyyy") : <span className="text-muted-foreground">Onbepaald</span>}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                      {contractTerms?.notes || "—"}
                    </TableCell>
                    <TableCell>
                      <Switch checked={c.is_active} onCheckedChange={(v) => toggleMutation.mutate({ id: c.id, is_active: v })} />
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate(c.id)}>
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
