import { getCoverageState, normalizeRoutingPostcode, type RoutingRegion } from "@/lib/postcode-routing";
import type { ProductType } from "@/lib/partner-regions";

export interface CoveragePartnerProduct {
  product: ProductType;
}

export interface CoveragePartnerSummary {
  id: string;
  name: string;
  products: CoveragePartnerProduct[];
  regions: RoutingRegion<ProductType>[];
}

export interface CoverageProductCount {
  partnerCount: number;
  product: ProductType;
}

export interface CoverageRegionRow {
  postcodePrefix: string;
  productCounts: CoverageProductCount[];
  totalPartners: number;
}

export interface CoverageProvinceDefinition {
  key: string;
  label: string;
  postcodeRanges: Array<readonly [number, number]>;
}

export interface CoverageProvinceCount {
  partners: Array<{ id: string; name: string }>;
  partnerCount: number;
  provinceKey: string;
  provinceLabel: string;
}

export interface CoverageProvinceRow {
  product: ProductType;
  provinceCounts: CoverageProvinceCount[];
  totalPartners: number;
}

export const BELGIAN_PROVINCES: CoverageProvinceDefinition[] = [
  { key: "antwerpen", label: "Antwerpen", postcodeRanges: [[2000, 2999]] },
  { key: "oost-vlaanderen", label: "Oost-Vlaanderen", postcodeRanges: [[9000, 9999]] },
  { key: "west-vlaanderen", label: "West-Vlaanderen", postcodeRanges: [[8000, 8999]] },
  { key: "vlaams-brabant", label: "Vlaams-Brabant", postcodeRanges: [[1500, 1999], [3000, 3499]] },
  { key: "limburg", label: "Limburg", postcodeRanges: [[3500, 3999]] },
  { key: "brussel", label: "Brussel", postcodeRanges: [[1000, 1299]] },
  { key: "henegouwen", label: "Henegouwen", postcodeRanges: [[6000, 6599], [7000, 7999]] },
  { key: "luik", label: "Luik", postcodeRanges: [[4000, 4999]] },
  { key: "namen", label: "Namen", postcodeRanges: [[5000, 5999]] },
  { key: "luxemburg", label: "Luxemburg", postcodeRanges: [[6600, 6999]] },
  { key: "waals-brabant", label: "Waals-Brabant", postcodeRanges: [[1300, 1499]] },
];

const provincePostcodesCache = new Map<string, string[]>();

function partnerOffersProduct(partner: CoveragePartnerSummary, product: ProductType) {
  return partner.products.some((partnerProduct) => partnerProduct.product === product);
}

function getMatchingPartnerIdsForProduct(
  partners: CoveragePartnerSummary[],
  product: ProductType,
  postcode: string | null | undefined,
) {
  const matchingPartnerIds = new Set<string>();

  partners.forEach((partner) => {
    if (!partnerOffersProduct(partner, product)) return;

    const coverage = getCoverageState({
      leadPostcode: postcode,
      leadProduct: product,
      regions: partner.regions,
    });

    if (coverage.matches) {
      matchingPartnerIds.add(partner.id);
    }
  });

  return matchingPartnerIds;
}

function getProvincePostcodes(province: CoverageProvinceDefinition) {
  const cached = provincePostcodesCache.get(province.key);
  if (cached) return cached;

  const postcodes: string[] = [];
  province.postcodeRanges.forEach(([start, end]) => {
    for (let value = start; value <= end; value += 1) {
      postcodes.push(String(value).padStart(4, "0"));
    }
  });

  provincePostcodesCache.set(province.key, postcodes);
  return postcodes;
}

function getMatchingPartnerIdsForProvince(
  partners: CoveragePartnerSummary[],
  product: ProductType,
  province: CoverageProvinceDefinition,
) {
  const provincePostcodes = getProvincePostcodes(province);
  const matchingPartnerIds = new Set<string>();

  partners.forEach((partner) => {
    if (!partnerOffersProduct(partner, product)) return;

    const matchesProvince = provincePostcodes.some((postcode) =>
      getCoverageState({
        leadPostcode: postcode,
        leadProduct: product,
        regions: partner.regions,
      }).matches,
    );

    if (matchesProvince) {
      matchingPartnerIds.add(partner.id);
    }
  });

  return matchingPartnerIds;
}

function getPartnersByIds(partners: CoveragePartnerSummary[], partnerIds: Set<string>) {
  return partners
    .filter((partner) => partnerIds.has(partner.id))
    .map((partner) => ({ id: partner.id, name: partner.name }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

export function listCoverageProducts(partners: CoveragePartnerSummary[]) {
  const products = new Set<ProductType>();

  partners.forEach((partner) => {
    partner.products.forEach((product) => {
      products.add(product.product);
    });
  });

  return Array.from(products).sort((left, right) => left.localeCompare(right));
}

export function getCoverageCountsForPostcode(
  partners: CoveragePartnerSummary[],
  postcode: string | null | undefined,
  products = listCoverageProducts(partners),
) {
  const normalizedPostcode = normalizeRoutingPostcode(postcode);

  const matchingSets = products.map((product) => ({
    partnerIds: normalizedPostcode ? getMatchingPartnerIdsForProduct(partners, product, normalizedPostcode) : new Set<string>(),
    product,
  }));

  return {
    normalizedPostcode,
    productCounts: matchingSets.map(({ partnerIds, product }) => ({
      partnerCount: partnerIds.size,
      product,
    })),
    totalPartners: normalizedPostcode
      ? new Set(matchingSets.flatMap(({ partnerIds }) => Array.from(partnerIds))).size
      : 0,
  };
}

export function buildProvinceCoverageRows(
  partners: CoveragePartnerSummary[],
  products = listCoverageProducts(partners),
  provinces = BELGIAN_PROVINCES,
): CoverageProvinceRow[] {
  return products
    .map((product) => {
      const provinceMatches = provinces.map((province) => ({
        partnerIds: getMatchingPartnerIdsForProvince(partners, product, province),
        province,
      }));

      const provinceCounts = provinceMatches
        .map(({ partnerIds, province }) => {
          return {
            partners: getPartnersByIds(partners, partnerIds),
            partnerCount: partnerIds.size,
            provinceKey: province.key,
            provinceLabel: province.label,
          };
        })
        .filter((province) => province.partnerCount > 0)
        .sort((left, right) => {
          if (right.partnerCount !== left.partnerCount) {
            return right.partnerCount - left.partnerCount;
          }

          return left.provinceLabel.localeCompare(right.provinceLabel);
        });

      return {
        product,
        provinceCounts,
        totalPartners: new Set(
          provinceMatches.flatMap(({ partnerIds }) => Array.from(partnerIds)),
        ).size,
      };
    })
    .filter((row) => row.provinceCounts.length > 0)
    .sort((left, right) => left.product.localeCompare(right.product));
}

export function buildCoverageRows(
  partners: CoveragePartnerSummary[],
  products = listCoverageProducts(partners),
): CoverageRegionRow[] {
  const candidatePrefixes = Array.from(
    new Set(
      partners.flatMap((partner) =>
        partner.regions
          .map((region) => normalizeRoutingPostcode(region.postcodePrefix))
          .filter((postcodePrefix) => postcodePrefix.length > 0),
      ),
    ),
  );

  return candidatePrefixes
    .map((postcodePrefix) => {
      const coverage = getCoverageCountsForPostcode(partners, postcodePrefix, products);
      return {
        postcodePrefix,
        productCounts: coverage.productCounts.filter((count) => count.partnerCount > 0),
        totalPartners: coverage.totalPartners,
      };
    })
    .filter((row) => row.totalPartners > 0)
    .sort((left, right) => {
      if (right.totalPartners !== left.totalPartners) {
        return right.totalPartners - left.totalPartners;
      }

      return left.postcodePrefix.localeCompare(right.postcodePrefix, undefined, { numeric: true });
    });
}
