import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { PartnerForm } from "./PartnerForm";
import {
  emptyPartnerContact,
  getPrimaryPartnerContact,
  replacePartnerContacts,
} from "./partnerContactUtils";
import type { PartnerFormValues } from "./partnerFormSchema";
import { withAppNamespace } from "@/lib/supabase-namespace";

export function AddPartnerDialog() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (values: PartnerFormValues) => {
      const primaryContact = getPrimaryPartnerContact(values.contacts);
      const { data, error } = await supabase.from("partners").insert(withAppNamespace({
        name: values.name,
        contact_name: primaryContact?.name || null,
        contact_email: primaryContact?.email || null,
        contact_phone: primaryContact?.phone || null,
        notes: values.notes || null,
      })).select("id").single();
      if (error) throw error;

      await replacePartnerContacts(data.id, values.contacts);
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
    notes: "",
    contacts: [emptyPartnerContact()],
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Partner Toevoegen
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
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
