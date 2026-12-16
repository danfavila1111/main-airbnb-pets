-- Requisitos para ser cuidador: identificación, experiencia, documentos y autorización de datos.
ALTER TABLE "caregiver_profiles"
    ADD COLUMN "document_type" TEXT,
    ADD COLUMN "document_number" TEXT,
    ADD COLUMN "experience_years" INTEGER,
    ADD COLUMN "experience" TEXT,
    ADD COLUMN "submitted_at" TIMESTAMP(3),
    ADD COLUMN "data_consent_at" TIMESTAMP(3);

-- Los perfiles existentes ya estaban enviados (en revisión, aprobados o rechazados): no son borradores
UPDATE "caregiver_profiles" SET "submitted_at" = "created_at";

CREATE TYPE "CaregiverDocumentType" AS ENUM ('ID_FRONT', 'ID_BACK', 'SELFIE', 'BACKGROUND_CHECK', 'CERTIFICATE');

CREATE TABLE "caregiver_documents" (
    "id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "type" "CaregiverDocumentType" NOT NULL,
    "data" BYTEA NOT NULL,
    "mime_type" TEXT NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caregiver_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "caregiver_documents_profile_id_type_key" ON "caregiver_documents"("profile_id", "type");

ALTER TABLE "caregiver_documents" ADD CONSTRAINT "caregiver_documents_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "caregiver_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
