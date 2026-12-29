ALTER TABLE "authn_session"
  DROP CONSTRAINT "sessions_accountId_fkey",
  ADD CONSTRAINT "sessions_accountId_fkey"
    FOREIGN KEY ("accountId") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "connections"
  DROP CONSTRAINT "connection_accountId_fkey",
  ADD CONSTRAINT "connection_accountId_fkey"
    FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
