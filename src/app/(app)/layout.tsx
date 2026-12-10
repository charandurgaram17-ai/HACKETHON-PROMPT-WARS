import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { SetupBanner } from "@/components/layout/setup-banner";
import { getServerEnvStatus } from "@/lib/env";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const env = getServerEnvStatus();
  const { user, profile, supabaseConfigured } = await getCurrentUserWithProfile();

  if (supabaseConfigured && !user) {
    redirect("/auth/sign-in");
  }

  return (
    <AppShell profile={profile}>
      <SetupBanner
        supabaseConfigured={supabaseConfigured}
        supabaseSecretConfigured={env.supabaseSecretConfigured}
        geminiConfigured={env.geminiConfigured}
      />
      {children}
    </AppShell>
  );
}
