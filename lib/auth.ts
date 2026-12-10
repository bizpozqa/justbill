import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";

const encoder = new TextEncoder();
const SECRET = encoder.encode(
  process.env.AUTH_SECRET ?? "dev-only-insecure-secret-change-me"
);

export type SessionPayload = {
  kind: "super_admin" | "customer" | "app_user";
  id: string;
  label: string;
  companyId?: string;
  deviceSessionId?: string;
  role?: string;
};

const COOKIE_NAMES: Record<SessionPayload["kind"], string> = {
  super_admin: "sa_session",
  customer: "cust_session",
  app_user: "app_session",
};

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET);

  const store = await cookies();
  store.set(COOKIE_NAMES[payload.kind], token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getSession(
  kind: SessionPayload["kind"]
): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAMES[kind])?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function destroySession(kind: SessionPayload["kind"]) {
  const store = await cookies();
  store.delete(COOKIE_NAMES[kind]);
}
