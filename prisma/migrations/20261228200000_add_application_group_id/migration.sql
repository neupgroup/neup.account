ALTER TABLE "application"
  ADD COLUMN "group_id" UUID;

CREATE INDEX "application_group_id_idx" ON "application"("group_id");

ALTER TABLE "application"
  ADD CONSTRAINT "application_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "groups"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
