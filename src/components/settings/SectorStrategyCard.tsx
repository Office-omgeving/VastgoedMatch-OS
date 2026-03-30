import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ArrowUpDown, BarChart3, Shuffle, Settings2 } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { APP_RECORD_NAMESPACE, withAppNamespace } from "@/lib/supabase-namespace";

const productLabels = {
  vastgoed: "Vastgoed",
} as const;

const strategyOptions = [
  { value: "priority", label: "Prioriteit", icon: ArrowUpDown },
  { value: "round_robin", label: "Round-robin", icon: Shuffle },
  { value: "capacity_first", label: "Capaciteit-eerst", icon: BarChart3 },
] as const;

type ProductKey = keyof typeof productLabels;
type StrategyValue = (typeof strategyOptions)[number]["value"];
type RoutingRuleRow = Database["public"]["Tables"]["routing_rules"]["Row"];
type RoutingRuleInsert = Database["public"]["Tables"]["routing_rules"]["Insert"];

export default function SectorStrategyCard() {
  const queryClient = useQueryClient();

  const { data: rules, isLoading } = useQuery({
    queryKey: ["routing-rules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("routing_rules")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as RoutingRuleRow[];
    },
  });

  const upsertMutation = useMutation({
    mutationFn: async ({ product, strategy }: { product: ProductKey; strategy: StrategyValue }) => {
      // Find existing sector-specific rule
      const existing = rules?.find((r) => r.product === product);

      if (existing) {
        const { error } = await supabase
          .from("routing_rules")
          .update({ strategy })
          .eq("id", existing.id)
          .eq("app_namespace", APP_RECORD_NAMESPACE);
        if (error) throw error;
      } else {
        const newRule: RoutingRuleInsert = withAppNamespace({
          name: `${productLabels[product]} - standaard`,
          product,
          strategy,
          max_distributions_per_lead: 3,
          cooldown_minutes: 0,
          is_active: true,
        });

        const { error } = await supabase.from("routing_rules").insert(newRule);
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

  const getStrategy = (product: ProductKey): StrategyValue => {
    const rule = rules?.find((r) => r.product === product);
    return (rule?.strategy as StrategyValue | undefined) ?? "priority";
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
          <Settings2 className="h-4 w-4" /> Toewijzingsstrategie
        </CardTitle>
        <CardDescription>
          Stel in welke strategie gebruikt wordt om vastgoedleads te verdelen over partners.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:max-w-md">
          {Object.entries(productLabels).map(([product, label]) => {
            const productKey = product as ProductKey;
            const current = getStrategy(productKey);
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
                    upsertMutation.mutate({ product: productKey, strategy: v as StrategyValue })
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
