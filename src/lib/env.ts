export interface PublicEnvStatus {
  supabaseConfigured: boolean;
  supabaseUrl: string | null;
  supabasePublishableKey: string | null;
  appUrl: string;
}

export interface ServerEnvStatus extends PublicEnvStatus {
  supabaseSecretConfigured: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  resendConfigured: boolean;
}

function cleanEnv(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.includes("your-project-ref") ||
    trimmed.includes("your_key_here") ||
    trimmed.includes("your_gemini_api_key_here") ||
    trimmed.includes("your_server_only_key_here")
  ) {
    return null;
  }
  return trimmed;
}

declare global {
  interface Window {
    __CAMPUS_FIND_PUBLIC_ENV__?: {
      supabaseUrl: string | null;
      supabasePublishableKey: string | null;
      appUrl: string;
    };
  }
}

export function getPublicEnvStatus(): PublicEnvStatus {
  const runtimePublic =
    typeof window !== "undefined" ? window.__CAMPUS_FIND_PUBLIC_ENV__ : undefined;

  const supabaseUrl =
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL) ??
    runtimePublic?.supabaseUrl ??
    null;
  const supabasePublishableKey =
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ??
    runtimePublic?.supabasePublishableKey ??
    null;
  const appUrl =
    cleanEnv(process.env.NEXT_PUBLIC_APP_URL) ??
    runtimePublic?.appUrl ??
    "http://localhost:3000";

  return {
    supabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
    supabaseUrl,
    supabasePublishableKey,
    appUrl,
  };
}

export function getServerEnvStatus(): ServerEnvStatus {
  const pub = getPublicEnvStatus();
  const secretKey = cleanEnv(process.env.SUPABASE_SECRET_KEY);
  const geminiKey = cleanEnv(process.env.GEMINI_API_KEY);
  const geminiModel =
    cleanEnv(process.env.GEMINI_MODEL) ?? "gemini-2.5-flash";
  const resendKey = cleanEnv(process.env.RESEND_API_KEY);
  const resendFrom = cleanEnv(process.env.RESEND_FROM_EMAIL);

  return {
    ...pub,
    supabaseSecretConfigured: Boolean(pub.supabaseUrl && secretKey),
    geminiConfigured: Boolean(geminiKey),
    geminiModel,
    resendConfigured: Boolean(resendKey && resendFrom),
  };
}

export function getServerSecrets() {
  return {
    supabaseUrl: cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL),
    supabasePublishableKey: cleanEnv(
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ),
    supabaseSecretKey: cleanEnv(process.env.SUPABASE_SECRET_KEY),
    geminiApiKey: cleanEnv(process.env.GEMINI_API_KEY),
    geminiModel: cleanEnv(process.env.GEMINI_MODEL) ?? "gemini-2.5-flash",
    resendApiKey: cleanEnv(process.env.RESEND_API_KEY),
    resendFromEmail: cleanEnv(process.env.RESEND_FROM_EMAIL),
  };
}
