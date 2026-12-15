-- Requisitos concretos que el admin marca al rechazar una solicitud de cuidador
ALTER TABLE "caregiver_profiles" ADD COLUMN "rejection_issues" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "caregiver_decisions" ADD COLUMN "issues" TEXT[] DEFAULT ARRAY[]::TEXT[];
