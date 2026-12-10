import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAgentEvent, recordAuditLog } from "@/lib/agents/events";
import type {
  ItemCategory,
  OwnershipClaim,
  VerificationAnswers,
} from "@/types/database";

export interface VerificationQuestion {
  key: keyof VerificationAnswers;
  label: string;
  placeholder: string;
  required: boolean;
}

const CATEGORY_SPECIFIC_PROMPT: Partial<
  Record<ItemCategory, { label: string; placeholder: string }>
> = {
  "ID Card": {
    label: "What sticker, holder colour, or lanyard detail is attached to the card?",
    placeholder: "e.g., Blue lanyard with a tiny yellow sticker on the back sleeve",
  },
  "Mobile Phone": {
    label: "Describe the lock-screen wallpaper or protective case interior/markings.",
    placeholder: "e.g., Mountain wallpaper, matte case with slight scratch near camera",
  },
  Laptop: {
    label: "Describe any stickers, sleeve contents, or serial/asset label location.",
    placeholder: "e.g., Two coding stickers on top lid, charger inside side pouch",
  },
  Wallet: {
    label: "List 1-2 non-sensitive items inside (e.g., transit card, receipt, keychain).",
    placeholder: "e.g., Metro transit card and library bookmark inside inner slot",
  },
  Bag: {
    label: "Name one distinctive item or pocket arrangement inside the bag.",
    placeholder: "e.g., Green spiral notebook and silver USB-C hub in front pocket",
  },
  Keys: {
    label: "How many keys are on the ring and what keychain/tag is attached?",
    placeholder: "e.g., 3 silver keys with a red rubber tag",
  },
};

export function getVerificationQuestionsForCategory(
  category: ItemCategory
): VerificationQuestion[] {
  const base: VerificationQuestion[] = [
    {
      key: "distinctiveMark",
      label:
        "Describe one distinctive mark, scratch, or sticker that is not clearly visible in the public listing.",
      placeholder: "e.g., Small dent near the lower right edge or initials inside",
      required: true,
    },
    {
      key: "associatedAccessory",
      label: "What accessory, case, strap, or companion item is associated with it?",
      placeholder: "e.g., Black braided strap or transparent silicone cover",
      required: true,
    },
    {
      key: "additionalDetail",
      label:
        "Share another private detail (contents, engraving, or purchase mark) to help verify ownership.",
      placeholder: "e.g., Branded tag cut in half inside the inner pocket",
      required: true,
    },
  ];

  const extra = CATEGORY_SPECIFIC_PROMPT[category];
  if (extra) {
    base.push({
      key: "categorySpecificAnswer",
      label: extra.label,
      placeholder: extra.placeholder,
      required: false,
    });
  }

  return base;
}

export function canSubmitClaim(params: {
  claimantId: string;
  foundReporterId: string;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.claimantId === params.foundReporterId) {
    return {
      allowed: false,
      reason: "You cannot submit an ownership claim on an item you reported as found.",
    };
  }
  return { allowed: true };
}

export async function runVerificationSubmissionAgent(
  adminDb: SupabaseClient,
  params: {
    claimantId: string;
    matchId: string | null;
    foundReportId: string;
    foundReporterId: string;
    answers: VerificationAnswers;
  }
): Promise<OwnershipClaim> {
  const eligibility = canSubmitClaim({
    claimantId: params.claimantId,
    foundReporterId: params.foundReporterId,
  });
  if (!eligibility.allowed) {
    throw new Error(eligibility.reason);
  }

  // Prevent duplicate active claim by same claimant on same match/report
  let existingQuery = adminDb
    .from("ownership_claims")
    .select("id, review_status")
    .eq("claimant_id", params.claimantId)
    .in("review_status", ["CLAIM_SUBMITTED", "UNDER_REVIEW", "VERIFICATION_APPROVED"]);

  if (params.matchId) {
    existingQuery = existingQuery.eq("match_id", params.matchId);
  } else {
    existingQuery = existingQuery.eq("found_report_id", params.foundReportId);
  }

  const { data: existing } = await existingQuery.limit(1);
  if (existing && existing.length > 0) {
    throw new Error("You have already submitted an active verification claim for this item.");
  }

  const { data: claim, error } = await adminDb
    .from("ownership_claims")
    .insert({
      match_id: params.matchId,
      found_report_id: params.foundReportId,
      claimant_id: params.claimantId,
      verification_answers: params.answers,
      review_status: "CLAIM_SUBMITTED",
    })
    .select("*")
    .single();

  if (error || !claim) {
    throw new Error("Unable to submit ownership claim. Please try again.");
  }

  if (params.matchId) {
    await adminDb
      .from("matches")
      .update({ status: "CLAIM_SUBMITTED" })
      .eq("id", params.matchId);
  }

  await adminDb
    .from("item_reports")
    .update({ status: "CLAIMED" })
    .eq("id", params.foundReportId);

  await recordAgentEvent(adminDb, {
    reportId: params.foundReportId,
    matchId: params.matchId,
    agentName: "VerificationAgent",
    stage: "VERIFICATION",
    status: "COMPLETED",
    summary:
      "Collected private claimant verification responses and queued for human review (finder/admin). Private finder observations remain hidden.",
    metadata: { claimId: claim.id },
  });

  await recordAuditLog(adminDb, {
    actorId: params.claimantId,
    action: "CLAIM_SUBMITTED",
    entityType: "ownership_claim",
    entityId: claim.id,
    metadata: { matchId: params.matchId, foundReportId: params.foundReportId },
  });

  return claim as OwnershipClaim;
}

export async function runVerificationReviewAgent(
  adminDb: SupabaseClient,
  params: {
    claimId: string;
    reviewerId: string;
    decision: "UNDER_REVIEW" | "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED";
    reviewNotes?: string;
  }
): Promise<OwnershipClaim> {
  const { data: claim, error: updateError } = await adminDb
    .from("ownership_claims")
    .update({
      review_status: params.decision,
      review_notes: params.reviewNotes ?? null,
      reviewed_by: params.reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", params.claimId)
    .select("*")
    .single();

  if (updateError || !claim) {
    throw new Error("Could not update claim review status.");
  }

  const typedClaim = claim as OwnershipClaim;

  if (typedClaim.match_id) {
    await adminDb
      .from("matches")
      .update({ status: params.decision })
      .eq("id", typedClaim.match_id);
  }

  await recordAgentEvent(adminDb, {
    reportId: typedClaim.found_report_id,
    matchId: typedClaim.match_id,
    agentName: "VerificationAgent",
    stage: "VERIFICATION",
    status: "COMPLETED",
    summary: `Human reviewer updated verification status to ${params.decision}.`,
    metadata: { claimId: typedClaim.id, decision: params.decision },
  });

  await recordAuditLog(adminDb, {
    actorId: params.reviewerId,
    action: `CLAIM_${params.decision}`,
    entityType: "ownership_claim",
    entityId: typedClaim.id,
    metadata: { matchId: typedClaim.match_id },
  });

  return typedClaim;
}
