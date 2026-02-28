import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Upload } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { Constants } from "@/integrations/supabase/types";

type ProductType = Database["public"]["Enums"]["product_type"];

export function CsvImportDialog() {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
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
        setPreview(rows);
      } catch (err: any) {
        toast({ title: "CSV fout", description: err.message, variant: "destructive" });
      }
    };
    reader.readAsText(file);
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const validProducts = new Set(Constants.public.Enums.product_type);
      const leads = preview.map((row) => {
        const product = (row.product || "thuisbatterijen_zonnepanelen").toLowerCase();
        return {
          name: row.name || row.naam || "Onbekend",
          email: row.email || null,
          phone: row.phone || row.telefoon || null,
          postcode: row.postcode || row.zipcode || "0000",
          product: (validProducts.has(product as ProductType) ? product : "thuisbatterijen_zonnepanelen") as ProductType,
          campaign_source: row.campaign_source || row.bron || null,
          max_distributions: parseInt(row.max_distributions || "3") || 3,
        };
      });
      const { error } = await supabase.from("leads").insert(leads);
      if (error) throw error;
      return leads.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({ title: `${count} leads geïmporteerd` });
      setPreview([]);
      setOpen(false);
    },
    onError: (e) => toast({ title: "Import fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setPreview([]); }}>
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
          {preview.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{preview.length} leads gevonden</p>
              <div className="max-h-48 overflow-auto rounded border">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      {Object.keys(preview[0]).slice(0, 5).map((k) => (
                        <th key={k} className="px-2 py-1 text-left">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 5).map((row, i) => (
                      <tr key={i} className="border-t">
                        {Object.values(row).slice(0, 5).map((v, j) => (
                          <td key={j} className="px-2 py-1">{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setPreview([]); if (fileRef.current) fileRef.current.value = ""; }}>Annuleren</Button>
                <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
                  {mutation.isPending ? "Importeren..." : `${preview.length} leads importeren`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
