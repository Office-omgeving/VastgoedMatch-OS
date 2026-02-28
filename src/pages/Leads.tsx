import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AddLeadDialog } from "@/components/leads/AddLeadDialog";
import { CsvImportDialog } from "@/components/leads/CsvImportDialog";
import { Search, Play, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import type { Database } from "@/integrations/supabase/types";

type LeadStatus = Database["public"]["Enums"]["lead_status"];
type ProductType = Database["public"]["Enums"]["product_type"];

const statusMap: Record<LeadStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  new: { label: "Nieuw", variant: "default" },
  distributed: { label: "Verdeeld", variant: "secondary" },
  rejected: { label: "Afgewezen", variant: "destructive" },
  duplicate: { label: "Duplicaat", variant: "outline" },
  blacklisted: { label: "Blacklisted", variant: "destructive" },
};

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

export default function Leads() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [distributing, setDistributing] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: leads, isLoading } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const distributeMutation = useMutation({
    mutationFn: async (leadId: string) => {
      setDistributing(leadId);
      const { data, error } = await supabase.functions.invoke("distribute-lead", {
        body: { lead_id: leadId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({
        title: "Lead verdeeld",
        description: `Verdeeld naar ${data.distributed} partner(s): ${data.partners?.join(", ")}`,
      });
      setDistributing(null);
    },
    onError: (e) => {
      toast({ title: "Distributie mislukt", description: e.message, variant: "destructive" });
      setDistributing(null);
    },
  });

  const distributeAll = useMutation({
    mutationFn: async () => {
      const newLeads = leads?.filter((l) => l.status === "new") ?? [];
      const results = [];
      for (const lead of newLeads) {
        const { data, error } = await supabase.functions.invoke("distribute-lead", {
          body: { lead_id: lead.id },
        });
        results.push({ lead: lead.name, ...(data ?? {}), error: error?.message });
      }
      return results;
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      const success = results.filter((r) => r.distributed > 0).length;
      toast({ title: "Bulk distributie klaar", description: `${success} van ${results.length} leads verdeeld.` });
    },
    onError: (e) => {
      toast({ title: "Fout", description: e.message, variant: "destructive" });
    },
  });

  const filtered = leads?.filter((l) => {
    const matchesSearch = !search ||
      l.name.toLowerCase().includes(search.toLowerCase()) ||
      l.email?.toLowerCase().includes(search.toLowerCase()) ||
      l.postcode.includes(search);
    const matchesStatus = statusFilter === "all" || l.status === statusFilter;
    const matchesProduct = productFilter === "all" || l.product === productFilter;
    return matchesSearch && matchesStatus && matchesProduct;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-muted-foreground">Beheer en bekijk alle binnenkomende leads</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => distributeAll.mutate()}
            disabled={distributeAll.isPending || !leads?.some((l) => l.status === "new")}
          >
            {distributeAll.isPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1 h-3.5 w-3.5" />}
            Alle nieuwe verdelen
          </Button>
          <CsvImportDialog />
          <AddLeadDialog />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Zoek op naam, email, postcode..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle statussen</SelectItem>
            {Object.entries(statusMap).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={productFilter} onValueChange={setProductFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Product" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle producten</SelectItem>
            {Object.entries(productLabels).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !filtered?.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">
                {leads?.length ? "Geen leads gevonden met deze filters." : "Nog geen leads ontvangen."}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Naam</TableHead>
                  <TableHead>Postcode</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Bron</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((l) => {
                  const status = statusMap[l.status];
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">{l.name}</TableCell>
                      <TableCell>{l.postcode}</TableCell>
                      <TableCell><Badge variant="outline">{productLabels[l.product]}</Badge></TableCell>
                      <TableCell className="text-muted-foreground">{l.email || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{l.campaign_source || "—"}</TableCell>
                      <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                      <TableCell className="text-muted-foreground text-xs">{format(new Date(l.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                      <TableCell>
                        {l.status === "new" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            disabled={distributing === l.id}
                            onClick={() => distributeMutation.mutate(l.id)}
                          >
                            {distributing === l.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
