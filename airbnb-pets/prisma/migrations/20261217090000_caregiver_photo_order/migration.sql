-- Orden de la galería elegido por el cuidador (0 = foto principal).
-- Las fotos existentes conservan el orden en que se subieron.
ALTER TABLE "caregiver_photos" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

UPDATE "caregiver_photos" AS p
SET "position" = s.rn
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "profile_id" ORDER BY "created_at") - 1 AS rn
  FROM "caregiver_photos"
) AS s
WHERE p."id" = s."id";
