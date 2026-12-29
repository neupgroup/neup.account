ALTER TABLE "activity" RENAME TO "activities";

ALTER TABLE "activities"
  ADD CONSTRAINT "activities_targetAccountId_fkey"
    FOREIGN KEY ("targetAccountId") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "activities_actorAccountId_fkey"
    FOREIGN KEY ("actorAccountId") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
