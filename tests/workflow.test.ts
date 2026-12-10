import { describe, expect, it } from "vitest";
import { canSubmitClaim, getVerificationQuestionsForCategory } from "@/lib/agents/verification-agent";
import { runNotificationAgent } from "@/lib/agents/notification-agent";
import { orchestrateNewReport } from "@/lib/agents/orchestrator";
import { checkRateLimit } from "@/lib/security/rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";

function createMockSupabase(initialReports: Array<Record<string, unknown>> = []) {
  const tables: {
    item_reports: Array<Record<string, unknown>>;
    report_private_details: Array<Record<string, unknown>>;
    matches: Array<Record<string, unknown>>;
    notifications: Array<Record<string, unknown>>;
    agent_events: Array<Record<string, unknown>>;
    audit_logs: Array<Record<string, unknown>>;
    [key: string]: Array<Record<string, unknown>>;
  } = {
    item_reports: [...initialReports],
    report_private_details: [],
    matches: [],
    notifications: [],
    agent_events: [],
    audit_logs: [],
  };

  function makeBuilder(table: string) {
    let rows = [...(tables[table] ?? [])];
    let pendingOp: "select" | "insert" | "update" | "upsert" | "delete" = "select";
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
          id: item.id ?? `mock-${table}-${tables[table]!.length + 1}`,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...item,
        }));
        tables[table]!.push(...inserted);
        rows = inserted;
        return builder;
      },
      upsert(data: Record<string, unknown>) {
        pendingOp = "upsert";
        const inserted = {
          id: `mock-${table}-${tables[table]!.length + 1}`,
          status: "POTENTIAL_MATCH",
          created_at: new Date().toISOString(),
          ...data,
        };
        tables[table]!.push(inserted);
        rows = [inserted];
        return builder;
      },
      update(data: Record<string, unknown>) {
        pendingOp = "update";
        payload = data;
        return builder;
      },
      delete() {
        pendingOp = "delete";
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      gte(col: string, val: string) {
        filters.push((r) => String(r[col] ?? "") >= val);
        return builder;
      },
      order() {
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
      storage: {
        from() {
          return {
            download: async () => ({ data: null, error: null }),
          };
        },
      },
    } as unknown as SupabaseClient,
  };
}

describe("Permissions, Notifications & Multi-Agent Integration", () => {
  it("prevents a finder from claiming their own found item", () => {
    const selfClaim = canSubmitClaim({
      claimantId: "user-1",
      foundReporterId: "user-1",
    });
    expect(selfClaim.allowed).toBe(false);

    const otherClaim = canSubmitClaim({
      claimantId: "user-2",
      foundReporterId: "user-1",
    });
    expect(otherClaim.allowed).toBe(true);
  });

  it("generates category-relevant verification questions", () => {
    const idQuestions = getVerificationQuestionsForCategory("ID Card");
    expect(idQuestions.length).toBeGreaterThanOrEqual(4);
    expect(idQuestions.some((q) => q.label.toLowerCase().includes("lanyard"))).toBe(
      true
    );
  });

  it("enforces sliding-window rate limiting", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("creates in-app notifications without claiming email sent when unconfigured", async () => {
    const mock = createMockSupabase();
    const res = await runNotificationAgent(mock.client, {
      userId: "user-99",
      title: "Potential Match Found",
      message: "Check your potential match.",
      type: "POTENTIAL_MATCH",
      recipientEmail: "student@example.invalid",
    });

    expect(res.notification).not.toBeNull();
    expect(res.emailSent).toBe(false);
    expect(res.emailStatus).toBe("NOT_CONFIGURED");
    expect(mock.tables.notifications.length).toBe(1);
    expect(mock.tables.agent_events.length).toBe(1);
  });

  it("runs the full Intake -> Analysis -> Matching -> Notification orchestrator pipeline", async () => {
    const existingLost = {
      id: "lost-existing-1",
      reporter_id: "user-loser",
      report_type: "LOST",
      title: "Black Wildcraft Laptop Backpack",
      category: "Bag",
      public_description: "Black laptop backpack with front zip pocket and mesh holder",
      brand: "Wildcraft",
      colour: "Black",
      visible_features: "Grey patch near top handle",
      location_zone: "Library",
      additional_location: "2nd floor",
      occurred_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
      image_paths: [],
      ai_attributes: null,
      ai_processing_status: "FALLBACK",
      status: "OPEN",
      is_sample: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const mock = createMockSupabase([existingLost]);

    const outcome = await orchestrateNewReport(mock.client, "user-finder", {
      reportType: "FOUND",
      title: "Black Wildcraft Backpack Found",
      category: "Bag",
      publicDescription: "Black backpack with front zip pocket and side mesh holder",
      brand: "Wildcraft",
      colour: "Black",
      visibleFeatures: "Grey patch near top handle",
      locationZone: "Library",
      additionalLocation: "Reading room",
      occurredAt: new Date(Date.now() - 3600_000).toISOString(),
      privateVerificationNotes: "Contains green notebook inside",
      imagePaths: [],
    });

    expect(outcome.report.report_type).toBe("FOUND");
    expect(outcome.matchesCreated.length).toBe(1);
    expect(outcome.matchesCreated[0]?.computation.totalScore).toBeGreaterThanOrEqual(75);
    expect(mock.tables.report_private_details.length).toBe(1);
    expect(mock.tables.matches.length).toBe(1);
    // Both finder and loser notified
    expect(mock.tables.notifications.length).toBe(2);
    // Intake + ImageAnalysis + Matching + Notifications recorded
    expect(mock.tables.agent_events.length).toBeGreaterThanOrEqual(4);
  });

  it("blocks accidental duplicate report submissions within 5 minutes", async () => {
    const mock = createMockSupabase();
    const payload = {
      reportType: "LOST" as const,
      title: "Silver Insulated Water Bottle",
      category: "Water Bottle" as const,
      publicDescription: "750ml silver insulated bottle with black screw cap",
      brand: "Milton",
      colour: "Silver",
      visibleFeatures: "Black cap loop",
      locationZone: "Sports Area" as const,
      additionalLocation: "Badminton court bench",
      occurredAt: new Date(Date.now() - 1800_000).toISOString(),
      privateVerificationNotes: "Tiny dent on bottom base rim",
      imagePaths: [],
    };

    await orchestrateNewReport(mock.client, "user-dup-1", payload);
    await expect(
      orchestrateNewReport(mock.client, "user-dup-1", payload)
    ).rejects.toThrow("DUPLICATE_REPORT");
  });
});
