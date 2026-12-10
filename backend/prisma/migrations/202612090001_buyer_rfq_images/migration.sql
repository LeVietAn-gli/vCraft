CREATE TABLE "RfqImage" (
  "id" UUID NOT NULL,
  "rfqId" UUID NOT NULL,
  "imageUrl" TEXT NOT NULL,
  "thumbUrl" TEXT NOT NULL,
  "altText" VARCHAR(300),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RfqImage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RfqImage_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "Rfq"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "RfqImage_imageUrl_key" ON "RfqImage"("imageUrl");
CREATE UNIQUE INDEX "RfqImage_thumbUrl_key" ON "RfqImage"("thumbUrl");
CREATE INDEX "RfqImage_rfqId_createdAt_idx" ON "RfqImage"("rfqId", "createdAt");
