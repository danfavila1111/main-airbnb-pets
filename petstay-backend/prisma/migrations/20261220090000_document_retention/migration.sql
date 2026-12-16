-- Retención de documentos: se borran un tiempo después de aprobar o rechazar.
ALTER TABLE "caregiver_profiles"
    ADD COLUMN "approved_at" TIMESTAMP(3),
    ADD COLUMN "documents_purged_at" TIMESTAMP(3);

-- Perfiles ya aprobados (o suspendidos tras aprobarse): no se sabe cuándo se aprobaron;
-- se toma el envío a revisión como mejor aproximación
UPDATE "caregiver_profiles"
SET "approved_at" = COALESCE("submitted_at", "created_at")
WHERE "is_approved" = true OR "suspended_at" IS NOT NULL;
