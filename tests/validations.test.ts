import { describe, expect, it } from "vitest";
import { createReportSchema, validateImageFileMeta } from "@/lib/validations/report";
import { aiAttributesSchema } from "@/lib/validations/ai";
import { buildFallbackAttributes } from "@/lib/gemini/analyzer";

describe("Report & Image Validations", () => {
  it("accepts a valid lost item report payload", () => {
    const parsed = createReportSchema.safeParse({
      reportType: "LOST",
      title: "Blue Student ID Card",
      category: "ID Card",
      publicDescription: "University ID card inside a clear plastic holder with navy lanyard.",
      brand: null,
      colour: "Blue",
      visibleFeatures: "Silver clasp and clear sleeve",
      locationZone: "Main Block",
      additionalLocation: "Near ground floor seminar hall",
      occurredAt: new Date(Date.now() - 3600_000).toISOString(),
      privateVerificationNotes: "Tiny yellow smiley sticker on the back of sleeve",
      imagePaths: [],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects reports missing private verification notes or having future timestamps", () => {
    const missingNotes = createReportSchema.safeParse({
      reportType: "FOUND",
      title: "Black Wallet",
      category: "Wallet",
      publicDescription: "Leather bi-fold wallet found near canteen benches.",
      locationZone: "Canteen",
      occurredAt: new Date(Date.now() - 3600_000).toISOString(),
      privateVerificationNotes: "abc",
    });
    expect(missingNotes.success).toBe(false);

    const futureDate = createReportSchema.safeParse({
      reportType: "LOST",
      title: "Black Wallet",
      category: "Wallet",
      publicDescription: "Leather bi-fold wallet lost near canteen benches.",
      locationZone: "Canteen",
      occurredAt: new Date(Date.now() + 86_400_000).toISOString(),
      privateVerificationNotes: "Contains metro card inside inner slot",
    });
    expect(futureDate.success).toBe(false);
  });

  it("validates allowed image MIME types and 5 MB limit", () => {
    expect(
      validateImageFileMeta({ type: "image/jpeg", size: 1024 * 1024 }).valid
    ).toBe(true);
    expect(
      validateImageFileMeta({ type: "image/png", size: 4 * 1024 * 1024 }).valid
    ).toBe(true);
    expect(
      validateImageFileMeta({ type: "image/webp", size: 500_000 }).valid
    ).toBe(true);

    const badType = validateImageFileMeta({ type: "application/pdf", size: 1024 });
    expect(badType.valid).toBe(false);

    const tooBig = validateImageFileMeta({
      type: "image/jpeg",
      size: 6 * 1024 * 1024,
    });
    expect(tooBig.valid).toBe(false);
  });

  it("validates Gemini JSON output schema and builds safe fallback attributes", () => {
    const validAi = aiAttributesSchema.safeParse({
      itemCategory: "Bag",
      itemType: "Backpack",
      primaryColor: "Black",
      secondaryColor: "Grey",
      visibleFeatures: ["Two shoulder straps", "Front zip pocket"],
      material: "Fabric",
      keywords: ["backpack", "black"],
      confidence: 0.91,
      analysisMode: "gemini",
    });
    expect(validAi.success).toBe(true);

    const fallback = buildFallbackAttributes({
      title: "Midnight Blue Smartphone",
      category: "Mobile Phone",
      description: "Android phone in matte silicone cover",
      brand: "Samsung",
      colour: "Blue",
      visibleFeatures: "Raised camera bezel, matte case",
    });
    expect(fallback.analysisMode).toBe("fallback");
    expect(fallback.primaryColor).toBe("Blue");
    expect(fallback.visibleFeatures).toContain("Raised camera bezel");
  });
});
