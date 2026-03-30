import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Database } from "@/integrations/supabase/types";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type PartnerStatus = Database["public"]["Enums"]["partner_status"];

const statusLabels: Record<PartnerStatus, string> = {
  active: "Actief",
  paused: "Gepauzeerd",
  blocked: "Geblokkeerd",
};

interface PartnerStatusToggleProps {
  partnerId: string;
  currentStatus: PartnerStatus;
}

export function PartnerStatusToggle({ partnerId, currentStatus }: PartnerStatusToggleProps) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (status: PartnerStatus) => {
      const { error } = await supabase.from("partners").update({ status }).eq("id", partnerId).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partners"] });
      queryClient.invalidateQueries({ queryKey: ["partner", partnerId] });
      toast({ title: "Status bijgewerkt" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Select value={currentStatus} onValueChange={(v) => mutation.mutate(v as PartnerStatus)}>
      <SelectTrigger className="w-[140px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(Object.entries(statusLabels) as [PartnerStatus, string][]).map(([value, label]) => (
          <SelectItem key={value} value={value}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
