ALTER TABLE "groups"
  ADD COLUMN "account_id" TEXT;

CREATE INDEX "groups_account_id_idx" ON "groups"("account_id");

ALTER TABLE "groups"
  ADD CONSTRAINT "groups_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
