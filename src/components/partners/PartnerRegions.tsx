import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, X, ShieldAlert, Upload } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  fetchPartnerRegions,
  mergePartnerRegionRows,
  resolvePartnerRegions,
  type PartnerRegionsQueryResult,
  type ProductType,
} from "@/lib/partner-regions";

interface PartnerRegionsProps {
  partnerId: string;
}

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

function parsePostcodePrefixes(input: string) {
  return input
    .split(/[\r\n,;|\t]+/)
    .map((part) => part.replace(/[^0-9]/g, "").trim())
    .filter((part) => part.length >= 2 && part.length <= 4);
}

export function PartnerRegions({ partnerId }: PartnerRegionsProps) {
  const [selectedProduct, setSelectedProduct] = useState<ProductType | "">("");
  const [newPostcode, setNewPostcode] = useState("");
  const [isBlacklisted, setIsBlacklisted] = useState(false);
  const [forceLegacyMode, setForceLegacyMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const {
    data: products,
    error: productsError,
  } = useQuery({
    queryKey: ["partner_products", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partner_products")
        .select("product")
        .eq("partner_id", partnerId)
        .order("product");
      if (error) throw error;
      return [...new Set((data ?? []).map((row) => row.product))] as ProductType[];
    },
  });

  const {
    data: regions,
    error: regionsError,
    isFetching,
    isLoading,
  } = useQuery<PartnerRegionsQueryResult>({
    queryKey: ["partner_regions", partnerId],
    queryFn: () => fetchPartnerRegions(supabase, { partnerIds: [partnerId] }),
  });

  useEffect(() => {
    if (!products?.length) {
      setSelectedProduct("");
      return;
    }

    if (!selectedProduct || !products.includes(selectedProduct)) {
      setSelectedProduct(products[0]);
    }
  }, [products, selectedProduct]);

  const regionRows = regions?.rows ?? [];
  const legacyMode = regions?.legacyMode ?? false;
  const {
    activeRegions,
    blacklistedRegions,
    selectedRegions,
    usePartnerWideRegions,
  } = resolvePartnerRegions({
    forceLegacyMode,
    legacyMode,
    regionRows,
    selectedProduct,
  });

  function mergeRowsIntoCache(nextRows: PartnerRegionsQueryResult["rows"], legacyModeOverride?: boolean) {
    queryClient.setQueryData<PartnerRegionsQueryResult>(["partner_regions", partnerId], (current) => ({
      legacyMode: legacyModeOverride ?? current?.legacyMode ?? false,
      rows: mergePartnerRegionRows(current?.rows ?? [], nextRows),
    }));
  }

  async function syncRegionsFromServer() {
    await queryClient.invalidateQueries({ queryKey: ["partner_regions", partnerId] });
  }

  async function insertRegions(prefixes: string[], blacklisted: boolean) {
    const buildRows = (includeProduct: boolean) => prefixes.map((prefix) => ({
      partner_id: partnerId,
      postcode_prefix: prefix,
      is_blacklisted: blacklisted,
      ...(includeProduct ? { product: selectedProduct } : {}),
    }));

    const primaryPayload = buildRows(!usePartnerWideRegions);
    const { data, error } = await supabase
      .from("partner_regions")
      .insert(primaryPayload)
      .select("id, partner_id, postcode_prefix, is_blacklisted, created_at, product");
    if (!error) {
      mergeRowsIntoCache(data ?? [], usePartnerWideRegions);
      if (usePartnerWideRegions) {
        setForceLegacyMode(true);
      }
      return data ?? [];
    }

    if (!isMissingColumnError(error.message, "product", "partner_regions")) {
      throw error;
    }

    const fallbackPayload = buildRows(false);
    const { data: fallbackData, error: fallbackError } = await supabase
      .from("partner_regions")
      .insert(fallbackPayload)
      .select("id, partner_id, postcode_prefix, is_blacklisted, created_at");
    if (fallbackError) throw fallbackError;
    mergeRowsIntoCache((fallbackData ?? []).map((row) => ({ ...row, product: null })), true);
    setForceLegacyMode(true);
    return (fallbackData ?? []).map((row) => ({ ...row, product: null }));
  }

  const addMutation = useMutation({
    mutationFn: async (rawInput?: string) => {
      if (!selectedProduct) throw new Error("Kies eerst een sector");

      const prefixes = parsePostcodePrefixes(rawInput ?? newPostcode);
      if (prefixes.length === 0) {
        throw new Error("Voer een geldige postcode prefix in (2-4 cijfers)");
      }

      const existing = new Set(selectedRegions.map((region) => region.postcode_prefix));
      const newPrefixes = [...new Set(prefixes)].filter((prefix) => !existing.has(prefix));
      if (newPrefixes.length === 0) {
        throw new Error("Alle postcodes bestaan al voor deze sector");
      }

      const insertedRows = await insertRegions(newPrefixes, isBlacklisted);
      if (import.meta.env.DEV) {
        console.debug("[PartnerRegions] inserted rows", insertedRows);
      }
      return newPrefixes.length;
    },
    onSuccess: async (count) => {
      await syncRegionsFromServer();
      setNewPostcode("");
      setIsBlacklisted(false);
      toast({
        title: count === 1 ? "Regio toegevoegd" : `${count} regio's toegevoegd`,
        description: selectedProduct ? productLabels[selectedProduct] : undefined,
      });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (regionId: string) => {
      const { error } = await supabase.from("partner_regions").delete().eq("id", regionId);
      if (error) throw error;
      return regionId;
    },
    onSuccess: async (regionId) => {
      queryClient.setQueryData<PartnerRegionsQueryResult>(["partner_regions", partnerId], (current) => current ? {
        ...current,
        rows: current.rows.filter((region) => region.id !== regionId),
      } : current);
      await syncRegionsFromServer();
      toast({ title: "Regio verwijderd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const csvImportMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!selectedProduct) throw new Error("Kies eerst een sector");

      const text = await file.text();
      const prefixes = parsePostcodePrefixes(text);
      if (prefixes.length === 0) throw new Error("Geen geldige postcodes gevonden in CSV");

      const existing = new Set(selectedRegions.map((region) => region.postcode_prefix));
      const newPrefixes = [...new Set(prefixes)].filter((prefix) => !existing.has(prefix));
      if (newPrefixes.length === 0) throw new Error("Alle postcodes bestaan al voor deze sector");

      const insertedRows = await insertRegions(newPrefixes, false);
      if (import.meta.env.DEV) {
        console.debug("[PartnerRegions] csv inserted rows", insertedRows);
      }
      return newPrefixes.length;
    },
    onSuccess: async (count) => {
      await syncRegionsFromServer();
      toast({
        title: `${count} regio's geïmporteerd via CSV`,
        description: selectedProduct ? productLabels[selectedProduct] : undefined,
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    onError: (e) => {
      toast({ title: "CSV import mislukt", description: e.message, variant: "destructive" });
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
  });

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) csvImportMutation.mutate(file);
  };

  const handlePostcodePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (!selectedProduct) return;

    const text = e.clipboardData.getData("text");
    const prefixes = parsePostcodePrefixes(text);
    if (prefixes.length === 0) return;

    e.preventDefault();

    if (prefixes.length === 1 && !/[\r\n,;|\t]/.test(text)) {
      setNewPostcode(prefixes[0]);
      return;
    }

    addMutation.mutate(text);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Regio's (Postcode Prefixen)</CardTitle>
        <CardDescription>Beheer postcode prefixen per sector, zodat elke partnersector zijn eigen regio's en blacklist heeft.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!products?.length ? (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Voeg eerst minstens één sector toe voordat je sectorspecifieke regio's instelt.
          </div>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-[280px_1fr]">
              <div>
                <Label className="text-xs text-muted-foreground">Sector</Label>
                <Select value={selectedProduct} onValueChange={(value) => setSelectedProduct(value as ProductType)}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Kies sector" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product} value={product}>
                        {productLabels[product]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                {selectedProduct && (
                  <Badge variant="outline" className="h-9 px-3">
                    {usePartnerWideRegions ? "Regio's voor hele partner" : `Regio's voor ${productLabels[selectedProduct]}`}
                  </Badge>
                )}
              </div>
            </div>

            {usePartnerWideRegions && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Deze partner gebruikt nog partnerbrede regio&apos;s of de migratie voor sectorspecifieke regio&apos;s is nog niet volledig afgerond.
                Nieuwe postcodes worden voorlopig partnerbreed behandeld totdat migratie
                {" "}`20260314183000_make_partner_regions_product_specific.sql` volledig is toegepast.
              </div>
            )}

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor="postcode" className="text-xs text-muted-foreground">Postcode prefix</Label>
                <Input
                  id="postcode"
                  placeholder="bv. 1012"
                  value={newPostcode}
                  onChange={(e) => setNewPostcode(e.target.value)}
                  onPaste={handlePostcodePaste}
                  maxLength={4}
                  className="mt-1"
                  disabled={!selectedProduct}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Je kunt hier ook een volledige kolom postcodes uit Google Sheets plakken voor de gekozen sector.
                </p>
              </div>
              <div className="flex items-center gap-2 pb-1">
                <Switch checked={isBlacklisted} onCheckedChange={setIsBlacklisted} id="blacklist" disabled={!selectedProduct} />
                <Label htmlFor="blacklist" className="text-xs">Blacklist</Label>
              </div>
              <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending || !selectedProduct}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Toevoegen
              </Button>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={handleCsvUpload}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={csvImportMutation.isPending || !selectedProduct}
                >
                  <Upload className="mr-1 h-3.5 w-3.5" />
                  {csvImportMutation.isPending ? "Importeren..." : "CSV Import"}
                </Button>
              </div>
            </div>

            {productsError || regionsError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                De regio&apos;s konden niet geladen worden. Vernieuw de pagina en probeer opnieuw.
              </div>
            ) : isLoading || (isFetching && !selectedRegions.length) ? (
              <div className="flex h-12 items-center justify-center">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            ) : (
              <div className="space-y-3">
                {activeRegions.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Actieve regio's</p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeRegions.map((region) => (
                        <Badge key={region.id} variant="secondary" className="gap-1 pr-1">
                          {region.postcode_prefix}
                          <button onClick={() => deleteMutation.mutate(region.id)} className="ml-0.5 rounded-sm p-0.5 hover:bg-muted">
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {blacklistedRegions.length > 0 && (
                  <div>
                    <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-destructive">
                      <ShieldAlert className="h-3 w-3" /> Blacklisted
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {blacklistedRegions.map((region) => (
                        <Badge key={region.id} variant="destructive" className="gap-1 pr-1">
                          {region.postcode_prefix}
                          <button onClick={() => deleteMutation.mutate(region.id)} className="ml-0.5 rounded-sm p-0.5 hover:bg-destructive/80">
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                {!selectedRegions.length && selectedProduct && (
                    <p className="text-sm text-muted-foreground">
                    {usePartnerWideRegions
                      ? "Nog geen regio's toegevoegd voor deze partner."
                      : `Nog geen regio's toegevoegd voor ${productLabels[selectedProduct]}.`}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
