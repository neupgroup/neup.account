-- Keep the existing access rows and their historical shape intact.
ALTER TABLE "access" RENAME TO "access_legacy";

DO $$
DECLARE legacy_index RECORD;
BEGIN
  FOR legacy_index IN
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = current_schema()
      AND tablename = 'access_legacy'
      AND indexname LIKE 'access_%'
  LOOP
    EXECUTE format('ALTER INDEX %I RENAME TO %I', legacy_index.indexname, 'legacy_' || legacy_index.indexname);
  END LOOP;
END $$;

CREATE TYPE "access_for" AS ENUM ('account', 'application', 'tempasset');
CREATE TYPE "access_status" AS ENUM ('active', 'hold');

CREATE TABLE "access" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "member_id" TEXT NOT NULL,
    "access_for" "access_for" NOT NULL,
    "account_id" TEXT,
    "application_id" TEXT,
    "tempasset_account_id" TEXT,
    "tempasset_application_id" TEXT,
    "role_id" TEXT NOT NULL,
    "status" "access_status" NOT NULL,
    CONSTRAINT "access_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "access"
ADD CONSTRAINT "access_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "portfolio_members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "access_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "access_application_id_fkey"
  FOREIGN KEY ("application_id") REFERENCES "application"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "access_tempasset_account_id_fkey"
  FOREIGN KEY ("tempasset_account_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "access_tempasset_application_id_fkey"
  FOREIGN KEY ("tempasset_application_id") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "access_role_id_fkey"
  FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "access_member_id_idx" ON "access"("member_id");
CREATE INDEX "access_access_for_idx" ON "access"("access_for");
CREATE INDEX "access_account_id_idx" ON "access"("account_id");
CREATE INDEX "access_application_id_idx" ON "access"("application_id");
CREATE INDEX "access_tempasset_account_id_idx" ON "access"("tempasset_account_id");
CREATE INDEX "access_tempasset_application_id_idx" ON "access"("tempasset_application_id");
CREATE INDEX "access_role_id_idx" ON "access"("role_id");
CREATE INDEX "access_status_idx" ON "access"("status");
