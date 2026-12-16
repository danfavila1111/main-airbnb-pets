-- Reclamos escalados a PetStay y decisión del administrador
ALTER TABLE "claims" ADD COLUMN "escalated_at" TIMESTAMP(3),
ADD COLUMN "owner_percent" INTEGER,
ADD COLUMN "resolution" TEXT,
ADD COLUMN "decided_by_id" TEXT;
ALTER TABLE "claims" ADD CONSTRAINT "claims_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
