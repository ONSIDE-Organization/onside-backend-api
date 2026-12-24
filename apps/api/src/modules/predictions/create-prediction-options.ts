import { PredictionOptionKey, Prisma } from '@prisma/client';

export type OptionInput = {
  label: string;
  key?: PredictionOptionKey;
  clubId?: string | null;
  playerId?: string | null;
};

export async function writePredictionOptions(
  tx: Prisma.TransactionClient | { predictionOption: Prisma.TransactionClient['predictionOption'] },
  predictionId: string,
  options: OptionInput[],
) {
  await tx.predictionOption.createMany({
    data: options.map((option, index) => ({
      predictionId,
      label: option.label,
      sortOrder: index,
      key: option.key ?? inferKey(option.label),
      clubId: option.clubId ?? null,
      playerId: option.playerId ?? null,
    })),
  });
}

export function inferKey(label: string): PredictionOptionKey {
  const normalized = label.trim().toLowerCase();
  if (normalized === 'draw') return 'DRAW';
  if (normalized === 'yes') return 'YES';
  if (normalized === 'no') return 'NO';
  return 'CUSTOM';
}
