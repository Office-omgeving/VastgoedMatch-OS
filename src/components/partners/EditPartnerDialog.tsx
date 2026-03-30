import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Pencil } from "lucide-react";
import { PartnerForm } from "./PartnerForm";
import {
  buildPartnerFormContacts,
  getPrimaryPartnerContact,
  replacePartnerContacts,
  type PartnerWithContacts,
} from "./partnerContactUtils";
import type { PartnerFormValues } from "./partnerFormSchema";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

interface EditPartnerDialogProps {
  partner: PartnerWithContacts;
}

export function EditPartnerDialog({ partner }: EditPartnerDialogProps) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (values: PartnerFormValues) => {
      const primaryContact = getPrimaryPartnerContact(values.contacts);
      const { error } = await supabase.from("partners").update({
        name: values.name,
        contact_name: primaryContact?.name || null,
        contact_email: primaryContact?.email || null,
        contact_phone: primaryContact?.phone || null,
        notes: values.notes || null,
      }).eq("id", partner.id).eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;

      await replacePartnerContacts(partner.id, values.contacts);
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
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Partner Bewerken</DialogTitle>
        </DialogHeader>
        <PartnerForm
          defaultValues={{
            name: partner.name,
            notes: partner.notes ?? "",
            contacts: buildPartnerFormContacts(partner),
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
