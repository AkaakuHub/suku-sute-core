import { expect, test } from 'vite-plus/test';
import { voltageLevelSettings } from '../../src/master/voltageLevelSettings.ts';
import {
  applyStageHeartEffects,
  startHeartCollection,
} from '../../src/runtime/live/stageHeartRules.ts';
import {
  createLiveHeartRuntimeState,
  spawnLiveBeatHearts,
  liveHeartCount,
} from '../../src/runtime/live/heartRuntime.ts';
import { createLiveHeartLimitState } from '../../src/runtime/live/heartLimit.ts';
import {
  createLiveLoveUpBuffState,
  liveLoveUpBonusScoreValue,
} from '../../src/runtime/skills/loveUpBuff.ts';

function stage(liveStagesId: number) {
  return {
    liveStagesId,
    lapsedCount: 0,
    currentTimeSeconds: 0,
    baseSkillCooldownSeconds: 0.5,
    heartCollectionReadyAt: 0,
    hearts: createLiveHeartRuntimeState(139.259),
    heartLimit: createLiveHeartLimitState(),
    loveUpBuffs: createLiveLoveUpBuffState(),
  };
}

function applyLimit(
  state: ReturnType<typeof stage>,
  hearts: ReturnType<typeof createLiveHeartRuntimeState>,
  lapsed: number,
) {
  return { ...state, hearts, lapsedCount: state.lapsedCount + lapsed };
}

test.each([806061, 806062, 806063, 806064])(
  '会場%sで開始時とスキル5回ごとの効果を加算する',
  (id) => {
    let state = applyStageHeartEffects(stage(id), 0, applyLimit);
    expect(state.hearts.heartLimit).toBe(1_000_100);
    for (let count = 1; count <= 10; count++) {
      state = applyStageHeartEffects(state, count, applyLimit);
      const times = Math.floor(count / 5);
      expect(state.hearts.heartLimit).toBe(1_000_100 - 100_000 * times);
      expect(liveLoveUpBonusScoreValue(state.loveUpBuffs)).toBe(200_000 * times);
    }
  },
);
test('クールタイム中は回収せず、境界で再び受け付ける', () => {
  const state = stage(806061);
  const started = startHeartCollection(state);
  expect(started?.heartCollectionReadyAt).toBe(0.5);
  expect(
    startHeartCollection({ ...state, heartCollectionReadyAt: 0.5, currentTimeSeconds: 0.49 }),
  ).toBeNull();
  expect(
    startHeartCollection({ ...state, heartCollectionReadyAt: 0.5, currentTimeSeconds: 0.5 })
      ?.heartCollectionReadyAt,
  ).toBe(1);
});
test('通常会場にはグランプリの効果を適用しない', () => {
  const state = stage(100011);
  expect(applyStageHeartEffects(state, 0, applyLimit)).toBe(state);
  expect(applyStageHeartEffects(state, 5, applyLimit)).toBe(state);
  expect(startHeartCollection(state)).toBe(state);
});
test('マスターのランクと倍率を区間ごとに解決する', () => {
  expect(voltageLevelSettings(1)).toEqual({ minimum: 0, maximum: 1, multiplier: 0n });
  expect(voltageLevelSettings(20)).toEqual({ minimum: 3, maximum: 4, multiplier: 700000n });
  expect(voltageLevelSettings(2000).multiplier).toBe(11000000n);
});

test('会場の5回目の効果で失う分を渡し、同じハートを重複して数えない', () => {
  const initial = applyStageHeartEffects(stage(806061), 0, applyLimit);
  const filled = spawnLiveBeatHearts(initial.hearts, 950100, (min, max) => (min + max) / 2);
  const reduced = applyStageHeartEffects({ ...initial, hearts: filled.state }, 5, applyLimit);
  expect(reduced.lapsedCount).toBe(50000);
  expect(liveHeartCount(reduced.hearts)).toBe(900100);
  expect(applyStageHeartEffects(reduced, 6, applyLimit).lapsedCount).toBe(50000);
});
