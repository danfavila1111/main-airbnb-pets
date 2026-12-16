-- Los cuidadores también reportan a los dueños: motivos nuevos
ALTER TYPE "ReportReason" ADD VALUE 'UNDISCLOSED_BEHAVIOR';
ALTER TYPE "ReportReason" ADD VALUE 'LATE_PICKUP';
ALTER TYPE "ReportReason" ADD VALUE 'PET_HEALTH';
