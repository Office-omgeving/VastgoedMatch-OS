import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Mail, Phone, User, Globe } from "lucide-react";
import { EditPartnerDialog } from "@/components/partners/EditPartnerDialog";
import { DeletePartnerDialog } from "@/components/partners/DeletePartnerDialog";
import { PartnerRegions } from "@/components/partners/PartnerRegions";
import { PartnerProducts } from "@/components/partners/PartnerProducts";
import { PartnerStatusToggle } from "@/components/partners/PartnerStatusToggle";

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
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="outline">
                {partner.distribution_type === "exclusive" ? "Exclusief" : "Gedeeld"}
              </Badge>
              <span className="text-sm text-muted-foreground">
                Leadprijs: €{(partner.lead_price_cents / 100).toFixed(2)}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <PartnerStatusToggle partnerId={partner.id} currentStatus={partner.status} />
          <EditPartnerDialog partner={partner} />
          <DeletePartnerDialog partnerId={partner.id} partnerName={partner.name} redirectAfter />
        </div>
      </div>

      {/* Info cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <User className="h-4 w-4" /> Contact
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>{partner.contact_name || "—"}</p>
            {partner.contact_email && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Mail className="h-3 w-3" /> {partner.contact_email}
              </p>
            )}
            {partner.contact_phone && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Phone className="h-3 w-3" /> {partner.contact_phone}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Capaciteit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Max/dag: <strong>{partner.max_leads_per_day ?? "Onbeperkt"}</strong></p>
            <p>Max/maand: <strong>{partner.max_leads_per_month ?? "Onbeperkt"}</strong></p>
            <p>Prioriteit: <strong>{partner.priority_score}</strong></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Globe className="h-4 w-4" /> Webhook
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {partner.webhook_url ? (
              <p className="break-all text-muted-foreground">{partner.webhook_url}</p>
            ) : (
              <p className="text-muted-foreground">Niet geconfigureerd</p>
            )}
            {partner.notes && (
              <p className="mt-2 text-xs text-muted-foreground">{partner.notes}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabs for regions and products */}
      <Tabs defaultValue="regions">
        <TabsList>
          <TabsTrigger value="regions">Regio's</TabsTrigger>
          <TabsTrigger value="products">Producten</TabsTrigger>
        </TabsList>
        <TabsContent value="regions" className="mt-4">
          <PartnerRegions partnerId={partner.id} />
        </TabsContent>
        <TabsContent value="products" className="mt-4">
          <PartnerProducts partnerId={partner.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
