-- Self is resolved from the authenticated individual account. Keep the database constraint
-- for the stored brand owner and dependent guardian memberships only.
DROP INDEX IF EXISTS "members_single_primary_role_per_parent";

CREATE UNIQUE INDEX "members_single_primary_role_per_parent"
  ON "members"("parent_id")
  WHERE "role" IN ('owner', 'guardian');
