import { NextRequest, NextResponse } from "next/server";
import { db } from "@mc/db";
import { SESSION_COOKIE, env, resolveRole, signSession } from "../../../../lib/auth";

const API = "https://discord.com/api/v10";
const fail = (reason: string) => NextResponse.redirect(`${env("APP_URL")}/?error=${reason}`);

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get("oauth_state")?.value) return fail("state");

  const tokenRes = await fetch(`${API}/oauth2/token`, {
    method: "POST",
    body: new URLSearchParams({
      client_id: env("DISCORD_CLIENT_ID"),
      client_secret: env("DISCORD_CLIENT_SECRET"),
      grant_type: "authorization_code",
      code,
      redirect_uri: `${env("APP_URL")}/api/auth/callback`,
    }),
  });
  if (!tokenRes.ok) return fail("token");
  const { access_token } = await tokenRes.json();

  const memberRes = await fetch(`${API}/users/@me/guilds/${env("GUILD_ID")}/member`, {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!memberRes.ok) return fail("member");
  const member = await memberRes.json();

  const role = resolveRole(member.user.id, member.roles);
  if (!role) return fail("forbidden");

  await db.auditLog.create({ data: { actorId: member.user.id, action: "web.login" } });

  const res = NextResponse.redirect(env("APP_URL"));
  res.cookies.set(SESSION_COOKIE, await signSession({
    id: member.user.id,
    name: member.nick ?? member.user.global_name ?? member.user.username,
    role,
  }), {
    httpOnly: true, sameSite: "lax", maxAge: 8 * 3600, path: "/",
    secure: env("APP_URL").startsWith("https://"),
  });
  res.cookies.delete("oauth_state");
  return res;
}
