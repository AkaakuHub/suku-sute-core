import { liveEmbeddedSkillEffectReferenceIds } from './embeddedSkillEffectReferences.ts';
import type { LiveSkillEffect } from './skillTypes.ts';

export function canInduceOnUse(
  useCount: number,
  required: number,
  activations: number,
  limit: number,
) {
  return (limit === 0 || activations < limit) && (required === 0 || useCount % required === 0);
}

function detail(effect: LiveSkillEffect, name: string) {
  const value = effect.details.find((d) => d.detailType === name)?.effectValue;
  if (value === undefined || !Number.isSafeInteger(value) || value < 0)
    throw Error('Invalid use trigger detail: ' + name);
  return value;
}

export function advanceLiveUseInduces(
  effects: readonly LiveSkillEffect[],
  previousUseCount: number,
  previousActivations?: ReadonlyMap<string, number>,
) {
  const useCount = previousUseCount + 1;
  if (!Number.isSafeInteger(useCount) || useCount < 1) throw Error('Invalid card use count');
  const activations = new Map(previousActivations);
  const pending: LiveSkillEffect[] = [];
  const first = new Map<number, number>();
  // DeckCardModel.AbilityActivate checks 905 before 906, after SkillActivate increments UseCount.
  for (const action of [905, 906]) {
    for (const parent of effects) {
      if (parent.actionType !== action) continue;
      const [id] = liveEmbeddedSkillEffectReferenceIds(parent);
      const child = effects.find((e) => e.id === id);
      if (!child) throw Error('Missing use trigger child: ' + parent.id);
      const count = activations.get(parent.id) ?? 0;
      const required = action === 906 ? detail(parent, 'USE_COUNT_INDUCE_REQUIRE_COUNT') : 0;
      const limit = detail(
        parent,
        action === 905 ? 'USE_INDUCE_LIMIT_NUM' : 'USE_COUNT_INDUCE_LIMIT_NUM',
      );
      const enabled = canInduceOnUse(useCount, required, count, limit);
      if (enabled) {
        activations.set(parent.id, count + 1);
        pending.push(child);
      }
      if (!first.has(action)) first.set(action, enabled ? count + 1 : count);
    }
  }
  return {
    activations,
    pending,
    counters: {
      useCount,
      useActivateCount: first.get(905) ?? 0,
      useCountActivateCount: first.get(906) ?? 0,
    },
  };
}
