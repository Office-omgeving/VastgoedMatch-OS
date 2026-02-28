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
import { Plus, Trash2, Settings2 } from "lucide-react";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Instellingen</h1>
        <p className="text-muted-foreground">Beheer routing rules en platform instellingen</p>
      </div>
      <RoutingRulesTab />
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

