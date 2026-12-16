-- AlterTable
ALTER TABLE "predictions" ADD COLUMN     "league_id" UUID;

-- AddForeignKey
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_league_id_fkey" FOREIGN KEY ("league_id") REFERENCES "leagues"("id") ON DELETE SET NULL ON UPDATE CASCADE;
