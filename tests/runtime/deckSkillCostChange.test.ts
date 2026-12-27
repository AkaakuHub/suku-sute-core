import { expect, test } from 'vite-plus/test';
import {
  createLiveDeckBoardState,
  moveLiveHandCardToExtra,
} from '../../src/runtime/cards/deckBoardState.ts';
import {
  activateLiveDeckSkillCostChange,
  createLiveSkillCostBuffState,
  consumeLiveSkillCostBuffs,
  resolveLiveSkillCost,
  liveDeckSkillCostDelta,
} from '../../src/runtime/skills/skillCostBuff.ts';
const card = (cardInstanceId: number) => ({
  cardInstanceId,
  charactersId: 1,
  unitIds: [1],
  mainEffect: 1,
  skillMainEffect: 1,
  tokenCardSeriesIds: [2],
});
function effect(range: number, target = 2) {
  return {
    id: '1',
    actionType: 29,
    orderId: 1,
    details: Object.entries({
      CHANGE_DECK_AP_NUM: -20000,
      CHANGE_DECK_AP_TARGET_RANGE: range,
      CHANGE_DECK_AP_TARGET_TYPE: 5,
      CHANGE_DECK_AP_TARGET_TYPE_ID: target,
    }).map(([detailType, effectValue], i) => ({
      id: String(i),
      detailType,
      effectValue,
      targetMood: 0,
      params: [],
    })),
  };
}
const board = moveLiveHandCardToExtra(createLiveDeckBoardState([1, 2, 3, 4], [1, 2, 3]), 1);
const cards = [1, 2, 3, 4].map(card);
const power = { addValue: 0, multiplyFactor: 1 };
test('発動時の手札だけに個別に一回分のAP軽減を登録する', () => {
  const next = activateLiveDeckSkillCostChange(
    createLiveSkillCostBuffState(),
    effect(2),
    board,
    cards,
    power,
    (x) => x,
  );
  const costs = (state: typeof next) =>
    [1, 2, 3, 4, 5].map((id) => resolveLiveSkillCost(7, state, card(id), 'hand'));
  expect(costs(next)).toEqual([7, 5, 5, 7, 7]);
  expect(costs(consumeLiveSkillCostBuffs(next, card(2), 'hand'))).toEqual([7, 7, 5, 7, 7]);
});
test('山札の対象は引いた後にも残り、対象なしのときは増幅を消費しない', () => {
  const empty = createLiveSkillCostBuffState();
  const state = activateLiveDeckSkillCostChange(
    empty,
    effect(3),
    board,
    cards,
    power,
    (x) => x * 1.1,
  );
  expect(resolveLiveSkillCost(7, state, card(4), 'hand')).toBe(4);
  expect(
    activateLiveDeckSkillCostChange(empty, effect(1, 3), board, cards, power, () => {
      throw Error();
    }),
  ).toBe(empty);
  expect(
    liveDeckSkillCostDelta(10001, 0, 1, () => {
      throw Error();
    }),
  ).toBe(2);
});
