import Link from "next/link";
import {
  ArrowRight,
  Bell,
  FileSearch,
  FolderKanban,
  PackageCheck,
  PackagePlus,
  Search,
  Sparkles,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { formatRelativeTime, formatStatusLabel } from "@/lib/utils/cn";
import type {
  ItemReport,
  MatchRecord,
  NotificationRecord,
  RecoveryRecord,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const { user, profile, supabaseConfigured } = await getCurrentUserWithProfile();
  const adminDb = createAdminSupabaseClient();
  const db = adminDb ?? (await createServerSupabaseClient());

  let myReports: ItemReport[] = [];
  let matches: MatchRecord[] = [];
  let notifications: NotificationRecord[] = [];
  let recoveries: RecoveryRecord[] = [];

  if (supabaseConfigured && user && db) {
    const { data: reportsData } = await db
      .from("item_reports")
      .select("*")
      .eq("reporter_id", user.id)
      .neq("status", "REMOVED")
      .order("created_at", { ascending: false })
      .limit(20);

    myReports = (reportsData ?? []) as ItemReport[];
    const myReportIds = myReports.map((r) => r.id);

    if (myReportIds.length > 0) {
      const idList = myReportIds.join(",");
      const { data: matchesData } = await db
        .from("matches")
        .select("*")
        .or(`lost_report_id.in.(${idList}),found_report_id.in.(${idList})`)
        .order("created_at", { ascending: false })
        .limit(10);
      matches = (matchesData ?? []) as MatchRecord[];

      const matchIds = matches.map((m) => m.id);
      if (matchIds.length > 0) {
        const { data: recoveryData } = await db
          .from("recovery_records")
          .select("*")
          .in("match_id", matchIds)
          .order("created_at", { ascending: false })
          .limit(5);
        recoveries = (recoveryData ?? []) as RecoveryRecord[];
      }
    }

    const { data: notifData } = await db
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5);
    notifications = (notifData ?? []) as NotificationRecord[];
  }

  const lostCount = myReports.filter((r) => r.report_type === "LOST").length;
  const foundCount = myReports.filter((r) => r.report_type === "FOUND").length;
  const matchCount = matches.length;
  const returnedCount = myReports.filter((r) => r.status === "RETURNED").length;

  return (
    <div className="space-y-6">
      {params.error === "unauthorized" && (
        <Alert variant="error" title="Access Restricted">
          Administrator privileges are required to view the Admin Console.
        </Alert>
      )}

      {/* 1. Welcome Message + 2. Quick Action Buttons */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Welcome back, {profile?.full_name || user?.email || "Campus Member"}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track your lost or found submissions, review AI match breakdowns, and verify ownership safely.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link href="/report/lost">
            <Button size="sm">
              <FileSearch className="h-4 w-4" />
              Report Lost
            </Button>
          </Link>
          <Link href="/report/found">
            <Button variant="accent" size="sm">
              <PackagePlus className="h-4 w-4" />
              Report Found
            </Button>
          </Link>
          <Link href="/browse">
            <Button variant="outline" size="sm">
              <Search className="h-4 w-4" />
              Browse Items
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "My Lost Reports",
            value: lostCount,
            icon: <FileSearch className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />,
          },
          {
            label: "My Found Reports",
            value: foundCount,
            icon: <PackagePlus className="h-5 w-5 text-teal-700 dark:text-teal-400" />,
          },
          {
            label: "Potential Matches",
            value: matchCount,
            icon: <Sparkles className="h-5 w-5 text-violet-700 dark:text-violet-400" />,
          },
          {
            label: "Items Successfully Returned",
            value: returnedCount,
            icon: <PackageCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />,
          },
        ].map((card) => (
          <Card key={card.label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900 dark:text-white">
                  {card.value}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                {card.icon}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 3. Recent Reports */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderKanban className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />
              Recent Reports
            </CardTitle>
            <Link
              href="/reports"
              className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {myReports.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                You haven&apos;t submitted any lost or found reports yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {myReports.slice(0, 5).map((report) => (
                  <Link
                    key={report.id}
                    href={`/reports/${report.id}`}
                    className="flex items-center justify-between py-3 transition hover:opacity-80"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {report.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {report.category} &middot; {report.location_zone} &middot;{" "}
                        {formatRelativeTime(report.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={report.report_type === "LOST" ? "indigo" : "teal"}>
                        {report.report_type}
                      </Badge>
                      <Badge>{formatStatusLabel(report.status)}</Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Potential Matches */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-violet-700 dark:text-violet-400" />
              Potential Matches
            </CardTitle>
            <Link
              href="/matches"
              className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {matches.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No potential matches yet. Our Matching Agent runs automatically on new reports.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {matches.slice(0, 5).map((m) => (
                  <Link
                    key={m.id}
                    href={`/matches/${m.id}`}
                    className="flex items-center justify-between gap-3 py-3 transition hover:opacity-80"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        Match Score: {m.total_score}%
                      </p>
                      <p className="line-clamp-1 text-xs text-slate-500">
                        {m.explanation}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant={m.total_score >= 75 ? "emerald" : "amber"}
                      >
                        {formatStatusLabel(m.status)}
                      </Badge>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 5. Recent Notifications */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              Recent Notifications
            </CardTitle>
            <Link
              href="/notifications"
              className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No notifications yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.map((n) => (
                  <div key={n.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </p>
                      <span className="text-xs text-slate-500">
                        {formatRelativeTime(n.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 6. Recovery Activity */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PackageCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Recovery Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recoveries.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No scheduled pickups or completed recoveries yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recoveries.map((rec) => (
                  <Link
                    key={rec.id}
                    href={`/matches/${rec.match_id}`}
                    className="flex items-center justify-between py-3 transition hover:opacity-80"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Pickup at {rec.pickup_location}
                      </p>
                      <p className="text-xs text-slate-500">
                        {rec.pickup_instructions}
                      </p>
                    </div>
                    <Badge
                      variant={
                        rec.recovery_status === "RETURNED" ? "emerald" : "indigo"
                      }
                    >
                      {formatStatusLabel(rec.recovery_status)}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
