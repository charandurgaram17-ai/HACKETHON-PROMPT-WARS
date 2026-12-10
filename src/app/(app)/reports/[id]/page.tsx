"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { ClaimForm } from "@/components/claims/claim-form";
import { AgentTimeline } from "@/components/matches/agent-timeline";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelativeTime, formatStatusLabel } from "@/lib/utils/cn";
import type { AgentEvent, ItemReport, OwnershipClaim } from "@/types/database";

interface RelatedMatchSummary {
  id: string;
  total_score: number;
  status: string;
  explanation: string;
  created_at: string;
}

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const reportId = params.id;

  const [report, setReport] = useState<ItemReport | null>(null);
  const [signedUrls, setSignedUrls] = useState<string[]>([]);
  const [privateNotes, setPrivateNotes] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [claims, setClaims] = useState<OwnershipClaim[]>([]);
  const [relatedMatches, setRelatedMatches] = useState<RelatedMatchSummary[]>([]);
  const [agentEvents, setAgentEvents] = useState<AgentEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${reportId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load report.");
        return;
      }
      setReport(data.report);
      setSignedUrls(data.signedImageUrls ?? []);
      setPrivateNotes(data.privateVerificationNotes ?? null);
      setIsOwner(Boolean(data.isOwner));
      setIsAdmin(Boolean(data.isAdmin));
      setClaims(data.claims ?? []);
      setRelatedMatches(data.relatedMatches ?? []);
      setAgentEvents(data.agentEvents ?? []);
    } catch {
      setError("Network error loading report details.");
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  async function handleRetryAi() {
    if (!report) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId: report.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "AI analysis retry failed.");
      } else {
        setActionMsg(
          data.alreadyProcessed
            ? "AI attributes were already processed."
            : `Analysis complete (${data.usedGemini ? "Gemini AI" : "Metadata Fallback"}). Found ${data.matchesFoundCount ?? 0} candidate match(es).`
        );
        await loadReport();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseReport() {
    if (!report) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CLOSED" }),
      });
      if (res.ok) {
        setActionMsg("Report closed.");
        await loadReport();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewClaim(
    claimId: string,
    decision: "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED"
  ) {
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to review claim.");
      } else {
        setActionMsg(`Claim updated to ${formatStatusLabel(decision)}.`);
        await loadReport();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading report details...</p>;
  }

  if (error || !report) {
    return (
      <div className="space-y-4">
        <Alert variant="error">{error || "Report not found."}</Alert>
        <Link href="/browse">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Browse
          </Button>
        </Link>
      </div>
    );
  }

  const canReviewClaims = isOwner || isAdmin;
  const hasExistingUserClaim = !isOwner && claims.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={isOwner ? "/reports" : "/browse"}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>

        {isOwner && report.status !== "CLOSED" && report.status !== "RETURNED" && (
          <div className="flex gap-2">
            {report.ai_processing_status !== "COMPLETED" && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRetryAi}
                disabled={busy}
              >
                <Sparkles className="h-4 w-4" />
                Run AI Analysis
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleCloseReport}
              disabled={busy}
            >
              Close Report
            </Button>
          </div>
        )}
      </div>

      {actionMsg && <Alert variant="success">{actionMsg}</Alert>}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={report.report_type === "LOST" ? "indigo" : "teal"}>
                  {report.report_type}
                </Badge>
                <Badge>{report.category}</Badge>
                <Badge variant="violet">{formatStatusLabel(report.status)}</Badge>
                {report.is_sample && <Badge variant="amber">SAMPLE DATA</Badge>}
              </div>
              <CardTitle className="mt-2 text-2xl">{report.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {signedUrls.length > 0 && (
                <div className="grid gap-3">
                  {signedUrls.map((url) => (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      key={url}
                      src={url}
                      alt={report.title}
                      className="max-h-80 w-full rounded-xl bg-slate-100 object-contain dark:bg-slate-950"
                    />
                  ))}
                  <p className="text-[11px] text-slate-400">
                    Image served via short-lived private signed URL.
                  </p>
                </div>
              )}

              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {report.public_description}
              </p>

              <dl className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-950 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">Campus Zone</dt>
                  <dd className="flex items-center gap-1 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-teal-600" />
                    {report.location_zone}
                    {report.additional_location ? ` — ${report.additional_location}` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Occurred</dt>
                  <dd className="font-medium">
                    {new Date(report.occurred_at).toLocaleString()} (
                    {formatRelativeTime(report.occurred_at)})
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Brand</dt>
                  <dd className="font-medium">{report.brand || "Not specified"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Colour</dt>
                  <dd className="font-medium">{report.colour || "Not specified"}</dd>
                </div>
                {report.visible_features && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Visible Features</dt>
                    <dd className="font-medium">{report.visible_features}</dd>
                  </div>
                )}
              </dl>

              {privateNotes && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                    <Lock className="h-3.5 w-3.5" />
                    Private Verification Notes (Hidden from public &amp; claimants)
                  </p>
                  <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">
                    {privateNotes}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Related AI Matches for Owner/Admin */}
          {relatedMatches.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-violet-700 dark:text-violet-400" />
                  Detected Potential Matches
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {relatedMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant={m.total_score >= 75 ? "emerald" : "amber"}>
                          {m.total_score}%
                        </Badge>
                        <Badge>{formatStatusLabel(m.status)}</Badge>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {m.explanation}
                      </p>
                    </div>
                    <Link href={`/matches/${m.id}`} className="shrink-0">
                      <Button size="sm" variant="outline">
                        Inspect
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Direct Claim Review for Finder / Admin on FOUND reports */}
          {canReviewClaims && report.report_type === "FOUND" && claims.length > 0 && (
            <Card className="border-violet-200 dark:border-violet-900">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-5 w-5 text-violet-700 dark:text-violet-400" />
                  Submitted Ownership Claims ({claims.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {claims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="indigo">
                        {formatStatusLabel(claim.review_status)}
                      </Badge>
                      <span className="text-xs text-slate-500">
                        {formatRelativeTime(claim.created_at)}
                      </span>
                    </div>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div>
                        <dt className="text-xs text-slate-500">Distinctive Mark</dt>
                        <dd className="font-medium">
                          {claim.verification_answers.distinctiveMark}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Associated Accessory</dt>
                        <dd className="font-medium">
                          {claim.verification_answers.associatedAccessory}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Additional Detail</dt>
                        <dd className="font-medium">
                          {claim.verification_answers.additionalDetail}
                        </dd>
                      </div>
                    </dl>
                    {claim.review_status === "CLAIM_SUBMITTED" && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="accent"
                          disabled={busy}
                          onClick={() =>
                            handleReviewClaim(claim.id, "VERIFICATION_APPROVED")
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve Ownership
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() =>
                            handleReviewClaim(claim.id, "VERIFICATION_REJECTED")
                          }
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Non-owner claimant status or submission form */}
          {!isOwner &&
            report.report_type === "FOUND" &&
            report.status !== "RETURNED" &&
            report.status !== "CLOSED" &&
            (hasExistingUserClaim ? (
              <Alert variant="info" title="Your Claim Status">
                You already submitted an ownership verification claim (status:{" "}
                <strong>
                  {formatStatusLabel(claims[0]?.review_status ?? "CLAIM_SUBMITTED")}
                </strong>
                ).
              </Alert>
            ) : (
              <ClaimForm
                category={report.category}
                foundReportId={report.id}
                onSubmitted={loadReport}
              />
            ))}
        </div>

        <div className="space-y-6 lg:col-span-5">
          {/* AI Extracted Attributes */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />
                  AI Extracted Attributes
                </span>
                <Badge
                  variant={
                    report.ai_attributes?.analysisMode === "gemini"
                      ? "indigo"
                      : "amber"
                  }
                >
                  {report.ai_attributes?.analysisMode === "gemini"
                    ? "Gemini AI"
                    : "Fallback Mode"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {report.ai_attributes ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-xs text-slate-500">Item Type</span>
                      <p className="font-semibold">{report.ai_attributes.itemType}</p>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500">Primary Colour</span>
                      <p className="font-semibold">
                        {report.ai_attributes.primaryColor}
                      </p>
                    </div>
                    {report.ai_attributes.material && (
                      <div>
                        <span className="text-xs text-slate-500">Material</span>
                        <p className="font-semibold">{report.ai_attributes.material}</p>
                      </div>
                    )}
                    <div>
                      <span className="text-xs text-slate-500">Confidence</span>
                      <p className="font-semibold">
                        {Math.round(report.ai_attributes.confidence * 100)}%
                      </p>
                    </div>
                  </div>
                  {report.ai_attributes.visibleFeatures.length > 0 && (
                    <div>
                      <span className="text-xs text-slate-500">Visible Traits</span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {report.ai_attributes.visibleFeatures.map((feat) => (
                          <Badge key={feat} variant="default">
                            {feat}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-500">AI analysis pending.</p>
              )}
            </CardContent>
          </Card>

          {/* Real Multi-Agent Timeline */}
          <AgentTimeline events={agentEvents} />
        </div>
      </div>
    </div>
  );
}
