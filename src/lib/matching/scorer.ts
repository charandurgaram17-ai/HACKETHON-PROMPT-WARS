import type {
  AiAttributes,
  CampusZone,
  ItemCategory,
  ScoreBreakdown,
} from "@/types/database";

export interface MatchCandidateInput {
  id: string;
  title: string;
  category: ItemCategory;
  public_description: string;
  brand: string | null;
  colour: string | null;
  visible_features: string | null;
  location_zone: CampusZone;
  additional_location: string | null;
  occurred_at: string;
  ai_attributes: AiAttributes | null;
}

export type MatchConfidenceTier =
  | "Strong Potential Match"
  | "Possible Match"
  | "Low Confidence";

export interface ComputedMatchResult {
  totalScore: number;
  confidenceTier: MatchConfidenceTier;
  breakdown: ScoreBreakdown;
  explanation: string;
  sharedSignals: string[];
}

export const DEFAULT_WEIGHTS = {
  visual: 0.25,
  description: 0.25,
  category: 0.15,
  time: 0.15,
  location: 0.20,
} as const;

export const MATCH_THRESHOLDS = {
  strong: 75,
  possible: 55,
  minimumCandidate: 50,
} as const;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "near",
  "around",
  "have",
  "has",
  "had",
  "was",
  "were",
  "are",
  "been",
  "into",
  "lost",
  "found",
  "item",
  "left",
  "inside",
  "outside",
  "very",
  "some",
  "small",
  "large",
  "campus",
]);

const RELATED_CATEGORIES: Record<ItemCategory, ItemCategory[]> = {
  "ID Card": ["Wallet", "Accessories"],
  "Mobile Phone": ["Electronics", "Accessories"],
  Laptop: ["Electronics", "Bag"],
  Electronics: ["Mobile Phone", "Laptop", "Accessories"],
  Wallet: ["ID Card", "Accessories", "Bag"],
  Books: ["Bag", "Other"],
  "Water Bottle": ["Accessories", "Other"],
  Keys: ["Accessories", "Wallet"],
  Bag: ["Laptop", "Books", "Accessories"],
  Accessories: ["Wallet", "Keys", "Electronics", "ID Card"],
  Other: ["Accessories"],
};

const ADJACENT_ZONES: Record<CampusZone, CampusZone[]> = {
  "Main Block": ["Library", "Laboratory", "Auditorium", "Parking Area"],
  Library: ["Main Block", "Canteen", "Laboratory"],
  Laboratory: ["Main Block", "Library", "Parking Area"],
  Canteen: ["Library", "Hostel Common Area", "Auditorium"],
  Auditorium: ["Main Block", "Canteen", "Parking Area"],
  "Sports Area": ["Hostel Common Area", "Parking Area"],
  "Parking Area": ["Main Block", "Auditorium", "Sports Area", "Laboratory"],
  "Hostel Common Area": ["Canteen", "Sports Area"],
  Other: [],
};

const COLOR_GROUPS: Record<string, string> = {
  black: "dark",
  charcoal: "dark",
  obsidian: "dark",
  navy: "blue",
  "dark blue": "blue",
  "light blue": "blue",
  cobalt: "blue",
  sky: "blue",
  blue: "blue",
  grey: "neutral",
  gray: "neutral",
  silver: "neutral",
  white: "light",
  cream: "light",
  beige: "light",
  ivory: "light",
  red: "red",
  maroon: "red",
  crimson: "red",
  burgundy: "red",
  green: "green",
  olive: "green",
  emerald: "green",
  teal: "teal",
  cyan: "teal",
  brown: "brown",
  tan: "brown",
  leather: "brown",
  gold: "yellow",
  yellow: "yellow",
  orange: "orange",
  pink: "pink",
  purple: "purple",
  violet: "purple",
};

export function tokenizeText(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  if (union === 0) return 0;
  // Blend Jaccard and overlap coefficient so short concise descriptions still match detailed ones
  const jaccard = intersection / union;
  const overlap = intersection / Math.min(setA.size, setB.size);
  return 0.45 * jaccard + 0.55 * overlap;
}

function normalizeColor(color: string | null | undefined): string | null {
  if (!color) return null;
  const cleaned = color.toLowerCase().trim();
  return cleaned.length > 0 ? cleaned : null;
}

function compareColors(
  c1: string | null | undefined,
  c2: string | null | undefined
): number | null {
  const n1 = normalizeColor(c1);
  const n2 = normalizeColor(c2);
  if (!n1 || !n2) return null;
  if (n1 === n2 || n1.includes(n2) || n2.includes(n1)) return 100;
  const g1 = COLOR_GROUPS[n1];
  const g2 = COLOR_GROUPS[n2];
  if (g1 && g2 && g1 === g2) return 75;
  return 10;
}

export function computeVisualScore(
  lost: MatchCandidateInput,
  found: MatchCandidateInput
): { score: number | null; signals: string[] } {
  const signals: string[] = [];
  const lostPrimaryColor =
    lost.ai_attributes?.primaryColor ?? lost.colour ?? null;
  const foundPrimaryColor =
    found.ai_attributes?.primaryColor ?? found.colour ?? null;

  const colorScore = compareColors(lostPrimaryColor, foundPrimaryColor);
  if (colorScore !== null && colorScore >= 75 && lostPrimaryColor) {
    signals.push(`matching ${lostPrimaryColor.toLowerCase()} colour`);
  }

  const lostVisualTokens = [
    ...tokenizeText(lost.visible_features),
    ...tokenizeText(lost.ai_attributes?.itemType),
    ...tokenizeText(lost.ai_attributes?.material),
    ...(lost.ai_attributes?.visibleFeatures ?? []).flatMap((f) =>
      tokenizeText(f)
    ),
  ];

  const foundVisualTokens = [
    ...tokenizeText(found.visible_features),
    ...tokenizeText(found.ai_attributes?.itemType),
    ...tokenizeText(found.ai_attributes?.material),
    ...(found.ai_attributes?.visibleFeatures ?? []).flatMap((f) =>
      tokenizeText(f)
    ),
  ];

  const hasFeatureTokens =
    lostVisualTokens.length > 0 && foundVisualTokens.length > 0;

  if (colorScore === null && !hasFeatureTokens) {
    return { score: null, signals };
  }

  let featureScore: number | null = null;
  if (hasFeatureTokens) {
    const sim = jaccardSimilarity(lostVisualTokens, foundVisualTokens);
    featureScore = Math.round(sim * 100);
    if (sim >= 0.3) {
      const shared = lostVisualTokens.filter((t) =>
        foundVisualTokens.includes(t)
      );
      const uniqueShared = Array.from(new Set(shared)).slice(0, 3);
      if (uniqueShared.length > 0) {
        signals.push(`shared visual features (${uniqueShared.join(", ")})`);
      }
    }
  }

  if (colorScore !== null && featureScore !== null) {
    return {
      score: Math.round(colorScore * 0.45 + featureScore * 0.55),
      signals,
    };
  }
  return {
    score: colorScore ?? featureScore,
    signals,
  };
}

export function computeDescriptionScore(
  lost: MatchCandidateInput,
  found: MatchCandidateInput
): { score: number | null; signals: string[] } {
  const signals: string[] = [];
  const lostTokens = [
    ...tokenizeText(lost.title),
    ...tokenizeText(lost.public_description),
    ...tokenizeText(lost.brand),
    ...(lost.ai_attributes?.keywords ?? []).flatMap((k) => tokenizeText(k)),
  ];
  const foundTokens = [
    ...tokenizeText(found.title),
    ...tokenizeText(found.public_description),
    ...tokenizeText(found.brand),
    ...(found.ai_attributes?.keywords ?? []).flatMap((k) => tokenizeText(k)),
  ];

  if (lostTokens.length === 0 || foundTokens.length === 0) {
    return { score: null, signals };
  }

  let score = jaccardSimilarity(lostTokens, foundTokens) * 100;

  const lostBrand = lost.brand?.trim().toLowerCase();
  const foundBrand = found.brand?.trim().toLowerCase();
  if (lostBrand && foundBrand) {
    if (lostBrand === foundBrand) {
      score = Math.min(100, score + 18);
      signals.push(`matching brand (${lost.brand})`);
    } else {
      score = Math.max(0, score - 12);
    }
  }

  return { score: Math.round(score), signals };
}

export function computeCategoryScore(
  lostCat: ItemCategory | null | undefined,
  foundCat: ItemCategory | null | undefined
): number | null {
  if (!lostCat || !foundCat) return null;
  if (lostCat === foundCat) return 100;
  if (RELATED_CATEGORIES[lostCat]?.includes(foundCat)) return 60;
  if (lostCat === "Other" || foundCat === "Other") return 35;
  return 0;
}

export function computeTimeProximityScore(
  lostIso: string | null | undefined,
  foundIso: string | null | undefined
): { score: number | null; intervalLabel: string | null } {
  if (!lostIso || !foundIso) return { score: null, intervalLabel: null };
  const lostMs = Date.parse(lostIso);
  const foundMs = Date.parse(foundIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return { score: null, intervalLabel: null };
  }

  const diffHours = Math.abs(foundMs - lostMs) / (1000 * 60 * 60);
  // Slight penalty if item was reported found more than 48h before it was reported lost
  const foundMuchEarlier = foundMs < lostMs - 48 * 60 * 60 * 1000;

  let score: number;
  if (diffHours <= 2) score = 100;
  else if (diffHours <= 6) score = 92;
  else if (diffHours <= 24) score = 80;
  else if (diffHours <= 72) score = 62;
  else if (diffHours <= 168) score = 42;
  else if (diffHours <= 720) score = 22;
  else score = 5;

  if (foundMuchEarlier) {
    score = Math.max(5, score - 20);
  }

  const intervalLabel =
    diffHours < 1
      ? "under 1 hour"
      : diffHours < 24
        ? `${Math.round(diffHours)} hour(s)`
        : `${Math.round(diffHours / 24)} day(s)`;

  return { score, intervalLabel };
}

export function computeLocationScore(
  lostZone: CampusZone | null | undefined,
  foundZone: CampusZone | null | undefined,
  lostExtra?: string | null,
  foundExtra?: string | null
): { score: number | null; signal: string | null } {
  if (!lostZone || !foundZone) return { score: null, signal: null };

  if (lostZone === foundZone) {
    const extraSim = jaccardSimilarity(
      tokenizeText(lostExtra),
      tokenizeText(foundExtra)
    );
    const bonus = extraSim >= 0.3 ? 0 : 0;
    return {
      score: 100 + bonus,
      signal: `both reported in ${lostZone}`,
    };
  }

  if (ADJACENT_ZONES[lostZone]?.includes(foundZone)) {
    return {
      score: 65,
      signal: `nearby campus zones (${lostZone} and ${foundZone})`,
    };
  }

  if (lostZone === "Other" || foundZone === "Other") {
    return {
      score: 40,
      signal: null,
    };
  }

  return { score: 20, signal: null };
}

export function getConfidenceTier(score: number): MatchConfidenceTier {
  if (score >= MATCH_THRESHOLDS.strong) return "Strong Potential Match";
  if (score >= MATCH_THRESHOLDS.possible) return "Possible Match";
  return "Low Confidence";
}

export function computeMatchScore(
  lost: MatchCandidateInput,
  found: MatchCandidateInput
): ComputedMatchResult {
  const visual = computeVisualScore(lost, found);
  const description = computeDescriptionScore(lost, found);
  const category = computeCategoryScore(lost.category, found.category);
  const time = computeTimeProximityScore(lost.occurred_at, found.occurred_at);
  const location = computeLocationScore(
    lost.location_zone,
    found.location_zone,
    lost.additional_location,
    found.additional_location
  );

  const components: Array<{
    key: keyof typeof DEFAULT_WEIGHTS;
    score: number | null;
    baseWeight: number;
  }> = [
    { key: "visual", score: visual.score, baseWeight: DEFAULT_WEIGHTS.visual },
    {
      key: "description",
      score: description.score,
      baseWeight: DEFAULT_WEIGHTS.description,
    },
    { key: "category", score: category, baseWeight: DEFAULT_WEIGHTS.category },
    { key: "time", score: time.score, baseWeight: DEFAULT_WEIGHTS.time },
    {
      key: "location",
      score: location.score,
      baseWeight: DEFAULT_WEIGHTS.location,
    },
  ];

  const availableWeightSum = components.reduce(
    (sum, item) => (item.score !== null ? sum + item.baseWeight : sum),
    0
  );

  const weightsUsed = {
    visual: 0,
    description: 0,
    category: 0,
    time: 0,
    location: 0,
  };

  let weightedTotal = 0;
  if (availableWeightSum > 0) {
    for (const item of components) {
      if (item.score !== null) {
        const normalizedWeight = Number(
          (item.baseWeight / availableWeightSum).toFixed(4)
        );
        weightsUsed[item.key] = normalizedWeight;
        weightedTotal += item.score * normalizedWeight;
      }
    }
  }

  const totalScore = Number(Math.min(100, Math.max(0, weightedTotal)).toFixed(2));
  const confidenceTier = getConfidenceTier(totalScore);

  const sharedSignals: string[] = [];
  if (category === 100) {
    sharedSignals.push(`same category (${lost.category})`);
  } else if (category !== null && category >= 60) {
    sharedSignals.push(`related categories (${lost.category} / ${found.category})`);
  }
  sharedSignals.push(...visual.signals, ...description.signals);
  if (location.signal) sharedSignals.push(location.signal);
  if (time.score !== null && time.score >= 70 && time.intervalLabel) {
    sharedSignals.push(`reported within ${time.intervalLabel}`);
  }

  const explanation =
    sharedSignals.length > 0
      ? `${confidenceTier} (${totalScore}%) detected based on ${sharedSignals.join(", ")}.`
      : `${confidenceTier} (${totalScore}%) computed from available report metadata.`;

  return {
    totalScore,
    confidenceTier,
    breakdown: {
      visual: visual.score,
      description: description.score,
      category,
      time: time.score,
      location: location.score,
      weightsUsed,
    },
    explanation,
    sharedSignals,
  };
}
