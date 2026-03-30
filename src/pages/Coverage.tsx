import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Loader2, MapPinned, Search, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";
import {
  buildProvinceCoverageRows,
  getCoverageCountsForPostcode,
  listCoverageProducts,
  type CoveragePartnerSummary,
} from "@/lib/coverage-summary";
import { fetchPartnerRegions } from "@/lib/partner-regions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type ProductType = Database["public"]["Enums"]["product_type"];
type PartnerRow = Database["public"]["Tables"]["partners"]["Row"];
type PartnerProductRow = Database["public"]["Tables"]["partner_products"]["Row"];

type CoverageQueryRow = Pick<PartnerRow, "id" | "name" | "status"> & {
  partner_products: Pick<PartnerProductRow, "product">[] | null;
};

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

export default function Coverage() {
  const [postcodeCheck, setPostcodeCheck] = useState("");
  const [productFilter, setProductFilter] = useState<"all" | ProductType>("all");
  const [selectedProvinceKey, setSelectedProvinceKey] = useState<string | null>(null);
  const [selectedProvinceProduct, setSelectedProvinceProduct] = useState<ProductType | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["coverage-overview"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partners")
        .select("id, name, status, partner_products(product)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("status", "active")
        .order("name", { ascending: true });

      if (error) {
        throw error;
      }

      const partners = (data ?? []) as unknown as CoverageQueryRow[];
      const partnerRegions = await fetchPartnerRegions(supabase, { partnerIds: partners.map((partner) => partner.id) });
      const regionsByPartnerId = new Map<string, typeof partnerRegions.rows>();

      partnerRegions.rows.forEach((region) => {
        const existing = regionsByPartnerId.get(region.partner_id) ?? [];
        existing.push(region);
        regionsByPartnerId.set(region.partner_id, existing);
      });

      return partners.map((partner) => ({
        id: partner.id,
        name: partner.name,
        products: (partner.partner_products ?? []).map((product) => ({
          product: product.product,
        })),
        regions: (regionsByPartnerId.get(partner.id) ?? []).map((region) => ({
          isBlacklisted: region.is_blacklisted,
          postcodePrefix: region.postcode_prefix,
          product: region.product,
        })),
      })) satisfies CoveragePartnerSummary[];
    },
  });

  const allProducts = useMemo(
    () => listCoverageProducts(data ?? []).sort((left, right) => productLabels[left].localeCompare(productLabels[right])),
    [data],
  );

  const provinceRows = useMemo(() => buildProvinceCoverageRows(data ?? [], allProducts), [allProducts, data]);

  const visibleProvinceRows = useMemo(
    () => (productFilter === "all" ? provinceRows : provinceRows.filter((row) => row.product === productFilter)),
    [productFilter, provinceRows],
  );

  const visibleProducts = useMemo(
    () => (productFilter === "all" ? allProducts : allProducts.filter((product) => product === productFilter)),
    [allProducts, productFilter],
  );

  const postcodeCoverage = useMemo(
    () => getCoverageCountsForPostcode(data ?? [], postcodeCheck, allProducts),
    [allProducts, data, postcodeCheck],
  );

  const visiblePostcodeCounts = useMemo(
    () => postcodeCoverage.productCounts.filter((count) => visibleProducts.includes(count.product)),
    [postcodeCoverage.productCounts, visibleProducts],
  );

  const visibleProvinceCount = new Set(
    visibleProvinceRows.flatMap((row) => row.provinceCounts.map((province) => province.provinceKey)),
  ).size;

  const topProvince = visibleProvinceRows
    .flatMap((row) => row.provinceCounts)
    .sort((left, right) => right.partnerCount - left.partnerCount || left.provinceLabel.localeCompare(right.provinceLabel))[0];

  const selectedProvince = useMemo(() => {
    if (!selectedProvinceKey || !selectedProvinceProduct) return null;

    return provinceRows
      .find((row) => row.product === selectedProvinceProduct)
      ?.provinceCounts.find((province) => province.provinceKey === selectedProvinceKey) ?? null;
  }, [provinceRows, selectedProvinceKey, selectedProvinceProduct]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dekking</h1>
        <p className="text-muted-foreground">
          Zie per sector meteen hoeveel actieve partners er per provincie dekking hebben op basis van hun postcodes.
        </p>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-4 w-4" />
                Provinciedekking per sector
              </CardTitle>
              <CardDescription>
                Snel overzicht van provincies waar een sector minstens één actieve partner heeft.
              </CardDescription>
            </div>

            <div className="w-full space-y-2 md:w-[240px]">
              <Label htmlFor="coverage-product-filter">Dienst</Label>
              <Select value={productFilter} onValueChange={(value) => setProductFilter(value as "all" | ProductType)}>
                <SelectTrigger id="coverage-product-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle diensten</SelectItem>
                  {allProducts.map((product) => (
                    <SelectItem key={product} value={product}>
                      {productLabels[product]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <Card className="shadow-none">
              <CardHeader className="pb-3">
                <CardDescription>Actieve partners</CardDescription>
                <CardTitle className="text-3xl">{data?.length ?? 0}</CardTitle>
              </CardHeader>
            </Card>
            <Card className="shadow-none">
              <CardHeader className="pb-3">
                <CardDescription>Zichtbare sectoren</CardDescription>
                <CardTitle className="text-3xl">{visibleProvinceRows.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card className="shadow-none">
              <CardHeader className="pb-3">
                <CardDescription>Provincies met dekking</CardDescription>
                <CardTitle className="text-3xl">{visibleProvinceCount}</CardTitle>
              </CardHeader>
            </Card>
            <Card className="shadow-none">
              <CardHeader className="pb-3">
                <CardDescription>Top provincie</CardDescription>
                <CardTitle className="text-3xl">{topProvince?.provinceLabel ?? "—"}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          {isLoading ? (
            <div className="flex min-h-[240px] items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : !visibleProvinceRows.length ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center">
              <Users className="h-5 w-5 text-muted-foreground" />
              <p className="text-sm font-medium">Geen provinciedekking gevonden voor deze filter.</p>
              <p className="text-xs text-muted-foreground">Pas de dienstfilter aan om resultaten te zien.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {visibleProvinceRows.map((row) => (
                <div key={row.product} className="rounded-xl border p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h3 className="text-base font-semibold">{productLabels[row.product]}</h3>
                      <p className="text-sm text-muted-foreground">
                        {row.provinceCounts.length} provincies met actieve dekking
                      </p>
                    </div>
                    <Badge variant="outline">{row.totalPartners} actieve partner{row.totalPartners === 1 ? "" : "s"}</Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {row.provinceCounts.map((province) => (
                      <button
                        key={`${row.product}-${province.provinceKey}`}
                        type="button"
                        className="inline-flex"
                        onClick={() => {
                          setSelectedProvinceKey(province.provinceKey);
                          setSelectedProvinceProduct(row.product);
                        }}
                      >
                        <Badge variant="secondary" className="cursor-pointer px-3 py-1 transition-colors hover:bg-secondary/80">
                        {province.provinceLabel} {province.partnerCount}
                        </Badge>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPinned className="h-4 w-4" />
            Postcode check
          </CardTitle>
          <CardDescription>
            Controleer desgewenst nog een specifieke postcode of prefix op live dekking per sector.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="coverage-postcode-check">Postcode of prefix</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="coverage-postcode-check"
                className="pl-9"
                placeholder="bv. 9000 of 90"
                value={postcodeCheck}
                onChange={(event) => setPostcodeCheck(event.target.value)}
              />
            </div>
          </div>

          {postcodeCoverage.normalizedPostcode ? (
            <div className="space-y-4">
              <Badge variant={visiblePostcodeCounts.some((count) => count.partnerCount > 0) ? "default" : "secondary"}>
                Dekking voor {postcodeCoverage.normalizedPostcode}
              </Badge>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {visiblePostcodeCounts.map((count) => (
                  <Card key={count.product} className="shadow-none">
                    <CardHeader className="pb-3">
                      <CardDescription>{productLabels[count.product]}</CardDescription>
                      <CardTitle className="text-3xl">{count.partnerCount}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground">
                        actieve partner{count.partnerCount === 1 ? "" : "s"} voor deze postcode
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
              Vul hierboven een postcode in om de dekking live te bekijken.
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(selectedProvince && selectedProvinceProduct)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedProvinceKey(null);
            setSelectedProvinceProduct(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedProvince?.provinceLabel ?? "Provincie"} in{" "}
              {selectedProvinceProduct ? productLabels[selectedProvinceProduct] : "sector"}
            </DialogTitle>
            <DialogDescription>
              {selectedProvince?.partnerCount ?? 0} actieve partner{selectedProvince?.partnerCount === 1 ? "" : "s"} met dekking in deze provincie.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {selectedProvince?.partners.map((partner) => (
              <Link
                key={partner.id}
                to={`/partners/${partner.id}`}
                className="flex items-center justify-between rounded-lg border px-3 py-3 text-sm transition-colors hover:bg-muted/50"
                onClick={() => {
                  setSelectedProvinceKey(null);
                  setSelectedProvinceProduct(null);
                }}
              >
                <span className="font-medium">{partner.name}</span>
                <span className="text-muted-foreground">Open partner</span>
              </Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
