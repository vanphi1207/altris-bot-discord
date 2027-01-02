import { ChannelType, Events, type Client, type Guild } from "discord.js";
import { db } from "@mc/db";
import type { Directory } from "@mc/messages";

const byType = (guild: Guild, type: ChannelType) =>
  [...guild.channels.cache.values()]
    .filter((c) => c.type === type)
    .map((c) => ({ id: c.id, name: c.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

async function sync(guild: Guild) {
  const directory: Directory = {
    textChannels: byType(guild, ChannelType.GuildText),
    categories: byType(guild, ChannelType.GuildCategory),
    roles: [...guild.roles.cache.values()]
      .filter((r) => r.id !== guild.id && !r.managed) // bỏ @everyone và role của bot
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: r.id, name: r.name })),
  };
  await db.guildConfig.upsert({
    where: { guildId: guild.id }, update: { directory }, create: { guildId: guild.id, directory },
  });
}

/** Gửi danh sách lúc khởi động và mỗi khi kênh/role thay đổi */
export function startDirectorySync(client: Client<true>, guildId: string) {
  let timer: NodeJS.Timeout | undefined;
  const schedule = () => {
    clearTimeout(timer); // gom nhiều thay đổi liên tiếp thành một lần ghi
    timer = setTimeout(() => {
      const guild = client.guilds.cache.get(guildId);
      if (guild) void sync(guild).catch(console.error);
    }, 2000);
  };
  for (const event of [
    Events.ChannelCreate, Events.ChannelUpdate, Events.ChannelDelete,
    Events.GuildRoleCreate, Events.GuildRoleUpdate, Events.GuildRoleDelete,
  ] as const) client.on(event, schedule);
  schedule();
}
