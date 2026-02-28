import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, X, ShieldAlert } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface PartnerRegionsProps {
  partnerId: string;
}

export function PartnerRegions({ partnerId }: PartnerRegionsProps) {
  const [newPostcode, setNewPostcode] = useState("");
  const [isBlacklisted, setIsBlacklisted] = useState(false);
  const queryClient = useQueryClient();

  const { data: regions, isLoading } = useQuery({
    queryKey: ["partner_regions", partnerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partner_regions")
        .select("*")
        .eq("partner_id", partnerId)
        .order("postcode_prefix");
      if (error) throw error;
      return data;
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const prefix = newPostcode.trim();
      if (!prefix || prefix.length < 2 || prefix.length > 4 || !/^\d+$/.test(prefix)) {
        throw new Error("Voer een geldige postcode prefix in (2-4 cijfers)");
      }
      const { error } = await supabase.from("partner_regions").insert({
        partner_id: partnerId,
        postcode_prefix: prefix,
        is_blacklisted: isBlacklisted,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_regions", partnerId] });
      setNewPostcode("");
      setIsBlacklisted(false);
      toast({ title: "Regio toegevoegd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (regionId: string) => {
      const { error } = await supabase.from("partner_regions").delete().eq("id", regionId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner_regions", partnerId] });
      toast({ title: "Regio verwijderd" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const activeRegions = regions?.filter((r) => !r.is_blacklisted) ?? [];
  const blacklisted = regions?.filter((r) => r.is_blacklisted) ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Regio's (Postcode Prefixen)</CardTitle>
        <CardDescription>Voeg 2-4 cijferige postcode prefixen toe om aan te geven waar deze partner actief is.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Label htmlFor="postcode" className="text-xs text-muted-foreground">Postcode prefix</Label>
            <Input
              id="postcode"
              placeholder="bv. 1012"
              value={newPostcode}
              onChange={(e) => setNewPostcode(e.target.value)}
              maxLength={4}
              className="mt-1"
            />
          </div>
          <div className="flex items-center gap-2 pb-1">
            <Switch checked={isBlacklisted} onCheckedChange={setIsBlacklisted} id="blacklist" />
            <Label htmlFor="blacklist" className="text-xs">Blacklist</Label>
          </div>
          <Button size="sm" onClick={() => addMutation.mutate()} disabled={addMutation.isPending}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Toevoegen
          </Button>
        </div>

        {isLoading ? (
          <div className="flex h-12 items-center justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-3">
            {activeRegions.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Actieve regio's</p>
                <div className="flex flex-wrap gap-1.5">
                  {activeRegions.map((r) => (
                    <Badge key={r.id} variant="secondary" className="gap-1 pr-1">
                      {r.postcode_prefix}
                      <button onClick={() => deleteMutation.mutate(r.id)} className="ml-0.5 rounded-sm p-0.5 hover:bg-muted">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {blacklisted.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-destructive">
                  <ShieldAlert className="h-3 w-3" /> Blacklisted
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {blacklisted.map((r) => (
                    <Badge key={r.id} variant="destructive" className="gap-1 pr-1">
                      {r.postcode_prefix}
                      <button onClick={() => deleteMutation.mutate(r.id)} className="ml-0.5 rounded-sm p-0.5 hover:bg-destructive/80">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {!regions?.length && (
              <p className="text-sm text-muted-foreground">Nog geen regio's toegevoegd.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
