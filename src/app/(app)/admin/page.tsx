"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  FolderKanban,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";
import { formatRelativeTime, formatStatusLabel } from "@/lib/utils/cn";
import type {
  AuditLog,
  ItemReport,
  MatchRecord,
  OwnershipClaim,
  Profile,
  RecoveryRecord,
} from "@/types/database";

type AdminTab = "overview" | "reports" | "matches" | "recovery" | "users" | "logs";

interface AdminOverviewData {
  stats: {
    totalLost: number;
    totalFound: number;
    potentialMatches: number;
    pendingClaims: number;
    returnedItems: number;
  };
  reports: ItemReport[];
  matches: MatchRecord[];
  claims: OwnershipClaim[];
  users: Profile[];
  recoveryRecords: RecoveryRecord[];
  auditLogs: AuditLog[];
}

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Administrator access required.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error loading admin console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function updateReportStatus(reportId: string, status: "CLOSED" | "REMOVED") {
    setActionMsg(null);
    const res = await fetch(`/api/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setActionMsg(`Report updated to ${formatStatusLabel(status)}.`);
      await loadOverview();
    }
  }

  async function reviewClaim(
    claimId: string,
    decision: "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED"
  ) {
    setActionMsg(null);
    const res = await fetch(`/api/claims/${claimId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      setActionMsg(`Claim ${formatStatusLabel(decision)}.`);
      await loadOverview();
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading Admin Console...</p>;
  }

  if (error || !data) {
    return <Alert variant="error">{error || "Access denied."}</Alert>;
  }

  const filteredReports = data.reports.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.title.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.location_zone.toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", icon: <ShieldCheck className="h-4 w-4" /> },
    { id: "reports", label: "Manage Reports", icon: <FolderKanban className="h-4 w-4" /> },
    { id: "matches", label: "Manage Matches & Claims", icon: <Sparkles className="h-4 w-4" /> },
    { id: "recovery", label: "Manage Recovery", icon: <PackageCheck className="h-4 w-4" /> },
    { id: "users", label: "Manage Users", icon: <Users className="h-4 w-4" /> },
    { id: "logs", label: "Activity Logs", icon: <Activity className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="violet">Administrator Console</Badge>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
          Campus Find Governance &amp; Recovery Operations
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Review reports, verify ownership claims, coordinate pickups, and inspect audit logs.
        </p>
      </div>

      {actionMsg && <Alert variant="success">{actionMsg}</Alert>}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs.map((t) => (
          <Button
            key={t.id}
            size="sm"
            variant={tab === t.id ? "primary" : "outline"}
            onClick={() => setTab(t.id)}
          >
            {t.icon}
            {t.label}
          </Button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Lost Reports", value: data.stats.totalLost },
            { label: "Total Found Reports", value: data.stats.totalFound },
            { label: "Potential Matches", value: data.stats.potentialMatches },
            { label: "Pending Claims", value: data.stats.pendingClaims },
            { label: "Returned Items", value: data.stats.returnedItems },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="mt-2 text-3xl font-bold text-indigo-900 dark:text-indigo-400">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-4">
          <Input
            placeholder="Search reports by title, category, or campus zone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="space-y-3">
            {filteredReports.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={r.report_type === "LOST" ? "indigo" : "teal"}>
                        {r.report_type}
                      </Badge>
                      <Badge>{r.category}</Badge>
                      <Badge variant="violet">{formatStatusLabel(r.status)}</Badge>
                      {r.is_sample && <Badge variant="amber">SAMPLE</Badge>}
                    </div>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                      {r.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.location_zone} &middot; {formatRelativeTime(r.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Link href={`/reports/${r.id}`}>
                      <Button size="sm" variant="outline">
                        Inspect
                      </Button>
                    </Link>
                    {r.status !== "CLOSED" && r.status !== "REMOVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateReportStatus(r.id, "CLOSED")}
                      >
                        Close
                      </Button>
                    )}
                    {r.status !== "REMOVED" && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => updateReportStatus(r.id, "REMOVED")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === "matches" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ownership Claims Queue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.claims.length === 0 ? (
                <p className="text-sm text-slate-500">No claims submitted yet.</p>
              ) : (
                data.claims.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1 text-sm">
                      <Badge variant="indigo">{formatStatusLabel(c.review_status)}</Badge>
                      <p className="font-medium">
                        Mark: {c.verification_answers.distinctiveMark}
                      </p>
                      <p className="text-xs text-slate-500">
                        Accessory: {c.verification_answers.associatedAccessory}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {c.match_id && (
                        <Link href={`/matches/${c.match_id}`}>
                          <Button size="sm" variant="outline">
                            Open Match
                          </Button>
                        </Link>
                      )}
                      {c.review_status === "CLAIM_SUBMITTED" && (
                        <>
                          <Button
                            size="sm"
                            variant="accent"
                            onClick={() => reviewClaim(c.id, "VERIFICATION_APPROVED")}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => reviewClaim(c.id, "VERIFICATION_REJECTED")}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">All Potential Matches</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.matches.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="emerald">{m.total_score}%</Badge>
                      <Badge>{formatStatusLabel(m.status)}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {m.explanation}
                    </p>
                  </div>
                  <Link href={`/matches/${m.id}`}>
                    <Button size="sm" variant="outline">
                      Review
                    </Button>
                  </Link>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "recovery" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Approved Claims Awaiting Pickup Setup</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.matches.filter(
                (m) =>
                  m.status === "VERIFICATION_APPROVED" &&
                  !data.recoveryRecords.some((r) => r.match_id === m.id)
              ).length === 0 ? (
                <p className="text-sm text-slate-500">
                  No verified matches awaiting pickup scheduling.
                </p>
              ) : (
                data.matches
                  .filter(
                    (m) =>
                      m.status === "VERIFICATION_APPROVED" &&
                      !data.recoveryRecords.some((r) => r.match_id === m.id)
                  )
                  .map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div>
                        <Badge variant="emerald">Verification Approved</Badge>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                          {m.explanation}
                        </p>
                      </div>
                      <Link href={`/matches/${m.id}`}>
                        <Button size="sm" variant="accent">
                          Schedule Pickup
                        </Button>
                      </Link>
                    </div>
                  ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recovery &amp; Pickup Coordination</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.recoveryRecords.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No recovery records scheduled yet. Approve a claim in Matches to schedule pickup.
                </p>
              ) : (
                data.recoveryRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold">{rec.pickup_location}</p>
                      <p className="text-xs text-slate-500">{rec.pickup_instructions}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={rec.recovery_status === "RETURNED" ? "emerald" : "indigo"}>
                        {formatStatusLabel(rec.recovery_status)}
                      </Badge>
                      <Link href={`/matches/${rec.match_id}`}>
                        <Button size="sm" variant="outline">
                          Manage
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "users" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Registered Users</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.users.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {u.full_name || "Unnamed User"}
                  </p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  {u.is_sample && <Badge variant="amber">SAMPLE</Badge>}
                  <Badge variant={u.role === "ADMIN" ? "violet" : "default"}>
                    {u.role}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "logs" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Audit &amp; Activity Logs</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.auditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded yet.</p>
            ) : (
              data.auditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-semibold">{log.action}</p>
                    <p className="text-xs text-slate-500">
                      Entity: {log.entity_type} {log.entity_id ?? ""}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatRelativeTime(log.created_at)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
