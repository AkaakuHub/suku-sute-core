import {
  calculateLiveSkillCoolTime,
  createLiveSkillCoolTimeProfile,
} from '../../runtime/live/skillActivation.ts';
import type { GameState } from '../model.ts';
import type { SkillCooldownEffectInput } from '../skillCooldownTypes.ts';

export function activateSkillCooldown(
  state: GameState,
  effect: SkillCooldownEffectInput,
): GameState {
  const suppressDuration = effect.invocationType === 0x388 || effect.invocationType === 0x38b;
  const base: GameState['skillCooldownEffects'][number] = {
    id: state.nextSkillCooldownEffectId,
    num: Math.fround(effect.num),
    deckUnderAdd: Math.fround(effect.deckUnderAdd),
    deckOverAdd: Math.fround(effect.deckOverAdd),
    deckUnderLimit: int32(effect.deckUnderLimit),
    deckOverLimit: int32(effect.deckOverLimit),
    deckCardMax: effect.deckCardMax,
    deckCardCountAtActivation: state.deck.length,
    duration: effect.duration,
    updatesWithDeckCount: !suppressDuration,
    remainingSeconds:
      suppressDuration || effect.duration.kind !== 'milliseconds'
        ? null
        : Math.fround(Math.fround(effect.duration.value) / Math.fround(1000)),
    remainingSections:
      suppressDuration || effect.duration.kind !== 'sections' ? null : effect.duration.value,
    deactivationKey: effect.deactivationKey ?? null,
  };
  return {
    ...state,
    skillCooldownEffects: [...state.skillCooldownEffects, base],
    nextSkillCooldownEffectId: state.nextSkillCooldownEffectId + 1,
  };
}

export function skillCooldownSeconds(
  state: GameState,
  effect: GameState['skillCooldownEffects'][number],
): number {
  const profile = createLiveSkillCoolTimeProfile(effect, state.track.songTime);
  if (effect.deckCardMax === null) return profile.baseSeconds;
  const deckCardCount = effect.updatesWithDeckCount
    ? state.deck.length
    : effect.deckCardCountAtActivation;
  return calculateLiveSkillCoolTime(profile, deckCardCount, effect.deckCardMax);
}

function int32(value: number): number {
  return Number(BigInt.asIntN(32, BigInt(Math.trunc(value))));
}

export function advanceSkillCooldownEffects(state: GameState, elapsedSeconds: number): GameState {
  return {
    ...state,
    skillCooldownEffects: state.skillCooldownEffects.flatMap((effect) => {
      if (effect.remainingSeconds === null) return [effect];
      const remainingSeconds = Math.fround(effect.remainingSeconds - Math.fround(elapsedSeconds));
      return remainingSeconds > 0 ? [{ ...effect, remainingSeconds }] : [];
    }),
  };
}

export function expireSkillCooldownSections(state: GameState): GameState {
  return {
    ...state,
    skillCooldownEffects: state.skillCooldownEffects.flatMap((effect) => {
      if (effect.remainingSections === null) return [effect];
      const remainingSections = effect.remainingSections - 1n;
      return remainingSections > 0n ? [{ ...effect, remainingSections }] : [];
    }),
  };
}

export function deactivateSkillCooldownEffects(
  state: GameState,
  deactivationKey: string,
): GameState {
  return {
    ...state,
    skillCooldownEffects: state.skillCooldownEffects.filter(
      (effect) => effect.deactivationKey !== deactivationKey,
    ),
  };
}
