-- Reservas finalizadas automáticamente porque el cuidador no pulsó "Finalizar cuidado"
ALTER TABLE "bookings" ADD COLUMN "auto_completed" BOOLEAN NOT NULL DEFAULT false;
