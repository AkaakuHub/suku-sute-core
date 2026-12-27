import { expect, test } from 'vite-plus/test';
import { advanceLiveUseInduces } from '../../src/runtime/skills/useInduce.ts';
import { liveEmbeddedSkillEffectIds } from '../../src/runtime/skills/handPermanentAbility.ts';
import {
  createLiveDeckBoardState,
  moveLiveHandCardToExtra,
  updateLiveCardSkillUseAtBoardState,
  liveBoardState,
} from '../../src/runtime/cards/deckBoardState.ts';
import {
  createLiveCardMoveEffect,
  applyLiveCardMoveEffect,
} from '../../src/runtime/cards/deckSkillActions.ts';
function effect(id: number, actionType: number, values: Record<string, number>) {
  return {
    id: String(id),
    actionType,
    orderId: id,
    details: Object.entries(values).map(([detailType, effectValue], i) => ({
      id: String(id * 10 + i),
      detailType,
      effectValue,
      targetMood: 0,
      params: [],
    })),
  };
}

test('使用後の除外は参照された効果だけを実行し、他のカードを残す', () => {
  const effects = [
    effect(10, 905, { USE_INDUCE_LIMIT_NUM: 0, USE_INDUCE_EFFECT_ID1: 11 }),
    effect(11, 19, { CARD_MOVE_TYPE: 2 }),
  ];
  expect(liveEmbeddedSkillEffectIds(effects).size).toBe(1);
  const first = advanceLiveUseInduces(effects, 0);
  const second = advanceLiveUseInduces(effects, first.counters.useCount, first.activations);
  expect(second.counters.useActivateCount).toBe(2);
  const board = moveLiveHandCardToExtra(createLiveDeckBoardState([101, 102], [101]), 101);
  const next = first.pending.reduce(
    (current, child) => applyLiveCardMoveEffect(current, 101, createLiveCardMoveEffect(child)),
    board,
  );
  const completed = updateLiveCardSkillUseAtBoardState(next, 101);
  expect(completed.cards.find((c) => c.cardInstanceId === 101)?.boardState).toBe(
    liveBoardState.exclusion,
  );
  expect(completed.cards.find((c) => c.cardInstanceId === 102)?.boardState).toBe(
    liveBoardState.deck,
  );
});

test('使用回数は加算後に判定し、同一周期の複数効果の上限と発動順を個別に保つ', () => {
  const effects = [
    effect(20, 906, {
      USE_COUNT_INDUCE_LIMIT_NUM: 1,
      USE_COUNT_INDUCE_REQUIRE_COUNT: 6,
      USE_COUNT_INDUCE_EFFECT_ID1: 21,
    }),
    effect(21, 19, { CARD_MOVE_TYPE: 2 }),
    effect(22, 906, {
      USE_COUNT_INDUCE_LIMIT_NUM: 0,
      USE_COUNT_INDUCE_REQUIRE_COUNT: 6,
      USE_COUNT_INDUCE_EFFECT_ID1: 23,
    }),
    effect(23, 18, {}),
    effect(24, 905, { USE_INDUCE_LIMIT_NUM: 6, USE_INDUCE_EFFECT_ID1: 25 }),
    effect(25, 5, {}),
  ];
  let state = advanceLiveUseInduces(effects, 0);
  expect(state.pending.map((x) => x.actionType)).toEqual([5]);
  for (let i = 1; i < 12; i++) {
    state = advanceLiveUseInduces(effects, state.counters.useCount, state.activations);
    if (i === 5) expect(state.pending.map((x) => x.actionType)).toEqual([5, 19, 18]);
    if (i > 5 && i < 11) expect(state.pending).toHaveLength(0);
  }
  expect(state.pending.map((x) => x.actionType)).toEqual([18]);
  expect(state.counters).toEqual({ useCount: 12, useActivateCount: 6, useCountActivateCount: 1 });
});
