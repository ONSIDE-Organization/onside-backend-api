-- CreateEnum
CREATE TYPE "JobName" AS ENUM ('CATALOG_SYNC', 'LOCK_PREDICTIONS', 'SCORE_PREDICTIONS');

-- CreateEnum
CREATE TYPE "JobRunStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "JobTrigger" AS ENUM ('CRON', 'ADMIN');

-- CreateTable
CREATE TABLE "job_runs" (
    "id" UUID NOT NULL,
    "job" "JobName" NOT NULL,
    "status" "JobRunStatus" NOT NULL DEFAULT 'RUNNING',
    "trigger" "JobTrigger" NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "summary" JSONB,
    "error" TEXT,
    "triggered_by_id" UUID,

    CONSTRAINT "job_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "job_runs_job_started_at_idx" ON "job_runs"("job", "started_at");

-- CreateIndex
CREATE INDEX "job_runs_status_idx" ON "job_runs"("status");
