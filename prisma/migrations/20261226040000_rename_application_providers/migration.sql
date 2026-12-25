ALTER TABLE "application_provider" RENAME TO "application_providers";

ALTER TABLE "application_providers"
  RENAME CONSTRAINT "application_provider_pkey" TO "application_providers_pkey";

ALTER TABLE "application"
  RENAME CONSTRAINT "application_provider_id_fkey" TO "application_providers_id_fkey";
