import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  completeRecoverySchema,
  scheduleRecoverySchema,
} from "@/lib/validations/claim";
import {
  orchestrateCompleteRecovery,
  orchestrateScheduleRecovery,
} from "@/lib/agents/orchestrator";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

export async function POST(request: Request) {
  try {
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

    const body = await request.json();
    const action = body?.action;

    const matchId = body?.matchId as string | undefined;
    if (!matchId) {
      return NextResponse.json({ error: "matchId is required." }, { status: 400 });
    }

    const { data: match } = await adminDb
      .from("matches")
      .select("id, found_report_id")
      .eq("id", matchId)
      .single();

    if (!match) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    const { data: foundReport } = await adminDb
      .from("item_reports")
      .select("reporter_id")
      .eq("id", match.found_report_id)
      .single();

    const isFinder = foundReport?.reporter_id === user.id;
    const isAdmin = profile?.role === "ADMIN";

    if (!isFinder && !isAdmin) {
      return NextResponse.json(
        { error: "Only an administrator or the finder can manage recovery." },
        { status: 403 }
      );
    }

    if (action === "schedule") {
      const parsed = scheduleRecoverySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid pickup details." },
          { status: 400 }
        );
      }
      const record = await orchestrateScheduleRecovery(adminDb, {
        matchId: parsed.data.matchId,
        actorId: user.id,
        pickupLocation: parsed.data.pickupLocation,
        pickupInstructions: parsed.data.pickupInstructions,
      });
      return NextResponse.json({ recoveryRecord: record });
    }

    if (action === "complete") {
      const parsed = completeRecoverySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid recovery update." },
          { status: 400 }
        );
      }
      const record = await orchestrateCompleteRecovery(adminDb, {
        matchId: parsed.data.matchId,
        actorId: user.id,
        recoveryStatus: parsed.data.recoveryStatus,
      });
      return NextResponse.json({ recoveryRecord: record });
    }

    return NextResponse.json({ error: "Unsupported recovery action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Recovery operation failed.") },
      { status: 500 }
    );
  }
}
