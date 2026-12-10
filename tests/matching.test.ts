import { describe, expect, it } from "vitest";
import {
  computeCategoryScore,
  computeLocationScore,
  computeMatchScore,
  computeTimeProximityScore,
  getConfidenceTier,
  type MatchCandidateInput,
} from "@/lib/matching/scorer";

const baseLost: MatchCandidateInput = {
  id: "lost-1",
  title: "Black Wildcraft Laptop Backpack",
  category: "Bag",
  public_description:
    "Black padded laptop backpack with front zip pocket and mesh bottle holder",
  brand: "Wildcraft",
  colour: "Black",
  visible_features: "Front zip pocket, grey fabric patch near top handle",
  location_zone: "Library",
  additional_location: "Second floor study table",
  occurred_at: "2026-12-01T10:00:00.000Z",
  ai_attributes: {
    itemCategory: "Bag",
    itemType: "Backpack",
    primaryColor: "Black",
    secondaryColor: "Grey",
    visibleFeatures: ["Front zip pocket", "Shoulder straps", "Mesh holder"],
    material: "Fabric",
    keywords: ["backpack", "laptop", "black", "wildcraft", "zip"],
    confidence: 0.91,
    analysisMode: "gemini",
  },
};

const baseFound: MatchCandidateInput = {
  id: "found-1",
  title: "Found Black Backpack in Library",
  category: "Bag",
  public_description:
    "Black fabric backpack with front zippered pocket and side mesh pocket",
  brand: "Wildcraft",
  colour: "Black",
  visible_features: "Grey patch near top handle, padded shoulder straps",
  location_zone: "Library",
  additional_location: "Reading desk row 4",
  occurred_at: "2026-12-01T11:15:00.000Z",
  ai_attributes: {
    itemCategory: "Bag",
    itemType: "Backpack",
    primaryColor: "Black",
    secondaryColor: "Grey",
    visibleFeatures: ["Front zip pocket", "Padded straps", "Mesh pocket"],
    material: "Fabric",
    keywords: ["backpack", "black", "wildcraft", "pocket"],
    confidence: 0.89,
    analysisMode: "gemini",
  },
};

describe("Smart Matching Algorithm", () => {
  it("computes a Strong Potential Match with full explainable breakdown", () => {
    const result = computeMatchScore(baseLost, baseFound);
    expect(result.totalScore).toBeGreaterThanOrEqual(75);
    expect(result.confidenceTier).toBe("Strong Potential Match");
    expect(result.breakdown.category).toBe(100);
    expect(result.breakdown.location).toBe(100);
    expect(result.breakdown.time).toBe(100);
    expect(result.breakdown.visual).not.toBeNull();
    expect(result.breakdown.description).not.toBeNull();
    expect(result.explanation).toContain("Strong Potential Match");
  });

  it("renormalizes weights intelligently when visual fields are unavailable", () => {
    const noVisualLost: MatchCandidateInput = {
      ...baseLost,
      colour: null,
      visible_features: null,
      ai_attributes: null,
    };
    const noVisualFound: MatchCandidateInput = {
      ...baseFound,
      colour: null,
      visible_features: null,
      ai_attributes: null,
    };

    const result = computeMatchScore(noVisualLost, noVisualFound);
    expect(result.breakdown.visual).toBeNull();
    expect(result.breakdown.weightsUsed.visual).toBe(0);
    const weightSum =
      result.breakdown.weightsUsed.description +
      result.breakdown.weightsUsed.category +
      result.breakdown.weightsUsed.time +
      result.breakdown.weightsUsed.location;
    expect(weightSum).toBeCloseTo(1, 2);
    expect(result.totalScore).toBeGreaterThan(70);
  });

  it("scores time proximity accurately across intervals", () => {
    const close = computeTimeProximityScore(
      "2026-12-01T10:00:00Z",
      "2026-12-01T11:30:00Z"
    );
    const sameDay = computeTimeProximityScore(
      "2026-12-01T10:00:00Z",
      "2026-12-01T20:00:00Z"
    );
    const weekApart = computeTimeProximityScore(
      "2026-12-01T10:00:00Z",
      "2026-12-07T10:00:00Z"
    );

    expect(close.score).toBe(100);
    expect(sameDay.score).toBe(80);
    expect(weekApart.score).toBe(42);
  });

  it("scores campus location proximity for same, adjacent, and distant zones", () => {
    expect(computeLocationScore("Library", "Library").score).toBe(100);
    expect(computeLocationScore("Library", "Main Block").score).toBe(65);
    expect(computeLocationScore("Library", "Sports Area").score).toBe(20);
    expect(computeLocationScore("Library", "Other").score).toBe(40);
  });

  it("scores related vs unrelated categories and maps confidence tiers", () => {
    expect(computeCategoryScore("Laptop", "Laptop")).toBe(100);
    expect(computeCategoryScore("Laptop", "Electronics")).toBe(60);
    expect(computeCategoryScore("Laptop", "Water Bottle")).toBe(0);

    expect(getConfidenceTier(82)).toBe("Strong Potential Match");
    expect(getConfidenceTier(62)).toBe("Possible Match");
    expect(getConfidenceTier(42)).toBe("Low Confidence");
  });
});
