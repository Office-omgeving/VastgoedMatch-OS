import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2 } from "lucide-react";
import {
  emptyPartnerContact,
} from "./partnerContactUtils";
import { partnerFormSchema, type PartnerFormValues } from "./partnerFormSchema";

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
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "contacts",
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

        <FormField control={form.control} name="notes" render={({ field }) => (
          <FormItem>
            <FormLabel>Notities</FormLabel>
            <FormControl><Textarea placeholder="Opmerkingen..." {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium">Contactpersonen</h3>
              <p className="text-sm text-muted-foreground">Voeg een of meerdere contactpersonen toe.</p>
            </div>
            <Button type="button" variant="outline" onClick={() => append(emptyPartnerContact())}>
              <Plus className="mr-2 h-4 w-4" />
              Contactpersoon
            </Button>
          </div>

          {fields.map((item, index) => (
            <div key={item.id} className="space-y-4 rounded-lg border p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">
                    Contactpersoon {index + 1}
                    {index === 0 ? " (hoofdcontact)" : ""}
                  </p>
                </div>
                {fields.length > 1 && (
                  <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)}>
                    <Trash2 className="h-4 w-4" />
                    <span className="sr-only">Verwijder contactpersoon {index + 1}</span>
                  </Button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name={`contacts.${index}.name` as const}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contactpersoon</FormLabel>
                      <FormControl><Input placeholder="Jan Jansen" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name={`contacts.${index}.phone` as const}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefoon</FormLabel>
                      <FormControl><Input placeholder="06-12345678" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name={`contacts.${index}.email` as const}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl><Input type="email" placeholder="info@bedrijf.nl" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          ))}
        </div>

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
