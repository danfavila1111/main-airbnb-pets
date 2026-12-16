-- Refresh tokens: se guarda solo el hash (SHA-256) y se marcan como revocados al rotar.
-- Los tokens existentes se descartan (los usuarios vuelven a iniciar sesión una vez).
DELETE FROM "refresh_tokens";
DROP INDEX "refresh_tokens_token_key";
ALTER TABLE "refresh_tokens" DROP COLUMN "token";
ALTER TABLE "refresh_tokens" ADD COLUMN "token_hash" TEXT NOT NULL;
ALTER TABLE "refresh_tokens" ADD COLUMN "revoked_at" TIMESTAMP(3);
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");
