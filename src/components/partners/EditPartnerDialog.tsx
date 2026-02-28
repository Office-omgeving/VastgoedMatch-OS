import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Pencil } from "lucide-react";
import { PartnerForm, type PartnerFormValues } from "./PartnerForm";
import type { Tables } from "@/integrations/supabase/types";

interface EditPartnerDialogProps {
  partner: Tables<"partners">;
}

export function EditPartnerDialog({ partner }: EditPartnerDialogProps) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (values: PartnerFormValues) => {
      const { error } = await supabase.from("partners").update({
        name: values.name,
        contact_name: values.contact_name || null,
        contact_email: values.contact_email || null,
        contact_phone: values.contact_phone || null,
        distribution_type: values.distribution_type,
        lead_price_cents: values.lead_price_cents,
        max_leads_per_day: values.max_leads_per_day ? Number(values.max_leads_per_day) : null,
        max_leads_per_month: values.max_leads_per_month ? Number(values.max_leads_per_month) : null,
        priority_score: values.priority_score,
        webhook_url: values.webhook_url || null,
        notes: values.notes || null,
      }).eq("id", partner.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partners"] });
      queryClient.invalidateQueries({ queryKey: ["partner", partner.id] });
      toast({ title: "Partner bijgewerkt" });
      setOpen(false);
    },
    onError: (error) => {
      toast({ title: "Fout bij bijwerken", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Pencil className="mr-2 h-3.5 w-3.5" />
          Bewerken
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Partner Bewerken</DialogTitle>
        </DialogHeader>
        <PartnerForm
          defaultValues={{
            name: partner.name,
            contact_name: partner.contact_name ?? "",
            contact_email: partner.contact_email ?? "",
            contact_phone: partner.contact_phone ?? "",
            distribution_type: partner.distribution_type,
            lead_price_cents: partner.lead_price_cents,
            max_leads_per_day: partner.max_leads_per_day ?? "",
            max_leads_per_month: partner.max_leads_per_month ?? "",
            priority_score: partner.priority_score,
            webhook_url: partner.webhook_url ?? "",
            notes: partner.notes ?? "",
          }}
          onSubmit={(v) => mutation.mutate(v)}
          onCancel={() => setOpen(false)}
          isPending={mutation.isPending}
          submitLabel="Bijwerken"
        />
      </DialogContent>
    </Dialog>
  );
}
