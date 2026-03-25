import type { Database } from "@/integrations/supabase/types";
import { isMissingColumnError } from "@/lib/supabase-errors";

type DistributionRow = Database["public"]["Tables"]["distributions"]["Row"];

type DistributionBillingFields = Pick<
  DistributionRow,
  "is_non_qualified" | "non_qualified_reason" | "non_qualified_at" | "non_qualified_by"
>;

const distributionBillingColumns: Array<keyof DistributionBillingFields> = [
  "is_non_qualified",
  "non_qualified_reason",
  "non_qualified_at",
  "non_qualified_by",
];

export function distributionSupportsNonQualifiedFields(distribution: unknown) {
  if (!distribution || typeof distribution !== "object") return false;

  return distributionBillingColumns.every((column) =>
    Object.prototype.hasOwnProperty.call(distribution, column),
  );
}

export function isDistributionNonQualified(distribution: Partial<DistributionRow> | null | undefined) {
  return distribution?.is_non_qualified === true;
}

export function buildDistributionBillingUpdate({
  marked,
  reason,
  userId,
  now,
}: {
  marked: boolean;
  reason?: string | null;
  userId?: string | null;
  now: string;
}): DistributionBillingFields {
  if (!marked) {
    return {
      is_non_qualified: false,
      non_qualified_reason: null,
      non_qualified_at: null,
      non_qualified_by: null,
    };
  }

  return {
    is_non_qualified: true,
    non_qualified_reason: reason?.trim() || null,
    non_qualified_at: now,
    non_qualified_by: userId ?? null,
  };
}

export function isDistributionBillingMigrationMissing(message: string | null | undefined) {
  return distributionBillingColumns.some((column) =>
    isMissingColumnError(message, column, "distributions"),
  );
}

export function formatDistributionBillingErrorMessage(message: string | null | undefined) {
  if (isDistributionBillingMigrationMissing(message)) {
    return "Deze functie staat nog niet live in de database. Voer eerst de distributie-migratie uit en herlaad daarna de pagina.";
  }

  return message ?? "Onbekende fout";
}
