import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link2, UserPlus, Unlink } from "lucide-react";

interface LinkPartnerUserProps {
  partnerId: string;
  currentUserId: string | null;
}

export function LinkPartnerUser({ partnerId, currentUserId }: LinkPartnerUserProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const queryClient = useQueryClient();

  const createAndLinkMutation = useMutation({
    mutationFn: async () => {
      if (!email || !password) throw new Error("Email en wachtwoord zijn verplicht");

      // Create user via edge function (service role needed)
      const { data, error } = await supabase.functions.invoke("create-partner-user", {
        body: { email, password, partner_id: partnerId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner", partnerId] });
      toast({ title: "Partneraccount aangemaakt en gekoppeld" });
      setEmail("");
      setPassword("");
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  const unlinkMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("partners")
        .update({ user_id: null })
        .eq("id", partnerId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["partner", partnerId] });
      toast({ title: "Account ontkoppeld" });
    },
    onError: (e) => toast({ title: "Fout", description: e.message, variant: "destructive" }),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Link2 className="h-4 w-4" /> Partner Login
        </CardTitle>
        <CardDescription>Koppel een loginaccount zodat de partner het portaal kan gebruiken.</CardDescription>
      </CardHeader>
      <CardContent>
        {currentUserId ? (
          <div className="flex items-center gap-3">
            <Badge variant="default" className="gap-1.5">
              <Link2 className="h-3 w-3" /> Account gekoppeld
            </Badge>
            <Button variant="outline" size="sm" onClick={() => unlinkMutation.mutate()} disabled={unlinkMutation.isPending}>
              <Unlink className="mr-1.5 h-3.5 w-3.5" /> Ontkoppelen
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Maak een loginaccount aan voor deze partner.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="partner@bedrijf.nl" className="mt-1" />
              </div>
              <div>
                <Label className="text-xs">Wachtwoord</Label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min. 6 tekens" className="mt-1" />
              </div>
            </div>
            <Button size="sm" onClick={() => createAndLinkMutation.mutate()} disabled={createAndLinkMutation.isPending || !email || !password}>
              <UserPlus className="mr-1.5 h-3.5 w-3.5" />
              {createAndLinkMutation.isPending ? "Aanmaken..." : "Account aanmaken & koppelen"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
