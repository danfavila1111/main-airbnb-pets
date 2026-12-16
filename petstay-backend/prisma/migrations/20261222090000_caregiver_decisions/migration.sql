-- Historial de decisiones sobre cada solicitud de cuidador
CREATE TYPE "CaregiverAction" AS ENUM ('SUBMITTED', 'RESUBMITTED', 'APPROVED', 'REJECTED', 'SUSPENDED', 'REACTIVATED', 'DOCUMENTS_PURGED');

CREATE TABLE "caregiver_decisions" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "action" "CaregiverAction" NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caregiver_decisions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "caregiver_decisions_profile_id_created_at_idx" ON "caregiver_decisions"("profile_id", "created_at");

ALTER TABLE "caregiver_decisions" ADD CONSTRAINT "caregiver_decisions_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "caregiver_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "caregiver_decisions" ADD CONSTRAINT "caregiver_decisions_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reconstruir lo que se sabe de los perfiles existentes (sin autor: no se guardaba)
INSERT INTO "caregiver_decisions" ("id", "profile_id", "action", "created_at")
SELECT gen_random_uuid()::text, "id", 'SUBMITTED', "submitted_at" FROM "caregiver_profiles" WHERE "submitted_at" IS NOT NULL;
INSERT INTO "caregiver_decisions" ("id", "profile_id", "action", "created_at")
SELECT gen_random_uuid()::text, "id", 'APPROVED', "approved_at" FROM "caregiver_profiles" WHERE "approved_at" IS NOT NULL;
INSERT INTO "caregiver_decisions" ("id", "profile_id", "action", "reason", "created_at")
SELECT gen_random_uuid()::text, "id", 'REJECTED', "rejection_reason", "rejected_at" FROM "caregiver_profiles" WHERE "rejected_at" IS NOT NULL;
INSERT INTO "caregiver_decisions" ("id", "profile_id", "action", "reason", "created_at")
SELECT gen_random_uuid()::text, "id", 'SUSPENDED', "suspension_reason", "suspended_at" FROM "caregiver_profiles" WHERE "suspended_at" IS NOT NULL;
INSERT INTO "caregiver_decisions" ("id", "profile_id", "action", "created_at")
SELECT gen_random_uuid()::text, "id", 'DOCUMENTS_PURGED', "documents_purged_at" FROM "caregiver_profiles" WHERE "documents_purged_at" IS NOT NULL;
