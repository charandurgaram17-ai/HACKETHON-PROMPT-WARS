import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAgentEvent, recordAuditLog } from "@/lib/agents/events";
import { runNotificationAgent } from "@/lib/agents/notification-agent";
import type { MatchRecord, RecoveryRecord } from "@/types/database";

export async function runScheduleRecoveryAgent(
  adminDb: SupabaseClient,
  params: {
    matchId: string;
    actorId: string;
    pickupLocation: string;
    pickupInstructions: string;
  }
): Promise<RecoveryRecord> {
  const { data: matchData } = await adminDb
    .from("matches")
    .select("*")
    .eq("id", params.matchId)
    .single();

  if (!matchData) {
    throw new Error("Match record not found.");
  }

  const match = matchData as MatchRecord;

  const { data: recovery, error } = await adminDb
    .from("recovery_records")
    .upsert(
      {
        match_id: params.matchId,
        pickup_location: params.pickupLocation,
        pickup_instructions: params.pickupInstructions,
        recovery_status: "READY_FOR_PICKUP",
        confirmed_by: params.actorId,
      },
      { onConflict: "match_id" }
    )
    .select("*")
    .single();

  if (error || !recovery) {
    throw new Error("Could not schedule recovery pickup.");
  }

  await adminDb
    .from("matches")
    .update({ status: "READY_FOR_PICKUP" })
    .eq("id", params.matchId);

  await adminDb
    .from("item_reports")
    .update({ status: "READY_FOR_PICKUP" })
    .in("id", [match.lost_report_id, match.found_report_id]);

  // Notify claimant / lost reporter & found reporter
  const { data: reports } = await adminDb
    .from("item_reports")
    .select("id, reporter_id, title")
    .in("id", [match.lost_report_id, match.found_report_id]);

  const { data: claims } = await adminDb
    .from("ownership_claims")
    .select("claimant_id")
    .eq("match_id", match.id)
    .eq("review_status", "VERIFICATION_APPROVED");

  const notifyUserIds = new Set<string>();
  for (const r of reports ?? []) notifyUserIds.add(r.reporter_id);
  for (const c of claims ?? []) notifyUserIds.add(c.claimant_id);

  for (const userId of notifyUserIds) {
    await runNotificationAgent(adminDb, {
      userId,
      title: "Pickup Instructions Available",
      message: `Item recovery is ready at ${params.pickupLocation}. Instructions: ${params.pickupInstructions}`,
      type: "READY_FOR_PICKUP",
      relatedMatchId: match.id,
      relatedReportId: match.found_report_id,
    });
  }

  await recordAgentEvent(adminDb, {
    reportId: match.found_report_id,
    matchId: match.id,
    agentName: "RecoveryAgent",
    stage: "RECOVERY",
    status: "COMPLETED",
    summary: `Scheduled safe campus pickup at ${params.pickupLocation} and notified participants.`,
    metadata: { pickupLocation: params.pickupLocation },
  });

  await recordAuditLog(adminDb, {
    actorId: params.actorId,
    action: "RECOVERY_SCHEDULED",
    entityType: "recovery_record",
    entityId: (recovery as RecoveryRecord).id,
    metadata: { matchId: match.id, pickupLocation: params.pickupLocation },
  });

  return recovery as RecoveryRecord;
}

export async function runCompleteRecoveryAgent(
  adminDb: SupabaseClient,
  params: {
    matchId: string;
    actorId: string;
    recoveryStatus: "READY_FOR_PICKUP" | "RETURNED" | "CANCELLED";
  }
): Promise<RecoveryRecord> {
  const { data: matchData } = await adminDb
    .from("matches")
    .select("*")
    .eq("id", params.matchId)
    .single();

  if (!matchData) {
    throw new Error("Match record not found.");
  }

  const match = matchData as MatchRecord;
  const completedAt =
    params.recoveryStatus === "RETURNED" ? new Date().toISOString() : null;

  const { data: recovery, error } = await adminDb
    .from("recovery_records")
    .update({
      recovery_status: params.recoveryStatus,
      confirmed_by: params.actorId,
      completed_at: completedAt,
    })
    .eq("match_id", params.matchId)
    .select("*")
    .single();

  if (error || !recovery) {
    throw new Error("Could not update recovery confirmation.");
  }

  const nextMatchStatus =
    params.recoveryStatus === "RETURNED"
      ? "RETURNED"
      : params.recoveryStatus === "CANCELLED"
        ? "CLOSED"
        : "READY_FOR_PICKUP";

  const nextReportStatus =
    params.recoveryStatus === "RETURNED"
      ? "RETURNED"
      : params.recoveryStatus === "CANCELLED"
        ? "OPEN"
        : "READY_FOR_PICKUP";

  await adminDb
    .from("matches")
    .update({ status: nextMatchStatus })
    .eq("id", params.matchId);

  await adminDb
    .from("item_reports")
    .update({ status: nextReportStatus })
    .in("id", [match.lost_report_id, match.found_report_id]);

  if (params.recoveryStatus === "RETURNED") {
    const { data: reports } = await adminDb
      .from("item_reports")
      .select("reporter_id, title")
      .in("id", [match.lost_report_id, match.found_report_id]);

    const { data: claims } = await adminDb
      .from("ownership_claims")
      .select("claimant_id")
      .eq("match_id", match.id)
      .eq("review_status", "VERIFICATION_APPROVED");

    const userIds = new Set<string>();
    for (const r of reports ?? []) userIds.add(r.reporter_id);
    for (const c of claims ?? []) userIds.add(c.claimant_id);

    for (const userId of userIds) {
      await runNotificationAgent(adminDb, {
        userId,
        title: "Item Marked as Returned",
        message:
          "Recovery has been confirmed and the associated Campus Find reports are now closed as returned.",
        type: "ITEM_RETURNED",
        relatedMatchId: match.id,
        relatedReportId: match.found_report_id,
      });
    }
  }

  await recordAgentEvent(adminDb, {
    reportId: match.found_report_id,
    matchId: match.id,
    agentName: "RecoveryAgent",
    stage: "RECOVERY",
    status: "COMPLETED",
    summary: `Updated recovery status to ${params.recoveryStatus} and closed completed reports.`,
    metadata: { recoveryStatus: params.recoveryStatus },
  });

  await recordAuditLog(adminDb, {
    actorId: params.actorId,
    action: `RECOVERY_${params.recoveryStatus}`,
    entityType: "recovery_record",
    entityId: (recovery as RecoveryRecord).id,
    metadata: { matchId: match.id },
  });

  return recovery as RecoveryRecord;
}
