import { describe, expect, test } from 'vite-plus/test';
import {
  advanceLiveHandPermanentState,
  liveEmbeddedSkillEffectIds,
} from '../../src/runtime/skills/handPermanentAbility.ts';
import type { LiveSkillEffect } from '../../src/runtime/skills/skillTypes.ts';

describe('HandPermanentAbility', () => {
  test('初期配布で901を発動せず、追加で引いた個体だけを対象にする', () => {
    const effects = [permanentEffect(), embeddedEffect(), drawSuccessInduceEffect(), falseEffect()];
    const cards = [10, 20].map((cardInstanceId) => ({ cardInstanceId, effects }));
    const initial = advanceLiveHandPermanentState([], cards, [10], 0);
    expect(initial.activated.map((e) => e.effect.actionType)).toEqual([18]);
    const later = advanceLiveHandPermanentState(initial.state, cards, [10, 20], 1);
    expect(later.activated.map((e) => [e.cardInstanceId, e.effect.actionType])).toEqual([
      [20, 901],
      [20, 18],
    ]);
    const left = advanceLiveHandPermanentState(later.state, cards, [20], 1);
    const redraw = advanceLiveHandPermanentState(left.state, cards, [20, 10], 3);
    expect(redraw.activated.map((e) => e.effect.actionType)).toEqual([901, 18]);
  });
  test('補充した順にカードごとのドロー成功効果、手札常時効果を順に発動する', () => {
    const effects = [permanentEffect(), embeddedEffect(), drawSuccessInduceEffect(), falseEffect()];
    const cards = [10, 20].map((cardInstanceId) => ({ cardInstanceId, effects }));
    const { activated, state } = advanceLiveHandPermanentState([], cards, [20, 10], 1);
    expect(activated.map((e) => [e.cardInstanceId, e.effect.actionType])).toEqual([
      [20, 901],
      [20, 18],
      [10, 901],
      [10, 18],
    ]);
    expect(advanceLiveHandPermanentState(state, cards, [10, 20], 1).activated).toHaveLength(0);
  });
  test('手札進入で内包effectをactivateし、離脱でdeactivateする', () => {
    const effects = [permanentEffect(), embeddedEffect()];
    const entered = advanceLiveHandPermanentState([], [{ cardInstanceId: 10, effects }], [10], 1);
    expect(entered.activated.map((entry) => entry.effect.id)).toEqual(['18']);
    expect(entered.deactivated).toEqual([]);
    expect(entered.state[0]?.activeEffectIds).toEqual([]);

    const left = advanceLiveHandPermanentState(
      entered.state,
      [{ cardInstanceId: 10, effects }],
      [],
      1,
    );
    expect(left.activated).toEqual([]);
    expect(left.deactivated.map((entry) => entry.effect.id)).toEqual(['18']);
    expect(left.state).toEqual([]);
  });

  test('DrawSuccessInduceを手札進入対象とし、内包effectをroot dispatchから除外する', () => {
    const induce = drawSuccessInduceEffect();
    const effects = [induce, embeddedEffect(), falseEffect()];
    const entered = advanceLiveHandPermanentState([], [{ cardInstanceId: 10, effects }], [10], 1);

    expect(entered.activated.map((entry) => entry.effect.id)).toEqual(['901']);
    expect(liveEmbeddedSkillEffectIds(effects)).toEqual(new Set(['18', '19']));
  });
});

function permanentEffect(): LiveSkillEffect {
  return {
    id: '904',
    actionType: 904,
    orderId: 1,
    details: [
      {
        id: '9040',
        detailType: 'HAND_PERMANENT_EFFECT_ID1',
        targetMood: 0,
        effectValue: 18,
        params: [],
      },
    ],
  };
}

function embeddedEffect(): LiveSkillEffect {
  return {
    id: '18',
    actionType: 18,
    orderId: 2,
    details: [
      {
        id: '180',
        detailType: 'CHANGE_PARAM_VALUE_CALC_TYPE',
        targetMood: 0,
        effectValue: 1,
        params: [],
      },
    ],
  };
}

function falseEffect(): LiveSkillEffect {
  return { ...embeddedEffect(), id: '19' };
}

function drawSuccessInduceEffect(): LiveSkillEffect {
  return {
    id: '901',
    actionType: 901,
    orderId: 1,
    details: [
      induceDetail('9010', 'DRAW_SUCCESS_INDUCE_BRANCH_TYPE', 1),
      induceDetail('9011', 'DRAW_SUCCESS_INDUCE_BRANCH_VALUE', 0),
      induceDetail('9012', 'DRAW_SUCCESS_INDUCE_EFFECT_ID1', 18),
      induceDetail('9013', 'DRAW_SUCCESS_INDUCE_EFFECT_ID2', 19),
    ],
  };
}

function induceDetail(id: string, detailType: string, effectValue: number) {
  return { id, detailType, targetMood: 0, effectValue, params: [] };
}
