import type { SupabaseClient } from "@supabase/supabase-js";

const SIGNED_URL_TTL_SECONDS = 600; // 10 minutes short-lived URLs

export async function createSignedViewUrls(
  adminDb: SupabaseClient | null,
  paths: string[] | null | undefined
): Promise<string[]> {
  if (!adminDb || !paths || paths.length === 0) return [];

  const urls: string[] = [];
  for (const path of paths.slice(0, 3)) {
    const { data, error } = await adminDb.storage
      .from("item-images")
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

    if (!error && data?.signedUrl) {
      urls.push(data.signedUrl);
    }
  }
  return urls;
}
