import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { submitClaimSchema } from "@/lib/validations/claim";
import { orchestrateClaimSubmission } from "@/lib/agents/orchestrator";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

export async function POST(request: Request) {
  try {
    const { user } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rl = checkRateLimit(
      `claim:${getClientIdentifier(request, user.id)}`,
      10,
      60 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many claim attempts. Please wait before trying again." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const parsed = submitClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid claim answers." },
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

    let foundReportId = parsed.data.foundReportId ?? null;
    const matchId = parsed.data.matchId ?? null;

    if (matchId) {
      const { data: match } = await adminDb
        .from("matches")
        .select("id, found_report_id, lost_report_id")
        .eq("id", matchId)
        .single();
      if (!match) {
        return NextResponse.json({ error: "Match not found." }, { status: 404 });
      }
      foundReportId = match.found_report_id;
    }

    if (!foundReportId) {
      return NextResponse.json(
        { error: "Found report reference is required." },
        { status: 400 }
      );
    }

    const { data: foundReport } = await adminDb
      .from("item_reports")
      .select("id, reporter_id, title, report_type, status")
      .eq("id", foundReportId)
      .single();

    if (!foundReport || foundReport.report_type !== "FOUND") {
      return NextResponse.json(
        { error: "Found item report not found." },
        { status: 404 }
      );
    }

    if (foundReport.status === "RETURNED" || foundReport.status === "REMOVED") {
      return NextResponse.json(
        { error: "This item is no longer open for claims." },
        { status: 400 }
      );
    }

    const claim = await orchestrateClaimSubmission(adminDb, {
      claimantId: user.id,
      matchId,
      foundReportId: foundReport.id,
      foundReporterId: foundReport.reporter_id,
      foundReportTitle: foundReport.title,
      answers: parsed.data.answers,
    });

    return NextResponse.json({ claim }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to submit ownership claim.") },
      { status: 400 }
    );
  }
}
