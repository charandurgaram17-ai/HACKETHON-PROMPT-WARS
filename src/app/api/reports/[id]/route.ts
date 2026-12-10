import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient, getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createSignedViewUrls } from "@/lib/supabase/storage";
import { recordAuditLog } from "@/lib/agents/events";
import { toSafeErrorMessage } from "@/lib/security/sanitize";
import type { ItemReport } from "@/types/database";

const updateStatusSchema = z.object({
  status: z.enum(["OPEN", "CLOSED", "REMOVED"]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, profile, supabaseConfigured } = await getCurrentUserWithProfile();
    if (!supabaseConfigured) {
      return NextResponse.json({ error: "Database not configured." }, { status: 503 });
    }
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const supabase = await createServerSupabaseClient();
    const adminDb = createAdminSupabaseClient();
    const db = adminDb ?? supabase!;

    const { data: reportData, error } = await db
      .from("item_reports")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !reportData) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const report = reportData as ItemReport;
    const isOwner = report.reporter_id === user.id;
    const isAdmin = profile?.role === "ADMIN";

    if (report.status === "REMOVED" && !isOwner && !isAdmin) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const signedImageUrls = await createSignedViewUrls(adminDb, report.image_paths);

    // Private notes are ONLY returned to the owner or an authorized admin
    let privateVerificationNotes: string | null = null;
    if (isOwner || isAdmin) {
      const { data: priv } = await db
        .from("report_private_details")
        .select("private_verification_notes")
        .eq("report_id", report.id)
        .single();
      privateVerificationNotes = priv?.private_verification_notes ?? null;
    }

    const { data: agentEvents } = await db
      .from("agent_events")
      .select("*")
      .eq("report_id", report.id)
      .order("created_at", { ascending: true });

    // Surface claims for this found report: owner/admin sees all, claimant sees own
    let claims: unknown[] = [];
    if (report.report_type === "FOUND") {
      let claimsQuery = db
        .from("ownership_claims")
        .select("*")
        .eq("found_report_id", report.id)
        .order("created_at", { ascending: false });

      if (!isOwner && !isAdmin) {
        claimsQuery = claimsQuery.eq("claimant_id", user.id);
      }

      const { data: claimRows } = await claimsQuery;
      claims = claimRows ?? [];
    }

    // Related matches for owner or admin
    let relatedMatches: unknown[] = [];
    if (isOwner || isAdmin) {
      const { data: matchRows } = await db
        .from("matches")
        .select("id, total_score, status, explanation, created_at")
        .or(`lost_report_id.eq.${report.id},found_report_id.eq.${report.id}`)
        .order("total_score", { ascending: false });
      relatedMatches = matchRows ?? [];
    }

    return NextResponse.json({
      report,
      signedImageUrls,
      privateVerificationNotes,
      isOwner,
      isAdmin,
      claims,
      relatedMatches,
      agentEvents: agentEvents ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to fetch report details.") },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, profile } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = updateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient();
    const supabase = await createServerSupabaseClient();
    const db = adminDb ?? supabase!;

    const { data: existing } = await db
      .from("item_reports")
      .select("id, reporter_id")
      .eq("id", id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const isOwner = existing.reporter_id === user.id;
    const isAdmin = profile?.role === "ADMIN";

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (parsed.data.status === "REMOVED" && !isAdmin) {
      return NextResponse.json(
        { error: "Only administrators can remove reports." },
        { status: 403 }
      );
    }

    const { data: updated, error } = await db
      .from("item_reports")
      .update({ status: parsed.data.status })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !updated) {
      return NextResponse.json({ error: "Failed to update report." }, { status: 500 });
    }

    await recordAuditLog(db, {
      actorId: user.id,
      action: `REPORT_STATUS_${parsed.data.status}`,
      entityType: "item_report",
      entityId: id,
    });

    return NextResponse.json({ report: updated });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to update report.") },
      { status: 500 }
    );
  }
}
