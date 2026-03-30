import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { APP_RECORD_NAMESPACE } from "@/lib/supabase-namespace";

export function usePartnerRole() {
  const { user } = useAuth();
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setPartnerId(null);
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    async function check() {
      // Check if user is admin
      const { data: adminData } = await supabase.rpc("is_admin", { _user_id: user!.id });
      setIsAdmin(!!adminData);

      // Check if user is linked to a partner
      const { data: partnerData } = await supabase
        .from("partners")
        .select("id")
        .eq("app_namespace", APP_RECORD_NAMESPACE)
        .eq("user_id", user!.id)
        .maybeSingle();

      setPartnerId(partnerData?.id ?? null);
      setLoading(false);
    }

    check();
  }, [user]);

  return { partnerId, isAdmin, loading };
}
