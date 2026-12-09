CREATE TABLE "WorkshopIntake" (
    "workshopId" UUID PRIMARY KEY REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "accepting" BOOLEAN NOT NULL DEFAULT true,
    "maxQuantity" INTEGER CHECK ("maxQuantity" > 0)
);
ALTER TABLE "Bid" ADD COLUMN "completionAt" TIMESTAMPTZ(3);
ALTER TABLE "AllocationPlanItem" ADD COLUMN "completionAt" TIMESTAMPTZ(3);
ALTER TABLE "ProductionTask" ADD COLUMN "handedOverAt" TIMESTAMPTZ(3);
UPDATE "ProductionTask" SET "handedOverAt" = COALESCE("completedAt", "updatedAt") AT TIME ZONE 'UTC'
WHERE status = 'COMPLETED';
