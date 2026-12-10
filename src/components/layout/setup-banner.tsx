import { Alert } from "@/components/ui/alert";

export function SetupBanner({
  supabaseConfigured,
  geminiConfigured,
}: {
  supabaseConfigured: boolean;
  geminiConfigured?: boolean;
}) {
  if (supabaseConfigured && geminiConfigured !== false) {
    return null;
  }

  return (
    <Alert
      variant="warning"
      title="Environment Setup Notice"
      className="mb-6"
    >
      {!supabaseConfigured ? (
        <span>
          Supabase credentials are not configured yet. Add{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs dark:bg-amber-900/60">
            NEXT_PUBLIC_SUPABASE_URL
          </code>
          ,{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs dark:bg-amber-900/60">
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
          </code>
          , and{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs dark:bg-amber-900/60">
            SUPABASE_SECRET_KEY
          </code>{" "}
          to <code className="font-mono text-xs">.env.local</code> (or Cloud Run secrets) to enable authentication, database storage, and live matching.
        </span>
      ) : (
        <span>
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs dark:bg-amber-900/60">
            GEMINI_API_KEY
          </code>{" "}
          is not set. Image intelligence is running in clearly labelled{" "}
          <strong>Metadata Fallback Mode</strong> using report text, categories, timestamps, and campus zones.
        </span>
      )}
    </Alert>
  );
}
