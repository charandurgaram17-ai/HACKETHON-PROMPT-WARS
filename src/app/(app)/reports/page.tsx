import Link from "next/link";
import { FileSearch, MapPin, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  createServerSupabaseClient,
  getCurrentUserWithProfile,
} from "@/lib/supabase/server";
import { formatRelativeTime, formatStatusLabel } from "@/lib/utils/cn";
import type { ItemReport } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function MyReportsPage() {
  const { user } = await getCurrentUserWithProfile();
  const adminDb = createAdminSupabaseClient();
  const db = adminDb ?? (await createServerSupabaseClient());

  let reports: ItemReport[] = [];
  if (user && db) {
    const { data } = await db
      .from("item_reports")
      .select("*")
      .eq("reporter_id", user.id)
      .neq("status", "REMOVED")
      .order("created_at", { ascending: false });
    reports = (data ?? []) as ItemReport[];
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            My Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            All lost and found items you have reported.
          </p>
        </div>
        <div className="flex gap-2">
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
        </div>
      </div>

      {reports.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm text-slate-500">
              You have not created any reports yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {reports.map((report) => (
            <Card key={report.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={report.report_type === "LOST" ? "indigo" : "teal"}>
                      {report.report_type}
                    </Badge>
                    <Badge>{report.category}</Badge>
                    <Badge
                      variant={
                        report.status === "RETURNED"
                          ? "emerald"
                          : report.status === "MATCHED"
                            ? "violet"
                            : "default"
                      }
                    >
                      {formatStatusLabel(report.status)}
                    </Badge>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {report.title}
                  </h2>
                  <p className="line-clamp-1 text-sm text-slate-600 dark:text-slate-400">
                    {report.public_description}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {report.location_zone} &middot; {formatRelativeTime(report.created_at)}
                  </p>
                </div>

                <Link href={`/reports/${report.id}`} className="shrink-0">
                  <Button variant="outline" size="sm">
                    Open Details
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
