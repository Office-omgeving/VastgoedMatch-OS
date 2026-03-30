import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, AlertTriangle } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { Constants } from "@/integrations/supabase/types";
import { validateLead } from "@/lib/lead-validation";
import { withAppNamespace } from "@/lib/supabase-namespace";

type ProductType = Database["public"]["Enums"]["product_type"];

interface ParsedRow {
  raw: Record<string, string>;
  lead: {
    name: string;
    email: string | null;
    phone: string | null;
    postcode: string;
    product: ProductType;
    campaign_source: string | null;
    max_distributions: number;
  };
  errors: string[];
}

export function CsvImportDialog() {
  const [open, setOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const parseCSV = (text: string) => {
    const lines = text.trim().split("\n");
    if (lines.length < 2) throw new Error("CSV moet minimaal een header en één datarij bevatten");
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/"/g, ""));
    return lines.slice(1).map((line) => {
      const values = line.split(",").map((v) => v.trim().replace(/"/g, ""));
      const row: Record<string, string> = {};
      headers.forEach((h, i) => { row[h] = values[i] || ""; });
      return row;
    });
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const rows = parseCSV(ev.target?.result as string);
        const validProducts = new Set(Constants.public.Enums.product_type);

        const parsed: ParsedRow[] = rows.map((row) => {
          const product = (row.product || "thuisbatterijen_zonnepanelen").toLowerCase();
          const lead = {
            name: row.name || row.naam || "Onbekend",
            email: row.email || null,
            phone: row.phone || row.telefoon || null,
            postcode: row.postcode || row.zipcode || "0000",
            product: (validProducts.has(product as ProductType) ? product : "thuisbatterijen_zonnepanelen") as ProductType,
            campaign_source: row.campaign_source || row.bron || null,
            max_distributions: parseInt(row.max_distributions || "3") || 3,
          };
          const validationErrors = validateLead(lead);
          return {
            raw: row,
            lead,
            errors: validationErrors.map((e) => e.message),
          };
        });

        setParsedRows(parsed);
      } catch (err: any) {
        toast({ title: "CSV fout", description: err.message, variant: "destructive" });
      }
    };
    reader.readAsText(file);
  };

  const validRows = parsedRows.filter((r) => r.errors.length === 0);
  const invalidRows = parsedRows.filter((r) => r.errors.length > 0);

  const mutation = useMutation({
    mutationFn: async () => {
      let importedCount = 0;
      let rejectedCount = 0;

      // Insert valid leads as 'new'
      if (validRows.length > 0) {
        const { error } = await supabase.from("leads").insert(
          validRows.map((r) => withAppNamespace({ ...r.lead, status: "new" as const }))
        );
        if (error) throw error;
        importedCount = validRows.length;
      }

      // Insert invalid leads as 'rejected' with validation errors in housing_data
      if (invalidRows.length > 0) {
        const { error } = await supabase.from("leads").insert(
          invalidRows.map((r) => withAppNamespace({
            ...r.lead,
            rejection_reason: `CSV validatiefout: ${r.errors.join("; ")}`,
            status: "rejected" as const,
            housing_data: { validation_errors: r.errors },
          }))
        );
        if (error) throw error;
        rejectedCount = invalidRows.length;
      }

      return { importedCount, rejectedCount };
    },
    onSuccess: ({ importedCount, rejectedCount }) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      const parts = [];
      if (importedCount > 0) parts.push(`${importedCount} leads geïmporteerd`);
      if (rejectedCount > 0) parts.push(`${rejectedCount} afgekeurd (ongeldige data)`);
      toast({ title: parts.join(", ") });
      setParsedRows([]);
      setOpen(false);
    },
    onError: (e) => toast({ title: "Import fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setParsedRows([]); }}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload className="mr-2 h-4 w-4" />
          CSV Import
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>CSV Import</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Upload een CSV met kolommen: <code>name, email, phone, postcode, product, campaign_source</code>
          </p>
          <input ref={fileRef} type="file" accept=".csv" onChange={handleFile} className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-medium file:text-primary-foreground hover:file:bg-primary/90" />
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant="default">{validRows.length} geldig</Badge>
                {invalidRows.length > 0 && (
                  <Badge variant="destructive" className="gap-1">
                    <AlertTriangle className="h-3 w-3" /> {invalidRows.length} ongeldig
                  </Badge>
                )}
              </div>

              {invalidRows.length > 0 && (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 space-y-1.5 max-h-32 overflow-y-auto">
                  {invalidRows.slice(0, 10).map((r, i) => (
                    <div key={i} className="text-xs">
                      <span className="font-medium">{r.lead.name}</span>
                      <span className="text-destructive ml-1">— {r.errors.join("; ")}</span>
                    </div>
                  ))}
                  {invalidRows.length > 10 && (
                    <p className="text-xs text-muted-foreground">... en {invalidRows.length - 10} meer</p>
                  )}
                </div>
              )}

              <div className="max-h-48 overflow-auto rounded border">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-2 py-1 text-left">Status</th>
                      {Object.keys(parsedRows[0].raw).slice(0, 4).map((k) => (
                        <th key={k} className="px-2 py-1 text-left">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-2 py-1">
                          <Badge variant={r.errors.length ? "destructive" : "default"} className="text-[10px]">
                            {r.errors.length ? "✗" : "✓"}
                          </Badge>
                        </td>
                        {Object.values(r.raw).slice(0, 4).map((v, j) => (
                          <td key={j} className="px-2 py-1">{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-muted-foreground">
                {validRows.length} leads worden geïmporteerd als "nieuw".
                {invalidRows.length > 0 && ` ${invalidRows.length} leads worden opgeslagen als "afgewezen" met reden.`}
              </p>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setParsedRows([]); if (fileRef.current) fileRef.current.value = ""; }}>Annuleren</Button>
                <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || parsedRows.length === 0}>
                  {mutation.isPending ? "Importeren..." : `${parsedRows.length} leads importeren`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
