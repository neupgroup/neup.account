CREATE TYPE "access_application_role" AS ENUM (
  'administrator',
  'manager',
  'developerAdministrator',
  'developerManager',
  'developer',
  'analyst',
  'reporter',
  'userAdministrator',
  'userManager',
  'userReporter',
  'planAdministrator',
  'planManager',
  'planReporter',
  'financeAdministrator',
  'financeManager',
  'financeReporter',
  'viewer'
);

ALTER TABLE "access_applications"
  ADD COLUMN "role" "access_application_role" NOT NULL DEFAULT 'viewer';

DELETE FROM "access_applications" AS access_row
USING (
  SELECT "id"
  FROM (
    SELECT "id", ROW_NUMBER() OVER (
      PARTITION BY "application_id", "member_id", "parent_id"
      ORDER BY "id"
    ) AS row_number
    FROM "access_applications"
  ) AS ranked
  WHERE ranked.row_number > 1
) AS duplicate_rows
WHERE access_row."id" = duplicate_rows."id";

ALTER TABLE "access_applications"
  DROP CONSTRAINT IF EXISTS "access_application_application_member_parent_role_key",
  DROP CONSTRAINT IF EXISTS "access_application_role_id_fkey";
DROP INDEX IF EXISTS "access_application_role_id_idx";

ALTER TABLE "access_applications" DROP COLUMN "role_id";
ALTER TABLE "access_applications"
  ALTER COLUMN "role" DROP DEFAULT,
  ADD CONSTRAINT "access_application_application_member_parent_role_key"
    UNIQUE ("application_id", "member_id", "parent_id", "role");
