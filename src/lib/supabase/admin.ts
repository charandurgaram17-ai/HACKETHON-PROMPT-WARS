import { createClient } from "@supabase/supabase-js";
import { getServerSecrets } from "@/lib/env";

/**
 * Server-only privileged Supabase client using SUPABASE_SECRET_KEY.
 * Must NEVER be imported in client components or exposed to the browser.
 * Used strictly for validated server-side orchestrator workflows,
 * cross-report matching, private storage signed URLs, and notifications.
 */
export function createAdminSupabaseClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminSupabaseClient cannot be called in the browser");
  }

  const { supabaseUrl, supabaseSecretKey } = getServerSecrets();
  if (!supabaseUrl || !supabaseSecretKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
