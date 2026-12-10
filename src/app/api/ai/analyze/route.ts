import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { analyzeItemWithGemini } from "@/lib/gemini/analyzer";
import { runMatchingAgent } from "@/lib/agents/matching-agent";
import { recordAgentEvent } from "@/lib/agents/events";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { toSafeErrorMessage } from "@/lib/security/sanitize";
import type { ItemReport } from "@/types/database";

const analyzeSchema = z.object({
  reportId: z.string().uuid(),
});

export async function POST(request: Request) {
  try {
    const { user, profile } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rl = checkRateLimit(
      `ai:${getClientIdentifier(request, user.id)}`,
      10,
      15 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "AI analysis rate limit exceeded. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const parsed = analyzeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid reportId required." }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient();
    if (!adminDb) {
      return NextResponse.json(
        { error: "Server admin client not configured." },
        { status: 503 }
      );
    }

    const { data: reportData } = await adminDb
      .from("item_reports")
      .select("*")
      .eq("id", parsed.data.reportId)
      .single();

    if (!reportData) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const report = reportData as ItemReport;
    if (report.reporter_id !== user.id && profile?.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Prevent duplicate Gemini processing when already completed
    if (report.ai_processing_status === "COMPLETED" && report.ai_attributes) {
      return NextResponse.json({
        report,
        alreadyProcessed: true,
        usedGemini: report.ai_attributes.analysisMode === "gemini",
      });
    }

    let imageBytes: { data: Buffer; mimeType: string } | null = null;
    if (report.image_paths[0]) {
      const { data: imgData } = await adminDb.storage
        .from("item-images")
        .download(report.image_paths[0]);
      if (imgData) {
        imageBytes = {
          data: Buffer.from(await imgData.arrayBuffer()),
          mimeType: imgData.type || "image/jpeg",
        };
      }
    }

    const result = await analyzeItemWithGemini({
      title: report.title,
      category: report.category,
      description: report.public_description,
      brand: report.brand,
      colour: report.colour,
      visibleFeatures: report.visible_features,
      imageBytes,
    });

    const nextStatus = result.usedGemini ? "COMPLETED" : "FALLBACK";

    const { data: updated } = await adminDb
      .from("item_reports")
      .update({
        ai_attributes: result.attributes,
        ai_processing_status: nextStatus,
      })
      .eq("id", report.id)
      .select("*")
      .single();

    await recordAgentEvent(adminDb, {
      reportId: report.id,
      agentName: "ImageAnalysisAgent",
      stage: "IMAGE_ANALYSIS",
      status: nextStatus,
      summary: result.usedGemini
        ? "Completed Gemini image and description analysis."
        : result.fallbackReason ?? "Used metadata fallback.",
    });

    const updatedReport = (updated as ItemReport | null) ?? report;
    const matches = await runMatchingAgent(adminDb, updatedReport);

    return NextResponse.json({
      report: updatedReport,
      alreadyProcessed: false,
      usedGemini: result.usedGemini,
      fallbackReason: result.fallbackReason,
      matchesFoundCount: matches.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "AI analysis failed.") },
      { status: 500 }
    );
  }
}
