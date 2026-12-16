-- Reclamos del dueño sobre una reserva finalizada (dinero en disputa) y reembolsos parciales

ALTER TABLE "payments" ADD COLUMN "refunded_amount" DOUBLE PRECISION NOT NULL DEFAULT 0;
UPDATE "payments" SET "refunded_amount" = "amount" WHERE "status" = 'VOIDED';

CREATE TYPE "ClaimReason" AS ENUM ('NOT_AS_AGREED', 'PET_UNWELL', 'SHORTENED_STAY', 'POOR_COMMUNICATION', 'OTHER');
CREATE TYPE "ClaimStatus" AS ENUM ('OPEN', 'ESCALATED', 'WITHDRAWN', 'ACCEPTED', 'EXPIRED', 'DECIDED');

CREATE TABLE "claims" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "caregiver_id" TEXT NOT NULL,
    "reason" "ClaimReason" NOT NULL,
    "description" TEXT NOT NULL,
    "requested_amount" DOUBLE PRECISION NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'OPEN',
    "negotiation_ends_at" TIMESTAMP(3) NOT NULL,
    "escalation_ends_at" TIMESTAMP(3) NOT NULL,
    "refund_amount" DOUBLE PRECISION,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "claims_booking_id_key" ON "claims"("booking_id");
CREATE INDEX "claims_status_idx" ON "claims"("status");
ALTER TABLE "claims" ADD CONSTRAINT "claims_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_caregiver_id_fkey" FOREIGN KEY ("caregiver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
