import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentName, AgentStage } from "@/types/database";
import { logServerEvent } from "@/lib/security/sanitize";

export interface RecordAgentEventInput {
  reportId?: string | null;
  matchId?: string | null;
  agentName: AgentName;
  stage: AgentStage;
  status: "STARTED" | "COMPLETED" | "FALLBACK" | "SKIPPED" | "FAILED";
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function recordAgentEvent(
  db: SupabaseClient,
  event: RecordAgentEventInput
): Promise<void> {
  try {
    const { error } = await db.from("agent_events").insert({
      report_id: event.reportId ?? null,
      match_id: event.matchId ?? null,
      agent_name: event.agentName,
      stage: event.stage,
      status: event.status,
      summary: event.summary,
      metadata: event.metadata ?? {},
    });

    if (error) {
      logServerEvent("WARNING", "Failed to persist agent event", {
        agent: event.agentName,
        stage: event.stage,
      });
    }
  } catch {
    logServerEvent("WARNING", "Unexpected error persisting agent event", {
      agent: event.agentName,
    });
  }
}

export async function recordAuditLog(
  db: SupabaseClient,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await db.from("audit_logs").insert({
      actor_id: entry.actorId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    });
  } catch {
    logServerEvent("WARNING", "Failed to write audit log", {
      action: entry.action,
    });
  }
}
