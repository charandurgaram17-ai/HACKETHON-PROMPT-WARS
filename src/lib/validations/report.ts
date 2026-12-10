import { z } from "zod";
import { CAMPUS_ZONES, ITEM_CATEGORIES } from "@/types/database";

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const createReportSchema = z.object({
  reportType: z.enum(["LOST", "FOUND"]),
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(120, "Title must be 120 characters or less"),
  category: z.enum(ITEM_CATEGORIES, {
    errorMap: () => ({ message: "Please select a valid item category" }),
  }),
  publicDescription: z
    .string()
    .trim()
    .min(10, "Please provide a description of at least 10 characters")
    .max(1500, "Description must be 1500 characters or less"),
  brand: z
    .string()
    .trim()
    .max(60, "Brand must be 60 characters or less")
    .optional()
    .nullable(),
  colour: z
    .string()
    .trim()
    .max(40, "Colour must be 40 characters or less")
    .optional()
    .nullable(),
  visibleFeatures: z
    .string()
    .trim()
    .max(400, "Visible features must be 400 characters or less")
    .optional()
    .nullable(),
  locationZone: z.enum(CAMPUS_ZONES, {
    errorMap: () => ({ message: "Please select a campus location zone" }),
  }),
  additionalLocation: z
    .string()
    .trim()
    .max(200, "Additional location details must be 200 characters or less")
    .optional()
    .nullable(),
  occurredAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Please provide a valid date and time",
    })
    .refine((val) => Date.parse(val) <= Date.now() + 1000 * 60 * 15, {
      message: "Occurrence date cannot be in the future",
    }),
  privateVerificationNotes: z
    .string()
    .trim()
    .min(
      5,
      "Please provide private verification details (at least 5 characters) to help verify true ownership"
    )
    .max(1000, "Private verification notes must be 1000 characters or less"),
  imagePaths: z
    .array(z.string().trim().min(1).max(300))
    .max(3, "You can attach up to 3 images per report")
    .default([]),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export function validateImageFileMeta(file: {
  size: number;
  type: string;
  name?: string;
}): { valid: true } | { valid: false; error: string } {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      error: "Unsupported file format. Only JPG, JPEG, PNG, and WEBP images are allowed.",
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: "Selected image file is empty.",
    };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: "Image exceeds the 5 MB maximum file size limit.",
    };
  }
  return { valid: true };
}
