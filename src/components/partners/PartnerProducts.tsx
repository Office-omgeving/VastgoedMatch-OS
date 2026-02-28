import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Pencil, Check, X } from "lucide-react";
import { Constants } from "@/integrations/supabase/types";
import type { Database } from "@/integrations/supabase/types";

type ProductType = Database["public"]["Enums"]["product_type"];
type DistributionType = Database["public"]["Enums"]["distribution_type"];

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

interface PartnerProductsProps {
  partnerId: string;
}

interface NewProductForm {
  product: ProductType | "";
  distribution_type: DistributionType;
  lead_price_cents: string;
  max_leads_per_day: string;
  max_leads_per_month: string;
  priority_score: string;
  webhook_url: string;
  delivery_email: string;
  max_credit_percentage: string;
}

const emptyForm: NewProductForm = {
  product: "",
  distribution_type: "shared",
  lead_price_cents: "0",
  max_leads_per_day: "",
  max_leads_per_month: "",
  priority_score: "50",
  webhook_url: "",
  delivery_email: "",
  max_credit_percentage: "15",
};

export function PartnerProducts({ partnerId }: PartnerProductsProps) {
  const [form, setForm] = useState<NewProductForm>(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<NewProductForm>(emptyForm);
  const queryClient = useQueryClient();

  const { data: products, isLoading } = useQuery({
    queryKey: ["partner_products", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partner_products")
        .select("*")
        .eq("partner_id", partnerId)
        .order("product");
      if (error) throw error;
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!form.product) throw new Error("Selecteer een sector");
      const { error } = await supabase.from("partner_products").insert({
        partner_id: partnerId,
        product: form.product as ProductType,
        distribution_type: form.distribution_type,
        lead_price_cents: parseInt(form.lead_price_cents) || 0,
        max_leads_per_day: form.max_leads_per_day ? parseInt(form.max_leads_per_day) : null,
        max_leads_per_month: form.max_leads_per_month ? parseInt(form.max_leads_per_month) : null,
        priority_score: parseInt(form.priority_score) || 50,
        webhook_url: form.webhook_url || null,
        delivery_email: form.delivery_email || null,
        max_credit_percentage: parseInt(form.max_credit_percentage) || 15,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      setForm(emptyForm);
      setShowForm(false);
      toast({ title: "Sector toegevoegd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("partner_products").update({
        distribution_type: editForm.distribution_type,
        lead_price_cents: parseInt(editForm.lead_price_cents) || 0,
        max_leads_per_day: editForm.max_leads_per_day ? parseInt(editForm.max_leads_per_day) : null,
        max_leads_per_month: editForm.max_leads_per_month ? parseInt(editForm.max_leads_per_month) : null,
        priority_score: parseInt(editForm.priority_score) || 50,
        webhook_url: editForm.webhook_url || null,
        delivery_email: editForm.delivery_email || null,
        max_credit_percentage: parseInt(editForm.max_credit_percentage) || 15,
      } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      setEditId(null);
      toast({ title: "Sector bijgewerkt" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (productId: string) => {
      const { error } = await supabase.from("partner_products").delete().eq("id", productId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      toast({ title: "Sector verwijderd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const existingProducts = new Set(products?.map((p) => p.product));
  const availableProducts = Constants.public.Enums.product_type.filter(
    (p) => !existingProducts.has(p as ProductType)
  );

  const startEdit = (p: any) => {
    setEditId(p.id);
    setEditForm({
      product: p.product,
      distribution_type: p.distribution_type,
      lead_price_cents: String(p.lead_price_cents),
      max_leads_per_day: p.max_leads_per_day != null ? String(p.max_leads_per_day) : "",
      max_leads_per_month: p.max_leads_per_month != null ? String(p.max_leads_per_month) : "",
      priority_score: String(p.priority_score),
      webhook_url: p.webhook_url || "",
      delivery_email: (p as any).delivery_email || "",
      max_credit_percentage: String(p.max_credit_percentage ?? 15),
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">Sectoren / Producten</CardTitle>
          <CardDescription>Configureer per sector de leadprijs, type, limieten, prioriteit en webhook.</CardDescription>
        </div>
        {availableProducts.length > 0 && !showForm && (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Sector Toevoegen
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Add form */}
        {showForm && (
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <p className="text-sm font-medium">Nieuwe sector toevoegen</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <Label className="text-xs">Sector *</Label>
                <Select value={form.product} onValueChange={(v) => setForm({ ...form, product: v as ProductType })}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Kies..." /></SelectTrigger>
                  <SelectContent>
                    {availableProducts.map((p) => (
                      <SelectItem key={p} value={p}>{productLabels[p as ProductType]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={form.distribution_type} onValueChange={(v) => setForm({ ...form, distribution_type: v as DistributionType })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exclusive">Exclusief</SelectItem>
                    <SelectItem value="shared">Gedeeld</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Leadprijs (€ ct)</Label>
                <Input type="number" value={form.lead_price_cents} onChange={(e) => setForm({ ...form, lead_price_cents: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max/dag</Label>
                <Input type="number" placeholder="∞" value={form.max_leads_per_day} onChange={(e) => setForm({ ...form, max_leads_per_day: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max/maand</Label>
                <Input type="number" placeholder="∞" value={form.max_leads_per_month} onChange={(e) => setForm({ ...form, max_leads_per_month: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Prioriteit (1-100)</Label>
                <Input type="number" min={1} max={100} value={form.priority_score} onChange={(e) => setForm({ ...form, priority_score: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max creditering %</Label>
                <Input type="number" min={0} max={100} value={form.max_credit_percentage} onChange={(e) => setForm({ ...form, max_credit_percentage: e.target.value })} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Webhook URL</Label>
                <Input placeholder="https://..." value={form.webhook_url} onChange={(e) => setForm({ ...form, webhook_url: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Delivery E-mail</Label>
                <Input type="email" placeholder="leads@partner.nl" value={form.delivery_email} onChange={(e) => setForm({ ...form, delivery_email: e.target.value })} className="mt-1" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => { setShowForm(false); setForm(emptyForm); }}>Annuleren</Button>
              <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending || !form.product}>
                {addMutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </div>
        )}

        {/* Product list */}
        {isLoading ? (
          <div className="flex h-12 items-center justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !products?.length ? (
          <p className="text-sm text-muted-foreground">Nog geen sectoren toegevoegd. Voeg minimaal één sector toe.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sector</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Leadprijs</TableHead>
                <TableHead className="text-right">Max/dag</TableHead>
                <TableHead className="text-right">Max/mnd</TableHead>
                <TableHead className="text-right">Prioriteit</TableHead>
                <TableHead className="text-right">Max credit %</TableHead>
                <TableHead>Webhook</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                editId === p.id ? (
                  <TableRow key={p.id}>
                    <TableCell><Badge variant="outline">{productLabels[p.product]}</Badge></TableCell>
                    <TableCell>
                      <Select value={editForm.distribution_type} onValueChange={(v) => setEditForm({ ...editForm, distribution_type: v as DistributionType })}>
                        <SelectTrigger className="h-8 w-24"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="exclusive">Exclusief</SelectItem>
                          <SelectItem value="shared">Gedeeld</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell><Input type="number" className="h-8 w-20 text-right" value={editForm.lead_price_cents} onChange={(e) => setEditForm({ ...editForm, lead_price_cents: e.target.value })} /></TableCell>
                    <TableCell><Input type="number" className="h-8 w-16 text-right" placeholder="∞" value={editForm.max_leads_per_day} onChange={(e) => setEditForm({ ...editForm, max_leads_per_day: e.target.value })} /></TableCell>
                    <TableCell><Input type="number" className="h-8 w-16 text-right" placeholder="∞" value={editForm.max_leads_per_month} onChange={(e) => setEditForm({ ...editForm, max_leads_per_month: e.target.value })} /></TableCell>
                    <TableCell><Input type="number" className="h-8 w-16 text-right" min={1} max={100} value={editForm.priority_score} onChange={(e) => setEditForm({ ...editForm, priority_score: e.target.value })} /></TableCell>
                    <TableCell><Input type="number" className="h-8 w-16 text-right" min={0} max={100} value={editForm.max_credit_percentage} onChange={(e) => setEditForm({ ...editForm, max_credit_percentage: e.target.value })} /></TableCell>
                    <TableCell><Input className="h-8 w-32" placeholder="https://..." value={editForm.webhook_url} onChange={(e) => setEditForm({ ...editForm, webhook_url: e.target.value })} /></TableCell>
                    <TableCell><Input type="email" className="h-8 w-36" placeholder="leads@..." value={editForm.delivery_email} onChange={(e) => setEditForm({ ...editForm, delivery_email: e.target.value })} /></TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => updateMutation.mutate(p.id)}>
                          <Check className="h-3.5 w-3.5 text-primary" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditId(null)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={p.id}>
                    <TableCell><Badge variant="outline">{productLabels[p.product]}</Badge></TableCell>
                    <TableCell>
                      <Badge variant={p.distribution_type === "exclusive" ? "default" : "secondary"}>
                        {p.distribution_type === "exclusive" ? "Exclusief" : "Gedeeld"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">€{(p.lead_price_cents / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right">{p.max_leads_per_day ?? "∞"}</TableCell>
                    <TableCell className="text-right">{p.max_leads_per_month ?? "∞"}</TableCell>
                    <TableCell className="text-right">{p.priority_score}</TableCell>
                    <TableCell className="text-right">{p.max_credit_percentage}%</TableCell>
                    <TableCell className="max-w-[120px] truncate text-xs text-muted-foreground">{p.webhook_url || "—"}</TableCell>
                    <TableCell className="max-w-[120px] truncate text-xs text-muted-foreground">{(p as any).delivery_email || "—"}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => startEdit(p)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate(p.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
