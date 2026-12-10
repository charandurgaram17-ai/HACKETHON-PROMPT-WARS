"use client";

import React, { useState } from "react";
import { CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-controls";
import { getVerificationQuestionsForCategory } from "@/lib/agents/verification-agent";
import type { ItemCategory } from "@/types/database";

export function ClaimForm({
  category,
  matchId,
  foundReportId,
  onSubmitted,
}: {
  category: ItemCategory;
  matchId?: string | null;
  foundReportId: string;
  onSubmitted?: () => void;
}) {
  const questions = getVerificationQuestionsForCategory(category);
  const [answers, setAnswers] = useState<Record<string, string>>({
    distinctiveMark: "",
    associatedAccessory: "",
    additionalDetail: "",
    categorySpecificAnswer: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: matchId ?? null,
          foundReportId,
          answers: {
            distinctiveMark: answers.distinctiveMark ?? "",
            associatedAccessory: answers.associatedAccessory ?? "",
            additionalDetail: answers.additionalDetail ?? "",
            categorySpecificAnswer: answers.categorySpecificAnswer || undefined,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to submit ownership verification.");
        return;
      }

      setSubmitted(true);
      onSubmitted?.();
    } catch {
      setError("Network error while submitting verification.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <Alert variant="success" title="Ownership Claim Submitted">
        Your private verification answers have been sent to the finder and campus
        administrators for review. You will receive a notification once reviewed.
      </Alert>
    );
  }

  return (
    <Card className="border-indigo-200 dark:border-indigo-900">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
          This Might Be My Item — Ownership Verification
        </CardTitle>
        <CardDescription>
          Answer these questions privately. The finder&apos;s observations remain hidden
          until a human reviewer approves your claim.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <Alert variant="error" className="mb-4">
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {questions.map((q) => (
            <div key={q.key}>
              <Label htmlFor={`claim-${q.key}`}>
                {q.label} {q.required && "*"}
              </Label>
              <Textarea
                id={`claim-${q.key}`}
                required={q.required}
                value={answers[q.key] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))
                }
                placeholder={q.placeholder}
                className="mt-1.5 min-h-[76px]"
              />
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Reviewed only by finder or authorized admin
            </span>
            <Button type="submit" disabled={submitting}>
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Submitting Claim..." : "Submit Private Verification"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
