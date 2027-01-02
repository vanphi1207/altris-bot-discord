import { redirect } from "next/navigation";
import { db } from "@mc/db";
import { DEFAULT_GREETINGS, greetingSchema, type Directory, type GreetingKind } from "@mc/messages";
import { env, getSession } from "../../lib/auth";
import { GreetingForm } from "./form";

export default async function GreetingsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const session = await getSession();
  if (!session || session.role === "STAFF") redirect("/");

  const kind: GreetingKind = (await searchParams).kind === "goodbye" ? "goodbye" : "welcome";
  const config = await db.guildConfig.findUnique({ where: { guildId: env("GUILD_ID") } });
  const dir = config?.directory as Directory | null | undefined;

  return (
    <main>
      <h1>{kind === "welcome" ? "Tin chào mừng" : "Tin tạm biệt"}</h1>
      <p><a href="/greetings">Chào mừng</a> | <a href="/greetings?kind=goodbye">Tạm biệt</a></p>
      <GreetingForm
        key={kind}
        kind={kind}
        initial={greetingSchema.catch(DEFAULT_GREETINGS[kind]).parse(config?.[kind])}
        channel={(kind === "welcome" ? config?.welcomeChannelId : config?.goodbyeChannelId) ?? ""}
        channels={dir?.textChannels ?? []}
      />
    </main>
  );
}
