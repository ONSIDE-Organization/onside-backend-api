import { PredictionOption, PredictionOptionKey } from '@prisma/client';

export type PredictionOptionView = {
  id: string;
  label: string;
  key: PredictionOptionKey;
  clubId: string | null;
  playerId: string | null;
  sortOrder: number;
};

export function toOptionView(option: PredictionOption): PredictionOptionView {
  return {
    id: option.id,
    label: option.label,
    key: option.key,
    clubId: option.clubId,
    playerId: option.playerId,
    sortOrder: option.sortOrder,
  };
}

export function optionLabels(options: Array<{ label: string }>): string[] {
  return options.map((option) => option.label);
}
