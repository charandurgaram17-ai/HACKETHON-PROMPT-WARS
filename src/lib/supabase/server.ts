import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnvStatus } from "@/lib/env";
import type { Profile } from "@/types/database";

export async function createServerSupabaseClient() {
  const env = getPublicEnvStatus();
  if (!env.supabaseConfigured || !env.supabaseUrl || !env.supabasePublishableKey) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options: CookieOptions;
        }>
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where setting cookies is a no-op;
          // middleware refreshes cookies for subsequent requests.
        }
      },
    },
  });
}

export async function getCurrentUserWithProfile(): Promise<{
  user: { id: string; email: string | undefined } | null;
  profile: Profile | null;
  supabaseConfigured: boolean;
}> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { user: null, profile: null, supabaseConfigured: false };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { user: null, profile: null, supabaseConfigured: true };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_sample, created_at")
    .eq("id", user.id)
    .single();

  return {
    user: { id: user.id, email: user.email },
    profile: (profile as Profile | null) ?? null,
    supabaseConfigured: true,
  };
}
