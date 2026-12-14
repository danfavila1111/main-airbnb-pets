-- Foto de perfil en la BD. La imagen va en su propia tabla para no cargarla con cada consulta de usuarios;
-- users.avatar_url guarda la ruta pública con una versión (?v=) para que el navegador no muestre una foto vieja.
ALTER TABLE "users" ADD COLUMN "avatar_url" TEXT;

CREATE TABLE "user_avatars" (
    "user_id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime_type" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_avatars_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "user_avatars" ADD CONSTRAINT "user_avatars_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
