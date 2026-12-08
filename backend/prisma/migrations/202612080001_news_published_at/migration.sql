ALTER TABLE "News" ADD COLUMN "publishedAt" TIMESTAMPTZ(3);
UPDATE "News" SET "publishedAt" = "createdAt" WHERE "published";

DROP INDEX "News_published_createdAt_idx";
CREATE INDEX "News_published_publishedAt_idx" ON "News"("published", "publishedAt");
