import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AddPartnerDialog } from "@/components/partners/AddPartnerDialog";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Search } from "lucide-react";
import { usePaginatedQuery } from "@/hooks/usePaginatedQuery";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

const statusMap = {
  active: { label: "Actief", variant: "default" as const },
  paused: { label: "Gepauzeerd", variant: "secondary" as const },
  blocked: { label: "Geblokkeerd", variant: "destructive" as const },
};

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "TB&Z",
  gevelwerken: "Gevel",
  dakwerken: "Dak",
  ramen_en_deuren: "R&D",
  vochtbestrijding: "Vocht",
  vastgoed: "Vast",
};

export default function Partners() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const navigate = useNavigate();

  const { data: partners, count, page, setPage, totalPages, hasNext, hasPrev, pageSize, isLoading } = usePaginatedQuery({
    queryKey: ["partners", search, statusFilter],
    queryFn: async ({ from, to }) => {
      let query = supabase
        .from("partners")
        .select("*, partner_products (product, lead_price_cents)", { count: "exact" })
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });

      if (search) {
        query = query.or(`name.ilike.%${search}%,contact_email.ilike.%${search}%,contact_name.ilike.%${search}%`);
      }
      if (statusFilter !== "all") query = query.eq("status", statusFilter as any);

      query = query.range(from, to);
      const { data, error, count: c } = await query;
      if (error) throw error;
      return { data: data ?? [], count: c ?? 0 };
    },
    pageSize: 25,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Partners</h1>
          <p className="text-muted-foreground">Beheer je aangesloten installatiepartners</p>
        </div>
        <AddPartnerDialog />
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Zoek op naam, email of contact..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Alle statussen</SelectItem>
            <SelectItem value="active">Actief</SelectItem>
            <SelectItem value="paused">Gepauzeerd</SelectItem>
            <SelectItem value="blocked">Geblokkeerd</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !partners.length ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <p className="text-sm text-muted-foreground">
                {count > 0 ? "Geen partners gevonden met deze filters." : "Nog geen partners toegevoegd."}
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Naam</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Sectoren</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partners.map((p) => {
                    const status = statusMap[p.status];
                    const products = (p.partner_products as any[]) || [];
                    return (
                      <TableRow key={p.id} className="cursor-pointer" onClick={() => navigate(`/partners/${p.id}`)}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="text-muted-foreground">{p.contact_email || "—"}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {products.length > 0 ? products.map((pp: any, i: number) => (
                              <Badge key={i} variant="outline" className="text-xs">
                                {productLabels[pp.product] || pp.product}
                              </Badge>
                            )) : <span className="text-xs text-muted-foreground">Geen</span>}
                          </div>
                        </TableCell>
                        <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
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
