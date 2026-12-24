import { Prediction, PredictionOption } from '@prisma/client';
import { toOptionView } from './prediction-options';

export function toPredictionView(
  prediction: Prediction & { optionRows?: PredictionOption[] },
) {
  const optionRows = [...(prediction.optionRows ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  return {
    id: prediction.id,
    matchweekId: prediction.matchweekId,
    matchId: prediction.matchId,
    leagueId: prediction.leagueId,
    scope: prediction.scope,
    category: prediction.category,
    question: prediction.question,
    options: optionRows.map(toOptionView),
    optionLabels: optionRows.map((row) => row.label),
    resolutionType: prediction.resolutionType,
    resolutionConfig: prediction.resolutionConfig,
    status: prediction.status,
    correctOption: prediction.correctOption,
    correctOptionId: prediction.correctOptionId,
    pointsValue: prediction.pointsValue,
    deadline: prediction.deadline,
    resolvedAt: prediction.resolvedAt,
    createdAt: prediction.createdAt,
  };
}
