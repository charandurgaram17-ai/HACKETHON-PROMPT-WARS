import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { validateImageFileMeta } from "@/lib/validations/report";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

const signUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  fileType: z.string().trim().min(1),
  fileSize: z.number().int().positive(),
});

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured. Please check environment variables." },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rl = checkRateLimit(
      `upload:${getClientIdentifier(request, user.id)}`,
      20,
      15 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many upload requests. Please wait before trying again." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json();
    const parsed = signUploadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid image metadata payload." },
        { status: 400 }
      );
    }

    const validation = validateImageFileMeta({
      type: parsed.data.fileType,
      size: parsed.data.fileSize,
      name: parsed.data.fileName,
    });

    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const ext = MIME_TO_EXT[parsed.data.fileType] ?? "jpg";
    const objectPath = `${user.id}/${crypto.randomUUID()}.${ext}`;

    const adminDb = createAdminSupabaseClient();
    const storageClient = adminDb ?? supabase;

    const { data, error } = await storageClient.storage
      .from("item-images")
      .createSignedUploadUrl(objectPath);

    if (error || !data) {
      return NextResponse.json(
        { error: "Could not prepare private image upload slot." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      path: data.path,
      token: data.token,
      signedUrl: data.signedUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Upload initialization failed.") },
      { status: 500 }
    );
  }
}
