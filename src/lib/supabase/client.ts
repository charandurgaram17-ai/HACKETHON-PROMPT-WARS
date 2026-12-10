import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnvStatus } from "@/lib/env";

export function createBrowserSupabaseClient() {
  const env = getPublicEnvStatus();
  if (!env.supabaseConfigured || !env.supabaseUrl || !env.supabasePublishableKey) {
    return null;
  }

  return createBrowserClient(env.supabaseUrl, env.supabasePublishableKey);
}
