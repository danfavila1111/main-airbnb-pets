-- Billetera del cuidador: ganancias, cuenta para retiros y retiros

ALTER TABLE "bookings" ADD COLUMN "completed_at" TIMESTAMP(3);
-- Las reservas ya completadas: se toma la fecha de entrega
UPDATE "bookings" SET "completed_at" = "end_date" WHERE "status" = 'COMPLETED';

CREATE TABLE "caregiver_earnings" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "caregiver_id" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "available_at" TIMESTAMP(3) NOT NULL,
    "released_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "caregiver_earnings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "caregiver_earnings_booking_id_key" ON "caregiver_earnings"("booking_id");
CREATE INDEX "caregiver_earnings_caregiver_id_idx" ON "caregiver_earnings"("caregiver_id");
ALTER TABLE "caregiver_earnings" ADD CONSTRAINT "caregiver_earnings_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "caregiver_earnings" ADD CONSTRAINT "caregiver_earnings_caregiver_id_fkey" FOREIGN KEY ("caregiver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ganancias de las reservas completadas y pagadas que ya existían (se liberan solas al consultar la billetera)
INSERT INTO "caregiver_earnings" ("id", "booking_id", "caregiver_id", "amount", "available_at")
SELECT gen_random_uuid()::text, b."id", b."caregiver_id", b."total_price" - b."platform_fee", b."completed_at" + INTERVAL '3 days'
FROM "bookings" b
JOIN "payments" p ON p."booking_id" = b."id" AND p."status" = 'APPROVED'
WHERE b."status" = 'COMPLETED';

CREATE TYPE "PayoutMethod" AS ENUM ('SAVINGS', 'CHECKING', 'NEQUI', 'DAVIPLATA');
CREATE TYPE "PayoutStatus" AS ENUM ('AWAITING_CODE', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED');

CREATE TABLE "payout_accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "method" "PayoutMethod" NOT NULL,
    "bank_code" TEXT,
    "account_number" TEXT NOT NULL,
    "account_last4" TEXT NOT NULL,
    "holder_name" TEXT NOT NULL,
    "active_from" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payout_accounts_user_id_key" ON "payout_accounts"("user_id");
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "payouts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'AWAITING_CODE',
    "method" "PayoutMethod",
    "bank_code" TEXT,
    "account_last4" TEXT,
    "holder_name" TEXT,
    "code_hash" TEXT,
    "code_expires_at" TIMESTAMP(3),
    "code_attempts" INTEGER NOT NULL DEFAULT 0,
    "gateway_ref" TEXT,
    "failure_reason" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "payouts_user_id_status_idx" ON "payouts"("user_id", "status");
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
