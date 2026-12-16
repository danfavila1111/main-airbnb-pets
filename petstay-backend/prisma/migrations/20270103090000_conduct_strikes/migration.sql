-- Faltas de conducta confirmadas por el admin al resolver un reporte (3 vigentes bloquean la cuenta)
CREATE TABLE "conduct_strikes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "report_id" TEXT,
    "note" TEXT NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" TEXT,
    "revoke_reason" TEXT,
    CONSTRAINT "conduct_strikes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "conduct_strikes_report_id_key" ON "conduct_strikes"("report_id");
CREATE INDEX "conduct_strikes_user_id_idx" ON "conduct_strikes"("user_id");
ALTER TABLE "conduct_strikes" ADD CONSTRAINT "conduct_strikes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conduct_strikes" ADD CONSTRAINT "conduct_strikes_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "conduct_strikes" ADD CONSTRAINT "conduct_strikes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "conduct_strikes" ADD CONSTRAINT "conduct_strikes_revoked_by_id_fkey" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
