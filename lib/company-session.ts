import { queryOne } from "./db";
import { getSession } from "./auth";

export async function getCompanyActor() {
  const appUser = await getSession("app_user");
  if (appUser) return { kind: "app_user" as const, id: appUser.id, label: appUser.label, companyId: appUser.companyId! };

  const customer = await getSession("customer");
  if (customer) return { kind: "customer" as const, id: customer.id, label: customer.label, companyId: customer.companyId! };

  return null;
}

export async function requireCompanyContext() {
  const actor = await getCompanyActor();
  if (!actor) return null;
  const company = await queryOne<{ id: string; company_name: string }>(
    `SELECT id, company_name FROM companies WHERE id = $1`,
    [actor.companyId]
  );
  if (!company) return null;
  return { actor, company };
}
