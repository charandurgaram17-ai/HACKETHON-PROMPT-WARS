import { GoogleGenAI, Type } from "@google/genai";
import { getServerSecrets } from "@/lib/env";
import { logServerEvent } from "@/lib/security/sanitize";
import { aiAttributesSchema } from "@/lib/validations/ai";
import { tokenizeText } from "@/lib/matching/scorer";
import {
  ITEM_CATEGORIES,
  type AiAttributes,
  type ItemCategory,
} from "@/types/database";

export interface AnalyzeItemInput {
  title: string;
  category: ItemCategory;
  description: string;
  brand?: string | null;
  colour?: string | null;
  visibleFeatures?: string | null;
  imageBytes?: { data: Buffer; mimeType: string } | null;
}

export interface AnalyzeItemResult {
  attributes: AiAttributes;
  usedGemini: boolean;
  fallbackReason?: string;
}

const GEMINI_TIMEOUT_MS = 20_000;

export function buildFallbackAttributes(input: AnalyzeItemInput): AiAttributes {
  const tokens = Array.from(
    new Set([
      ...tokenizeText(input.title),
      ...tokenizeText(input.description),
      ...tokenizeText(input.brand),
      ...tokenizeText(input.visibleFeatures),
    ])
  ).slice(0, 12);

  const featuresList = input.visibleFeatures
    ? input.visibleFeatures
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
    : [];

  return {
    itemCategory: input.category,
    itemType: input.title.trim().slice(0, 60) || input.category,
    primaryColor: input.colour?.trim() || "Unspecified",
    secondaryColor: null,
    visibleFeatures: featuresList,
    material: null,
    keywords: tokens,
    confidence: input.colour || featuresList.length > 0 ? 0.55 : 0.4,
    analysisMode: "fallback",
  };
}

export async function analyzeItemWithGemini(
  input: AnalyzeItemInput
): Promise<AnalyzeItemResult> {
  if (typeof window !== "undefined") {
    throw new Error("analyzeItemWithGemini must only run on the server");
  }

  const { geminiApiKey, geminiModel } = getServerSecrets();

  if (!geminiApiKey) {
    return {
      attributes: buildFallbackAttributes(input),
      usedGemini: false,
      fallbackReason: "GEMINI_API_KEY is not configured; using metadata fallback matching.",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });

    const systemInstruction = [
      "You are the Campus Find Visual & Description Intelligence module.",
      "Analyze the provided lost/found item details and optional image to produce normalized matching attributes.",
      "PRIVACY & SAFETY RULES:",
      "1. NEVER perform OCR or extract personal identity numbers, student IDs, phone numbers, email addresses, QR code payloads, passwords, or financial card numbers from any image.",
      "2. Describe only general physical visual characteristics (category, object type, primary/secondary colours, visible shapes, straps, cases, stickers, material).",
      "3. Never fabricate details that are not visible or stated. Reflect uncertainty honestly via the confidence score (0.0 to 1.0).",
    ].join("\n");

    const promptText = [
      `User-selected category: ${input.category}`,
      `Item title: ${input.title}`,
      `Description: ${input.description}`,
      input.brand ? `Brand: ${input.brand}` : null,
      input.colour ? `User-noted colour: ${input.colour}` : null,
      input.visibleFeatures
        ? `User-noted visible features: ${input.visibleFeatures}`
        : null,
      "Return structured JSON describing the item for Campus Find similarity matching.",
    ]
      .filter(Boolean)
      .join("\n");

    const parts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
    > = [{ text: promptText }];

    if (input.imageBytes) {
      parts.push({
        inlineData: {
          data: input.imageBytes.data.toString("base64"),
          mimeType: input.imageBytes.mimeType,
        },
      });
    }

    const geminiPromise = ai.models.generateContent({
      model: geminiModel,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction,
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            itemCategory: {
              type: Type.STRING,
              enum: [...ITEM_CATEGORIES],
            },
            itemType: { type: Type.STRING },
            primaryColor: { type: Type.STRING },
            secondaryColor: { type: Type.STRING, nullable: true },
            visibleFeatures: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            material: { type: Type.STRING, nullable: true },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            confidence: { type: Type.NUMBER },
          },
          required: [
            "itemCategory",
            "itemType",
            "primaryColor",
            "visibleFeatures",
            "keywords",
            "confidence",
          ],
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Gemini request timed out")), GEMINI_TIMEOUT_MS);
    });

    const response = await Promise.race([geminiPromise, timeoutPromise]);
    const rawText = response.text?.trim();

    if (!rawText) {
      logServerEvent("WARNING", "Gemini returned empty response; using fallback");
      return {
        attributes: buildFallbackAttributes(input),
        usedGemini: false,
        fallbackReason: "Empty response from Gemini API.",
      };
    }

    const parsedJson = JSON.parse(rawText);
    const validated = aiAttributesSchema.safeParse({
      ...parsedJson,
      analysisMode: "gemini",
    });

    if (!validated.success) {
      logServerEvent("WARNING", "Gemini JSON failed Zod validation; using fallback");
      return {
        attributes: buildFallbackAttributes(input),
        usedGemini: false,
        fallbackReason: "Gemini output failed schema validation.",
      };
    }

    return {
      attributes: validated.data,
      usedGemini: true,
    };
  } catch (err) {
    logServerEvent("ERROR", "Gemini analysis failed; falling back to metadata matching", {
      errorMessage: err instanceof Error ? err.message : "unknown",
    });
    return {
      attributes: buildFallbackAttributes(input),
      usedGemini: false,
      fallbackReason: "Gemini service unavailable; used metadata fallback.",
    };
  }
}
