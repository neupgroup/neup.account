ALTER TABLE "application_dev_log" RENAME TO "application_devlogs";

ALTER TABLE "application_devlogs"
  RENAME CONSTRAINT "application_dev_log_pkey" TO "application_devlogs_pkey";

ALTER TABLE "application_devlogs"
  RENAME CONSTRAINT "application_dev_log_app_id_fkey" TO "application_devlogs_app_id_fkey";

ALTER INDEX "application_dev_log_app_id_created_at_idx"
  RENAME TO "application_devlogs_app_id_created_at_idx";

ALTER INDEX "application_dev_log_created_at_idx"
  RENAME TO "application_devlogs_created_at_idx";
