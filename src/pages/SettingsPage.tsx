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
import { Plus, Trash2, Settings2, ShieldCheck, FileText } from "lucide-react";
import { useState } from "react";
import { format } from "date-fns";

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
  const [maxDist, setMaxDist] = useState("3");
  const [cooldown, setCooldown] = useState("0");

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
        max_distributions_per_lead: parseInt(maxDist) || 3,
        cooldown_minutes: parseInt(cooldown) || 0,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
      setName(""); setMaxDist("3"); setCooldown("0");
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
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <Label className="text-xs">Naam</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Standaard regel" className="mt-1" />
          </div>
          <div className="w-32">
            <Label className="text-xs">Max dist/lead</Label>
            <Input type="number" value={maxDist} onChange={(e) => setMaxDist(e.target.value)} className="mt-1" />
          </div>
          <div className="w-32">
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
                <TableHead className="text-right">Max dist/lead</TableHead>
                <TableHead className="text-right">Cooldown</TableHead>
                <TableHead>Actief</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function ContractsTab() {
  const queryClient = useQueryClient();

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

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("contracts").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["contracts"] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Contracts</CardTitle>
        <CardDescription>Overzicht van partner contracten</CardDescription>
      </CardHeader>
      <CardContent>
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
                <TableHead>Actief</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contracts.map((c) => {
                const partner = c.partners as any;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{partner?.name || "—"}</TableCell>
                    <TableCell>{format(new Date(c.start_date), "dd-MM-yyyy")}</TableCell>
                    <TableCell>{c.end_date ? format(new Date(c.end_date), "dd-MM-yyyy") : "Onbepaald"}</TableCell>
                    <TableCell>
                      <Switch checked={c.is_active} onCheckedChange={(v) => toggleMutation.mutate({ id: c.id, is_active: v })} />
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
