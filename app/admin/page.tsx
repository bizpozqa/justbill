import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function AdminIndex() {
  const admin = await getSession("super_admin");
  redirect(admin ? "/admin/dashboard" : "/admin/login");
}
