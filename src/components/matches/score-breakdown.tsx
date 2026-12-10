import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getConfidenceTier } from "@/lib/matching/scorer";
import type { ScoreBreakdown } from "@/types/database";

const FACTOR_LABELS: Array<{
  key: keyof Omit<ScoreBreakdown, "weightsUsed">;
  label: string;
}> = [
  { key: "visual", label: "Visual Characteristics (25%)" },
  { key: "description", label: "Description Similarity (25%)" },
  { key: "location", label: "Campus Location Proximity (20%)" },
  { key: "category", label: "Category Similarity (15%)" },
  { key: "time", label: "Time Proximity (15%)" },
];

export function MatchScoreBreakdownCard({
  totalScore,
  breakdown,
  explanation,
}: {
  totalScore: number;
  breakdown: ScoreBreakdown;
  explanation: string;
}) {
  const tier = getConfidenceTier(totalScore);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base">Explainable AI Match Breakdown</CardTitle>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {explanation}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span className="text-3xl font-extrabold text-indigo-900 dark:text-indigo-400">
            {totalScore}%
          </span>
          <div className="mt-1">
            <Badge
              variant={
                totalScore >= 75 ? "emerald" : totalScore >= 55 ? "amber" : "default"
              }
            >
              {tier}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          {FACTOR_LABELS.map((factor) => {
            const val = breakdown[factor.key];
            const weight = breakdown.weightsUsed?.[factor.key] ?? 0;
            return (
              <div key={factor.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {factor.label}
                    {weight > 0 && (
                      <span className="ml-1.5 text-slate-400">
                        (effective weight {Math.round(weight * 100)}%)
                      </span>
                    )}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {val === null ? "Unavailable (renormalized)" : `${val}%`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-700 transition-all dark:bg-indigo-500"
                    style={{ width: `${val ?? 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <Alert variant="info">
          AI-generated suggestions are not proof of ownership. Complete verification
          before collecting an item.
        </Alert>
      </CardContent>
    </Card>
  );
}
