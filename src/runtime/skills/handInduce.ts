import { liveEmbeddedSkillEffectReferenceIds } from './embeddedSkillEffectReferences.ts';
import type { LiveSkillEffect } from './skillTypes.ts';

export type LiveHandTrigger =
  | Readonly<{
      kind: 'voltage-base-level-increase' | 'section-change' | 'heart-collect';
      count: number;
    }>
  | Readonly<{
      kind: 'skill';
      sameCard: boolean;
      charactersId: number;
      skillIcon: number;
      unitIds: readonly number[];
    }>;

export type LiveHandCounter = Readonly<{
  handActivateCount: number;
  handHeartCollectCount: number;
}>;

export function collectHandHearts(
  counter: LiveHandCounter,
  count: number,
  threshold: number,
  limit: number,
): LiveHandCounter {
  const collected = (counter.handHeartCollectCount + count) | 0;
  if ((limit !== 0 && counter.handActivateCount >= limit) || collected < threshold)
    return { ...counter, handHeartCollectCount: collected };
  return { handActivateCount: (counter.handActivateCount + 1) | 0, handHeartCollectCount: 0 };
}

function detail(effect: LiveSkillEffect, type: string) {
  const value = effect.details.find((d) => d.detailType === type)?.effectValue;
  if (value === undefined || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Invalid hand trigger detail: ' + type);
  return value;
}

export function advanceLiveHandCounter(
  effect: LiveSkillEffect,
  counter: LiveHandCounter,
  event: LiveHandTrigger,
): LiveHandCounter {
  const type = detail(effect, 'HAND_INDUCE_TYPE');
  if (type < 1 || type > 8) throw new Error('Invalid hand trigger');
  const value = detail(effect, 'HAND_INDUCE_TYPE_VALUE');
  const limit = detail(effect, 'HAND_INDUCE_LIMIT_NUM');
  let count: number;
  if (event.kind === 'skill') {
    const matches =
      (type === 1 && event.charactersId === value) ||
      (type === 2 && event.skillIcon === value) ||
      (type === 6 && event.sameCard) ||
      (type === 7 && event.unitIds.includes(value)) ||
      type === 8;
    if (!matches) return counter;
    count = 1;
  } else {
    if (!Number.isSafeInteger(event.count) || event.count <= 0)
      throw new Error('Invalid hand event count');
    if (event.kind === 'heart-collect')
      return type === 5 ? collectHandHearts(counter, event.count, value, limit) : counter;
    if (type !== (event.kind === 'section-change' ? 4 : 3)) return counter;
    count = event.count;
  }
  const next = counter.handActivateCount + count;
  return { ...counter, handActivateCount: limit === 0 ? next : Math.min(next, limit) };
}

export function endLiveHandEffect(
  effect: LiveSkillEffect,
  counter: LiveHandCounter,
): LiveHandCounter {
  const memory = detail(effect, 'HAND_INDUCE_LIMIT_MEMOLY_TYPE');
  if (memory !== 1 && memory !== 2) throw new Error('Invalid hand trigger memory');
  return {
    handActivateCount: memory === 2 ? counter.handActivateCount : 0,
    handHeartCollectCount: 0,
  };
}

export type LiveHandCounters = ReadonlyMap<string, LiveHandCounter>;
const zero = { handActivateCount: 0, handHeartCollectCount: 0 };

export function advanceLiveHandInduces(
  effects: readonly LiveSkillEffect[],
  previous: LiveHandCounters | undefined,
  event: LiveHandTrigger | null,
) {
  const counters = new Map<string, LiveHandCounter>();
  const pending: { effect: LiveSkillEffect; count: number }[] = [];
  let first: LiveHandCounter | undefined;
  for (const parent of effects) {
    if (parent.actionType !== 903) continue;
    const counter = previous?.get(parent.id) ?? zero;
    const next =
      event === null
        ? endLiveHandEffect(parent, counter)
        : advanceLiveHandCounter(parent, counter, event);
    counters.set(parent.id, next);
    first ??= next;
    if (!event || next.handActivateCount === counter.handActivateCount) continue;
    const [id] = liveEmbeddedSkillEffectReferenceIds(parent);
    const effect = effects.find((child) => child.id === id);
    if (!effect) throw new Error('HAND_INDUCE_EFFECT_ID1: ' + parent.id);
    pending.push({ effect, count: next.handActivateCount - counter.handActivateCount });
  }
  return { counters, first, pending };
}
