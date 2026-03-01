import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Mail, Phone, User, Copy, Key } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EditPartnerDialog } from "@/components/partners/EditPartnerDialog";
import { DeletePartnerDialog } from "@/components/partners/DeletePartnerDialog";
import { PartnerRegions } from "@/components/partners/PartnerRegions";
import { PartnerProducts } from "@/components/partners/PartnerProducts";
import { PartnerStatusToggle } from "@/components/partners/PartnerStatusToggle";
import { LinkPartnerUser } from "@/components/partners/LinkPartnerUser";
import { PartnerPerformance } from "@/components/partners/PartnerPerformance";

export default function PartnerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: partner, isLoading } = useQuery({
    queryKey: ["partner", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partners")
        .select("*")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => navigate("/partners")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Terug
        </Button>
        <p className="text-muted-foreground">Partner niet gevonden.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/partners")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{partner.name}</h1>
            <p className="text-sm text-muted-foreground">Beheer sectoren, regio's en instellingen</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <PartnerStatusToggle partnerId={partner.id} currentStatus={partner.status} />
          <EditPartnerDialog partner={partner} />
          <DeletePartnerDialog partnerId={partner.id} partnerName={partner.name} redirectAfter />
        </div>
      </div>

      {/* Contact info */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <User className="h-4 w-4" /> Contactgegevens
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6 text-sm">
          <span>{partner.contact_name || "Geen contactpersoon"}</span>
          {partner.contact_email && (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Mail className="h-3 w-3" /> {partner.contact_email}
            </span>
          )}
          {partner.contact_phone && (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Phone className="h-3 w-3" /> {partner.contact_phone}
            </span>
          )}
          {partner.notes && (
            <span className="text-muted-foreground">· {partner.notes}</span>
          )}
        </CardContent>
      </Card>

      {/* CRM Webhook */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Key className="h-4 w-4" /> CRM Webhook Koppeling
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label className="text-xs text-muted-foreground">Webhook URL</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input
                readOnly
                value={`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/crm-lead-lost`}
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/crm-lead-lost`);
                  toast({ title: "URL gekopieerd" });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">API Key (header: <code className="text-xs">x-crm-api-key</code>)</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input
                readOnly
                value={(partner as any).crm_api_key ?? "—"}
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={() => {
                  navigator.clipboard.writeText((partner as any).crm_api_key ?? "");
                  toast({ title: "API key gekopieerd" });
                }}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Stuur een POST met header <code>x-crm-api-key</code> en body: <code>{`{"email":"...", "status":"lost"}`}</code>
          </p>
        </CardContent>
      </Card>

      {/* Performance metrics */}
      <PartnerPerformance partnerId={partner.id} />

      {/* Partner login account */}
      <LinkPartnerUser partnerId={partner.id} currentUserId={partner.user_id} />

      {/* Tabs: Sectors first (main), then regions */}
      <Tabs defaultValue="sectors">
        <TabsList>
          <TabsTrigger value="sectors">Sectoren</TabsTrigger>
          <TabsTrigger value="regions">Regio's</TabsTrigger>
        </TabsList>
        <TabsContent value="sectors" className="mt-4">
          <PartnerProducts partnerId={partner.id} />
        </TabsContent>
        <TabsContent value="regions" className="mt-4">
          <PartnerRegions partnerId={partner.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
