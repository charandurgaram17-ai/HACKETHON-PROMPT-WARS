import { CheckCircle2, Clock, AlertTriangle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRelativeTime } from "@/lib/utils/cn";
import type { AgentEvent } from "@/types/database";

const STAGE_LABEL: Record<AgentEvent["stage"], string> = {
  INTAKE: "Intake",
  IMAGE_ANALYSIS: "Image Analysis",
  MATCHING: "Matching",
  VERIFICATION: "Verification",
  NOTIFICATION: "Notification",
  RECOVERY: "Recovery",
};

export function AgentTimeline({ events }: { events: AgentEvent[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Multi-Agent Execution Timeline
        </CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-slate-500">
            No recorded agent events for this item yet.
          </p>
        ) : (
          <ol className="relative space-y-4 border-l border-slate-200 pl-6 dark:border-slate-800">
            {events.map((ev) => {
              const icon =
                ev.status === "COMPLETED" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : ev.status === "FALLBACK" ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                ) : ev.status === "FAILED" ? (
                  <XCircle className="h-4 w-4 text-rose-600" />
                ) : (
                  <Clock className="h-4 w-4 text-indigo-600" />
                );

              return (
                <li key={ev.id} className="relative">
                  <span className="absolute -left-[33px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white ring-2 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                    {icon}
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ev.agent_name}
                      </span>
                      <Badge variant="indigo">{STAGE_LABEL[ev.stage]}</Badge>
                      <Badge
                        variant={
                          ev.status === "COMPLETED"
                            ? "emerald"
                            : ev.status === "FALLBACK"
                              ? "amber"
                              : ev.status === "FAILED"
                                ? "rose"
                                : "default"
                        }
                      >
                        {ev.status}
                      </Badge>
                    </div>
                    <span className="text-xs text-slate-500">
                      {formatRelativeTime(ev.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {ev.summary}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
