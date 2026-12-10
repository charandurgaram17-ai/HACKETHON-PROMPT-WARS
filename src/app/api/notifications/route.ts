import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient, getCurrentUserWithProfile } from "@/lib/supabase/server";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

const markReadSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  try {
    const { user, supabaseConfigured } = await getCurrentUserWithProfile();
    if (!supabaseConfigured) {
      return NextResponse.json({ error: "Database not configured." }, { status: 503 });
    }
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase!
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json(
        { error: "Unable to load notifications." },
        { status: 500 }
      );
    }

    const notifications = data ?? [];
    const unreadCount = notifications.filter((n) => !n.is_read).length;

    return NextResponse.json({ notifications, unreadCount });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Failed to load notifications.") },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = markReadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();

    if (parsed.data.markAll) {
      await supabase!
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      return NextResponse.json({ success: true });
    }

    if (parsed.data.notificationId) {
      await supabase!
        .from("notifications")
        .update({ is_read: true })
        .eq("id", parsed.data.notificationId)
        .eq("user_id", user.id);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Specify notificationId or markAll." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to update notification.") },
      { status: 500 }
    );
  }
}
