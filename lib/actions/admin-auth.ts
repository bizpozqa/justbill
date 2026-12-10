"use server";

import { redirect } from "next/navigation";
import { queryOne, query } from "@/lib/db";
import { verifyPassword, createSession, destroySession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export type FormState = { error?: string } | undefined;

export async function loginSuperAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const admin = await queryOne<{ id: string; password_hash: string; full_name: string }>(
    `SELECT id, password_hash, full_name FROM super_admins WHERE username = $1`,
    [username]
  );
  if (!admin || !(await verifyPassword(password, admin.password_hash))) {
    await query(`INSERT INTO login_history (actor_type, actor_label, success) VALUES ('super_admin', $1, false)`, [username]);
    return { error: "Invalid username or password." };
  }

  await query(`INSERT INTO login_history (actor_type, actor_id, actor_label, success) VALUES ('super_admin', $1, $2, true)`, [admin.id, username]);
  await logAudit({ action: "LOGIN", actorLabel: `super_admin:${username}` });
  await createSession({ kind: "super_admin", id: admin.id, label: admin.full_name });
  redirect("/admin/dashboard");
}

export async function logoutSuperAdmin() {
  await destroySession("super_admin");
  redirect("/admin/login");
}
