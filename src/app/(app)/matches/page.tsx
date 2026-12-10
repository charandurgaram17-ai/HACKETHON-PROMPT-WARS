"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getConfidenceTier } from "@/lib/matching/scorer";
import { formatRelativeTime, formatStatusLabel } from "@/lib/utils/cn";
import type { ItemReport, MatchRecord } from "@/types/database";

type EnrichedMatch = MatchRecord & {
  lostReport: ItemReport | null;
  foundReport: ItemReport | null;
};

export default function MatchesPage() {
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/matches", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not load matches.");
          return;
        }
        setMatches(data.matches ?? []);
      } catch {
        setError("Network error loading matches.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Potential Matches
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Ranked matches computed by the Matching Agent with full score breakdowns.
        </p>
      </div>

      <Alert variant="info">
        AI-generated suggestions are not proof of ownership. Complete verification
        before collecting an item.
      </Alert>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <p className="text-sm text-slate-500">Loading potential matches...</p>
      ) : matches.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm text-slate-500">
              No potential matches found for your reports yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {matches.map((m) => (
            <Card key={m.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        m.total_score >= 75
                          ? "emerald"
                          : m.total_score >= 55
                            ? "amber"
                            : "default"
                      }
                    >
                      {m.total_score}% &middot; {getConfidenceTier(m.total_score)}
                    </Badge>
                    <Badge variant="indigo">{formatStatusLabel(m.status)}</Badge>
                    <span className="text-xs text-slate-500">
                      {formatRelativeTime(m.created_at)}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Lost: {m.lostReport?.title ?? "Lost Report"} &harr; Found:{" "}
                    {m.foundReport?.title ?? "Found Report"}
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {m.explanation}
                  </p>
                </div>

                <Link href={`/matches/${m.id}`} className="shrink-0">
                  <Button>
                    Inspect Match
                    <ArrowRight className="h-4 w-4" />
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
