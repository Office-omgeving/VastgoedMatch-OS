import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search } from "lucide-react";
import { format } from "date-fns";
import type { Database } from "@/integrations/supabase/types";

type DeliveryStatus = Database["public"]["Enums"]["delivery_status"];

const statusMap: Record<DeliveryStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "In wacht", variant: "outline" },
  sent: { label: "Verstuurd", variant: "secondary" },
  delivered: { label: "Afgeleverd", variant: "default" },
  failed: { label: "Mislukt", variant: "destructive" },
};

export default function Distributions() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: distributions, isLoading } = useQuery({
    queryKey: ["distributions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select(`
          *,
          leads:lead_id (name, postcode, product, email),
          partners:partner_id (name)
        `)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const filtered = distributions?.filter((d) => {
    const lead = d.leads as any;
    const partner = d.partners as any;
    const matchesSearch = !search ||
      lead?.name?.toLowerCase().includes(search.toLowerCase()) ||
      partner?.name?.toLowerCase().includes(search.toLowerCase()) ||
      lead?.postcode?.includes(search);
    const matchesStatus = statusFilter === "all" || d.delivery_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Distributies</h1>
        <p className="text-muted-foreground">Overzicht van alle lead distributies naar partners</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Zoek op lead of partner..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle statussen</SelectItem>
            {Object.entries(statusMap).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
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
              <p className="text-sm text-muted-foreground">Nog geen distributies uitgevoerd.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lead</TableHead>
                  <TableHead>Partner</TableHead>
                  <TableHead>Postcode</TableHead>
                  <TableHead className="text-right">Prijs</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Datum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d) => {
                  const lead = d.leads as any;
                  const partner = d.partners as any;
                  const status = statusMap[d.delivery_status];
                  return (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{lead?.name || "—"}</TableCell>
                      <TableCell>{partner?.name || "—"}</TableCell>
                      <TableCell>{lead?.postcode || "—"}</TableCell>
                      <TableCell className="text-right">€{(d.price_cents / 100).toFixed(2)}</TableCell>
                      <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                      <TableCell className="text-muted-foreground text-xs">{format(new Date(d.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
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
