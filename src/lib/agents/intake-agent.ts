import type { SupabaseClient } from "@supabase/supabase-js";
import {
  analyzeItemWithGemini,
  type AnalyzeItemResult,
} from "@/lib/gemini/analyzer";
import { createReportSchema, type CreateReportInput } from "@/lib/validations/report";
import { recordAgentEvent, recordAuditLog } from "@/lib/agents/events";
import { logServerEvent } from "@/lib/security/sanitize";
import type { ItemReport } from "@/types/database";

export interface IntakeResult {
  report: ItemReport;
  aiAnalysis: AnalyzeItemResult;
}

async function fetchPrimaryImageBytes(
  adminDb: SupabaseClient,
  imagePath: string | undefined
): Promise<{ data: Buffer; mimeType: string } | null> {
  if (!imagePath) return null;
  try {
    const { data, error } = await adminDb.storage
      .from("item-images")
      .download(imagePath);

    if (error || !data) {
      return null;
    }

    const arrayBuffer = await data.arrayBuffer();
    const mimeType = data.type || "image/jpeg";
    return {
      data: Buffer.from(arrayBuffer),
      mimeType,
    };
  } catch {
    return null;
  }
}

export async function runIntakeAgent(
  adminDb: SupabaseClient,
  reporterId: string,
  rawInput: CreateReportInput
): Promise<IntakeResult> {
  const parsed = createReportSchema.parse(rawInput);

  // Verify image paths strictly belong to the authenticated reporter's folder
  const safeImagePaths = parsed.imagePaths.filter((p) =>
    p.startsWith(`${reporterId}/`)
  );

  // Guard against accidental duplicate submissions within the last 5 minutes
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data: recentDuplicate } = await adminDb
    .from("item_reports")
    .select("id")
    .eq("reporter_id", reporterId)
    .eq("report_type", parsed.reportType)
    .eq("title", parsed.title)
    .eq("location_zone", parsed.locationZone)
    .neq("status", "REMOVED")
    .gte("created_at", fiveMinutesAgo)
    .limit(1);

  if (recentDuplicate && recentDuplicate.length > 0) {
    throw new Error(
      "DUPLICATE_REPORT: A matching report with this title and location was already submitted just now."
    );
  }

  // 1. Insert public report record
  const { data: insertedReport, error: reportError } = await adminDb
    .from("item_reports")
    .insert({
      reporter_id: reporterId,
      report_type: parsed.reportType,
      title: parsed.title,
      category: parsed.category,
      public_description: parsed.publicDescription,
      brand: parsed.brand || null,
      colour: parsed.colour || null,
      visible_features: parsed.visibleFeatures || null,
      location_zone: parsed.locationZone,
      additional_location: parsed.additionalLocation || null,
      occurred_at: new Date(parsed.occurredAt).toISOString(),
      image_paths: safeImagePaths,
      ai_processing_status: "PROCESSING",
      status: "OPEN",
    })
    .select("*")
    .single();

  if (reportError || !insertedReport) {
    logServerEvent("ERROR", "IntakeAgent failed to insert report", {
      reportType: parsed.reportType,
    });
    throw new Error("Could not save item report. Please try again.");
  }

  const report = insertedReport as ItemReport;

  // 2. Store private verification notes separately with strict RLS
  const { error: privateError } = await adminDb
    .from("report_private_details")
    .insert({
      report_id: report.id,
      owner_id: reporterId,
      private_verification_notes: parsed.privateVerificationNotes,
    });

  if (privateError) {
    // Clean up orphaned report if private note persistence fails
    await adminDb.from("item_reports").delete().eq("id", report.id);
    throw new Error("Could not store private verification notes safely.");
  }

  await recordAgentEvent(adminDb, {
    reportId: report.id,
    agentName: "IntakeAgent",
    stage: "INTAKE",
    status: "COMPLETED",
    summary: `Validated ${parsed.reportType.toLowerCase()} report "${parsed.title}" (${parsed.category}) and isolated private ownership details.`,
    metadata: {
      reportType: parsed.reportType,
      category: parsed.category,
      hasImages: safeImagePaths.length > 0,
    },
  });

  await recordAuditLog(adminDb, {
    actorId: reporterId,
    action: `REPORT_CREATED_${parsed.reportType}`,
    entityType: "item_report",
    entityId: report.id,
    metadata: { category: parsed.category, locationZone: parsed.locationZone },
  });

  // 3. Image & description analysis (only if not already processed)
  const imageBytes = await fetchPrimaryImageBytes(adminDb, safeImagePaths[0]);
  const aiAnalysis = await analyzeItemWithGemini({
    title: report.title,
    category: report.category,
    description: report.public_description,
    brand: report.brand,
    colour: report.colour,
    visibleFeatures: report.visible_features,
    imageBytes,
  });

  const nextAiStatus = aiAnalysis.usedGemini ? "COMPLETED" : "FALLBACK";

  const { data: updatedReport } = await adminDb
    .from("item_reports")
    .update({
      ai_attributes: aiAnalysis.attributes,
      ai_processing_status: nextAiStatus,
    })
    .eq("id", report.id)
    .select("*")
    .single();

  await recordAgentEvent(adminDb, {
    reportId: report.id,
    agentName: "ImageAnalysisAgent",
    stage: "IMAGE_ANALYSIS",
    status: aiAnalysis.usedGemini ? "COMPLETED" : "FALLBACK",
    summary: aiAnalysis.usedGemini
      ? `Gemini extracted structured attributes (${aiAnalysis.attributes.primaryColor} ${aiAnalysis.attributes.itemType}, confidence ${Math.round(aiAnalysis.attributes.confidence * 100)}%).`
      : aiAnalysis.fallbackReason ??
        "Used deterministic metadata extraction fallback.",
    metadata: {
      usedGemini: aiAnalysis.usedGemini,
      confidence: aiAnalysis.attributes.confidence,
      featureCount: aiAnalysis.attributes.visibleFeatures.length,
    },
  });

  return {
    report: (updatedReport as ItemReport | null) ?? {
      ...report,
      ai_attributes: aiAnalysis.attributes,
      ai_processing_status: nextAiStatus,
    },
    aiAnalysis,
  };
}
