import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createSignedViewUrls } from "@/lib/supabase/storage";
import { toSafeErrorMessage } from "@/lib/security/sanitize";
import type { ItemReport, MatchRecord } from "@/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, profile } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const adminDb = createAdminSupabaseClient();
    if (!adminDb) {
      return NextResponse.json(
        { error: "Server configuration incomplete." },
        { status: 503 }
      );
    }

    const { data: matchData } = await adminDb
      .from("matches")
      .select("*")
      .eq("id", id)
      .single();

    if (!matchData) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    const match = matchData as MatchRecord;

    const { data: reportsData } = await adminDb
      .from("item_reports")
      .select("*")
      .in("id", [match.lost_report_id, match.found_report_id]);

    const lostReport = (reportsData ?? []).find(
      (r) => r.id === match.lost_report_id
    ) as ItemReport | undefined;
    const foundReport = (reportsData ?? []).find(
      (r) => r.id === match.found_report_id
    ) as ItemReport | undefined;

    if (!lostReport || !foundReport) {
      return NextResponse.json({ error: "Associated reports not found." }, { status: 404 });
    }

    const { data: claims } = await adminDb
      .from("ownership_claims")
      .select("*")
      .eq("match_id", match.id)
      .order("created_at", { ascending: false });

    const isAdmin = profile?.role === "ADMIN";
    const isLostOwner = lostReport.reporter_id === user.id;
    const isFoundOwner = foundReport.reporter_id === user.id;
    const isClaimant = (claims ?? []).some((c) => c.claimant_id === user.id);

    if (!isAdmin && !isLostOwner && !isFoundOwner && !isClaimant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // ONLY finder or admin can see finder's private verification notes!
    let finderPrivateNotes: string | null = null;
    if (isFoundOwner || isAdmin) {
      const { data: priv } = await adminDb
        .from("report_private_details")
        .select("private_verification_notes")
        .eq("report_id", foundReport.id)
        .single();
      finderPrivateNotes = priv?.private_verification_notes ?? null;
    }

    // Filter claims so a claimant only sees their own claim, while finder/admin sees all claims on the match
    const visibleClaims =
      isFoundOwner || isAdmin
        ? claims ?? []
        : (claims ?? []).filter((c) => c.claimant_id === user.id);

    const { data: recovery } = await adminDb
      .from("recovery_records")
      .select("*")
      .eq("match_id", match.id)
      .single();

    const { data: events } = await adminDb
      .from("agent_events")
      .select("*")
      .or(`match_id.eq.${match.id},report_id.eq.${foundReport.id},report_id.eq.${lostReport.id}`)
      .order("created_at", { ascending: true });

    return NextResponse.json({
      match,
      lostReport: {
        ...lostReport,
        signedImageUrls: await createSignedViewUrls(adminDb, lostReport.image_paths),
      },
      foundReport: {
        ...foundReport,
        signedImageUrls: await createSignedViewUrls(adminDb, foundReport.image_paths),
      },
      finderPrivateNotes,
      claims: visibleClaims,
      recoveryRecord: recovery ?? null,
      agentEvents: events ?? [],
      viewerRole: {
        isAdmin,
        isLostOwner,
        isFoundOwner,
        isClaimant,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to load match details.") },
      { status: 500 }
    );
  }
}
