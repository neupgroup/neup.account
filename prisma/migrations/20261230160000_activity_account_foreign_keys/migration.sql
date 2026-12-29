ALTER TABLE "activities"
  DROP CONSTRAINT IF EXISTS "activities_account_id_fkey",
  DROP COLUMN IF EXISTS "account_id";

-- Older activity rows can target applications. Keep those historical rows while
-- enforcing account references for new writes and cascading valid references.
ALTER TABLE "activities"
  ADD CONSTRAINT "activities_targetAccountId_fkey"
    FOREIGN KEY ("targetAccountId") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE NOT VALID,
  ADD CONSTRAINT "activities_actorAccountId_fkey"
    FOREIGN KEY ("actorAccountId") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;
