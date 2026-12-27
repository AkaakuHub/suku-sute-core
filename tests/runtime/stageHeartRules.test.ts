import { expect, test } from 'vite-plus/test';
import { voltageLevelSettings } from '../../src/master/voltageLevelSettings.ts';
import {
  applyStageHeartEffects,
  startHeartCollection,
} from '../../src/runtime/live/stageHeartRules.ts';
import { createLiveHeartRuntimeState } from '../../src/runtime/live/heartRuntime.ts';
import { createLiveHeartLimitState } from '../../src/runtime/live/heartLimit.ts';
import {
  createLiveLoveUpBuffState,
  liveLoveUpBonusScoreValue,
} from '../../src/runtime/skills/loveUpBuff.ts';

function stage(liveStagesId: number) {
  return {
    liveStagesId,
    currentTimeSeconds: 0,
    baseSkillCooldownSeconds: 0.5,
    heartCollectionReadyAt: 0,
    hearts: createLiveHeartRuntimeState(139.259),
    heartLimit: createLiveHeartLimitState(),
    loveUpBuffs: createLiveLoveUpBuffState(),
  };
}

test.each([806061, 806062, 806063, 806064])(
  '会場%sで開始時とスキル5回ごとの効果を加算する',
  (id) => {
    let state = applyStageHeartEffects(stage(id), 0);
    expect(state.hearts.heartLimit).toBe(1_000_100);
    for (let count = 1; count <= 10; count++) {
      state = applyStageHeartEffects(state, count);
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
  expect(applyStageHeartEffects(state, 0)).toBe(state);
  expect(applyStageHeartEffects(state, 5)).toBe(state);
  expect(startHeartCollection(state)).toBe(state);
});
test('マスターのランクと倍率を区間ごとに解決する', () => {
  expect(voltageLevelSettings(1)).toEqual({ minimum: 0, maximum: 1, multiplier: 0n });
  expect(voltageLevelSettings(20)).toEqual({ minimum: 3, maximum: 4, multiplier: 700000n });
  expect(voltageLevelSettings(2000).multiplier).toBe(11000000n);
});
