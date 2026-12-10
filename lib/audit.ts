import { query } from "./db";

type AuditAction =
  | "REGISTER" | "VERIFY_EMAIL" | "LOGIN" | "LOGOUT"
  | "PLAN_CREATE" | "PLAN_UPDATE" | "PLAN_DELETE"
  | "SUBSCRIPTION_ASSIGN" | "SUBSCRIPTION_CHANGE" | "SUBSCRIPTION_EXTEND"
  | "SUBSCRIPTION_SUSPEND" | "SUBSCRIPTION_ACTIVATE" | "SUBSCRIPTION_RENEW"
  | "LIMIT_OVERRIDE" | "USER_CREATE" | "USER_SUSPEND" | "USER_REACTIVATE"
  | "SESSION_REVOKE" | "COMPANY_CREATE" | "BRAND_CREATE" | "SHOP_CREATE"
  | "BILL_CREATE" | "BILL_BLOCKED" | "SIMULATED_CLOCK_SET";

export async function logAudit(opts: {
  action: AuditAction;
  actorLabel: string;
  companyId?: string | null;
  targetType?: string;
  targetId?: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}) {
  await query(
    `INSERT INTO audit_logs (action, actor_label, company_id, target_type, target_id, reason, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      opts.action,
      opts.actorLabel,
      opts.companyId ?? null,
      opts.targetType ?? null,
      opts.targetId ?? null,
      opts.reason ?? null,
      JSON.stringify(opts.metadata ?? {}),
    ]
  );
}

export async function notify(opts: {
  companyId: string | null;
  notificationType: string;
  subject: string;
  body: string;
}) {
  await query(
    `INSERT INTO notification_history (company_id, channel, notification_type, subject, body)
     VALUES ($1, 'EMAIL_SIMULATED', $2, $3, $4)`,
    [opts.companyId, opts.notificationType, opts.subject, opts.body]
  );
}
