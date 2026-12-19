CREATE TABLE "FilePart" (
    "key" TEXT NOT NULL,
    "part" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "owner" TEXT,
    "expires" TIMESTAMP(3),
    CONSTRAINT "FilePart_pkey" PRIMARY KEY ("key", "part")
);
CREATE INDEX "FilePart_expires_idx" ON "FilePart"("expires");
