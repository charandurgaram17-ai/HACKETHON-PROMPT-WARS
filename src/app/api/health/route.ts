import { NextResponse } from "next/server";
import { getServerEnvStatus } from "@/lib/env";

export async function GET() {
  const env = getServerEnvStatus();
  return NextResponse.json({
    status: "ok",
    service: "campus-find",
    timestamp: new Date().toISOString(),
    integrations: {
      supabasePublicConfigured: env.supabaseConfigured,
      supabaseAdminConfigured: env.supabaseSecretConfigured,
      geminiConfigured: env.geminiConfigured,
      emailConfigured: env.resendConfigured,
    },
  });
}
