export function isMissingColumnError(message: string | null | undefined, column: string, table?: string) {
  if (!message) return false;

  const lower = message.toLowerCase();
  const normalizedColumn = column.toLowerCase();
  const normalizedTable = table?.toLowerCase();

  if (!lower.includes(normalizedColumn)) return false;
  if (!lower.includes("schema cache") && !lower.includes("column")) return false;
  if (normalizedTable && !lower.includes(normalizedTable)) return false;

  return true;
}
