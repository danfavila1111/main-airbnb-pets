-- Revisión de cuidadores por el administrador.
-- Pendiente: is_approved = false y rejected_at nulo. Rechazado: rejected_at con motivo.
ALTER TABLE "caregiver_profiles" ADD COLUMN "rejected_at" TIMESTAMP(3);
ALTER TABLE "caregiver_profiles" ADD COLUMN "rejection_reason" TEXT;
