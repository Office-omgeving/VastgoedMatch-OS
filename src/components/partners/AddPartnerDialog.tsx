import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { PartnerForm, type PartnerFormValues } from "./PartnerForm";

export function AddPartnerDialog() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (values: PartnerFormValues) => {
      const { error } = await supabase.from("partners").insert({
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
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partners"] });
      toast({ title: "Partner toegevoegd" });
      setOpen(false);
    },
    onError: (error) => {
      toast({ title: "Fout bij toevoegen", description: error.message, variant: "destructive" });
    },
  });

  const defaultValues: PartnerFormValues = {
    name: "",
    contact_name: "",
    contact_email: "",
    contact_phone: "",
    distribution_type: "shared",
    lead_price_cents: 0,
    max_leads_per_day: "",
    max_leads_per_month: "",
    priority_score: 50,
    webhook_url: "",
    notes: "",
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Partner Toevoegen
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nieuwe Partner</DialogTitle>
        </DialogHeader>
        <PartnerForm
          defaultValues={defaultValues}
          onSubmit={(v) => mutation.mutate(v)}
          onCancel={() => setOpen(false)}
          isPending={mutation.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
