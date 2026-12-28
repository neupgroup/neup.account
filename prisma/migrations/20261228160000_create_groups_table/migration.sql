CREATE TYPE "group_type" AS ENUM ('individual', 'brand', 'dependent');

CREATE TABLE "groups" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "type" "group_type" NOT NULL,
  "account_id" TEXT NOT NULL,

  CONSTRAINT "groups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "groups_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "groups_account_id_idx" ON "groups"("account_id");
