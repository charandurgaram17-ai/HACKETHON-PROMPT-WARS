"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { ClaimForm } from "@/components/claims/claim-form";
import { AgentTimeline } from "@/components/matches/agent-timeline";
import { MatchScoreBreakdownCard } from "@/components/matches/score-breakdown";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/form-controls";
import { formatStatusLabel } from "@/lib/utils/cn";
import {
  CAMPUS_ZONES,
  type AgentEvent,
  type ItemReport,
  type MatchRecord,
  type OwnershipClaim,
  type RecoveryRecord,
} from "@/types/database";

type ReportWithImages = ItemReport & { signedImageUrls: string[] };

interface MatchDetailPayload {
  match: MatchRecord;
  lostReport: ReportWithImages;
  foundReport: ReportWithImages;
  finderPrivateNotes: string | null;
  claims: OwnershipClaim[];
  recoveryRecord: RecoveryRecord | null;
  agentEvents: AgentEvent[];
  viewerRole: {
    isAdmin: boolean;
    isLostOwner: boolean;
    isFoundOwner: boolean;
    isClaimant: boolean;
  };
}

export default function MatchDetailPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;

  const [data, setData] = useState<MatchDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Recovery form state
  const [pickupLocation, setPickupLocation] = useState<string>("Main Block");
  const [pickupInstructions, setPickupInstructions] = useState("");

  const loadMatch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Unable to load match details.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error loading match details.");
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void loadMatch();
  }, [loadMatch]);

  async function handleReview(
    claimId: string,
    decision: "UNDER_REVIEW" | "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED"
  ) {
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/claims/${claimId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Review failed.");
      } else {
        setActionMsg(`Claim updated to ${formatStatusLabel(decision)}.`);
        await loadMatch();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleScheduleRecovery(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "schedule",
          matchId,
          pickupLocation,
          pickupInstructions,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not schedule pickup.");
      } else {
        setActionMsg("Pickup scheduled and participants notified.");
        await loadMatch();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteRecovery(status: "RETURNED" | "CANCELLED") {
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete",
          matchId,
          recoveryStatus: status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not update recovery status.");
      } else {
        setActionMsg(`Recovery status updated to ${formatStatusLabel(status)}.`);
        await loadMatch();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading match workspace...</p>;
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Alert variant="error">{error || "Match not found."}</Alert>
        <Link href="/matches">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Matches
          </Button>
        </Link>
      </div>
    );
  }

  const {
    match,
    lostReport,
    foundReport,
    finderPrivateNotes,
    claims,
    recoveryRecord,
    agentEvents,
    viewerRole,
  } = data;

  const canReview = viewerRole.isFoundOwner || viewerRole.isAdmin;
  const hasApprovedClaim = claims.some(
    (c) => c.review_status === "VERIFICATION_APPROVED"
  );
  const alreadyClaimedByViewer =
    viewerRole.isLostOwner &&
    claims.some((c) => c.claimant_id === lostReport.reporter_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Matches
        </Link>
        <Badge variant="indigo">Status: {formatStatusLabel(match.status)}</Badge>
      </div>

      {actionMsg && <Alert variant="success">{actionMsg}</Alert>}

      {/* Explainable Score Breakdown */}
      <MatchScoreBreakdownCard
        totalScore={match.total_score}
        breakdown={match.score_breakdown}
        explanation={match.explanation}
      />

      {/* Side-by-side Lost vs Found Reports */}
      <div className="grid gap-6 md:grid-cols-2">
        {[
          { label: "Lost Report", item: lostReport, badge: "indigo" as const },
          { label: "Found Report", item: foundReport, badge: "teal" as const },
        ].map(({ label, item, badge }) => (
          <Card key={item.id}>
            <CardHeader>
              <Badge variant={badge}>{label}</Badge>
              <CardTitle className="mt-2 text-lg">{item.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {item.signedImageUrls[0] && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={item.signedImageUrls[0]}
                  alt={item.title}
                  className="h-48 w-full rounded-xl bg-slate-100 object-contain dark:bg-slate-950"
                />
              )}
              <p className="text-slate-600 dark:text-slate-300">
                {item.public_description}
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950">
                <div>
                  <span className="text-slate-500">Category:</span>{" "}
                  <strong>{item.category}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Zone:</span>{" "}
                  <strong>{item.location_zone}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Colour:</span>{" "}
                  <strong>{item.colour || "Unspecified"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Brand:</span>{" "}
                  <strong>{item.brand || "Unspecified"}</strong>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Claimant Submission Form */}
      {viewerRole.isLostOwner &&
        !viewerRole.isFoundOwner &&
        !alreadyClaimedByViewer &&
        match.status !== "RETURNED" && (
          <ClaimForm
            category={foundReport.category}
            matchId={match.id}
            foundReportId={foundReport.id}
            onSubmitted={loadMatch}
          />
        )}

      {/* Finder / Admin Verification Review Section */}
      {canReview && (
        <Card className="border-violet-200 dark:border-violet-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-violet-700 dark:text-violet-400" />
              Authorized Ownership Verification Review
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {finderPrivateNotes && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                  <Lock className="h-3.5 w-3.5" />
                  Finder&apos;s Private Verification Observations (Hidden from Claimant)
                </p>
                <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">
                  {finderPrivateNotes}
                </p>
              </div>
            )}

            {claims.length === 0 ? (
              <p className="text-sm text-slate-500">
                No ownership claim has been submitted for this match yet.
              </p>
            ) : (
              <div className="space-y-4">
                {claims.map((claim) => (
                  <div
                    key={claim.id}
                    className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="indigo">
                        {formatStatusLabel(claim.review_status)}
                      </Badge>
                      <span className="text-xs text-slate-500">
                        Submitted {new Date(claim.created_at).toLocaleString()}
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
                      {claim.verification_answers.categorySpecificAnswer && (
                        <div>
                          <dt className="text-xs text-slate-500">
                            Category-Specific Answer
                          </dt>
                          <dd className="font-medium">
                            {claim.verification_answers.categorySpecificAnswer}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {claim.review_status !== "VERIFICATION_APPROVED" &&
                      claim.review_status !== "VERIFICATION_REJECTED" && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="accent"
                            disabled={busy}
                            onClick={() =>
                              handleReview(claim.id, "VERIFICATION_APPROVED")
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
                              handleReview(claim.id, "VERIFICATION_REJECTED")
                            }
                          >
                            <XCircle className="h-4 w-4" />
                            Reject Claim
                          </Button>
                        </div>
                      )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Claimant Status View */}
      {!canReview && claims.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your Verification Claim Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {claims.map((c) => (
              <div key={c.id} className="flex items-center justify-between">
                <span>Submitted {new Date(c.created_at).toLocaleDateString()}</span>
                <Badge
                  variant={
                    c.review_status === "VERIFICATION_APPROVED"
                      ? "emerald"
                      : c.review_status === "VERIFICATION_REJECTED"
                        ? "rose"
                        : "amber"
                  }
                >
                  {formatStatusLabel(c.review_status)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Recovery Coordination */}
      {(hasApprovedClaim || recoveryRecord) && (
        <Card className="border-emerald-200 dark:border-emerald-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PackageCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
              Safe Campus Recovery Coordination
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {recoveryRecord ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
                  <div>
                    <p className="flex items-center gap-1.5 font-semibold text-emerald-950 dark:text-emerald-200">
                      <MapPin className="h-4 w-4" />
                      Pickup Location: {recoveryRecord.pickup_location}
                    </p>
                    <p className="mt-1 text-emerald-900 dark:text-emerald-300">
                      {recoveryRecord.pickup_instructions}
                    </p>
                  </div>
                  <Badge variant="emerald">
                    {formatStatusLabel(recoveryRecord.recovery_status)}
                  </Badge>
                </div>

                {canReview && recoveryRecord.recovery_status !== "RETURNED" && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="accent"
                      size="sm"
                      disabled={busy}
                      onClick={() => handleCompleteRecovery("RETURNED")}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm Item Returned &amp; Close Reports
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              canReview && (
                <form onSubmit={handleScheduleRecovery} className="space-y-4">
                  <div>
                    <Label htmlFor="pickupLocation">Public Campus Pickup Zone</Label>
                    <Select
                      id="pickupLocation"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      className="mt-1.5"
                    >
                      {CAMPUS_ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="pickupInstructions">Pickup Instructions</Label>
                    <Textarea
                      id="pickupInstructions"
                      required
                      value={pickupInstructions}
                      onChange={(e) => setPickupInstructions(e.target.value)}
                      placeholder="e.g., Collect from Main Block Student Help Desk between 10 AM and 4 PM with campus ID."
                      className="mt-1.5"
                    />
                  </div>
                  <Button type="submit" variant="accent" disabled={busy}>
                    <PackageCheck className="h-4 w-4" />
                    {busy ? "Scheduling..." : "Publish Pickup Instructions"}
                  </Button>
                </form>
              )
            )}
          </CardContent>
        </Card>
      )}

      {/* Real Multi-Agent Timeline */}
      <AgentTimeline events={agentEvents} />
    </div>
  );
}
