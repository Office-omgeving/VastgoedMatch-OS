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
import { Plus, Trash2 } from "lucide-react";
import { Constants } from "@/integrations/supabase/types";
import type { Database } from "@/integrations/supabase/types";

type ProductType = Database["public"]["Enums"]["product_type"];

const productLabels: Record<ProductType, string> = {
  zonnepanelen: "Zonnepanelen",
  warmtepomp: "Warmtepomp",
  isolatie: "Isolatie",
  laadpaal: "Laadpaal",
  batterij: "Batterij",
  hybride_warmtepomp: "Hybride Warmtepomp",
};

interface PartnerProductsProps {
  partnerId: string;
}

export function PartnerProducts({ partnerId }: PartnerProductsProps) {
  const [selectedProduct, setSelectedProduct] = useState<ProductType | "">("");
  const [customPrice, setCustomPrice] = useState("");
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
      if (!selectedProduct) throw new Error("Selecteer een product");
      const { error } = await supabase.from("partner_products").insert({
        partner_id: partnerId,
        product: selectedProduct as ProductType,
        custom_price_cents: customPrice ? Number(customPrice) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      setSelectedProduct("");
      setCustomPrice("");
      toast({ title: "Product toegevoegd" });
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
      toast({ title: "Product verwijderd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const existingProducts = new Set(products?.map((p) => p.product));
  const availableProducts = Constants.public.Enums.product_type.filter(
    (p) => !existingProducts.has(p)
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Producttypes</CardTitle>
        <CardDescription>Producten die deze partner kan leveren, optioneel met een eigen leadprijs.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Select value={selectedProduct} onValueChange={(v) => setSelectedProduct(v as ProductType)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecteer product" />
              </SelectTrigger>
              <SelectContent>
                {availableProducts.map((p) => (
                  <SelectItem key={p} value={p}>{productLabels[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-32">
            <Input
              type="number"
              placeholder="Prijs (ct)"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
            />
          </div>
          <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending || !selectedProduct}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Toevoegen
          </Button>
        </div>

        {isLoading ? (
          <div className="flex h-12 items-center justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !products?.length ? (
          <p className="text-sm text-muted-foreground">Nog geen producten toegevoegd.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Aangepaste prijs</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Badge variant="outline">{productLabels[p.product]}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {p.custom_price_cents != null ? `€${(p.custom_price_cents / 100).toFixed(2)}` : "—"}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate(p.id)}>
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
