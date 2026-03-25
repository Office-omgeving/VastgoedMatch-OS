import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { getTeamleaderConnectionSummary } from "@/lib/teamleader-config";
import { getWebhookPayloadConfigSummary } from "@/lib/webhook-config";
import { Plus, Trash2, Pencil, Check, ChevronsUpDown, Building2, Mail, Loader2, TestTube2, Settings2 } from "lucide-react";
import { Constants } from "@/integrations/supabase/types";
import type { Database, Json, Tables } from "@/integrations/supabase/types";
import type { PartnerContactFormValues } from "./partnerContactUtils";
import { TeamleaderConfigDialog } from "./TeamleaderConfigDialog";
import { EmailTemplateConfigDialog } from "./EmailTemplateConfigDialog";
import { WebhookConfigDialog } from "./WebhookConfigDialog";

type ProductType = Database["public"]["Enums"]["product_type"];
type DistributionType = Database["public"]["Enums"]["distribution_type"];
type PartnerProductRow = Tables<"partner_products"> & {
  partners?: Pick<Tables<"partners">, "contact_email" | "id" | "name" | "teamleader_connection_config" | "user_id"> | null;
};

interface DeliveryContactOption {
  email: string;
  name: string;
  synthetic?: boolean;
}

const productLabels: Record<ProductType, string> = {
  thuisbatterijen_zonnepanelen: "Thuisbatterijen & Zonnepanelen",
  gevelwerken: "Gevelwerken",
  dakwerken: "Dakwerken",
  ramen_en_deuren: "Ramen en Deuren",
  vochtbestrijding: "Vochtbestrijding",
  vastgoed: "Vastgoed",
};

interface PartnerProductsProps {
  partnerId: string;
  contacts: PartnerContactFormValues[];
}

type ProductLeadPriceMap = Partial<Record<ProductType, string>>;

interface SharedProductFormFields {
  distribution_type: DistributionType;
  max_leads_per_day: string;
  max_leads_per_month: string;
  priority_score: string;
  webhook_url: string;
  delivery_email: string;
  max_credit_percentage: string;
}

interface AddProductForm extends SharedProductFormFields {
  products: ProductType[];
  lead_prices_by_product: ProductLeadPriceMap;
}

interface EditProductForm extends SharedProductFormFields {
  lead_price_eur: string;
}

interface PartnerWebhookTestResponse {
  error?: string;
  partner_name?: string | null;
  partner_product_id: string;
  product: string;
  product_label: string;
  receiver_response_preview?: string | null;
  sample_lead_id?: string | null;
  sample_mode: "recent_lead" | "lead_source_preview" | "product_example";
  sample_source_name?: string | null;
  sent_payload: {
    lead: Record<string, unknown>;
  };
  status_code?: number | null;
  success: boolean;
  target_url: string;
  tested_at: string;
  tested_by?: string | null;
}

const emptySharedFormFields: SharedProductFormFields = {
  distribution_type: "shared",
  max_leads_per_day: "",
  max_leads_per_month: "",
  priority_score: "50",
  webhook_url: "",
  delivery_email: "",
  max_credit_percentage: "15",
};

const emptyAddForm: AddProductForm = {
  ...emptySharedFormFields,
  products: [],
  lead_prices_by_product: {},
};

const emptyEditForm: EditProductForm = {
  ...emptySharedFormFields,
  lead_price_eur: "0",
};

function parseEuroToCents(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return 0;
  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

function formatCentsToEuroInput(cents: number | null | undefined): string {
  if (cents == null) return "0";
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

function syncLeadPricesForProducts(products: ProductType[], currentPrices: ProductLeadPriceMap): ProductLeadPriceMap {
  return Object.fromEntries(
    products.map((product) => [product, currentPrices[product] ?? "0"]),
  ) as ProductLeadPriceMap;
}

function getLeadPriceForProduct(prices: ProductLeadPriceMap, product: ProductType | undefined): string {
  if (!product) return "0";
  return prices[product] ?? "0";
}

function normalizeEmail(value: string | null | undefined) {
  return value?.trim().toLowerCase() ?? "";
}

function buildDeliveryContactOptions(contacts: PartnerContactFormValues[], selectedEmail?: string): DeliveryContactOption[] {
  const options: DeliveryContactOption[] = [];
  const seenEmails = new Set<string>();

  for (const contact of contacts) {
    const email = contact.email.trim();
    if (!email) continue;

    const normalizedEmail = normalizeEmail(email);
    if (seenEmails.has(normalizedEmail)) continue;
    seenEmails.add(normalizedEmail);

    options.push({
      email,
      name: contact.name.trim(),
    });
  }

  const currentEmail = selectedEmail?.trim();
  if (currentEmail && !seenEmails.has(normalizeEmail(currentEmail))) {
    options.unshift({
      email: currentEmail,
      name: "Bestaand e-mailadres",
      synthetic: true,
    });
  }

  return options;
}

function findDeliveryContact(options: DeliveryContactOption[], email: string | null | undefined) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) return null;
  return options.find((option) => normalizeEmail(option.email) === normalizedEmail) ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getTeamleaderState(connectionConfig: Json, productConfig: Json) {
  const connection = getTeamleaderConnectionSummary(connectionConfig, productConfig);
  const record = isRecord(productConfig) ? productConfig : {};
  const enabled = record.enabled === true;

  let label = "Uit";
  let variant: "default" | "outline" | "secondary" | "destructive" = "secondary";

  if (enabled) {
    if (connection.healthStatus === "account_conflict") {
      label = "Accountconflict";
      variant = "destructive";
    } else if (connection.healthStatus === "reauth_required") {
      label = "Opnieuw verbinden";
      variant = "destructive";
    } else if (connection.healthStatus === "refresh_failed") {
      label = "Refresh fout";
      variant = "outline";
    } else if (connection.hasToken) {
      label = "Verbonden";
      variant = "default";
    } else {
      label = "Nog niet verbonden";
      variant = "outline";
    }
  }

  return {
    accountName: connection.accountName,
    conflictPartnerName: connection.conflictPartnerName,
    conflictPartnerProduct: connection.conflictPartnerProduct,
    enabled,
    hasToken: connection.hasToken,
    healthStatus: connection.healthStatus,
    lastTokenError: connection.lastTokenError,
    label,
    variant,
  };
}

function getEmailTemplateState(config: Json) {
  const record = isRecord(config) ? config : {};
  const hasCustomBody = typeof record.body_template === "string" && record.body_template.trim().length > 0;
  const hasCustomSubject = typeof record.subject_template === "string" && record.subject_template.trim().length > 0;
  const hasSourceVariants = isRecord(record.by_source) && Object.keys(record.by_source).length > 0;

  return {
    isCustom: hasCustomBody || hasCustomSubject || hasSourceVariants,
  };
}

interface DeliveryContactFieldProps {
  contacts: DeliveryContactOption[];
  value: string;
  onValueChange: (value: string) => void;
  buttonClassName?: string;
  compact?: boolean;
}

interface ProductMultiSelectFieldProps {
  availableProducts: ProductType[];
  selectedProducts: ProductType[];
  onChange: (products: ProductType[]) => void;
}

function ProductMultiSelectField({
  availableProducts,
  selectedProducts,
  onChange,
}: ProductMultiSelectFieldProps) {
  const [open, setOpen] = useState(false);
  const selectedLabels = selectedProducts.map((product) => productLabels[product]);

  const toggleProduct = (product: ProductType) => {
    onChange(
      selectedProducts.includes(product)
        ? selectedProducts.filter((value) => value !== product)
        : [...selectedProducts, product],
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="mt-1 h-auto min-h-10 w-full justify-between"
        >
          <div className="flex min-h-5 flex-1 flex-wrap items-center gap-1 text-left">
            {selectedLabels.length > 0 ? (
              selectedLabels.map((label) => (
                <Badge key={label} variant="secondary" className="max-w-full">
                  <span className="truncate">{label}</span>
                </Badge>
              ))
            ) : (
              <span className="text-muted-foreground">Kies een of meerdere sectoren</span>
            )}
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Zoek sector..." />
          <CommandList>
            <CommandEmpty>Geen sectoren beschikbaar.</CommandEmpty>
            {availableProducts.map((product) => {
              const isSelected = selectedProducts.includes(product);

              return (
                <CommandItem
                  key={product}
                  value={productLabels[product]}
                  onSelect={() => toggleProduct(product)}
                >
                  <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                  {productLabels[product]}
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function DeliveryContactField({ contacts, value, onValueChange, buttonClassName, compact = false }: DeliveryContactFieldProps) {
  const [open, setOpen] = useState(false);
  const selectedContact = findDeliveryContact(contacts, value);
  const hasContacts = contacts.length > 0;
  const canOpenPicker = hasContacts || Boolean(value);
  const clearLabel = compact ? "Geen mail" : "Alleen webhook";

  return (
    <div className="space-y-1">
      <div className="flex items-start gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className={cn("w-full justify-between", buttonClassName)}
              disabled={!canOpenPicker}
            >
              <span className="truncate">
                {selectedContact?.name || selectedContact?.email || "Kies contactpersoon"}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[320px] p-0" align="start">
            <Command>
              <CommandInput placeholder="Zoek contactpersoon..." />
              <CommandList>
                <CommandItem
                  value="geen email koppeling"
                  onSelect={() => {
                    onValueChange("");
                    setOpen(false);
                  }}
                >
                  <Check className={cn("mr-2 h-4 w-4", value ? "opacity-0" : "opacity-100")} />
                  Geen e-mailontvanger
                </CommandItem>
                <CommandEmpty>Geen contactpersoon gevonden.</CommandEmpty>
                {contacts.map((contact) => {
                  const isSelected = normalizeEmail(contact.email) === normalizeEmail(value);

                  return (
                    <CommandItem
                      key={contact.email}
                      value={`${contact.name} ${contact.email}`}
                      onSelect={() => {
                        onValueChange(contact.email);
                        setOpen(false);
                      }}
                      className="flex items-start gap-2"
                    >
                      <Check className={cn("mt-0.5 h-4 w-4 shrink-0", isSelected ? "opacity-100" : "opacity-0")} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{contact.name || contact.email}</p>
                        <p className="truncate text-xs text-muted-foreground">{contact.email}</p>
                        {contact.synthetic && (
                          <p className="text-[11px] text-muted-foreground">Niet gekoppeld aan een huidige contactpersoon.</p>
                        )}
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <Button
          type="button"
          variant={value ? "secondary" : "outline"}
          size={compact ? "sm" : "default"}
          className={cn(compact ? "h-8 shrink-0 px-2" : "shrink-0")}
          onClick={() => onValueChange("")}
        >
          {clearLabel}
        </Button>
      </div>
      {selectedContact ? (
        <p className="truncate text-xs text-muted-foreground">{selectedContact.email}</p>
      ) : value ? (
        <p className="truncate text-xs text-muted-foreground">{value}</p>
      ) : hasContacts ? (
        <p className="text-xs text-muted-foreground">Geen mail ingesteld. Laat dit leeg om alleen via webhook te werken.</p>
      ) : (
        <p className="text-xs text-muted-foreground">Geen mail ingesteld. Voeg een contactpersoon met e-mailadres toe, of werk alleen via webhook.</p>
      )}
    </div>
  );
}

interface ProductLeadPricesFieldProps {
  products: ProductType[];
  prices: ProductLeadPriceMap;
  onPriceChange: (product: ProductType, value: string) => void;
}

function ProductLeadPricesField({ products, prices, onPriceChange }: ProductLeadPricesFieldProps) {
  if (products.length <= 1) {
    const selectedProduct = products[0];

    return (
      <div>
        <Label className="text-xs">Leadprijs (€)</Label>
        <Input
          type="number"
          min="0"
          step="0.01"
          className="mt-1"
          value={getLeadPriceForProduct(prices, selectedProduct)}
          onChange={(e) => {
            if (!selectedProduct) return;
            onPriceChange(selectedProduct, e.target.value);
          }}
          disabled={!selectedProduct}
          placeholder={!selectedProduct ? "Kies eerst een sector" : undefined}
        />
      </div>
    );
  }

  return (
    <div className="sm:col-span-3">
      <Label className="text-xs">Leadprijzen per sector (€)</Label>
      <div className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <div key={product} className="rounded-md border bg-background p-3">
            <p className="mb-2 text-sm font-medium">{productLabels[product]}</p>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={getLeadPriceForProduct(prices, product)}
              onChange={(e) => onPriceChange(product, e.target.value)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PartnerProducts({ partnerId, contacts }: PartnerProductsProps) {
  const [form, setForm] = useState<AddProductForm>(emptyAddForm);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditProductForm>(emptyEditForm);
  const [teamleaderProductId, setTeamleaderProductId] = useState<string | null>(null);
  const [emailTemplateProductId, setEmailTemplateProductId] = useState<string | null>(null);
  const [webhookConfigProductId, setWebhookConfigProductId] = useState<string | null>(null);
  const [webhookTestResult, setWebhookTestResult] = useState<PartnerWebhookTestResponse | null>(null);
  const queryClient = useQueryClient();
  const deliveryContactOptions = buildDeliveryContactOptions(contacts, form.delivery_email);

  const { data: products, isLoading } = useQuery({
    queryKey: ["partner_products", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partner_products")
        .select("*, partners:partner_id(id, name, contact_email, user_id, teamleader_connection_config)")
        .eq("partner_id", partnerId)
        .order("product");
      if (error) throw error;
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!form.products.length) throw new Error("Selecteer minstens één sector");

      const payload = form.products.map((product) => ({
        partner_id: partnerId,
        product,
        distribution_type: form.distribution_type,
        lead_price_cents: parseEuroToCents(getLeadPriceForProduct(form.lead_prices_by_product, product)),
        max_leads_per_day: form.max_leads_per_day ? parseInt(form.max_leads_per_day) : null,
        max_leads_per_month: form.max_leads_per_month ? parseInt(form.max_leads_per_month) : null,
        priority_score: parseInt(form.priority_score) || 50,
        webhook_url: form.webhook_url || null,
        delivery_email: form.delivery_email || null,
        max_credit_percentage: parseInt(form.max_credit_percentage) || 15,
      }));

      const { error } = await supabase.from("partner_products").insert(payload);
      if (error) throw error;

      return payload.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      setForm(emptyAddForm);
      setShowForm(false);
      toast({ title: count === 1 ? "Sector toegevoegd" : `${count} sectoren toegevoegd` });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("partner_products").update({
        distribution_type: editForm.distribution_type,
        lead_price_cents: parseEuroToCents(editForm.lead_price_eur),
        max_leads_per_day: editForm.max_leads_per_day ? parseInt(editForm.max_leads_per_day) : null,
        max_leads_per_month: editForm.max_leads_per_month ? parseInt(editForm.max_leads_per_month) : null,
        priority_score: parseInt(editForm.priority_score) || 50,
        webhook_url: editForm.webhook_url || null,
        delivery_email: editForm.delivery_email || null,
        max_credit_percentage: parseInt(editForm.max_credit_percentage) || 15,
      }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      setEditId(null);
      toast({ title: "Sector bijgewerkt" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (productId: string) => {
      const { error } = await supabase.from("partner_products").delete().eq("id", productId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_products", partnerId] });
      toast({ title: "Sector verwijderd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const testWebhookMutation = useMutation({
    mutationFn: async (product: PartnerProductRow) => {
      const { data, error } = await supabase.functions.invoke("test-partner-webhook", {
        body: {
          partner_product_id: product.id,
        },
      });

      if (error) throw error;
      if (!data || typeof data !== "object") {
        throw new Error("Geen geldig antwoord ontvangen van de webhook test.");
      }

      return data as PartnerWebhookTestResponse;
    },
    onSuccess: (result) => {
      setWebhookTestResult(result);
      toast({
        title: result.success ? "Webhook test verzonden" : "Webhook test gaf geen successtatus",
        description: result.product_label,
        variant: result.success ? "default" : "destructive",
      });
    },
    onError: (error) => {
      toast({ title: "Webhook test mislukt", description: error.message, variant: "destructive" });
    },
  });

  const existingProducts = new Set(products?.map((p) => p.product));
  const availableProducts = Constants.public.Enums.product_type.filter(
    (p) => !existingProducts.has(p as ProductType)
  );
  const editProduct = products?.find((product) => product.id === editId) ?? null;
  const teamleaderProduct = products?.find((product) => product.id === teamleaderProductId) ?? null;
  const emailTemplateProduct = products?.find((product) => product.id === emailTemplateProductId) ?? null;
  const webhookConfigProduct = products?.find((product) => product.id === webhookConfigProductId) ?? null;
  const editContactOptions = buildDeliveryContactOptions(contacts, editForm.delivery_email);

  useEffect(() => {
    setEditId(null);
    setTeamleaderProductId(null);
    setEmailTemplateProductId(null);
    setWebhookConfigProductId(null);
    setWebhookTestResult(null);
  }, [partnerId]);

  const startEdit = (p: PartnerProductRow) => {
    setEditId(p.id);
    setEditForm({
      distribution_type: p.distribution_type,
      lead_price_eur: formatCentsToEuroInput(p.lead_price_cents),
      max_leads_per_day: p.max_leads_per_day != null ? String(p.max_leads_per_day) : "",
      max_leads_per_month: p.max_leads_per_month != null ? String(p.max_leads_per_month) : "",
      priority_score: String(p.priority_score),
      webhook_url: p.webhook_url || "",
      delivery_email: p.delivery_email || "",
      max_credit_percentage: String(p.max_credit_percentage ?? 15),
    });
  };

  const getWebhookSampleModeLabel = (mode: PartnerWebhookTestResponse["sample_mode"]) => {
    if (mode === "recent_lead") return "Laatste lead";
    if (mode === "lead_source_preview") return "Leadbron preview";
    return "Voorbeelddata";
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">Sectoren / Producten</CardTitle>
          <CardDescription>Configureer per sector de leadprijs, type, limieten, prioriteit en afleverkanalen.</CardDescription>
        </div>
        {availableProducts.length > 0 && !showForm && (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Sector Toevoegen
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Add form */}
        {showForm && (
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <p className="text-sm font-medium">Nieuwe sector toevoegen</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <Label className="text-xs">Sectoren *</Label>
                <ProductMultiSelectField
                  availableProducts={availableProducts as ProductType[]}
                  selectedProducts={form.products}
                  onChange={(products) =>
                    setForm((currentForm) => ({
                      ...currentForm,
                      products,
                      lead_prices_by_product: syncLeadPricesForProducts(products, currentForm.lead_prices_by_product),
                    }))
                  }
                />
              </div>
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={form.distribution_type} onValueChange={(v) => setForm({ ...form, distribution_type: v as DistributionType })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exclusive">Exclusief</SelectItem>
                    <SelectItem value="shared">Gedeeld</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <ProductLeadPricesField
                products={form.products}
                prices={form.lead_prices_by_product}
                onPriceChange={(product, value) =>
                  setForm((currentForm) => ({
                    ...currentForm,
                    lead_prices_by_product: {
                      ...currentForm.lead_prices_by_product,
                      [product]: value,
                    },
                  }))
                }
              />
              <div>
                <Label className="text-xs">Max/dag</Label>
                <Input type="number" placeholder="∞" value={form.max_leads_per_day} onChange={(e) => setForm({ ...form, max_leads_per_day: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max/maand</Label>
                <Input type="number" placeholder="∞" value={form.max_leads_per_month} onChange={(e) => setForm({ ...form, max_leads_per_month: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Prioriteit (1-100)</Label>
                <Input type="number" min={1} max={100} value={form.priority_score} onChange={(e) => setForm({ ...form, priority_score: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max creditering %</Label>
                <Input type="number" min={0} max={100} value={form.max_credit_percentage} onChange={(e) => setForm({ ...form, max_credit_percentage: e.target.value })} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Webhook URL</Label>
                <Input placeholder="https://..." value={form.webhook_url} onChange={(e) => setForm({ ...form, webhook_url: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Ontvanger</Label>
                <div className="mt-1">
                  <DeliveryContactField
                    contacts={deliveryContactOptions}
                    value={form.delivery_email}
                    onValueChange={(deliveryEmail) => setForm({ ...form, delivery_email: deliveryEmail })}
                  />
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Mailtemplate en Teamleader stel je per opgeslagen sector in via de knoppen in de tabel hieronder.
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => { setShowForm(false); setForm(emptyAddForm); }}>Annuleren</Button>
              <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending || form.products.length === 0}>
                {addMutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </div>
        )}

        {editId && editProduct && (
          <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Sector bewerken</p>
                <p className="text-xs text-muted-foreground">{productLabels[editProduct.product]}</p>
              </div>
              <Badge variant="outline">Bewerken actief</Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label className="text-xs">Type</Label>
                <Select value={editForm.distribution_type} onValueChange={(v) => setEditForm({ ...editForm, distribution_type: v as DistributionType })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exclusive">Exclusief</SelectItem>
                    <SelectItem value="shared">Gedeeld</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Leadprijs (€)</Label>
                <Input type="number" min="0" step="0.01" value={editForm.lead_price_eur} onChange={(e) => setEditForm({ ...editForm, lead_price_eur: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max/dag</Label>
                <Input type="number" placeholder="∞" value={editForm.max_leads_per_day} onChange={(e) => setEditForm({ ...editForm, max_leads_per_day: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max/maand</Label>
                <Input type="number" placeholder="∞" value={editForm.max_leads_per_month} onChange={(e) => setEditForm({ ...editForm, max_leads_per_month: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Prioriteit (1-100)</Label>
                <Input type="number" min={1} max={100} value={editForm.priority_score} onChange={(e) => setEditForm({ ...editForm, priority_score: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Max creditering %</Label>
                <Input type="number" min={0} max={100} value={editForm.max_credit_percentage} onChange={(e) => setEditForm({ ...editForm, max_credit_percentage: e.target.value })} className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-xs">Webhook URL</Label>
                <Input placeholder="https://..." value={editForm.webhook_url} onChange={(e) => setEditForm({ ...editForm, webhook_url: e.target.value })} className="mt-1" />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <Label className="text-xs">Ontvanger</Label>
                <div className="mt-1">
                  <DeliveryContactField
                    contacts={editContactOptions}
                    value={editForm.delivery_email}
                    onValueChange={(deliveryEmail) => setEditForm({ ...editForm, delivery_email: deliveryEmail })}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditId(null)}>
                Annuleren
              </Button>
              <Button size="sm" onClick={() => updateMutation.mutate(editId)} disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Opslaan..." : "Opslaan"}
              </Button>
            </div>
          </div>
        )}

        {/* Product list */}
        {isLoading ? (
          <div className="flex h-12 items-center justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !products?.length ? (
          <p className="text-sm text-muted-foreground">Nog geen sectoren toegevoegd. Voeg minimaal één sector toe.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sector</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Leadprijs</TableHead>
                <TableHead className="text-right">Max/dag</TableHead>
                <TableHead className="text-right">Max/mnd</TableHead>
                <TableHead className="text-right">Prioriteit</TableHead>
                <TableHead className="text-right">Max credit %</TableHead>
                <TableHead>Webhook</TableHead>
                <TableHead>Ontvanger</TableHead>
                <TableHead>Mail</TableHead>
                <TableHead>Teamleader</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                  <TableRow key={p.id} className={cn(editId === p.id && "bg-primary/5")}>
                    <TableCell><Badge variant="outline">{productLabels[p.product]}</Badge></TableCell>
                    <TableCell>
                      <Badge variant={p.distribution_type === "exclusive" ? "default" : "secondary"}>
                        {p.distribution_type === "exclusive" ? "Exclusief" : "Gedeeld"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">€{(p.lead_price_cents / 100).toFixed(2)}</TableCell>
                    <TableCell className="text-right">{p.max_leads_per_day ?? "∞"}</TableCell>
                    <TableCell className="text-right">{p.max_leads_per_month ?? "∞"}</TableCell>
                    <TableCell className="text-right">{p.priority_score}</TableCell>
                    <TableCell className="text-right">{p.max_credit_percentage}%</TableCell>
                    <TableCell className="max-w-[180px]">
                      {p.webhook_url ? (
                        <div className="space-y-1">
                          <p className="truncate text-xs text-muted-foreground">{p.webhook_url}</p>
                          {(() => {
                            const webhookSummary = getWebhookPayloadConfigSummary(p.webhook_config);
                            return (
                              <Badge variant={webhookSummary.variant}>
                                {webhookSummary.label}
                              </Badge>
                            );
                          })()}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      {(() => {
                        const deliveryContact = findDeliveryContact(
                          buildDeliveryContactOptions(contacts, p.delivery_email ?? undefined),
                          p.delivery_email,
                        );

                        if (!deliveryContact) {
                          return <span className="text-xs text-muted-foreground">—</span>;
                        }

                        return (
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{deliveryContact.name || deliveryContact.email}</p>
                            <p className="truncate text-xs text-muted-foreground">{deliveryContact.email}</p>
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      {(() => {
                        const emailTemplate = getEmailTemplateState(p.email_template_config);
                        return (
                          <div className="space-y-1">
                            <Badge variant={emailTemplate.isCustom ? "default" : "secondary"}>
                              {emailTemplate.isCustom ? "Custom" : "Standaard"}
                            </Badge>
                            <p className="truncate text-xs text-muted-foreground">
                              {p.delivery_email ? "Preview en mapping beschikbaar" : "Template klaar, geen ontvanger ingesteld"}
                            </p>
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      {(() => {
                        const teamleader = getTeamleaderState((p.partners?.teamleader_connection_config ?? {}) as Json, p.teamleader_config);
                        return (
                          <div className="space-y-1">
                            <Badge variant={teamleader.variant}>{teamleader.label}</Badge>
                            {teamleader.accountName && (
                              <p className="truncate text-xs text-muted-foreground">{teamleader.accountName}</p>
                            )}
                            {teamleader.lastTokenError && (teamleader.healthStatus === "refresh_failed" || teamleader.healthStatus === "account_conflict") && (
                              <p className="truncate text-xs text-destructive" title={teamleader.lastTokenError}>
                                {teamleader.lastTokenError}
                              </p>
                            )}
                            {teamleader.healthStatus === "account_conflict" && teamleader.conflictPartnerName ? (
                              <p className="truncate text-xs text-muted-foreground">
                                Conflict met {teamleader.conflictPartnerName}
                                {teamleader.conflictPartnerProduct ? ` (${teamleader.conflictPartnerProduct.replaceAll("_", " ")})` : ""}
                              </p>
                            ) : null}
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEmailTemplateProductId(p.id)}>
                          <Mail className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setWebhookConfigProductId(p.id)}
                          disabled={!p.webhook_url}
                          title={p.webhook_url ? `Webhook velden voor ${productLabels[p.product]}` : "Geen webhook URL ingesteld"}
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => testWebhookMutation.mutate(p)}
                          disabled={!p.webhook_url || testWebhookMutation.isPending}
                          title={p.webhook_url ? `Test webhook voor ${productLabels[p.product]}` : "Geen webhook URL ingesteld"}
                        >
                          {testWebhookMutation.isPending && testWebhookMutation.variables?.id === p.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <TestTube2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setTeamleaderProductId(p.id)}>
                          <Building2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant={editId === p.id ? "secondary" : "ghost"} size="icon" className="h-7 w-7" onClick={() => startEdit(p)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMutation.mutate(p.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <TeamleaderConfigDialog
        key={teamleaderProduct?.id ?? "teamleader-dialog-empty"}
        open={Boolean(teamleaderProduct)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setTeamleaderProductId(null);
        }}
        product={teamleaderProduct}
      />
      <EmailTemplateConfigDialog
        key={emailTemplateProduct?.id ?? "email-template-dialog-empty"}
        open={Boolean(emailTemplateProduct)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEmailTemplateProductId(null);
        }}
        product={emailTemplateProduct}
      />
      <WebhookConfigDialog
        key={webhookConfigProduct?.id ?? "webhook-config-dialog-empty"}
        open={Boolean(webhookConfigProduct)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setWebhookConfigProductId(null);
        }}
        product={webhookConfigProduct}
      />
      <Dialog open={Boolean(webhookTestResult)} onOpenChange={(nextOpen) => { if (!nextOpen) setWebhookTestResult(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TestTube2 className="h-4 w-4" />
              Webhook test
            </DialogTitle>
            <DialogDescription>
              {webhookTestResult
                ? `${webhookTestResult.product_label} werd individueel gepingd naar de ingestelde receiving webhook.`
                : "Webhook testresultaat"}
            </DialogDescription>
          </DialogHeader>

          {webhookTestResult ? (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant={webhookTestResult.success ? "default" : "destructive"}>
                      {webhookTestResult.success ? "Succesvol verzonden" : "Geen successtatus"}
                    </Badge>
                    <Badge variant="outline">{getWebhookSampleModeLabel(webhookTestResult.sample_mode)}</Badge>
                    {webhookTestResult.status_code != null ? (
                      <Badge variant="outline">HTTP {webhookTestResult.status_code}</Badge>
                    ) : null}
                  </div>
                </div>
                <div className="rounded-lg border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">Bron voor testpayload</p>
                  <p className="mt-2 text-sm font-medium">
                    {webhookTestResult.sample_mode === "lead_source_preview" && webhookTestResult.sample_source_name
                      ? webhookTestResult.sample_source_name
                      : webhookTestResult.sample_mode === "recent_lead" && webhookTestResult.sample_lead_id
                        ? `Lead ${webhookTestResult.sample_lead_id}`
                        : "Voorbeelddata per sector"}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground">Target webhook</p>
                <p className="mt-2 break-all text-sm font-medium">{webhookTestResult.target_url}</p>
              </div>

              {webhookTestResult.receiver_response_preview ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Receiver response</p>
                  <pre className="overflow-x-auto rounded-lg border bg-muted/20 p-3 text-xs leading-5">
                    <code>{webhookTestResult.receiver_response_preview}</code>
                  </pre>
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-sm font-medium">Verstuurde payload</p>
                <pre className="overflow-x-auto rounded-lg border bg-muted/20 p-3 text-xs leading-5">
                  <code>{JSON.stringify(webhookTestResult.sent_payload, null, 2)}</code>
                </pre>
              </div>

              {webhookTestResult.error ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  {webhookTestResult.error}
                </div>
              ) : null}

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setWebhookTestResult(null)}>
                  Sluiten
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
