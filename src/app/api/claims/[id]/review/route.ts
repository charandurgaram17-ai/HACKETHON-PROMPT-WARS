import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { reviewClaimSchema } from "@/lib/validations/claim";
import { orchestrateClaimReview } from "@/lib/agents/orchestrator";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: claimId } = await context.params;
    const { user, profile } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = reviewClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid review input." },
        { status: 400 }
      );
    }

    const adminDb = createAdminSupabaseClient();
    if (!adminDb) {
      return NextResponse.json(
        { error: "Server configuration incomplete." },
        { status: 503 }
      );
    }

    const { data: claim } = await adminDb
      .from("ownership_claims")
      .select("id, match_id, found_report_id, claimant_id")
      .eq("id", claimId)
      .single();

    if (!claim) {
      return NextResponse.json({ error: "Claim not found." }, { status: 404 });
    }

    let foundReportId = claim.found_report_id;
    if (!foundReportId && claim.match_id) {
      const { data: match } = await adminDb
        .from("matches")
        .select("found_report_id")
        .eq("id", claim.match_id)
        .single();
      foundReportId = match?.found_report_id ?? null;
    }

    let isFinder = false;
    if (foundReportId) {
      const { data: foundReport } = await adminDb
        .from("item_reports")
        .select("reporter_id")
        .eq("id", foundReportId)
        .single();
      isFinder = foundReport?.reporter_id === user.id;
    }

    const isAdmin = profile?.role === "ADMIN";
    if (!isFinder && !isAdmin) {
      return NextResponse.json(
        { error: "Only the finder or an authorized administrator can review this claim." },
        { status: 403 }
      );
    }

    const updated = await orchestrateClaimReview(adminDb, {
      claimId,
      reviewerId: user.id,
      decision: parsed.data.decision,
      reviewNotes: parsed.data.reviewNotes,
    });

    return NextResponse.json({ claim: updated });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to review claim.") },
      { status: 500 }
    );
  }
}
