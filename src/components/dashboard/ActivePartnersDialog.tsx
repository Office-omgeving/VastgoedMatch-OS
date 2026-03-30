import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, Loader2, MapPin, Search, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { getCoverageState, normalizeRoutingPostcode } from "@/lib/postcode-routing";
import { fetchPartnerRegions } from "@/lib/partner-regions";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type ProductType = Database["public"]["Enums"]["product_type"];
type PartnerRow = Database["public"]["Tables"]["partners"]["Row"];
type PartnerProductRow = Database["public"]["Tables"]["partner_products"]["Row"];

type ActivePartnerCoverageRow = Pick<PartnerRow, "id" | "name" | "status"> & {
  partner_products: Pick<PartnerProductRow, "lead_price_cents" | "product">[] | null;
};

type ActivePartnerSummary = {
  id: string;
  name: string;
  products: { leadPriceCents: number; product: ProductType }[];
  regions: { isBlacklisted: boolean; postcodePrefix: string; product: ProductType | null }[];
};

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

function uniqueProducts(products: ActivePartnerSummary["products"]) {
  const map = new Map<ProductType, { leadPriceCents: number; product: ProductType }>();
  products.forEach((product) => {
    map.set(product.product, product);
  });
  return Array.from(map.values()).sort((a, b) => productLabels[a.product].localeCompare(productLabels[b.product]));
}

function prefixesForProduct(partner: ActivePartnerSummary, product: ProductType) {
  const whitelisted = partner.regions
    .filter((region) => !region.isBlacklisted && (region.product === null || region.product === product))
    .map((region) => region.postcodePrefix)
    .sort((a, b) => a.localeCompare(b));

  const blacklisted = partner.regions
    .filter((region) => region.isBlacklisted && (region.product === null || region.product === product))
    .map((region) => region.postcodePrefix)
    .sort((a, b) => a.localeCompare(b));

  return {
    blacklisted,
    whitelisted,
  };
}

function compactPrefixList(prefixes: string[]) {
  if (!prefixes.length) return "Geen regio's ingesteld";
  if (prefixes.length <= 8) return prefixes.join(", ");
  return `${prefixes.slice(0, 8).join(", ")} +${prefixes.length - 8} meer`;
}

export function ActivePartnersDialog({
  open,
  onOpenChange,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const [productFilter, setProductFilter] = useState<"all" | ProductType>("all");
  const [postcodeFilter, setPostcodeFilter] = useState("");

  const { data, isLoading } = useQuery({
    enabled: open,
    queryKey: ["dashboard-active-partners-detail"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partners")
        .select("id, name, status, partner_products(product, lead_price_cents)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("status", "active")
        .order("name", { ascending: true });

      if (error) throw error;

      const partners = (data ?? []) as unknown as ActivePartnerCoverageRow[];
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
          leadPriceCents: product.lead_price_cents,
          product: product.product,
        })),
        regions: (regionsByPartnerId.get(partner.id) ?? []).map((region) => ({
          isBlacklisted: region.is_blacklisted,
          postcodePrefix: region.postcode_prefix,
          product: region.product,
        })),
      })) satisfies ActivePartnerSummary[];
    },
  });

  const normalizedPostcode = normalizeRoutingPostcode(postcodeFilter);

  const productOptions = useMemo(() => {
    const seen = new Set<ProductType>();
    data?.forEach((partner) => {
      partner.products.forEach((product) => {
        seen.add(product.product);
      });
    });
    return Array.from(seen).sort((a, b) => productLabels[a].localeCompare(productLabels[b]));
  }, [data]);

  const visiblePartners = useMemo(() => {
    const filtered = (data ?? []).filter((partner) =>
      productFilter === "all" ? partner.products.length > 0 : partner.products.some((product) => product.product === productFilter),
    );

    return filtered.map((partner) => {
      const visibleProducts = uniqueProducts(
        productFilter === "all"
          ? partner.products
          : partner.products.filter((product) => product.product === productFilter),
      );

      const coveredProducts = normalizedPostcode
        ? visibleProducts.filter((product) => getCoverageState({
            leadPostcode: normalizedPostcode,
            leadProduct: product.product,
            regions: partner.regions,
          }).matches)
        : [];

      return {
        coveredProducts,
        partner,
        visibleProducts,
      };
    });
  }, [data, normalizedPostcode, productFilter]);

  const coverageCount = normalizedPostcode
    ? visiblePartners.filter(({ coveredProducts }) => coveredProducts.length > 0).length
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Actieve partners
          </DialogTitle>
          <DialogDescription>
            Bekijk per actieve partner welke diensten actief staan en welke postcodeprefixen effectief worden gedekt in de routering.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <div className="space-y-2">
            <Label htmlFor="dashboard-product-filter">Dienst</Label>
            <Select value={productFilter} onValueChange={(value) => setProductFilter(value as "all" | ProductType)}>
              <SelectTrigger id="dashboard-product-filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle diensten</SelectItem>
                {productOptions.map((product) => (
                  <SelectItem key={product} value={product}>
                    {productLabels[product]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="dashboard-postcode-filter">Postcode check</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="dashboard-postcode-filter"
                className="pl-9"
                placeholder="bv. 9000"
                value={postcodeFilter}
                onChange={(event) => setPostcodeFilter(event.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="outline">{visiblePartners.length} actieve partners zichtbaar</Badge>
          {normalizedPostcode ? (
            <Badge variant={coverageCount ? "default" : "secondary"}>
              {coverageCount} partner{coverageCount === 1 ? "" : "s"} dekt {normalizedPostcode}
            </Badge>
          ) : null}
        </div>

        {isLoading ? (
          <div className="flex min-h-[280px] items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : !visiblePartners.length ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center">
            <AlertTriangle className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm font-medium">Geen actieve partners gevonden voor deze filter.</p>
            <p className="text-xs text-muted-foreground">Pas de dienstfilter aan om andere partners te bekijken.</p>
          </div>
        ) : (
          <ScrollArea className="max-h-[60vh] pr-4">
            <div className="space-y-4">
              {visiblePartners.map(({ coveredProducts, partner, visibleProducts }) => (
                <div key={partner.id} className="rounded-xl border p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold">{partner.name}</h3>
                        {normalizedPostcode ? (
                          coveredProducts.length > 0 ? (
                            <Badge variant="default" className="gap-1">
                              <ShieldCheck className="h-3 w-3" />
                              Dekt {normalizedPostcode}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="gap-1">
                              <ShieldAlert className="h-3 w-3" />
                              Dekt {normalizedPostcode} niet
                            </Badge>
                          )
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {visibleProducts.map((product) => (
                          <Badge key={product.product} variant="outline">
                            {productLabels[product.product]}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Link
                      to={`/partners/${partner.id}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                      onClick={() => onOpenChange(false)}
                    >
                      Open partner
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>

                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    {visibleProducts.map((product) => {
                      const coverage = getCoverageState(partner, product.product, normalizedPostcode);
                      const prefixes = prefixesForProduct(partner, product.product);

                      return (
                        <div key={product.product} className="rounded-lg border bg-muted/20 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-medium">{productLabels[product.product]}</div>
                            <Badge variant="outline">€{(product.leadPriceCents / 100).toFixed(0)}/lead</Badge>
                          </div>

                          {normalizedPostcode ? (
                            <div className="mt-3">
                              {coverage?.matches ? (
                                <Badge variant="default" className="gap-1">
                                  <ShieldCheck className="h-3 w-3" />
                                  Matcht {normalizedPostcode}
                                </Badge>
                              ) : coverage?.blacklisted ? (
                                <Badge variant="destructive" className="gap-1">
                                  <ShieldAlert className="h-3 w-3" />
                                  {normalizedPostcode} geblacklist
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="gap-1">
                                  <MapPin className="h-3 w-3" />
                                  Geen match voor {normalizedPostcode}
                                </Badge>
                              )}
                            </div>
                          ) : null}

                          <div className="mt-3 space-y-2 text-sm">
                            <div>
                              <span className="text-muted-foreground">Whitelist:</span>{" "}
                              <span>{compactPrefixList(prefixes.whitelisted)}</span>
                            </div>
                            {prefixes.blacklisted.length > 0 ? (
                              <div>
                                <span className="text-muted-foreground">Blacklist:</span>{" "}
                                <span className="text-destructive">{compactPrefixList(prefixes.blacklisted)}</span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}
