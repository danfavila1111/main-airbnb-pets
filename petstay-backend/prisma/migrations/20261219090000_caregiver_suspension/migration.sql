-- Suspensión de cuidadores aprobados por el administrador (con motivo)
ALTER TABLE "caregiver_profiles"
    ADD COLUMN "suspended_at" TIMESTAMP(3),
    ADD COLUMN "suspension_reason" TEXT;
