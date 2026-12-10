import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createSignedViewUrls } from "@/lib/supabase/storage";
import { createReportSchema } from "@/lib/validations/report";
import { orchestrateNewReport } from "@/lib/agents/orchestrator";
import { checkRateLimit, getClientIdentifier } from "@/lib/security/rate-limit";
import { logServerEvent, toSafeErrorMessage } from "@/lib/security/sanitize";
import type { ItemReport } from "@/types/database";

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Database is not configured yet." },
        { status: 503 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const url = new URL(request.url);
    const reportType = url.searchParams.get("type") ?? "FOUND";
    const category = url.searchParams.get("category");
    const locationZone = url.searchParams.get("location");
    const queryText = url.searchParams.get("q")?.trim();
    const dateFrom = url.searchParams.get("dateFrom");
    const mineOnly = url.searchParams.get("mine") === "true";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(24, Math.max(1, Number(url.searchParams.get("limit") ?? "12") || 12));
    const offset = (page - 1) * limit;

    let query = supabase
      .from("item_reports")
      .select(
        "id, reporter_id, report_type, title, category, public_description, brand, colour, visible_features, location_zone, additional_location, occurred_at, image_paths, ai_attributes, ai_processing_status, status, is_sample, created_at, updated_at",
        { count: "exact" }
      )
      .neq("status", "REMOVED")
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (mineOnly) {
      query = query.eq("reporter_id", user.id);
    } else if (reportType === "LOST" || reportType === "FOUND") {
      query = query.eq("report_type", reportType);
    }

    if (category && category !== "ALL") {
      query = query.eq("category", category);
    }

    if (locationZone && locationZone !== "ALL") {
      query = query.eq("location_zone", locationZone);
    }

    if (dateFrom) {
      const parsedDate = Date.parse(dateFrom);
      if (!Number.isNaN(parsedDate)) {
        query = query.gte("occurred_at", new Date(parsedDate).toISOString());
      }
    }

    if (queryText) {
      const safeLike = queryText.replace(/[%_]/g, "");
      query = query.or(
        `title.ilike.%${safeLike}%,public_description.ilike.%${safeLike}%,brand.ilike.%${safeLike}%`
      );
    }

    const { data, error, count } = await query;

    if (error) {
      return NextResponse.json(
        { error: "Unable to load item reports." },
        { status: 500 }
      );
    }

    const adminDb = createAdminSupabaseClient();
    const reports = (data ?? []) as ItemReport[];

    const enriched = await Promise.all(
      reports.map(async (report) => ({
        ...report,
        signedImageUrls: await createSignedViewUrls(adminDb, report.image_paths),
      }))
    );

    return NextResponse.json({
      reports: enriched,
      pagination: {
        page,
        limit,
        total: count ?? enriched.length,
        totalPages: Math.max(1, Math.ceil((count ?? enriched.length) / limit)),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Failed to retrieve reports.") },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured. Check your environment setup." },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const rl = checkRateLimit(
      `report:${getClientIdentifier(request, user.id)}`,
      10,
      60 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Report submission rate limit reached. Please wait before submitting again." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        }
      );
    }

    const rawBody = await request.json();
    const parsed = createReportSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid report input.";
      return NextResponse.json(
        { error: firstIssue, issues: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const adminDb = createAdminSupabaseClient();
    if (!adminDb) {
      return NextResponse.json(
        {
          error:
            "Server configuration incomplete: SUPABASE_SECRET_KEY is required for the matching orchestrator.",
        },
        { status: 503 }
      );
    }

    const result = await orchestrateNewReport(adminDb, user.id, parsed.data);

    logServerEvent("INFO", "Report submitted and orchestrated", {
      reportType: parsed.data.reportType,
      usedGemini: result.usedGemini,
      matchesCreated: result.matchesCreated.length,
    });

    return NextResponse.json(
      {
        report: result.report,
        usedGemini: result.usedGemini,
        fallbackReason: result.fallbackReason,
        matchesFoundCount: result.matchesCreated.length,
        topMatchId: result.matchesCreated[0]?.match.id ?? null,
      },
      { status: 201 }
    );
  } catch (err) {
    const safeMsg = toSafeErrorMessage(err, "Failed to submit report.");
    if (safeMsg.startsWith("DUPLICATE_REPORT:")) {
      return NextResponse.json(
        { error: safeMsg.replace("DUPLICATE_REPORT:", "").trim() },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: safeMsg },
      { status: 500 }
    );
  }
}
