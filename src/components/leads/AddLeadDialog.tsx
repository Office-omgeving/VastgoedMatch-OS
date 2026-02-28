import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { validatePhone, validateEmail, validatePostcode } from "@/lib/lead-validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Plus, AlertTriangle, ShieldCheck } from "lucide-react";
import { Constants } from "@/integrations/supabase/types";
import type { Database } from "@/integrations/supabase/types";

type ProductType = Database["public"]["Enums"]["product_type"];

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

function normalizePhone(phone: string): string {
  let p = phone.replace(/[\s\-\(\)\.]/g, "");
  if (p.startsWith("+31")) p = "0" + p.slice(3);
  if (p.startsWith("0031")) p = "0" + p.slice(4);
  return p;
}

const formSchema = z.object({
  name: z.string().trim().min(1, "Naam is verplicht").max(200),
  email: z.string().trim().max(255).optional().or(z.literal("")).superRefine((val, ctx) => {
    if (val) {
      const err = validateEmail(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }
  }),
  phone: z.string().trim().max(50).optional().or(z.literal("")).superRefine((val, ctx) => {
    if (val) {
      const err = validatePhone(val);
      if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }
  }),
  postcode: z.string().trim().min(1, "Postcode is verplicht").max(10).superRefine((val, ctx) => {
    const err = validatePostcode(val);
    if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
  }),
  product: z.enum(Constants.public.Enums.product_type as unknown as [string, ...string[]]),
  campaign_source: z.string().trim().max(200).optional().or(z.literal("")),
  max_distributions: z.coerce.number().min(1).max(10),
  consent_given: z.boolean().refine((v) => v === true, "GDPR toestemming is verplicht"),
  consent_source: z.string().trim().min(1, "Consent bron is verplicht").max(200),
});

type FormValues = z.infer<typeof formSchema>;

export function AddLeadDialog() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "", email: "", phone: "", postcode: "",
      product: "thuisbatterijen_zonnepanelen",
      campaign_source: "", max_distributions: 3,
      consent_given: false, consent_source: "",
    },
  });

  const email = form.watch("email");
  const phone = form.watch("phone");
  const postcode = form.watch("postcode");

  // Live duplicate check
  const { data: duplicateWarning } = useQuery({
    queryKey: ["dupe-check", email, phone, postcode],
    queryFn: async () => {
      if ((!email && !phone) || !postcode || postcode.length < 4) return null;

      if (email) {
        const { data } = await supabase
          .from("leads")
          .select("id, name, created_at")
          .eq("email", email.toLowerCase())
          .eq("postcode", postcode)
          .limit(1);
        if (data?.length) return { type: "email", lead: data[0] };
      }

      if (phone && phone.length >= 6) {
        const normalized = normalizePhone(phone);
        const { data } = await supabase
          .from("leads")
          .select("id, name, phone, created_at")
          .eq("postcode", postcode)
          .not("phone", "is", null);

        const match = data?.find((l) => l.phone && normalizePhone(l.phone) === normalized);
        if (match) return { type: "phone", lead: match };
      }

      return null;
    },
    enabled: open && (!!email || (!!phone && phone.length >= 6)) && !!postcode && postcode.length >= 4,
    staleTime: 2000,
  });

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const { error } = await supabase.from("leads").insert({
        name: values.name,
        email: values.email || null,
        phone: values.phone || null,
        postcode: values.postcode,
        product: values.product as ProductType,
        campaign_source: values.campaign_source || null,
        max_distributions: values.max_distributions,
        consent_given: values.consent_given,
        consent_source: values.consent_source,
        consent_text: "Ik ga akkoord dat mijn gegevens worden gedeeld met geselecteerde partners voor een vrijblijvende offerte.",
        consent_at: new Date().toISOString(),
        legal_basis: "explicit_consent",
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast({ title: "Lead toegevoegd" });
      form.reset();
      setOpen(false);
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="mr-2 h-4 w-4" /> Lead Toevoegen</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Nieuwe Lead</DialogTitle></DialogHeader>

        {duplicateWarning && (
          <Alert variant="destructive" className="mb-2">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              Mogelijke duplicaat gevonden: <strong>{duplicateWarning.lead.name}</strong> (via {duplicateWarning.type}).
              Je kunt alsnog opslaan als het geen duplicaat is.
            </AlertDescription>
          </Alert>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem>
                <FormLabel>Naam *</FormLabel>
                <FormControl><Input placeholder="Jan Jansen" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl><Input type="email" placeholder="jan@example.nl" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem>
                  <FormLabel>Telefoon</FormLabel>
                  <FormControl><Input placeholder="06-12345678" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="postcode" render={({ field }) => (
                <FormItem>
                  <FormLabel>Postcode *</FormLabel>
                  <FormControl><Input placeholder="1012AB" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="product" render={({ field }) => (
                <FormItem>
                  <FormLabel>Product *</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      {Constants.public.Enums.product_type.map((p) => (
                        <SelectItem key={p} value={p}>{productLabels[p as ProductType]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="campaign_source" render={({ field }) => (
                <FormItem>
                  <FormLabel>Campagnebron</FormLabel>
                  <FormControl><Input placeholder="Google Ads, Facebook..." {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="max_distributions" render={({ field }) => (
                <FormItem>
                  <FormLabel>Max distributies</FormLabel>
                  <FormControl><Input type="number" min={1} max={10} {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {/* GDPR Consent */}
            <div className="rounded-md border border-primary/20 bg-primary/5 p-3 space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck className="h-4 w-4 text-primary" /> GDPR Toestemming
              </div>
              <FormField control={form.control} name="consent_source" render={({ field }) => (
                <FormItem>
                  <FormLabel>Consent bron *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Selecteer bron..." /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="webformulier">Webformulier</SelectItem>
                      <SelectItem value="telefonisch">Telefonisch</SelectItem>
                      <SelectItem value="email">E-mail</SelectItem>
                      <SelectItem value="persoonlijk">Persoonlijk / beurs</SelectItem>
                      <SelectItem value="partner_api">Partner API</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="consent_given" render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel className="text-xs">
                      Lead heeft toestemming gegeven om gegevens te delen met partners voor een vrijblijvende offerte *
                    </FormLabel>
                    <FormMessage />
                  </div>
                </FormItem>
              )} />
            </div>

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
