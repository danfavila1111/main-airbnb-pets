-- Días bloqueados por el cuidador (no recibe reservas)
CREATE TABLE "caregiver_unavailability" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caregiver_unavailability_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "caregiver_unavailability_profile_id_start_date_idx" ON "caregiver_unavailability"("profile_id", "start_date");

ALTER TABLE "caregiver_unavailability" ADD CONSTRAINT "caregiver_unavailability_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "caregiver_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
