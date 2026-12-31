ALTER TYPE "access_account_role" RENAME VALUE 'viewer' TO 'member';
ALTER TYPE "access_account_role" ADD VALUE 'ownerSelf';
ALTER TYPE "access_account_role" ADD VALUE 'ownerDependent';
ALTER TYPE "access_account_role" ADD VALUE 'guardian';
