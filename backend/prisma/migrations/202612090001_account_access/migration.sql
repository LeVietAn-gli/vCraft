ALTER TABLE "User"
  ADD COLUMN "address" VARCHAR(300),
  ADD COLUMN "googleSubject" VARCHAR(255),
  ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "resetDigest" VARCHAR(64),
  ADD COLUMN "resetExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");
CREATE UNIQUE INDEX "User_resetDigest_key" ON "User"("resetDigest");
