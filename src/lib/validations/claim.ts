import { z } from "zod";
import { CAMPUS_ZONES } from "@/types/database";

export const verificationAnswersSchema = z.object({
  distinctiveMark: z
    .string()
    .trim()
    .min(5, "Please describe a distinctive mark (at least 5 characters)")
    .max(500),
  associatedAccessory: z
    .string()
    .trim()
    .min(3, "Please describe an associated feature or accessory")
    .max(500),
  additionalDetail: z
    .string()
    .trim()
    .min(5, "Please provide an additional ownership detail")
    .max(500),
  categorySpecificAnswer: z.string().trim().max(500).optional(),
});

export const submitClaimSchema = z
  .object({
    matchId: z.string().uuid().optional().nullable(),
    foundReportId: z.string().uuid().optional().nullable(),
    answers: verificationAnswersSchema,
  })
  .refine((data) => Boolean(data.matchId || data.foundReportId), {
    message: "Either a matchId or foundReportId is required",
  });

export const reviewClaimSchema = z.object({
  decision: z.enum([
    "UNDER_REVIEW",
    "VERIFICATION_APPROVED",
    "VERIFICATION_REJECTED",
  ]),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const scheduleRecoverySchema = z.object({
  matchId: z.string().uuid(),
  pickupLocation: z.enum(CAMPUS_ZONES).or(z.string().trim().min(3).max(120)),
  pickupInstructions: z
    .string()
    .trim()
    .min(5, "Please provide clear pickup instructions")
    .max(600),
});

export const completeRecoverySchema = z.object({
  matchId: z.string().uuid(),
  recoveryStatus: z.enum(["READY_FOR_PICKUP", "RETURNED", "CANCELLED"]),
});
