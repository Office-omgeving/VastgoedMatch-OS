import type { Database } from "@/integrations/supabase/types";

export type ScreeningPartnerRow = Pick<
  Database["public"]["Tables"]["partners"]["Row"],
  "id" | "name" | "status"
> & {
  partner_products: Array<Pick<Database["public"]["Tables"]["partner_products"]["Row"], "product">> | null;
};

export type ScreeningPartnerOption = {
  hasVastgoedProduct: boolean;
  helperLabel: string | null;
  id: string;
  name: string;
  status: Database["public"]["Tables"]["partners"]["Row"]["status"];
};

export function buildScreeningPartnerOptions(partners: ScreeningPartnerRow[]) {
  return [...partners]
    .sort((a, b) => a.name.localeCompare(b.name, "nl"))
    .map((partner) => {
      const hasVastgoedProduct = (partner.partner_products ?? []).some((product) => product.product === "vastgoed");

      return {
        hasVastgoedProduct,
        helperLabel: hasVastgoedProduct ? null : "nog geen vastgoed-sector gekoppeld",
        id: partner.id,
        name: partner.name,
        status: partner.status,
      } satisfies ScreeningPartnerOption;
    })
    .sort((a, b) => Number(b.hasVastgoedProduct) - Number(a.hasVastgoedProduct));
}
