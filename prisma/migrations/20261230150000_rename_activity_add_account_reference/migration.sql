ALTER TABLE "activity" RENAME TO "activities";

ALTER TABLE "activities"
  ADD COLUMN "account_id" TEXT,
  ADD CONSTRAINT "activities_account_id_fkey"
    FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
