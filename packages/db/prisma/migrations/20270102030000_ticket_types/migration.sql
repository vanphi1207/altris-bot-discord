-- CreateTable
CREATE TABLE "TicketType" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TicketType_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "GuildConfig" ADD COLUMN "ticketLimit" INTEGER;

-- Ba loại cũ, giữ nguyên mã để nút trên bảng ticket đã đăng vẫn dùng được
INSERT INTO "TicketType" ("id", "data", "createdAt")
SELECT v.id, jsonb_build_object(
  'name', v.name, 'emoji', '', 'style', 'secondary', 'prefix', v.id, 'intro', '',
  'categoryId', '', 'staffRoleId', '', 'pingStaff', true, 'enabled', true,
  'questions', '[{"label":"Tiêu đề","long":false,"required":true},{"label":"Mô tả chi tiết","long":true,"required":true}]'::jsonb
), CURRENT_TIMESTAMP + v.n * interval '1 millisecond'
FROM (VALUES ('support', 'Hỗ trợ', 1), ('purchase', 'Mua hàng', 2), ('appeal', 'Kháng án', 3)) AS v(id, name, n);
