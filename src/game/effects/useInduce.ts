import { canInduceOnUse } from '../../runtime/skills/useInduce.ts';
import type { Card, Effect, GameState } from '../model.ts';
import type { EffectApplier } from './induceSkillEffect.ts';

export function activateUseInduce(
  state: GameState,
  effect: Extract<Effect, { kind: 'use-induce' | 'use-count-induce' }>,
  card: Card | undefined,
  apply: EffectApplier,
): GameState {
  if (effect.targetEffectId === null || effect.effects.length === 0) return state;
  const key = `${card?.cardInstanceId ?? ''}:${effect.targetEffectId}`;
  const activationCount = int32(state.skillEffectActivationCounts[key] ?? 0);
  const useCount = card ? (state.skillActivationCounts[card.cardInstanceId] ?? 0) : 0;
  const required = effect.kind === 'use-count-induce' ? int32(effect.requireCount) : 0;
  if (!canInduceOnUse(useCount, required, activationCount, int32(effect.limit))) return state;
  return effect.effects.reduce((current, child) => apply(current, child, card), state);
}

function int32(value: number | bigint): number {
  return Number(BigInt.asIntN(32, typeof value === 'bigint' ? value : BigInt(Math.trunc(value))));
}
