import { liveDeckSkillCostDelta } from '../../runtime/skills/skillCostBuff.ts';
import { liveCurrentHandCardInstanceIds } from '../../runtime/cards/liveHand.ts';
import { boardCardIds } from './deckBoard.ts';
import { liveBoardState } from '../../runtime/cards/deckBoardState.ts';
import { applyAction52SkillBoost } from '../effects/action52SkillBoost.ts';
import type { Card, GameState } from '../model.ts';
import type { DeckSkillCostChangeEffect } from '../skillCostChangeTypes.ts';

export function applyDeckSkillCostChange(
  state: GameState,
  effect: DeckSkillCostChangeEffect,
  source: Card | undefined,
  multiplier: number,
  addValue: number,
): GameState {
  const deckIds = new Set(boardCardIds(state, liveBoardState.deck));
  const candidates =
    effect.targetRange === 2
      ? liveCurrentHandCardInstanceIds(state).flatMap((id) =>
          state.deck.filter((card) => card.cardInstanceId === id),
        )
      : effect.targetRange === 3
        ? state.deck.filter((card) => deckIds.has(card.cardInstanceId))
        : state.deck;
  const targets = candidates.filter((card) => {
    switch (effect.target) {
      case 'all':
        return true;
      case 'member':
        return card.charactersId === effect.targetId;
      case 'main-effect':
        return card.skillMainEffect === effect.targetId;
      case 'unit':
        return card.unitIds.includes(effect.targetId);
      case 'token-series':
        return card.tokenCardSeriesIds.includes(effect.targetId);
    }
  });
  if (targets.length === 0) return state;
  const rawNum = Number(BigInt.asIntN(32, BigInt(Math.trunc(effect.num))));
  let next = state;
  const amount = liveDeckSkillCostDelta(rawNum, addValue, multiplier, (base) => {
    if (!source) throw new Error('デッキカードのスキルコスト変更元がありません。');
    const boosted = applyAction52SkillBoost(next, source, base);
    next = boosted.state;
    return boosted.value;
  });
  return {
    ...next,
    onceSkillCostChanges: targets.reduce(
      (changes, card) => ({
        ...changes,
        [card.cardInstanceId]: (changes[card.cardInstanceId] ?? 0) + amount,
      }),
      next.onceSkillCostChanges,
    ),
  };
}
