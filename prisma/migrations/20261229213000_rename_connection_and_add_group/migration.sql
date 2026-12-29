ALTER TABLE "connection" RENAME TO "connections";

ALTER TABLE "connections"
  ADD COLUMN "group_id" UUID;

ALTER TABLE "connections"
  ADD CONSTRAINT "connections_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "groups"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "connections_group_id_idx" ON "connections"("group_id");