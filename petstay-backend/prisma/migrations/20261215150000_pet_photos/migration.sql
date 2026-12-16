-- Fotos de mascotas (igual que user_avatars). pets.photo_url ya existía sin uso:
-- ahora guarda la ruta pública con versión (?v=) y solo la escribe el servidor.
CREATE TABLE "pet_photos" (
    "pet_id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime_type" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pet_photos_pkey" PRIMARY KEY ("pet_id")
);

ALTER TABLE "pet_photos" ADD CONSTRAINT "pet_photos_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
