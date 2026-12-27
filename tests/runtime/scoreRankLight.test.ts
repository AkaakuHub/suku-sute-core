import { expect, test } from 'vite-plus/test';
import { projectLiveScoreRankLightCounts } from '../../src/runtime/live/scoreRankLight.ts';

const thresholds = {
  bRankScore: 1_000n,
  aRankScore: 2_000n,
  sRankScore: 3_000n,
};

test('Liveランクlightは各score区間の到達率を35／21／15枚へ切り捨て投影する', () => {
  expect(projectLiveScoreRankLightCounts(999n, thresholds)).toEqual({
    blue: 34,
    green: 0,
    yellow: 0,
  });
  expect(projectLiveScoreRankLightCounts(1_999n, thresholds)).toEqual({
    blue: 35,
    green: 20,
    yellow: 0,
  });
  expect(projectLiveScoreRankLightCounts(2_999n, thresholds)).toEqual({
    blue: 35,
    green: 21,
    yellow: 14,
  });
});

test('Liveランクlightは各rank到達時に直前区間を全点灯する', () => {
  expect(projectLiveScoreRankLightCounts(1_000n, thresholds)).toEqual({
    blue: 35,
    green: 0,
    yellow: 0,
  });
  expect(projectLiveScoreRankLightCounts(2_000n, thresholds)).toEqual({
    blue: 35,
    green: 21,
    yellow: 0,
  });
  expect(projectLiveScoreRankLightCounts(4_000n, thresholds)).toEqual({
    blue: 35,
    green: 21,
    yellow: 15,
  });
});

test('単一目標は71灯を先頭から連続して点灯し、目標超過で全灯を保つ', () => {
  const lights = (score: bigint) =>
    projectLiveScoreRankLightCounts(score, { targetScore: 1_800_000n });
  expect(lights(0n)).toEqual({ blue: 0, green: 0, yellow: 0 });
  expect(lights(900_000n)).toEqual({ blue: 35, green: 0, yellow: 0 });
  expect(lights(1_440_000n)).toEqual({ blue: 35, green: 21, yellow: 0 });
  expect(lights(1_799_999n)).toEqual({ blue: 35, green: 21, yellow: 14 });
  expect(lights(1_800_000n)).toEqual({ blue: 35, green: 21, yellow: 15 });
  expect(lights(22_879_567_221_307n)).toEqual(lights(1_800_000n));
});

test('単一目標とランク設定を区別し、不正なランク間隔を拒否する', () => {
  expect(() =>
    projectLiveScoreRankLightCounts(0n, { ...thresholds, aRankScore: 1_000n }),
  ).toThrow();
  expect(() => projectLiveScoreRankLightCounts(0n, { targetScore: 0n })).toThrow();
});

test('点灯時の到達率は単精度に丸めてから灯数を掛ける', () => {
  expect(projectLiveScoreRankLightCounts(99_999_999n, { targetScore: 100_000_000n }).yellow).toBe(
    15,
  );
});
