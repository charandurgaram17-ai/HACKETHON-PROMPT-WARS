import { describe, expect, it } from "vitest";
import { toSafeErrorMessage } from "@/lib/security/sanitize";
import { getPublicEnvStatus, getServerEnvStatus } from "@/lib/env";
import {
  orchestrateClaimReview,
  orchestrateClaimSubmission,
  orchestrateCompleteRecovery,
  orchestrateScheduleRecovery,
} from "@/lib/agents/orchestrator";
import type { SupabaseClient } from "@supabase/supabase-js";

function createLifecycleMockDb() {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    item_reports: [
      {
        id: "lost-1",
        reporter_id: "user-loser",
        report_type: "LOST",
        title: "Lost Backpack",
        status: "MATCHED",
      },
      {
        id: "found-1",
        reporter_id: "user-finder",
        report_type: "FOUND",
        title: "Found Backpack",
        status: "MATCHED",
      },
    ],
    matches: [
      {
        id: "match-1",
        lost_report_id: "lost-1",
        found_report_id: "found-1",
        status: "POTENTIAL_MATCH",
      },
    ],
    ownership_claims: [],
    recovery_records: [],
    notifications: [],
    agent_events: [],
    audit_logs: [],
  };

  function makeBuilder(table: string) {
    let rows = [...(tables[table] ?? [])];
    let pendingOp: "select" | "insert" | "update" | "upsert" = "select";
    let payload: Record<string, unknown> | null = null;
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];

    const builder = {
      select() {
        return builder;
      },
      insert(data: Record<string, unknown> | Array<Record<string, unknown>>) {
        pendingOp = "insert";
        const items = Array.isArray(data) ? data : [data];
        const inserted = items.map((item) => ({
          id: item.id ?? `mock-${table}-${(tables[table]?.length ?? 0) + 1}`,
          created_at: new Date().toISOString(),
          ...item,
        }));
        tables[table]!.push(...inserted);
        rows = inserted;
        return builder;
      },
      upsert(data: Record<string, unknown>) {
        pendingOp = "upsert";
        const existing = (tables[table] ?? []).find(
          (r) => r.match_id === data.match_id
        );
        if (existing) {
          Object.assign(existing, data);
          rows = [existing];
        } else {
          const inserted = {
            id: `mock-${table}-${(tables[table]?.length ?? 0) + 1}`,
            created_at: new Date().toISOString(),
            ...data,
          };
          tables[table]!.push(inserted);
          rows = [inserted];
        }
        return builder;
      },
      update(data: Record<string, unknown>) {
        pendingOp = "update";
        payload = data;
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      limit() {
        return builder;
      },
      single() {
        const matched = applyFilters();
        return Promise.resolve({ data: matched[0] ?? null, error: null });
      },
      then(resolve: (val: { data: unknown; error: null }) => void) {
        const matched = applyFilters();
        resolve({ data: matched, error: null });
      },
    };

    function applyFilters() {
      if (pendingOp === "update" && payload) {
        const updated: Array<Record<string, unknown>> = [];
        for (const r of tables[table] ?? []) {
          if (filters.every((fn) => fn(r))) {
            Object.assign(r, payload);
            updated.push(r);
          }
        }
        return updated;
      }
      if (pendingOp === "insert" || pendingOp === "upsert") {
        return rows;
      }
      return (tables[table] ?? []).filter((r) => filters.every((fn) => fn(r)));
    }

    return builder;
  }

  return {
    tables,
    client: {
      from(table: string) {
        return makeBuilder(table);
      },
    } as unknown as SupabaseClient,
  };
}

describe("Security Sanitization & Full Recovery Lifecycle", () => {
  it("redacts sensitive API keys, tokens, and internal DB error details", () => {
    const leaked = toSafeErrorMessage(
      "Error using AIzaSyD1234567890abcdef1234567890 and Bearer my.secret.jwt"
    );
    expect(leaked).not.toContain("AIzaSy");
    expect(leaked).not.toContain("my.secret.jwt");
    expect(leaked).toContain("[REDACTED_KEY]");

    const dbErr = toSafeErrorMessage(
      new Error("Postgres connection failed for supabase_admin password")
    );
    expect(dbErr).toBe("An unexpected error occurred. Please try again.");
  });

  it("ignores placeholder environment values and never crashes when keys are absent", () => {
    const pub = getPublicEnvStatus();
    const srv = getServerEnvStatus();
    expect(typeof pub.supabaseConfigured).toBe("boolean");
    expect(typeof srv.geminiConfigured).toBe("boolean");
    expect(srv.geminiModel.length).toBeGreaterThan(0);
  });

  it("executes Claim Submission -> Human Review -> Pickup Scheduling -> Return Confirmation", async () => {
    const mock = createLifecycleMockDb();

    const claim = await orchestrateClaimSubmission(mock.client, {
      claimantId: "user-loser",
      matchId: "match-1",
      foundReportId: "found-1",
      foundReporterId: "user-finder",
      foundReportTitle: "Found Backpack",
      answers: {
        distinctiveMark: "Small red thread on top handle",
        associatedAccessory: "Silver USB hub inside front pocket",
        additionalDetail: "Green spiral notebook inside",
      },
    });
    expect(claim.review_status).toBe("CLAIM_SUBMITTED");

    const approved = await orchestrateClaimReview(mock.client, {
      claimId: claim.id,
      reviewerId: "user-finder",
      decision: "VERIFICATION_APPROVED",
    });
    expect(approved.review_status).toBe("VERIFICATION_APPROVED");

    const scheduled = await orchestrateScheduleRecovery(mock.client, {
      matchId: "match-1",
      actorId: "user-admin",
      pickupLocation: "Main Block",
      pickupInstructions: "Collect at Student Help Desk with campus ID.",
    });
    expect(scheduled.recovery_status).toBe("READY_FOR_PICKUP");

    const returned = await orchestrateCompleteRecovery(mock.client, {
      matchId: "match-1",
      actorId: "user-admin",
      recoveryStatus: "RETURNED",
    });
    expect(returned.recovery_status).toBe("RETURNED");
    expect(
      mock.tables.item_reports?.every((r) => r.status === "RETURNED")
    ).toBe(true);
    expect(mock.tables.audit_logs?.length).toBeGreaterThanOrEqual(4);
    expect(mock.tables.agent_events?.length).toBeGreaterThanOrEqual(4);
  });
});
