-- Recordatorio al cuidador que no ha iniciado un cuidado pagado (se envía una sola vez)
ALTER TABLE "bookings" ADD COLUMN "start_reminder_sent_at" TIMESTAMP(3);
