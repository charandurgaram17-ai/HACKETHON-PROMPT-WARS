import type { SupabaseClient } from "@supabase/supabase-js";
import { getServerSecrets } from "@/lib/env";
import { recordAgentEvent } from "@/lib/agents/events";
import { logServerEvent } from "@/lib/security/sanitize";
import type { NotificationRecord } from "@/types/database";

export interface SendNotificationInput {
  userId: string;
  title: string;
  message: string;
  type:
    | "POTENTIAL_MATCH"
    | "CLAIM_SUBMITTED"
    | "CLAIM_REVIEWED"
    | "READY_FOR_PICKUP"
    | "ITEM_RETURNED"
    | "SYSTEM";
  relatedReportId?: string | null;
  relatedMatchId?: string | null;
  recipientEmail?: string | null;
}

export interface NotificationDeliveryResult {
  notification: NotificationRecord | null;
  emailSent: boolean;
  emailStatus: "SENT" | "NOT_CONFIGURED" | "FAILED";
}

async function trySendOptionalEmail(params: {
  to: string;
  subject: string;
  bodyText: string;
}): Promise<{ sent: boolean; status: "SENT" | "NOT_CONFIGURED" | "FAILED" }> {
  const { resendApiKey, resendFromEmail } = getServerSecrets();
  if (!resendApiKey || !resendFromEmail) {
    return { sent: false, status: "NOT_CONFIGURED" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: resendFromEmail,
        to: [params.to],
        subject: `[Campus Find] ${params.subject}`,
        text: params.bodyText,
      }),
    });

    if (!res.ok) {
      logServerEvent("WARNING", "Optional email delivery returned non-OK status", {
        status: res.status,
      });
      return { sent: false, status: "FAILED" };
    }

    return { sent: true, status: "SENT" };
  } catch {
    logServerEvent("WARNING", "Optional email delivery failed");
    return { sent: false, status: "FAILED" };
  }
}

export async function runNotificationAgent(
  adminDb: SupabaseClient,
  input: SendNotificationInput
): Promise<NotificationDeliveryResult> {
  const { data, error } = await adminDb
    .from("notifications")
    .insert({
      user_id: input.userId,
      title: input.title,
      message: input.message,
      type: input.type,
      related_report_id: input.relatedReportId ?? null,
      related_match_id: input.relatedMatchId ?? null,
      is_read: false,
    })
    .select("*")
    .single();

  if (error || !data) {
    logServerEvent("ERROR", "NotificationAgent failed to create in-app notification", {
      type: input.type,
    });
    return {
      notification: null,
      emailSent: false,
      emailStatus: "NOT_CONFIGURED",
    };
  }

  let emailResult: { sent: boolean; status: "SENT" | "NOT_CONFIGURED" | "FAILED" } = {
    sent: false,
    status: "NOT_CONFIGURED",
  };

  if (input.recipientEmail) {
    emailResult = await trySendOptionalEmail({
      to: input.recipientEmail,
      subject: input.title,
      bodyText: `${input.message}\n\nSign in to Campus Find to view details and continue safely.`,
    });
  }

  await recordAgentEvent(adminDb, {
    reportId: input.relatedReportId ?? null,
    matchId: input.relatedMatchId ?? null,
    agentName: "NotificationAgent",
    stage: "NOTIFICATION",
    status: "COMPLETED",
    summary: `Dispatched "${input.title}" in-app notification${emailResult.sent ? " and email alert" : ""}.`,
    metadata: {
      notificationType: input.type,
      emailStatus: emailResult.status,
    },
  });

  return {
    notification: data as NotificationRecord,
    emailSent: emailResult.sent,
    emailStatus: emailResult.status,
  };
}
