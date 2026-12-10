import { z } from "zod";
import { ITEM_CATEGORIES } from "@/types/database";

export const aiAttributesSchema = z.object({
  itemCategory: z.enum(ITEM_CATEGORIES).catch("Other"),
  itemType: z.string().trim().min(1).max(80),
  primaryColor: z.string().trim().min(1).max(40),
  secondaryColor: z.string().trim().max(40).nullable().optional().default(null),
  visibleFeatures: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
  material: z.string().trim().max(60).nullable().optional().default(null),
  keywords: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
  confidence: z.number().min(0).max(1),
  analysisMode: z.enum(["gemini", "fallback"]).default("gemini"),
});

export type ValidatedAiAttributes = z.infer<typeof aiAttributesSchema>;
