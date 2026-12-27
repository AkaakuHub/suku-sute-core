export type LiveScoreRankLightCounts = Readonly<{
  blue: number;
  green: number;
  yellow: number;
}>;

const lightCounts = {
  blue: 35,
  green: 21,
  yellow: 15,
} as const;

export type LiveScoreTarget =
  | Readonly<{ targetScore: bigint }>
  | Readonly<{ bRankScore: bigint; aRankScore: bigint; sRankScore: bigint }>;

export function projectLiveScoreRankLightCounts(
  displayScore: bigint,
  thresholds: LiveScoreTarget,
): LiveScoreRankLightCounts {
  if (displayScore < 0n) throw new Error('Live display score is negative');
  if ('targetScore' in thresholds) {
    if (thresholds.targetScore <= 0n) throw new Error('Live target score is invalid');
    const { blue, green, yellow } = lightCounts;
    const lit = litCount(displayScore, 0n, thresholds.targetScore, blue + green + yellow);
    return {
      blue: Math.min(blue, lit),
      green: Math.min(green, Math.max(0, lit - blue)),
      yellow: Math.max(0, lit - blue - green),
    };
  }
  if (
    thresholds.bRankScore <= 0n ||
    thresholds.aRankScore <= thresholds.bRankScore ||
    thresholds.sRankScore <= thresholds.aRankScore
  ) {
    throw new Error('Live score rank light input is invalid');
  }
  return {
    blue: litCount(displayScore, 0n, thresholds.bRankScore, lightCounts.blue),
    green: litCount(displayScore, thresholds.bRankScore, thresholds.aRankScore, lightCounts.green),
    yellow: litCount(
      displayScore,
      thresholds.aRankScore,
      thresholds.sRankScore,
      lightCounts.yellow,
    ),
  };
}

function litCount(score: bigint, rangeStart: bigint, rangeEnd: bigint, count: number): number {
  if (score < rangeStart) return 0;
  if (score >= rangeEnd) return count;
  const rate = Math.fround(Number(score - rangeStart) / Number(rangeEnd - rangeStart));
  return Math.floor(Math.fround(rate * count));
}
