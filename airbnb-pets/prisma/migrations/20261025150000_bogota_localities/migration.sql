-- La app opera solo en Bogotá: la ubicación del cuidador se maneja por localidad
ALTER TABLE "caregiver_profiles" ADD COLUMN "locality" TEXT;
ALTER TABLE "caregiver_profiles" ALTER COLUMN "city" SET DEFAULT 'Bogotá';
