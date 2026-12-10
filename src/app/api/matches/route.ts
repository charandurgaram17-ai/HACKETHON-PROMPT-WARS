import { NextResponse } from "next/server";
import { getCurrentUserWithProfile } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createSignedViewUrls } from "@/lib/supabase/storage";
import { toSafeErrorMessage } from "@/lib/security/sanitize";
import type { ItemReport, MatchRecord } from "@/types/database";

export async function GET() {
  try {
    const { user, profile, supabaseConfigured } = await getCurrentUserWithProfile();
    if (!supabaseConfigured) {
      return NextResponse.json({ error: "Database not configured." }, { status: 503 });
    }
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const adminDb = createAdminSupabaseClient();
    if (!adminDb) {
      return NextResponse.json(
        { error: "Server configuration missing SUPABASE_SECRET_KEY." },
        { status: 503 }
      );
    }

    const isAdmin = profile?.role === "ADMIN";

    let matchRows: MatchRecord[] = [];
    if (isAdmin) {
      const { data } = await adminDb
        .from("matches")
        .select("*")
        .order("total_score", { ascending: false })
        .limit(50);
      matchRows = (data ?? []) as MatchRecord[];
    } else {
      const { data: myReports } = await adminDb
        .from("item_reports")
        .select("id")
        .eq("reporter_id", user.id);
      const myIds = (myReports ?? []).map((r) => r.id);

      const { data: myClaims } = await adminDb
        .from("ownership_claims")
        .select("match_id")
        .eq("claimant_id", user.id)
        .not("match_id", "is", null);
      const claimedMatchIds = (myClaims ?? [])
        .map((c) => c.match_id)
        .filter(Boolean) as string[];

      if (myIds.length > 0 || claimedMatchIds.length > 0) {
        const filters: string[] = [];
        if (myIds.length > 0) {
          filters.push(`lost_report_id.in.(${myIds.join(",")})`);
          filters.push(`found_report_id.in.(${myIds.join(",")})`);
        }
        if (claimedMatchIds.length > 0) {
          filters.push(`id.in.(${claimedMatchIds.join(",")})`);
        }

        const { data } = await adminDb
          .from("matches")
          .select("*")
          .or(filters.join(","))
          .order("total_score", { ascending: false })
          .limit(50);
        matchRows = (data ?? []) as MatchRecord[];
      }
    }

    if (matchRows.length === 0) {
      return NextResponse.json({ matches: [] });
    }

    const reportIds = Array.from(
      new Set(matchRows.flatMap((m) => [m.lost_report_id, m.found_report_id]))
    );
    const { data: reportsData } = await adminDb
      .from("item_reports")
      .select("*")
      .in("id", reportIds);

    const reportMap = new Map<string, ItemReport & { signedImageUrls: string[] }>();
    for (const r of (reportsData ?? []) as ItemReport[]) {
      reportMap.set(r.id, {
        ...r,
        signedImageUrls: await createSignedViewUrls(adminDb, r.image_paths),
      });
    }

    const enriched = matchRows.map((m) => ({
      ...m,
      lostReport: reportMap.get(m.lost_report_id) ?? null,
      foundReport: reportMap.get(m.found_report_id) ?? null,
    }));

    return NextResponse.json({ matches: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: toSafeErrorMessage(err, "Unable to load matches.") },
      { status: 500 }
    );
  }
}
