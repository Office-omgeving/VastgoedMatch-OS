import { supabase } from "./client";
import { APP_DATABASE_SCHEMA } from "@/lib/supabase-namespace";

// Use this client for every new table, view or RPC that should stay
// inside the VastgoedMatch namespace on the dedicated Supabase project.
export const namespacedSupabase = supabase.schema(APP_DATABASE_SCHEMA);
