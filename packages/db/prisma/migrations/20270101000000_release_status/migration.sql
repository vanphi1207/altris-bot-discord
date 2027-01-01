-- AlterTable
ALTER TABLE "FileAsset" ADD COLUMN "channelId" TEXT,
ADD COLUMN "publishStatus" TEXT NOT NULL DEFAULT 'PUBLISHED';

-- Bản ghi cũ không lưu kênh nên giữ là PUBLISHED; bản ghi mới bắt đầu ở PENDING
ALTER TABLE "FileAsset" ALTER COLUMN "publishStatus" SET DEFAULT 'PENDING';
