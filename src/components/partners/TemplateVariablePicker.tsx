import { useMemo, useState } from "react";
import { Braces, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type TemplateVariableItem = {
  description?: string;
  placeholder: string;
  sampleValue?: string;
};

export type TemplateVariableSection = {
  description?: string;
  items: TemplateVariableItem[];
  title: string;
};

export function TemplateVariablePicker({
  buttonLabel = "Velden tonen",
  onSelect,
  sections,
}: {
  buttonLabel?: string;
  onSelect: (placeholder: string) => void;
  sections: TemplateVariableSection[];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filteredSections = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return sections;

    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          const haystack = [
            section.title,
            item.placeholder,
            item.description,
            item.sampleValue,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          return haystack.includes(search);
        }),
      }))
      .filter((section) => section.items.length > 0);
  }, [query, sections]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label={buttonLabel}>
          <Braces className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[420px] p-0">
        <div className="border-b p-3">
          <div className="mb-2 flex items-center gap-2">
            <Braces className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm font-medium">Beschikbare velden</p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Zoek op veld of placeholder..."
              className="pl-8"
            />
          </div>
        </div>

        <div className="max-h-[420px] space-y-4 overflow-y-auto p-3">
          {filteredSections.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Geen variabelen gevonden voor deze zoekopdracht.
            </div>
          ) : (
            filteredSections.map((section) => (
              <div key={section.title} className="space-y-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{section.title}</p>
                  {section.description ? (
                    <p className="mt-1 text-xs text-muted-foreground">{section.description}</p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  {section.items.map((item) => (
                    <button
                      key={item.placeholder}
                      type="button"
                      className="w-full rounded-lg border bg-background px-3 py-2 text-left transition-colors hover:bg-muted/50"
                      onClick={() => {
                        onSelect(item.placeholder);
                        setOpen(false);
                      }}
                    >
                      <code className="block text-xs font-semibold text-foreground">{item.placeholder}</code>
                      {item.description ? (
                        <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                      ) : null}
                      {item.sampleValue ? (
                        <p className="mt-1 truncate text-xs text-muted-foreground">Voorbeeld: {item.sampleValue}</p>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
