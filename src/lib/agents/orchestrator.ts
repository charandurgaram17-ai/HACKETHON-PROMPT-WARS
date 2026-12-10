import type { SupabaseClient } from "@supabase/supabase-js";
import { runIntakeAgent } from "@/lib/agents/intake-agent";
import { runMatchingAgent, type RankedMatchCandidate } from "@/lib/agents/matching-agent";
import { runNotificationAgent } from "@/lib/agents/notification-agent";
import {
  runVerificationReviewAgent,
  runVerificationSubmissionAgent,
} from "@/lib/agents/verification-agent";
import {
  runCompleteRecoveryAgent,
  runScheduleRecoveryAgent,
} from "@/lib/agents/recovery-agent";
import type { CreateReportInput } from "@/lib/validations/report";
import type {
  ItemReport,
  OwnershipClaim,
  RecoveryRecord,
  VerificationAnswers,
} from "@/types/database";

export interface ReportWorkflowOutput {
  report: ItemReport;
  usedGemini: boolean;
  fallbackReason?: string;
  matchesCreated: RankedMatchCandidate[];
}

/**
 * Coordinates IntakeAgent -> Gemini Image/Description Analysis ->
 * MatchingAgent -> NotificationAgent for a newly submitted report.
 */
export async function orchestrateNewReport(
  adminDb: SupabaseClient,
  reporterId: string,
  input: CreateReportInput
): Promise<ReportWorkflowOutput> {
  // Step 1 & 2: Intake + Gemini Visual/Text Analysis
  const { report, aiAnalysis } = await runIntakeAgent(adminDb, reporterId, input);

  // Step 3: Matching against opposite report type
  const matchesCreated = await runMatchingAgent(adminDb, report);

  // Step 4: Notify relevant owners of potential matches (never exposing private notes)
  if (matchesCreated.length > 0) {
    // Notify the submitter once with summary of top match
    const top = matchesCreated[0]!;
    await runNotificationAgent(adminDb, {
      userId: reporterId,
      title: `${matchesCreated.length} Potential Match${matchesCreated.length > 1 ? "es" : ""} Found`,
      message: `Campus Find detected a ${top.computation.totalScore}% ${top.computation.confidenceTier.toLowerCase()} for "${report.title}". Review the match breakdown and verify ownership before taking action.`,
      type: "POTENTIAL_MATCH",
      relatedReportId: report.id,
      relatedMatchId: top.match.id,
    });

    // Notify counterpart reporters (top 3 matches to avoid notification spam)
    const notifiedCounterparts = new Set<string>();
    for (const candidate of matchesCreated.slice(0, 3)) {
      const targetUserId = candidate.counterpartReport.reporter_id;
      if (notifiedCounterparts.has(targetUserId)) continue;
      notifiedCounterparts.add(targetUserId);

      await runNotificationAgent(adminDb, {
        userId: targetUserId,
        title: "New Potential Match Detected",
        message: `A new ${report.report_type.toLowerCase()} report ("${report.title}") scored ${candidate.computation.totalScore}% against your report "${candidate.counterpartReport.title}".`,
        type: "POTENTIAL_MATCH",
        relatedReportId: candidate.counterpartReport.id,
        relatedMatchId: candidate.match.id,
      });
    }
  }

  return {
    report,
    usedGemini: aiAnalysis.usedGemini,
    fallbackReason: aiAnalysis.fallbackReason,
    matchesCreated,
  };
}

/**
 * Coordinates Ownership Verification submission -> Notification to Finder.
 */
export async function orchestrateClaimSubmission(
  adminDb: SupabaseClient,
  params: {
    claimantId: string;
    matchId: string | null;
    foundReportId: string;
    foundReporterId: string;
    foundReportTitle: string;
    answers: VerificationAnswers;
  }
): Promise<OwnershipClaim> {
  const claim = await runVerificationSubmissionAgent(adminDb, {
    claimantId: params.claimantId,
    matchId: params.matchId,
    foundReportId: params.foundReportId,
    foundReporterId: params.foundReporterId,
    answers: params.answers,
  });

  await runNotificationAgent(adminDb, {
    userId: params.foundReporterId,
    title: "New Ownership Claim Received",
    message: `Someone submitted private verification answers for "${params.foundReportTitle}". Review their responses carefully against your private notes.`,
    type: "CLAIM_SUBMITTED",
    relatedReportId: params.foundReportId,
    relatedMatchId: params.matchId,
  });

  return claim;
}

/**
 * Coordinates human claim review -> Notification to Claimant.
 */
export async function orchestrateClaimReview(
  adminDb: SupabaseClient,
  params: {
    claimId: string;
    reviewerId: string;
    decision: "UNDER_REVIEW" | "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED";
    reviewNotes?: string;
  }
): Promise<OwnershipClaim> {
  const updated = await runVerificationReviewAgent(adminDb, params);

  const messageMap: Record<typeof params.decision, string> = {
    UNDER_REVIEW:
      "Your ownership verification claim is currently under review by the finder or campus administrator.",
    VERIFICATION_APPROVED:
      "Your ownership verification was approved! A campus administrator or finder will share safe pickup instructions shortly.",
    VERIFICATION_REJECTED:
      "Your ownership verification claim was not approved. Please double-check your report details or contact campus administration if you believe this is an error.",
  };

  await runNotificationAgent(adminDb, {
    userId: updated.claimant_id,
    title:
      params.decision === "VERIFICATION_APPROVED"
        ? "Ownership Claim Approved"
        : params.decision === "VERIFICATION_REJECTED"
          ? "Ownership Claim Rejected"
          : "Ownership Claim Under Review",
    message: messageMap[params.decision],
    type: "CLAIM_REVIEWED",
    relatedReportId: updated.found_report_id,
    relatedMatchId: updated.match_id,
  });

  return updated;
}

export async function orchestrateScheduleRecovery(
  adminDb: SupabaseClient,
  params: {
    matchId: string;
    actorId: string;
    pickupLocation: string;
    pickupInstructions: string;
  }
): Promise<RecoveryRecord> {
  return runScheduleRecoveryAgent(adminDb, params);
}

export async function orchestrateCompleteRecovery(
  adminDb: SupabaseClient,
  params: {
    matchId: string;
    actorId: string;
    recoveryStatus: "READY_FOR_PICKUP" | "RETURNED" | "CANCELLED";
  }
): Promise<RecoveryRecord> {
  return runCompleteRecoveryAgent(adminDb, params);
}
