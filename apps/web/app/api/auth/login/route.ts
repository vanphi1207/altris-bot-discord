import { NextResponse } from "next/server";
import { env } from "../../../../lib/auth";

export function GET() {
  const state = crypto.randomUUID();
  const url = new URL("https://discord.com/oauth2/authorize");
  url.search = new URLSearchParams({
    client_id: env("DISCORD_CLIENT_ID"),
    redirect_uri: `${env("APP_URL")}/api/auth/callback`,
    response_type: "code",
    scope: "identify guilds.members.read",
    state,
  }).toString();

  const res = NextResponse.redirect(url);
  res.cookies.set("oauth_state", state, {
    httpOnly: true, sameSite: "lax", maxAge: 600, path: "/",
    secure: env("APP_URL").startsWith("https://"),
  });
  return res;
}
