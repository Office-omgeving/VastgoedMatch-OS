import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isMissingColumnError } from "@/lib/supabase-errors";

export type ProductType = Database["public"]["Enums"]["product_type"];
const PARTNER_REGIONS_PAGE_SIZE = 1000;

export interface PartnerRegionRow {
  id: string;
  partner_id: string;
  postcode_prefix: string;
  is_blacklisted: boolean;
  created_at: string;
  product: ProductType | null;
}

interface ResolvePartnerRegionsArgs {
  forceLegacyMode: boolean;
  legacyMode: boolean;
  regionRows: PartnerRegionRow[];
  selectedProduct: ProductType | "";
}

export interface PartnerRegionsQueryResult {
  legacyMode: boolean;
  rows: PartnerRegionRow[];
}

interface FetchPartnerRegionsOptions {
  partnerIds?: string[];
}

async function fetchPartnerRegionsPage(
  client: SupabaseClient<Database>,
  includeProduct: boolean,
  partnerIds: string[],
  from: number,
  to: number,
) {
  let query = client
    .from("partner_regions")
    .select(includeProduct
      ? "id, partner_id, postcode_prefix, is_blacklisted, created_at, product"
      : "id, partner_id, postcode_prefix, is_blacklisted, created_at")
    .order("postcode_prefix")
    .order("id");

  if (partnerIds.length === 1) {
    query = query.eq("partner_id", partnerIds[0]);
  } else if (partnerIds.length > 1) {
    query = query.in("partner_id", partnerIds);
  }

  return query.range(from, to);
}

async function fetchPartnerRegionsRows(
  client: SupabaseClient<Database>,
  includeProduct: boolean,
  partnerIds: string[],
) {
  const rows: Array<PartnerRegionRow | Omit<PartnerRegionRow, "product">> = [];

  for (let from = 0; ; from += PARTNER_REGIONS_PAGE_SIZE) {
    const to = from + PARTNER_REGIONS_PAGE_SIZE - 1;
    const { data, error } = await fetchPartnerRegionsPage(client, includeProduct, partnerIds, from, to);
    if (error) throw error;

    rows.push(...(data ?? []));

    if ((data ?? []).length < PARTNER_REGIONS_PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

export async function fetchPartnerRegions(
  client: SupabaseClient<Database>,
  options: FetchPartnerRegionsOptions = {},
): Promise<PartnerRegionsQueryResult> {
  const partnerIds = options.partnerIds ?? [];
  if (!partnerIds.length) {
    return { legacyMode: false, rows: [] };
  }

  try {
    const rows = await fetchPartnerRegionsRows(client, true, partnerIds);
    return {
      legacyMode: false,
      rows: rows as PartnerRegionRow[],
    };
  } catch (error) {
    if (!(error instanceof Error) || !isMissingColumnError(error.message, "product", "partner_regions")) {
      throw error;
    }

    const legacyRows = await fetchPartnerRegionsRows(client, false, partnerIds);
    return {
      legacyMode: true,
      rows: legacyRows.map((row) => ({ ...row, product: null })) as PartnerRegionRow[],
    };
  }
}

export function resolvePartnerRegions({
  forceLegacyMode,
  legacyMode,
  regionRows,
  selectedProduct,
}: ResolvePartnerRegionsArgs) {
  const hasPartnerWideRows = regionRows.some((region) => region.product === null);
  const usePartnerWideRegions = legacyMode || forceLegacyMode || hasPartnerWideRows;

  const selectedRegions = usePartnerWideRegions || !selectedProduct
    ? regionRows
    : regionRows.filter((region) => region.product === selectedProduct);

  return {
    activeRegions: selectedRegions.filter((region) => !region.is_blacklisted),
    blacklistedRegions: selectedRegions.filter((region) => region.is_blacklisted),
    hasPartnerWideRows,
    selectedRegions,
    usePartnerWideRegions,
  };
}

export function mergePartnerRegionRows(existingRows: PartnerRegionRow[], nextRows: PartnerRegionRow[]) {
  const merged = new Map<string, PartnerRegionRow>();

  for (const row of existingRows) {
    merged.set(row.id, row);
  }

  for (const row of nextRows) {
    merged.set(row.id, row);
  }

  return [...merged.values()].sort((left, right) => left.postcode_prefix.localeCompare(right.postcode_prefix));
}
