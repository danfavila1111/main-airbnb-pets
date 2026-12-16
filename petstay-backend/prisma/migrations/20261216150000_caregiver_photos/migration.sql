-- Galería de fotos del espacio del cuidador (hasta 8 por perfil).
-- La imagen de un id nunca cambia (cambiar = subir otra), así que se puede cachear para siempre.
CREATE TABLE "caregiver_photos" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime_type" TEXT NOT NULL,
    "caption" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caregiver_photos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "caregiver_photos_profile_id_idx" ON "caregiver_photos"("profile_id");

ALTER TABLE "caregiver_photos" ADD CONSTRAINT "caregiver_photos_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "caregiver_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
