import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Plus } from "lucide-react";

const formSchema = z.object({
  name: z.string().min(1, "Naam is verplicht"),
  contact_name: z.string().optional(),
  contact_email: z.string().email("Ongeldig emailadres").optional().or(z.literal("")),
  contact_phone: z.string().optional(),
  distribution_type: z.enum(["exclusive", "shared"]),
  lead_price_cents: z.coerce.number().min(0, "Prijs moet positief zijn"),
  max_leads_per_day: z.coerce.number().min(0).optional().or(z.literal("")),
  max_leads_per_month: z.coerce.number().min(0).optional().or(z.literal("")),
  priority_score: z.coerce.number().min(1).max(100),
  webhook_url: z.string().url("Ongeldige URL").optional().or(z.literal("")),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export function AddPartnerDialog() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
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
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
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
      form.reset();
      setOpen(false);
    },
    onError: (error) => {
      toast({ title: "Fout bij toevoegen", description: error.message, variant: "destructive" });
    },
  });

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
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Bedrijfsnaam *</FormLabel>
                <FormControl><Input placeholder="Bedrijf B.V." {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="contact_name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Contactpersoon</FormLabel>
                  <FormControl><Input placeholder="Jan Jansen" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="contact_phone" render={({ field }) => (
                <FormItem>
                  <FormLabel>Telefoon</FormLabel>
                  <FormControl><Input placeholder="06-12345678" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="contact_email" render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl><Input type="email" placeholder="info@bedrijf.nl" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="distribution_type" render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="exclusive">Exclusief</SelectItem>
                      <SelectItem value="shared">Gedeeld</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="lead_price_cents" render={({ field }) => (
                <FormItem>
                  <FormLabel>Leadprijs (€ centen)</FormLabel>
                  <FormControl><Input type="number" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="max_leads_per_day" render={({ field }) => (
                <FormItem>
                  <FormLabel>Max leads/dag</FormLabel>
                  <FormControl><Input type="number" placeholder="Onbeperkt" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="max_leads_per_month" render={({ field }) => (
                <FormItem>
                  <FormLabel>Max leads/maand</FormLabel>
                  <FormControl><Input type="number" placeholder="Onbeperkt" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="priority_score" render={({ field }) => (
              <FormItem>
                <FormLabel>Prioriteit (1-100)</FormLabel>
                <FormControl><Input type="number" min={1} max={100} {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <FormField control={form.control} name="webhook_url" render={({ field }) => (
              <FormItem>
                <FormLabel>Webhook URL</FormLabel>
                <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <FormField control={form.control} name="notes" render={({ field }) => (
              <FormItem>
                <FormLabel>Notities</FormLabel>
                <FormControl><Textarea placeholder="Opmerkingen..." {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuleren</Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
