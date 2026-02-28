import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";

export const partnerFormSchema = z.object({
  name: z.string().trim().min(1, "Naam is verplicht").max(200),
  contact_name: z.string().trim().max(200).optional().or(z.literal("")),
  contact_email: z.string().trim().email("Ongeldig emailadres").max(255).optional().or(z.literal("")),
  contact_phone: z.string().trim().max(50).optional().or(z.literal("")),
  distribution_type: z.enum(["exclusive", "shared"]),
  lead_price_cents: z.coerce.number().min(0, "Prijs moet positief zijn").max(100000),
  max_leads_per_day: z.coerce.number().min(0).optional().or(z.literal("")),
  max_leads_per_month: z.coerce.number().min(0).optional().or(z.literal("")),
  priority_score: z.coerce.number().min(1).max(100),
  webhook_url: z.string().trim().url("Ongeldige URL").max(500).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type PartnerFormValues = z.infer<typeof partnerFormSchema>;

interface PartnerFormProps {
  defaultValues: PartnerFormValues;
  onSubmit: (values: PartnerFormValues) => void;
  onCancel: () => void;
  isPending: boolean;
  submitLabel?: string;
}

export function PartnerForm({ defaultValues, onSubmit, onCancel, isPending, submitLabel = "Opslaan" }: PartnerFormProps) {
  const form = useForm<PartnerFormValues>({
    resolver: zodResolver(partnerFormSchema),
    defaultValues,
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
          <Button type="button" variant="outline" onClick={onCancel}>Annuleren</Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Opslaan..." : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}
