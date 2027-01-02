-- AlterTable
ALTER TABLE "GuildConfig" ADD COLUMN "welcome" JSONB,
ADD COLUMN "goodbye" JSONB,
ADD COLUMN "goodbyeChannelId" TEXT;
