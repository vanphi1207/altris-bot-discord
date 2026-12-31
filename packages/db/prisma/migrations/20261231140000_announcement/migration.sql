CREATE TABLE "Announcement" (
    "id" SERIAL NOT NULL,
    "channelId" TEXT NOT NULL,
    "roleId" TEXT,
    "template" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "messageId" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);
