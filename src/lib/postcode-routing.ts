export interface RoutingRegion<TProduct extends string = string> {
  isBlacklisted: boolean;
  postcodePrefix: string;
  product: TProduct | null;
}

export interface CoverageState {
  blacklisted: boolean;
  matches: boolean;
  normalizedPostcode: string;
  whitelisted: boolean;
}

export function normalizeRoutingPostcode(postcode: string | null | undefined) {
  return (postcode ?? "").trim().toUpperCase().replace(/\s/g, "").slice(0, 4);
}

export function getCoverageState<TProduct extends string>(args: {
  leadPostcode: string | null | undefined;
  leadProduct: TProduct;
  regions: RoutingRegion<TProduct>[];
}): CoverageState {
  const normalizedPostcode = normalizeRoutingPostcode(args.leadPostcode);

  if (!normalizedPostcode) {
    return {
      blacklisted: false,
      matches: false,
      normalizedPostcode,
      whitelisted: false,
    };
  }

  const relevantRegions = args.regions.filter((region) => region.product === null || region.product === args.leadProduct);
  const matchingRegions = relevantRegions.filter((region) => normalizedPostcode.startsWith(region.postcodePrefix));
  const whitelisted = matchingRegions.some((region) => !region.isBlacklisted);
  const blacklisted = matchingRegions.some((region) => region.isBlacklisted);

  return {
    blacklisted,
    matches: whitelisted && !blacklisted,
    normalizedPostcode,
    whitelisted,
  };
}
