import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { format } from "date-fns";
import {
  ArrowLeft,
  AtSign,
  MapPin,
  Phone,
  Plus,
  RefreshCcw,
  Tag,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Constants } from "@/integrations/supabase/types";
import type { Database } from "@/integrations/supabase/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { EmailLogPreview } from "@/components/delivery/EmailLogPreview";
import { TeamleaderLogPreview } from "@/components/delivery/TeamleaderLogPreview";
import { DeliveryLogSummary } from "@/components/delivery/DeliveryLogSummary";
import { LeadQualityPanel } from "@/components/leads/LeadQualityPanel";
import { useAuth } from "@/hooks/useAuth";
import { usePortalTestMode } from "@/hooks/usePortalTestMode";
import { toast } from "@/hooks/use-toast";
import {
  buildDistributionBillingUpdate,
  distributionSupportsNonQualifiedFields,
  formatDistributionBillingErrorMessage,
  isDistributionNonQualified,
} from "@/lib/distribution-billing";
import { validateEmail, validatePhone, validatePostcode } from "@/lib/lead-validation";
import {
  buildHousingDataFromEntries,
  getEditableHousingEntries,
  getLeadCity,
  getLeadStreetAddress,
  splitLeadName,
  upsertLeadCity,
  upsertLeadStreetAddress,
} from "@/lib/lead-editing";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

type LeadStatus = Database["public"]["Enums"]["lead_status"];
type ProductType = Database["public"]["Enums"]["product_type"];
type LeadRow = Database["public"]["Tables"]["leads"]["Row"];
type DeliveryLog = Database["public"]["Tables"]["delivery_logs"]["Row"];
type DistributionWithPartner = Database["public"]["Tables"]["distributions"]["Row"] & {
  partners: { name: string } | null;
};
type CreditRequestWithPartner = Database["public"]["Tables"]["credit_requests"]["Row"] & {
  partners: { name: string } | null;
};

type HousingFieldValue = {
  key: string;
  value: string;
};

const housingFieldSchema = z.object({
  key: z.string().trim().min(1, "Veldnaam is verplicht").max(120),
  value: z.string().max(4000),
});

const leadEditSchema = z.object({
  name: z.string().trim().min(1, "Naam is verplicht").max(200),
  email: z.string().trim().max(255).optional().or(z.literal("")).superRefine((val, ctx) => {
    if (!val) return;
    const error = validateEmail(val);
    if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
  }),
  phone: z.string().trim().max(50).optional().or(z.literal("")).superRefine((val, ctx) => {
    if (!val) return;
    const error = validatePhone(val);
    if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
  }),
  postcode: z.string().trim().min(1, "Postcode is verplicht").max(10).superRefine((val, ctx) => {
    const error = validatePostcode(val);
    if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
  }),
  product: z.enum(Constants.public.Enums.product_type as unknown as [string, ...string[]]),
  campaignSource: z.string().trim().max(200).optional().or(z.literal("")),
  streetAddress: z.string().trim().max(255).optional().or(z.literal("")),
  city: z.string().trim().max(255).optional().or(z.literal("")),
  housingFields: z.array(housingFieldSchema),
}).superRefine((values, ctx) => {
  const seen = new Set<string>();

  values.housingFields.forEach((field, index) => {
    const key = field.key.trim().toLowerCase();
    if (!key) return;

    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Deze veldnaam bestaat al",
        path: ["housingFields", index, "key"],
      });
      return;
    }

    seen.add(key);
  });
});

type LeadEditValues = z.infer<typeof leadEditSchema>;

const statusMap: Record<LeadStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  new: { label: "Nieuw", variant: "default" },
  distributed: { label: "Verdeeld", variant: "secondary" },
  rejected: { label: "Afgewezen", variant: "destructive" },
  duplicate: { label: "Duplicaat", variant: "outline" },
  blacklisted: { label: "Blacklisted", variant: "destructive" },
};

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

const deliveryStatusMap: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "In wacht", variant: "outline" },
  sent: { label: "Verstuurd", variant: "secondary" },
  delivered: { label: "Afgeleverd", variant: "default" },
  failed: { label: "Mislukt", variant: "destructive" },
};

function formatDistributionError(data: { error?: string; quality_summary?: string; rejection_reason?: string } | null | undefined) {
  if (!data?.error) return null;
  if (data.rejection_reason) return `${data.error}: ${data.rejection_reason}`;
  if (data.quality_summary) return `${data.error}: ${data.quality_summary}`;
  return data.error;
}

function formatHousingValue(value: unknown) {
  if (Array.isArray(value) || (value && typeof value === "object")) {
    return JSON.stringify(value);
  }
  return String(value);
}

function normalizeLeadEditValues(values: LeadEditValues): LeadEditValues {
  return {
    name: values.name.trim(),
    email: values.email.trim().toLowerCase(),
    phone: values.phone.trim(),
    postcode: values.postcode.trim().toUpperCase().replace(/\s/g, ""),
    product: values.product,
    campaignSource: values.campaignSource.trim(),
    streetAddress: values.streetAddress.trim(),
    city: values.city.trim(),
    housingFields: values.housingFields.map((field) => ({
      key: field.key.trim(),
      value: field.value.trim(),
    })),
  };
}

function buildLeadEditValues(lead: LeadRow | null | undefined): LeadEditValues {
  if (!lead) {
    return {
      name: "",
      email: "",
      phone: "",
      postcode: "",
      product: "thuisbatterijen_zonnepanelen",
      campaignSource: "",
      streetAddress: "",
      city: "",
      housingFields: [],
    };
  }

  return {
    name: lead.name ?? "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    postcode: lead.postcode ?? "",
    product: lead.product,
    campaignSource: lead.campaign_source ?? "",
    streetAddress: getLeadStreetAddress(lead.housing_data),
    city: getLeadCity(lead.housing_data),
    housingFields: getEditableHousingEntries(lead.housing_data),
  };
}

export default function LeadDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { testModeEnabled } = usePortalTestMode();
  const [isEditingLead, setIsEditingLead] = useState(false);
  const [nonQualifiedDialogOpen, setNonQualifiedDialogOpen] = useState(false);
  const [selectedDistributionId, setSelectedDistributionId] = useState<string | null>(searchParams.get("distribution"));
  const [nonQualifiedReason, setNonQualifiedReason] = useState("");
  const returnTo = searchParams.get("returnTo") || "/leads";
  const backLabel = returnTo.startsWith("/partners/")
    ? "Terug naar partner"
    : returnTo.startsWith("/partner-portal")
      ? "Terug naar partnerportaal"
      : "Terug";

  const leadForm = useForm<LeadEditValues>({
    resolver: zodResolver(leadEditSchema),
    defaultValues: buildLeadEditValues(null),
  });

  const { fields: housingFields, append: appendHousingField, remove: removeHousingField } = useFieldArray({
    control: leadForm.control,
    name: "housingFields",
  });

  const { data: lead, isLoading } = useQuery({
    queryKey: ["lead", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").eq("id", id!).eq("app_namespace", APP_RECORD_NAMESPACE).single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: distributions } = useQuery({
    queryKey: ["lead-distributions", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("distributions")
        .select("*, partners:partner_id (name)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("lead_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as DistributionWithPartner[];
    },
    enabled: !!id,
  });

  const { data: deliveryLogs } = useQuery({
    queryKey: ["lead-delivery-logs", id],
    queryFn: async () => {
      const distIds = distributions?.map((distribution) => distribution.id) ?? [];
      if (!distIds.length) return [];

      const { data, error } = await supabase
        .from("delivery_logs")
        .select("*")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .in("distribution_id", distIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!distributions?.length,
  });

  const { data: creditRequests } = useQuery({
    queryKey: ["lead-credits", id],
    queryFn: async () => {
      const distIds = distributions?.map((distribution) => distribution.id) ?? [];
      if (!distIds.length) return [];

      const { data, error } = await supabase
        .from("credit_requests")
        .select("*, partners:partner_id (name)")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .in("distribution_id", distIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CreditRequestWithPartner[];
    },
    enabled: !!distributions?.length,
  });

  useEffect(() => {
    leadForm.reset(buildLeadEditValues(lead));
  }, [lead, leadForm]);

  useEffect(() => {
    setSelectedDistributionId(searchParams.get("distribution"));
  }, [searchParams]);

  const refreshLeadQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["lead", id] });
    queryClient.invalidateQueries({ queryKey: ["lead-distributions", id] });
    queryClient.invalidateQueries({ queryKey: ["lead-delivery-logs", id] });
    queryClient.invalidateQueries({ queryKey: ["lead-quality-history", id] });
    queryClient.invalidateQueries({ queryKey: ["lead-quality-stats"] });
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    queryClient.invalidateQueries({ queryKey: ["partner-distributions"] });
    queryClient.invalidateQueries({ queryKey: ["invoices-full"] });
  };

  const saveLeadAndScreen = async (values: LeadEditValues) => {
    if (!id) throw new Error("Lead niet gevonden");

    const nextValues = normalizeLeadEditValues(values);
    const splitNameResult = splitLeadName(nextValues.name);
    const baseHousingData = buildHousingDataFromEntries(nextValues.housingFields);
    const nextHousingData = upsertLeadCity(
      upsertLeadStreetAddress(baseHousingData, nextValues.streetAddress),
      nextValues.city,
    );

    const payload: Database["public"]["Tables"]["leads"]["Update"] = {
      name: nextValues.name,
      email: nextValues.email || null,
      first_name: splitNameResult.firstName,
      last_name: splitNameResult.lastName,
      phone: nextValues.phone || null,
      postcode: nextValues.postcode,
      product: nextValues.product as ProductType,
      campaign_source: nextValues.campaignSource || null,
      housing_data: nextHousingData,
    };

    const { error: updateError } = await supabase
      .from("leads")
      .update(payload)
      .eq("id", id)
      .eq("app_namespace", APP_RECORD_NAMESPACE);
    if (updateError) throw updateError;

    const { data: screeningData, error: screeningError } = await supabase.functions.invoke("screen-lead-quality", {
      body: { action: "screen", lead_id: id },
    });
    if (screeningError) throw screeningError;
    if (screeningData?.error) throw new Error(screeningData.error);

    return { nextValues, screeningData };
  };

  const saveLeadMutation = useMutation({
    mutationFn: async () => saveLeadAndScreen(leadForm.getValues()),
    onSuccess: ({ nextValues }) => {
      refreshLeadQueries();
      setIsEditingLead(false);
      leadForm.reset(nextValues);
      toast({
        title: "Lead bijgewerkt",
        description: "De leadgegevens zijn opgeslagen en opnieuw gescreend.",
      });
    },
    onError: (error) => {
      refreshLeadQueries();
      toast({ title: "Lead opslaan mislukt", description: error.message, variant: "destructive" });
    },
  });

  const saveLeadAndRedistributeMutation = useMutation({
    mutationFn: async () => {
      const { nextValues } = await saveLeadAndScreen(leadForm.getValues());
      if (!id) throw new Error("Lead niet gevonden");

      const { data, error } = await supabase.functions.invoke("distribute-lead", {
        body: { lead_id: id, force_retry_rejected: lead?.status === "rejected" },
      });
      if (error) throw error;

      const distributionError = formatDistributionError(data);
      if (distributionError) throw new Error(distributionError);

      return { data, nextValues };
    },
    onSuccess: ({ data, nextValues }) => {
      refreshLeadQueries();
      setIsEditingLead(false);
      leadForm.reset(nextValues);

      if (data?.skipped_test_mode) {
        toast({ title: "Testmodus actief", description: data.message });
        return;
      }

      toast({
        title: "Lead opnieuw verdeeld",
        description: `Lead aangepast en verdeeld naar ${data.distributed} partner(s): ${data.partners?.join(", ")}`,
      });
    },
    onError: (error) => {
      refreshLeadQueries();
      toast({ title: "Opnieuw verdelen mislukt", description: error.message, variant: "destructive" });
    },
  });

  const retryDistributionMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("Lead niet gevonden");

      const { data, error } = await supabase.functions.invoke("distribute-lead", {
        body: { lead_id: id, force_retry_rejected: lead?.status === "rejected" },
      });
      if (error) throw error;

      const distributionError = formatDistributionError(data);
      if (distributionError) throw new Error(distributionError);

      return data;
    },
    onSuccess: (data) => {
      refreshLeadQueries();

      if (data?.skipped_test_mode) {
        toast({ title: "Testmodus actief", description: data.message });
        return;
      }

      toast({
        title: "Lead verdeeld",
        description: `Verdeeld naar ${data.distributed} partner(s): ${data.partners?.join(", ")}`,
      });
    },
    onError: (error) => {
      toast({ title: "Distributie mislukt", description: error.message, variant: "destructive" });
    },
  });

  const markNonQualifiedMutation = useMutation({
    mutationFn: async ({ distributionId, marked, reason }: { distributionId: string; marked: boolean; reason?: string }) => {
      if (!selectedDistribution || !distributionSupportsNonQualifiedFields(selectedDistribution)) {
        throw new Error(formatDistributionBillingErrorMessage("Could not find the 'is_non_qualified' column of 'distributions' in the schema cache"));
      }

      const trimmedReason = reason?.trim() ?? "";
      if (marked && !trimmedReason) throw new Error("Geef een reden op");

      const { error } = await supabase
        .from("distributions")
        .update(buildDistributionBillingUpdate({
          marked,
          now: new Date().toISOString(),
          reason: trimmedReason,
          userId: user?.id ?? null,
        }))
        .eq("id", distributionId)
        .eq("app_namespace", APP_RECORD_NAMESPACE);

      if (error) throw new Error(formatDistributionBillingErrorMessage(error.message));
    },
    onSuccess: (_data, variables) => {
      refreshLeadQueries();
      setNonQualifiedDialogOpen(false);
      setNonQualifiedReason("");
      toast({
        title: variables.marked ? "Lead gemarkeerd" : "Lead hersteld",
        description: variables.marked
          ? "Deze partnerdistributie staat nu als niet gekwalificeerd en wordt als niet te betalen getoond."
          : "Deze partnerdistributie staat opnieuw als factureerbaar.",
      });
    },
    onError: (error) => {
      toast({ title: "Markering mislukt", description: error.message, variant: "destructive" });
    },
  });

  const logsByDistribution = (deliveryLogs ?? []).reduce<Record<string, DeliveryLog[]>>((acc, log) => {
    if (!acc[log.distribution_id]) acc[log.distribution_id] = [];
    acc[log.distribution_id].push(log);
    return acc;
  }, {});

  const distributionPartnerNameById = (distributions ?? []).reduce<Record<string, string>>((acc, distribution) => {
    if (distribution.partners?.name) acc[distribution.id] = distribution.partners.name;
    return acc;
  }, {});
  const selectedDistribution = (distributions ?? []).find((distribution) => distribution.id === selectedDistributionId) ?? null;
  const selectedDistributionSupportsNonQualified = distributionSupportsNonQualifiedFields(selectedDistribution);

  const openNonQualifiedDialog = (distributionId: string) => {
    setSelectedDistributionId(distributionId);
    setNonQualifiedReason("");
    setNonQualifiedDialogOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => navigate(returnTo)}><ArrowLeft className="mr-2 h-4 w-4" /> {backLabel}</Button>
        <p className="text-muted-foreground">Lead niet gevonden.</p>
      </div>
    );
  }

  const status = statusMap[lead.status];
  const housingData = lead.housing_data as Record<string, unknown> | null;
  const streetAddress = getLeadStreetAddress(housingData);
  const city = getLeadCity(housingData);
  const rejectionReason = lead.rejection_reason
    ?? (lead.status === "rejected"
      ? "Deze lead werd afgewezen zonder opgeslagen afwijsreden. Dat wijst meestal op een oudere distributierun; probeer opnieuw te verdelen nadat de live router is bijgewerkt."
      : null);
  const canRetryDistribution = lead.status === "new" || lead.status === "rejected";
  const draftValues = leadForm.watch();
  const normalizedOriginalValues = normalizeLeadEditValues(buildLeadEditValues(lead));
  const normalizedDraftValues = normalizeLeadEditValues(draftValues);
  const leadChanged = normalizedDraftValues.name !== normalizedOriginalValues.name
    || normalizedDraftValues.email !== normalizedOriginalValues.email
    || normalizedDraftValues.phone !== normalizedOriginalValues.phone
    || normalizedDraftValues.postcode !== normalizedOriginalValues.postcode
    || normalizedDraftValues.product !== normalizedOriginalValues.product
    || normalizedDraftValues.campaignSource !== normalizedOriginalValues.campaignSource
    || normalizedDraftValues.streetAddress !== normalizedOriginalValues.streetAddress
    || normalizedDraftValues.city !== normalizedOriginalValues.city
    || JSON.stringify(normalizedDraftValues.housingFields) !== JSON.stringify(normalizedOriginalValues.housingFields);
  const leadActionPending = saveLeadMutation.isPending || saveLeadAndRedistributeMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(returnTo)}><ArrowLeft className="mr-2 h-4 w-4" /> {backLabel}</Button>
          <h1 className="text-2xl font-bold tracking-tight">{lead.name}</h1>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isEditingLead ? (
            <Button size="sm" variant="outline" onClick={() => setIsEditingLead(true)}>
              Lead aanpassen
            </Button>
          ) : null}
          {canRetryDistribution ? (
            <Button
              size="sm"
              variant="outline"
              disabled={retryDistributionMutation.isPending || testModeEnabled}
              onClick={() => retryDistributionMutation.mutate()}
            >
              {retryDistributionMutation.isPending ? <RefreshCcw className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCcw className="mr-2 h-4 w-4" />}
              {lead.status === "rejected" ? "Opnieuw verdelen" : "Verdelen"}
            </Button>
          ) : null}
        </div>
      </div>

      {selectedDistribution ? (
        <Card className={isDistributionNonQualified(selectedDistribution) ? "border-destructive/30 bg-destructive/5" : "border-primary/20 bg-primary/5"}>
          <CardContent className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">Partnercontext: {selectedDistribution.partners?.name ?? "Onbekende partner"}</p>
                <Badge variant={isDistributionNonQualified(selectedDistribution) ? "destructive" : "outline"}>
                  {isDistributionNonQualified(selectedDistribution) ? "Niet gekwalificeerd" : "Factureerbaar"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Distributie #{selectedDistribution.id.slice(0, 8)} · €{(selectedDistribution.price_cents / 100).toFixed(2)}
              </p>
              {selectedDistribution.non_qualified_reason ? (
                <p className="text-sm text-muted-foreground">
                  Reden: {selectedDistribution.non_qualified_reason}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Markeer deze partnerdistributie als de klant deze lead niet hoeft te betalen.
                </p>
              )}
              {!selectedDistributionSupportsNonQualified ? (
                <p className="text-sm text-destructive">
                  Deze database mist nog de nieuwe distributievelden. Voer eerst de migratie uit voordat je deze lead kunt omzetten.
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {!isDistributionNonQualified(selectedDistribution) ? (
                <Button
                  variant="destructive"
                  onClick={() => openNonQualifiedDialog(selectedDistribution.id)}
                  disabled={markNonQualifiedMutation.isPending || !selectedDistributionSupportsNonQualified}
                >
                  Niet gekwalificeerd
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => markNonQualifiedMutation.mutate({ distributionId: selectedDistribution.id, marked: false })}
                  disabled={markNonQualifiedMutation.isPending || !selectedDistributionSupportsNonQualified}
                >
                  Toch factureerbaar
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Form {...leadForm}>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Contactgegevens</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {isEditingLead ? (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField
                      control={leadForm.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Naam</FormLabel>
                          <FormControl><Input placeholder="Mohamed Ed-Darqaouy" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={leadForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>E-mail</FormLabel>
                          <FormControl><Input type="email" placeholder="garage@meann.be" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={leadForm.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Telefoon</FormLabel>
                          <FormControl><Input placeholder="+32498786860" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={leadForm.control}
                      name="postcode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Postcode</FormLabel>
                          <FormControl><Input placeholder="8500" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={leadForm.control}
                      name="product"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Product</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {Constants.public.Enums.product_type.map((product) => (
                                <SelectItem key={product} value={product}>
                                  {productLabels[product as ProductType]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={leadForm.control}
                      name="campaignSource"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bron</FormLabel>
                          <FormControl><Input placeholder="Meta - Vochtbestrijding" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <p className="text-sm text-muted-foreground">
                    Pas hier de lead aan. De knop bovenaan opent de volledige bewerkmodus, inclusief alle woninggegevens rechts.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        leadForm.reset(buildLeadEditValues(lead));
                        setIsEditingLead(false);
                      }}
                      disabled={leadActionPending}
                    >
                      Annuleren
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void leadForm.handleSubmit(() => saveLeadMutation.mutate())()}
                      disabled={!leadChanged || leadActionPending}
                    >
                      {saveLeadMutation.isPending ? <RefreshCcw className="h-4 w-4 animate-spin" /> : null}
                      Opslaan en screenen
                    </Button>
                    {canRetryDistribution ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void leadForm.handleSubmit(() => saveLeadAndRedistributeMutation.mutate())()}
                        disabled={!leadChanged || leadActionPending || testModeEnabled}
                      >
                        {saveLeadAndRedistributeMutation.isPending ? <RefreshCcw className="h-4 w-4 animate-spin" /> : null}
                        Opslaan en opnieuw verdelen
                      </Button>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-sm"><User className="h-4 w-4 text-muted-foreground" /> {lead.name}</div>
                  <div className="flex items-center gap-2 text-sm"><AtSign className="h-4 w-4 text-muted-foreground" /> {lead.email || "—"}</div>
                  <div className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4 text-muted-foreground" /> {lead.phone || "—"}</div>
                  <div className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-muted-foreground" /> {lead.postcode}{city ? ` · ${city}` : ""}</div>
                  {streetAddress ? (
                    <div className="text-sm text-muted-foreground">Adres: {streetAddress}</div>
                  ) : null}
                  <div className="flex items-center gap-2 text-sm"><Tag className="h-4 w-4 text-muted-foreground" /> {productLabels[lead.product]}</div>
                  {lead.campaign_source ? <div className="text-sm text-muted-foreground">Bron: {lead.campaign_source}</div> : null}
                  {rejectionReason ? (
                    <div className="rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                      <span className="font-medium">Afwijsreden:</span> {rejectionReason}
                    </div>
                  ) : null}
                  <div className="text-xs text-muted-foreground">Aangemaakt: {format(new Date(lead.created_at), "dd-MM-yyyy HH:mm")}</div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Woninggegevens</CardTitle></CardHeader>
            <CardContent>
              {isEditingLead ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField
                      control={leadForm.control}
                      name="streetAddress"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Straat en nummer</FormLabel>
                          <FormControl><Input placeholder="Spoorwegstraat 6" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={leadForm.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Stad / gemeente</FormLabel>
                          <FormControl><Input placeholder="Kortrijk" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium">Overige woningvelden</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => appendHousingField({ key: "", value: "" } as HousingFieldValue)}
                        disabled={leadActionPending}
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Veld toevoegen
                      </Button>
                    </div>

                    {housingFields.length ? (
                      <div className="space-y-3">
                        {housingFields.map((housingField, index) => (
                          <div key={housingField.id} className="rounded-md border p-3">
                            <div className="grid gap-3 md:grid-cols-[minmax(0,220px)_1fr_auto] md:items-start">
                              <FormField
                                control={leadForm.control}
                                name={`housingFields.${index}.key`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Veldnaam</FormLabel>
                                    <FormControl><Input placeholder="Ben Je De Eigenaar Van Het Pand" {...field} /></FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              <FormField
                                control={leadForm.control}
                                name={`housingFields.${index}.value`}
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Waarde</FormLabel>
                                    <FormControl><Textarea className="min-h-20" placeholder="mezelf - ik ben eigenaar" {...field} /></FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="mt-7"
                                onClick={() => removeHousingField(index)}
                                disabled={leadActionPending}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                        Nog geen extra woningvelden. Voeg hier extra vraag-antwoorden toe als dat nodig is.
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Voor complexe waarden zoals arrays of objecten kun je JSON plakken in het waardeveld.
                  </p>
                </div>
              ) : housingData && Object.keys(housingData).length > 0 ? (
                <div className="space-y-2">
                  {Object.entries(housingData).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4 text-sm">
                      <span className="text-muted-foreground">{key}</span>
                      <span className="text-right font-medium">{formatHousingValue(value)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nog geen woninggegevens.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </Form>

      <LeadQualityPanel lead={lead} />

      <Card>
        <CardHeader><CardTitle className="text-base">Distributies ({distributions?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {!distributions?.length ? (
            <p className="p-4 text-sm text-muted-foreground">Nog geen distributies.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead className="text-right">Prijs</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Facturatie</TableHead>
                  <TableHead>Levering</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead className="w-[150px] text-right">Actie</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {distributions.map((distribution) => {
                  const deliveryStatus = deliveryStatusMap[distribution.delivery_status];
                  const latestLog = logsByDistribution[distribution.id]?.[0];

                  return (
                    <TableRow key={distribution.id}>
                      <TableCell className="font-medium">{distribution.partners?.name ?? "—"}</TableCell>
                      <TableCell className="text-right">€{(distribution.price_cents / 100).toFixed(2)}</TableCell>
                      <TableCell><Badge variant={deliveryStatus.variant}>{deliveryStatus.label}</Badge></TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <Badge variant={isDistributionNonQualified(distribution) ? "destructive" : "outline"}>
                            {isDistributionNonQualified(distribution) ? "Niet gekwalificeerd" : "Factureerbaar"}
                          </Badge>
                          {distribution.non_qualified_reason ? (
                            <div
                              className="max-w-[260px] truncate text-xs text-muted-foreground"
                              title={distribution.non_qualified_reason}
                            >
                              {distribution.non_qualified_reason}
                            </div>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        {latestLog ? (
                          <div className="space-y-1">
                            <DeliveryLogSummary
                              partnerName={distribution.partners?.name ?? "—"}
                              channel={latestLog.channel}
                              status={latestLog.status}
                            />
                            {latestLog.status_code ? <div className="text-xs text-muted-foreground">HTTP {latestLog.status_code}</div> : null}
                            {latestLog.channel === "email" && latestLog.target_url ? (
                              <div className="text-xs text-muted-foreground">Naar: {latestLog.target_url}</div>
                            ) : null}
                            {latestLog.channel === "email" ? (
                              <EmailLogPreview responseBody={latestLog.response_body} buttonVariant="outline" />
                            ) : null}
                            {latestLog.channel === "teamleader" ? (
                              <TeamleaderLogPreview responseBody={latestLog.response_body} buttonVariant="outline" />
                            ) : null}
                            {latestLog.error_message ? (
                              <div className="max-w-[260px] truncate text-xs text-destructive">
                                {latestLog.error_message}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Nog geen delivery log</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{format(new Date(distribution.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                      <TableCell className="text-right">
                        {!isDistributionNonQualified(distribution) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => openNonQualifiedDialog(distribution.id)}
                            disabled={markNonQualifiedMutation.isPending || !distributionSupportsNonQualifiedFields(distribution)}
                          >
                            Niet gekwalificeerd
                          </Button>
                        ) : distributionSupportsNonQualifiedFields(distribution) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => markNonQualifiedMutation.mutate({ distributionId: distribution.id, marked: false })}
                            disabled={markNonQualifiedMutation.isPending}
                          >
                            Toch factureerbaar
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Migratie vereist</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {deliveryLogs && deliveryLogs.length > 0 ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Delivery Logs ({deliveryLogs.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {deliveryLogs.map((log) => (
              <div key={log.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
                <DeliveryLogSummary
                  partnerName={distributionPartnerNameById[log.distribution_id] ?? "—"}
                  channel={log.channel}
                  status={log.status}
                />
                {log.status_code ? <span className="text-xs text-muted-foreground">HTTP {log.status_code}</span> : null}
                {log.channel === "email" && log.target_url ? (
                  <span className="text-xs text-muted-foreground">Naar: {log.target_url}</span>
                ) : null}
                {log.channel === "email" ? <EmailLogPreview responseBody={log.response_body} /> : null}
                {log.channel === "teamleader" ? <TeamleaderLogPreview responseBody={log.response_body} /> : null}
                {log.error_message ? <span className="max-w-[300px] truncate text-xs text-destructive">{log.error_message}</span> : null}
                <span className="ml-auto text-xs text-muted-foreground">{format(new Date(log.created_at), "dd-MM HH:mm:ss")}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {creditRequests && creditRequests.length > 0 ? <CreditRequestsSection creditRequests={creditRequests} /> : null}

      <Dialog open={nonQualifiedDialogOpen} onOpenChange={setNonQualifiedDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Lead als niet gekwalificeerd markeren</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="font-medium">{selectedDistribution?.partners?.name ?? "Onbekende partner"}</p>
              <p className="text-muted-foreground">
                Distributie #{selectedDistribution?.id.slice(0, 8) ?? "—"} voor {lead.name}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Reden *</Label>
              <Textarea
                value={nonQualifiedReason}
                onChange={(event) => setNonQualifiedReason(event.target.value)}
                placeholder="Waarom hoeft deze partner deze lead niet te betalen?"
                className="min-h-28"
              />
              <p className="text-xs text-muted-foreground">
                Deze reden wordt zichtbaar in het partneroverzicht en in facturatiedetails.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setNonQualifiedDialogOpen(false);
                  setNonQualifiedReason("");
                }}
                disabled={markNonQualifiedMutation.isPending}
              >
                Annuleren
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  if (!selectedDistribution) return;
                  markNonQualifiedMutation.mutate({
                    distributionId: selectedDistribution.id,
                    marked: true,
                    reason: nonQualifiedReason,
                  });
                }}
                disabled={markNonQualifiedMutation.isPending || !nonQualifiedReason.trim()}
              >
                {markNonQualifiedMutation.isPending ? "Opslaan..." : "Bevestigen"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const reasonLabels: Record<string, string> = {
  geen_koopintentie: "Geen koopintentie",
  project_meer_dan_1_jaar: "Project > 1 jaar",
  niet_aan_lijn_gekregen: "Niet aan lijn gekregen",
  dubbele_lead: "Dubbele lead",
};

function CreditRequestsSection({ creditRequests }: { creditRequests: CreditRequestWithPartner[] }) {
  const queryClient = useQueryClient();
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status, notes }: { id: string; status: string; notes: string }) => {
      const { error } = await supabase
        .from("credit_requests")
        .update({
          status,
          reviewed_at: new Date().toISOString(),
          review_notes: notes || null,
        })
        .eq("id", id)
        .eq("app_namespace", APP_RECORD_NAMESPACE);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-credits"] });
      toast({ title: "Creditering beoordeeld" });
    },
    onError: (error) => {
      toast({ title: "Fout", description: error.message, variant: "destructive" });
    },
  });

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Credit Requests ({creditRequests.length})</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Partner</TableHead>
              <TableHead>Reden</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Beoordeling</TableHead>
              <TableHead>Datum</TableHead>
              <TableHead className="w-40" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {creditRequests.map((creditRequest) => (
              <TableRow key={creditRequest.id}>
                <TableCell>{creditRequest.partners?.name ?? "—"}</TableCell>
                <TableCell className="text-sm">{reasonLabels[creditRequest.reason] ?? creditRequest.reason}</TableCell>
                <TableCell>
                  <Badge variant={creditRequest.status === "approved" ? "default" : creditRequest.status === "rejected" ? "destructive" : "outline"}>
                    {creditRequest.status === "approved" ? "Goedgekeurd" : creditRequest.status === "rejected" ? "Afgewezen" : "In behandeling"}
                  </Badge>
                </TableCell>
                <TableCell>
                  {creditRequest.review_notes ? (
                    <span className="block max-w-[250px] truncate text-xs italic text-muted-foreground" title={creditRequest.review_notes}>
                      {creditRequest.review_notes}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{format(new Date(creditRequest.created_at), "dd-MM-yyyy HH:mm")}</TableCell>
                <TableCell>
                  {creditRequest.status === "pending" ? (
                    <div className="flex flex-col gap-1.5">
                      <Textarea
                        placeholder="Reden van beoordeling..."
                        value={reviewNotes[creditRequest.id] ?? ""}
                        onChange={(event) => setReviewNotes((prev) => ({ ...prev, [creditRequest.id]: event.target.value }))}
                        className="h-16 min-h-0 text-xs"
                      />
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-xs"
                          onClick={() => reviewMutation.mutate({ id: creditRequest.id, status: "approved", notes: reviewNotes[creditRequest.id] ?? "" })}
                          disabled={reviewMutation.isPending}
                        >
                          <ThumbsUp className="h-3 w-3" />
                          Goedkeuren
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7 gap-1 text-xs"
                          onClick={() => {
                            if (!reviewNotes[creditRequest.id]?.trim()) {
                              toast({
                                title: "Vul een reden in",
                                description: "Bij afwijzen is een toelichting verplicht.",
                                variant: "destructive",
                              });
                              return;
                            }
                            reviewMutation.mutate({ id: creditRequest.id, status: "rejected", notes: reviewNotes[creditRequest.id] });
                          }}
                          disabled={reviewMutation.isPending}
                        >
                          <ThumbsDown className="h-3 w-3" />
                          Afwijzen
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
