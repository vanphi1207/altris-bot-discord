import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export type Role = "OWNER" | "ADMIN" | "STAFF";
export type Session = { id: string; name: string; role: Role };

export const SESSION_COOKIE = "session";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu ${name} trong .env`);
  return value;
}

const secret = () => {
  const s = env("SESSION_SECRET");
  if (s.length < 32) throw new Error("SESSION_SECRET phải dài ít nhất 32 ký tự");
  return new TextEncoder().encode(s);
};

const list = (name: string) => (process.env[name] ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export function resolveRole(userId: string, roles: string[]): Role | null {
  if (userId === env("OWNER_ID")) return "OWNER";
  if (roles.some((r) => list("ADMIN_ROLE_IDS").includes(r))) return "ADMIN";
  if (roles.some((r) => list("STAFF_ROLE_IDS").includes(r))) return "STAFF";
  return null;
}

export const signSession = (s: Session) =>
  new SignJWT(s).setProtectedHeader({ alg: "HS256" }).setExpirationTime("8h").sign(secret());

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify<Session>(token, secret(), { algorithms: ["HS256"] });
    return payload;
  } catch {
    return null;
  }
}
