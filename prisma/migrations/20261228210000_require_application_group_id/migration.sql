ALTER TABLE "application"
  DROP CONSTRAINT "application_group_id_fkey";

ALTER TABLE "application"
  ALTER COLUMN "group_id" SET NOT NULL;

ALTER TABLE "application"
  ADD CONSTRAINT "application_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "groups"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
