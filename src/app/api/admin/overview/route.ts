import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { toSafeErrorMessage } from "@/lib/security/sanitize";

export async function GET() {
  try {
    const { user, profile } = await getCurrentUserWithProfile();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (profile?.role !== "ADMIN") {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }

    const adminDb = createAdminSupabaseClient();
    if (!adminDb) {
      return NextResponse.json(
        { error: "Server configuration incomplete." },
        { status: 503 }
      );
    }

    const [
      { data: reports },
      { data: matches },
      { data: claims },
      { data: users },
      { data: recoveryRecords },
      { data: auditLogs },
    ] = await Promise.all([
      adminDb.from("item_reports").select("*").order("created_at", { ascending: false }).limit(100),
      adminDb.from("matches").select("*").order("created_at", { ascending: false }).limit(100),
      adminDb.from("ownership_claims").select("*").order("created_at", { ascending: false }).limit(100),
      adminDb.from("profiles").select("id, full_name, email, role, is_sample, created_at").order("created_at", { ascending: false }).limit(100),
      adminDb.from("recovery_records").select("*").order("created_at", { ascending: false }).limit(100),
      adminDb.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
    ]);

    const allReports = reports ?? [];
    const allMatches = matches ?? [];
    const allClaims = claims ?? [];

    const stats = {
      totalLost: allReports.filter((r) => r.report_type === "LOST" && r.status !== "REMOVED").length,
      totalFound: allReports.filter((r) => r.report_type === "FOUND" && r.status !== "REMOVED").length,
      potentialMatches: allMatches.filter((m) => m.status !== "CLOSED").length,
      pendingClaims: allClaims.filter((c) => c.review_status === "CLAIM_SUBMITTED" || c.review_status === "UNDER_REVIEW").length,
      returnedItems: allReports.filter((r) => r.status === "RETURNED").length,
    };

    return NextResponse.json({
      stats,
      reports: allReports,
      matches: allMatches,
      claims: allClaims,
      users: users ?? [],
      recoveryRecords: recoveryRecords ?? [],
      auditLogs: auditLogs ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Failed to load admin overview.") },
      { status: 500 }
    );
  }
}
