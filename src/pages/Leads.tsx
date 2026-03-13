import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AddLeadDialog } from "@/components/leads/AddLeadDialog";
import { CsvImportDialog } from "@/components/leads/CsvImportDialog";
import { DeleteLeadDialog } from "@/components/leads/DeleteLeadDialog";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Search, Play, Loader2, Download } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import { downloadCSV } from "@/lib/utils";
import { usePaginatedQuery } from "@/hooks/usePaginatedQuery";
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
  const navigate = useNavigate();

  const { data: leads, count, page, setPage, totalPages, hasNext, hasPrev, pageSize, isLoading } = usePaginatedQuery({
    queryKey: ["leads", search, statusFilter, productFilter],
    queryFn: async ({ from, to }) => {
      let query = supabase
        .from("leads")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false });

      if (search) {
        query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,postcode.ilike.%${search}%`);
      }
      if (statusFilter !== "all") query = query.eq("status", statusFilter as any);
      if (productFilter !== "all") query = query.eq("product", productFilter as any);

      query = query.range(from, to);
      const { data, error, count: c } = await query;
      if (error) throw error;
      return { data: data ?? [], count: c ?? 0 };
    },
    pageSize: 25,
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
      toast({ title: "Lead verdeeld", description: `Verdeeld naar ${data.distributed} partner(s): ${data.partners?.join(", ")}` });
      setDistributing(null);
    },
    onError: (e) => {
      toast({ title: "Distributie mislukt", description: e.message, variant: "destructive" });
      setDistributing(null);
    },
  });

  const distributeAll = useMutation({
    mutationFn: async () => {
      // Fetch all new leads for bulk distribution
      const { data: newLeads } = await supabase.from("leads").select("id").eq("status", "new");
      const results = [];
      for (const lead of newLeads ?? []) {
        const { data, error } = await supabase.functions.invoke("distribute-lead", {
          body: { lead_id: lead.id },
        });
        results.push({ ...(data ?? {}), error: error?.message });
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

  const handleExport = async () => {
    let query = supabase.from("leads").select("*").order("created_at", { ascending: false });
    if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,postcode.ilike.%${search}%`);
    if (statusFilter !== "all") query = query.eq("status", statusFilter as any);
    if (productFilter !== "all") query = query.eq("product", productFilter as any);
    const { data } = await query;
    if (data?.length) {
      downloadCSV(
        data.map((l) => ({
          Naam: l.name,
          Email: l.email ?? "",
          Telefoon: l.phone ?? "",
          Postcode: l.postcode,
          Product: productLabels[l.product] ?? l.product,
          Status: statusMap[l.status]?.label ?? l.status,
          Bron: l.campaign_source ?? "",
          Datum: format(new Date(l.created_at), "dd-MM-yyyy HH:mm"),
        })),
        `leads-export-${format(new Date(), "yyyy-MM-dd")}.csv`
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-muted-foreground">Beheer en bekijk alle binnenkomende leads</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="mr-1 h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => distributeAll.mutate()}
            disabled={distributeAll.isPending}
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
          <Input placeholder="Zoek op naam, email, postcode..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle statussen</SelectItem>
            {Object.entries(statusMap).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={productFilter} onValueChange={(v) => { setProductFilter(v); setPage(0); }}>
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
          ) : !leads.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">
                {count > 0 ? "Geen leads gevonden met deze filters." : "Nog geen leads ontvangen."}
              </p>
            </div>
          ) : (
            <>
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
                    <TableHead className="w-20 text-right">Acties</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leads.map((l) => {
                    const status = statusMap[l.status];
                    return (
                      <TableRow key={l.id} className="cursor-pointer" onClick={() => navigate(`/leads/${l.id}`)}>
                        <TableCell className="font-medium">{l.name}</TableCell>
                        <TableCell>{l.postcode}</TableCell>
                        <TableCell><Badge variant="outline">{productLabels[l.product]}</Badge></TableCell>
                        <TableCell className="text-muted-foreground">{l.email || "—"}</TableCell>
                        <TableCell className="text-muted-foreground">{l.campaign_source || "—"}</TableCell>
                        <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                        <TableCell className="text-muted-foreground text-xs">{format(new Date(l.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {l.status === "new" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                disabled={distributing === l.id}
                                onClick={(e) => { e.stopPropagation(); distributeMutation.mutate(l.id); }}
                              >
                                {distributing === l.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Play className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            )}
                            <DeleteLeadDialog leadId={l.id} leadName={l.name} />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <PaginationControls page={page} totalPages={totalPages} hasNext={hasNext} hasPrev={hasPrev} onPageChange={setPage} count={count} pageSize={pageSize} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
