-- Fotos en el chat de una reserva (privadas: solo las ven los participantes)
CREATE TABLE "message_photos" (
    "id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime_type" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "message_photos_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "message_photos_message_id_key" ON "message_photos"("message_id");
ALTER TABLE "message_photos" ADD CONSTRAINT "message_photos_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
