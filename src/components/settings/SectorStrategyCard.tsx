import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ArrowUpDown, BarChart3, Shuffle, Settings2 } from "lucide-react";

const productLabels: Record<string, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen & Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const strategyOptions = [
  { value: "priority", label: "Prioriteit", icon: ArrowUpDown },
  { value: "round_robin", label: "Round-robin", icon: Shuffle },
  { value: "capacity_first", label: "Capaciteit-eerst", icon: BarChart3 },
] as const;

export default function SectorStrategyCard() {
  const queryClient = useQueryClient();

  const { data: rules, isLoading } = useQuery({
    queryKey: ["routing-rules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("routing_rules")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const upsertMutation = useMutation({
    mutationFn: async ({ product, strategy }: { product: string; strategy: string }) => {
      // Find existing sector-specific rule
      const existing = rules?.find((r) => r.product === product);

      if (existing) {
        const { error } = await supabase
          .from("routing_rules")
          .update({ strategy } as any)
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("routing_rules").insert({
          name: `${productLabels[product]} - standaard`,
          product,
          strategy,
          max_distributions_per_lead: 3,
          cooldown_minutes: 0,
          is_active: true,
        } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routing-rules"] });
      toast({ title: "Strategie opgeslagen" });
    },
    onError: (e) =>
      toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const getStrategy = (product: string) => {
    const rule = rules?.find((r) => r.product === product);
    return (rule as any)?.strategy ?? "priority";
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex h-24 items-center justify-center">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings2 className="h-4 w-4" /> Toewijzingsstrategie per Sector
        </CardTitle>
        <CardDescription>
          Stel per sector in welke strategie gebruikt wordt om leads te verdelen over partners.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(productLabels).map(([product, label]) => {
            const current = getStrategy(product);
            const info = strategyOptions.find((s) => s.value === current) ?? strategyOptions[0];
            const Icon = info.icon;

            return (
              <div
                key={product}
                className="flex flex-col gap-2 rounded-lg border p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{label}</span>
                  <Badge variant="outline" className="gap-1 text-xs">
                    <Icon className="h-3 w-3" />
                    {info.label}
                  </Badge>
                </div>
                <Select
                  value={current}
                  onValueChange={(v) =>
                    upsertMutation.mutate({ product, strategy: v })
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {strategyOptions.map(({ value, label: l, icon: SIcon }) => (
                      <SelectItem key={value} value={value}>
                        <span className="flex items-center gap-2">
                          <SIcon className="h-3.5 w-3.5" />
                          {l}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
