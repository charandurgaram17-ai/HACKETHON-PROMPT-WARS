import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeMatchScore,
  MATCH_THRESHOLDS,
  type ComputedMatchResult,
} from "@/lib/matching/scorer";
import { recordAgentEvent } from "@/lib/agents/events";
import type { ItemReport, MatchRecord } from "@/types/database";

export interface RankedMatchCandidate {
  match: MatchRecord;
  counterpartReport: ItemReport;
  computation: ComputedMatchResult;
}

export async function runMatchingAgent(
  adminDb: SupabaseClient,
  sourceReport: ItemReport
): Promise<RankedMatchCandidate[]> {
  const targetType = sourceReport.report_type === "LOST" ? "FOUND" : "LOST";

  const { data: candidates, error } = await adminDb
    .from("item_reports")
    .select("*")
    .eq("report_type", targetType)
    .in("status", ["OPEN", "MATCHED", "CLAIMED"])
    .neq("reporter_id", sourceReport.reporter_id)
    .order("occurred_at", { ascending: false })
    .limit(60);

  if (error || !candidates) {
    await recordAgentEvent(adminDb, {
      reportId: sourceReport.id,
      agentName: "MatchingAgent",
      stage: "MATCHING",
      status: "FAILED",
      summary: "Could not retrieve candidate reports for comparison.",
    });
    return [];
  }

  const candidateReports = candidates as ItemReport[];
  const createdOrUpdated: RankedMatchCandidate[] = [];

  for (const candidate of candidateReports) {
    const lostReport =
      sourceReport.report_type === "LOST" ? sourceReport : candidate;
    const foundReport =
      sourceReport.report_type === "FOUND" ? sourceReport : candidate;

    const result = computeMatchScore(lostReport, foundReport);

    if (result.totalScore < MATCH_THRESHOLDS.minimumCandidate) {
      continue;
    }

    const { data: upserted, error: upsertError } = await adminDb
      .from("matches")
      .upsert(
        {
          lost_report_id: lostReport.id,
          found_report_id: foundReport.id,
          total_score: result.totalScore,
          score_breakdown: result.breakdown,
          explanation: result.explanation,
          ai_processing_status: sourceReport.ai_processing_status,
        },
        {
          onConflict: "lost_report_id,found_report_id",
        }
      )
      .select("*")
      .single();

    if (!upsertError && upserted) {
      createdOrUpdated.push({
        match: upserted as MatchRecord,
        counterpartReport: candidate,
        computation: result,
      });
    }
  }

  createdOrUpdated.sort(
    (a, b) => b.computation.totalScore - a.computation.totalScore
  );

  if (createdOrUpdated.length > 0 && sourceReport.status === "OPEN") {
    await adminDb
      .from("item_reports")
      .update({ status: "MATCHED" })
      .eq("id", sourceReport.id);

    const matchedIds = createdOrUpdated
      .filter((c) => c.counterpartReport.status === "OPEN")
      .map((c) => c.counterpartReport.id);

    if (matchedIds.length > 0) {
      await adminDb
        .from("item_reports")
        .update({ status: "MATCHED" })
        .in("id", matchedIds);
    }
  }

  await recordAgentEvent(adminDb, {
    reportId: sourceReport.id,
    matchId: createdOrUpdated[0]?.match.id ?? null,
    agentName: "MatchingAgent",
    stage: "MATCHING",
    status: "COMPLETED",
    summary:
      createdOrUpdated.length > 0
        ? `Evaluated ${candidateReports.length} open ${targetType.toLowerCase()} reports and created ${createdOrUpdated.length} potential match(es). Top score: ${createdOrUpdated[0]?.computation.totalScore}%.`
        : `Evaluated ${candidateReports.length} open ${targetType.toLowerCase()} reports; no candidates met the ${MATCH_THRESHOLDS.minimumCandidate}% threshold yet. Report remains open.`,
    metadata: {
      evaluatedCount: candidateReports.length,
      matchCount: createdOrUpdated.length,
      topScore: createdOrUpdated[0]?.computation.totalScore ?? null,
    },
  });

  return createdOrUpdated;
}
