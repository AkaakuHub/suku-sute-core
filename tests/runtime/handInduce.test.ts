import { expect, test } from 'vite-plus/test';
import { advanceLiveHandInduces } from '../../src/runtime/skills/handInduce.ts';
import { liveEmbeddedSkillEffectIds } from '../../src/runtime/skills/handPermanentAbility.ts';

function source(id: number, threshold: number, memory: number) {
  return {
    id: String(id),
    actionType: 903,
    orderId: id,
    details: Object.entries({
      HAND_INDUCE_TYPE: 5,
      HAND_INDUCE_TYPE_VALUE: threshold,
      HAND_INDUCE_LIMIT_NUM: 1,
      HAND_INDUCE_LIMIT_MEMOLY_TYPE: memory,
      HAND_INDUCE_EFFECT_ID1: id + 1,
    }).map(([detailType, effectValue], i) => ({
      id: String(id * 10 + i),
      detailType,
      effectValue,
      targetMood: 0,
      params: [],
    })),
  };
}
const effects = [
  source(10, 3, 1),
  { id: '11', actionType: 1, orderId: 11, details: [] },
  source(20, 5, 2),
  { id: '21', actionType: 14, orderId: 21, details: [] },
];
const collect = (count: number) => ({ kind: 'heart-collect', count }) as const;

test('同一の手札に複数の回収条件があるとき、条件ごとに累積して参照先だけを発動する', () => {
  expect(liveEmbeddedSkillEffectIds(effects).size).toBe(2);
  const first = advanceLiveHandInduces(effects, undefined, collect(3));
  expect(first.pending.map((p) => p.effect.actionType)).toEqual([1]);
  const second = advanceLiveHandInduces(effects, first.counters, collect(2));
  expect(second.pending.map((p) => p.effect.actionType)).toEqual([14]);
  expect(advanceLiveHandInduces(effects, second.counters, collect(5)).pending).toHaveLength(0);
});
test('手札を離れたら回収累計を破棄し、記憶設定2の発動回数を保持する', () => {
  const active = advanceLiveHandInduces(effects, undefined, collect(7));
  const ended = advanceLiveHandInduces(effects, active.counters, null);
  const next = advanceLiveHandInduces(effects, ended.counters, collect(7));
  expect(next.pending.map((p) => p.effect.actionType)).toEqual([1]);
});
