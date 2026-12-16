-- Pagos de prueba con pasarela simulada: datos de la tarjeta (solo marca y últimos 4) y fecha de reembolso
ALTER TABLE "payments" ALTER COLUMN "gateway" SET DEFAULT 'simulado';
ALTER TABLE "payments" ADD COLUMN "card_brand" TEXT;
ALTER TABLE "payments" ADD COLUMN "card_last4" TEXT;
ALTER TABLE "payments" ADD COLUMN "voided_at" TIMESTAMP(3);
