import { NextResponse } from "next/server";
import { createServerSupabaseClient, getCurrentUserWithProfile } from "@/lib/supabase/server";
import { updateProfileSchema } from "@/lib/validations/auth";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

export async function PATCH(request: Request) {
  try {
    const { user } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid name." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase!
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", user.id)
      .select("id, full_name, email, role, created_at")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "Unable to update profile." },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: data });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to update profile.") },
      { status: 500 }
    );
  }
}
