import { NextResponse } from "next/server";
import { SESSION_COOKIE, env } from "../../../../lib/auth";

export function POST() {
  const res = NextResponse.redirect(env("APP_URL"), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
