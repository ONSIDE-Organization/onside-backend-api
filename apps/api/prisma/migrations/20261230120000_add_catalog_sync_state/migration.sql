-- CreateTable
CREATE TABLE "catalog_sync_state" (
    "id" TEXT NOT NULL,
    "fixture_change_cursor" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_sync_state_pkey" PRIMARY KEY ("id")
);
