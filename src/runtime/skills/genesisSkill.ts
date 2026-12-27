import type { LiveSkillEffect } from './skillTypes.ts';
import { isInt64 } from '../numeric.ts';
import {
  type LiveSkillEffectClock,
  advanceLiveSkillEffectDuration,
  createLiveSkillEffectDuration,
  type LiveSkillEffectDuration,
} from './skillEffectDuration.ts';
import {
  requireLiveSkillEffectDetails,
  requireLiveSkillEffectDetailValue,
} from './skillEffectValue.ts';

export type LiveGenesisEffect = Readonly<{
  effectId: string;
  effectValue: number;
  duration: LiveSkillEffectDuration;
}>;

export type LiveGenesisRollback = Readonly<{
  currentAp: number;
  currentMental: number;
  currentVoltage: bigint;
  currentVoltageLevel: number;
}>;

export type LiveGenesisState = Readonly<{
  effects: readonly LiveGenesisEffect[];
  currentGauge: bigint;
  rollback: LiveGenesisRollback | null;
}>;

export type LiveGenesisAdvanceResult = Readonly<{
  state: LiveGenesisState;
  finishedRollback: LiveGenesisRollback | null;
}>;

export function createLiveGenesisState(): LiveGenesisState {
  return { effects: [], currentGauge: 0n, rollback: null };
}

export function activateLiveGenesisEffect(
  state: LiveGenesisState,
  effect: LiveGenesisEffect,
  rollback: LiveGenesisRollback,
): LiveGenesisState {
  validateGenesisState(state);
  validateRollback(rollback);
  // APK5.1.0のSkillActivateは時間・セクションの終了通知を登録した後も共通の発動処理へ進む。
  const first = state.effects.length === 0;
  return {
    effects: [...state.effects, effect].sort((left, right) => right.effectValue - left.effectValue),
    currentGauge: first
      ? BigInt(
          calculateLiveInitialGenesisGauge({
            currentAp: rollback.currentAp,
            currentMental: rollback.currentMental,
            currentVoltageLevel: rollback.currentVoltageLevel,
          }),
        )
      : state.currentGauge,
    rollback: first ? rollback : state.rollback,
  };
}

export function advanceLiveGenesisState(
  state: LiveGenesisState,
  input: LiveSkillEffectClock,
): LiveGenesisAdvanceResult {
  validateGenesisState(state);
  if (
    !Number.isFinite(input.deltaTimeSeconds) ||
    input.deltaTimeSeconds < 0 ||
    !Number.isSafeInteger(input.sectionChangeCount) ||
    input.sectionChangeCount < 0
  ) {
    throw new Error('Live Genesis clock input is invalid');
  }
  const effects = state.effects.flatMap((effect) => {
    if (input.musicEnded) return [];
    const duration = advanceLiveSkillEffectDuration(effect.duration, input);
    return duration === null ? [] : [{ ...effect, duration }];
  });
  if (effects.length > 0) {
    return {
      state: { ...state, effects },
      finishedRollback: null,
    };
  }
  return {
    state: createLiveGenesisState(),
    finishedRollback: state.effects.length === 0 ? null : state.rollback,
  };
}

export function addLiveGenesisGauge(
  state: LiveGenesisState,
  input: {
    actionType: number;
    gaugeType: 0 | 1 | 2 | 3;
    effectValue: number;
  },
): LiveGenesisState {
  validateGenesisState(state);
  const current = state.effects[0];
  if (current === undefined) return state;
  const delta = calculateLiveGenesisGaugeDelta({
    ...input,
    currentGenesisEffectValue: current.effectValue,
  });
  if (delta === null) return state;
  // APK5.1.0はmax(0, int32(現在値 + 増減量))。0x4325820のADD Wは
  // 0x7FFF_FFFF(2,147,483,647) + 1で負に折り返し、0x43250D4で0になる。
  // Webはmax(0, 現在値 + 増減量)を整数のまま保存し、上限を設けない。
  const next = state.currentGauge + BigInt(delta);
  return { ...state, currentGauge: next < 0n ? 0n : next };
}

export function createLiveGenesisEffect(
  effect: LiveSkillEffect,
  currentTimeSeconds: number,
  applySkillBoost: (value: number) => number,
): LiveGenesisEffect | null {
  if (effect.actionType !== 51 || !Number.isFinite(currentTimeSeconds)) {
    throw new Error('Live Genesis skill input is invalid');
  }
  const details = requireLiveSkillEffectDetails(
    effect.details,
    ['GENESIS_EFFECT_BASE_NUM', 'GENESIS_DISPLAY_TIME_TYPE', 'GENESIS_DISPLAY_TIME'],
    'Genesis',
  );
  return createLiveGenesisEffectFromParameters(
    {
      effectId: effect.id,
      effectBaseNum: BigInt(
        requireLiveSkillEffectDetailValue(details, 'GENESIS_EFFECT_BASE_NUM', 'Genesis'),
      ),
      displayTimeType: BigInt(
        requireLiveSkillEffectDetailValue(details, 'GENESIS_DISPLAY_TIME_TYPE', 'Genesis'),
      ),
      displayTime: BigInt(
        requireLiveSkillEffectDetailValue(details, 'GENESIS_DISPLAY_TIME', 'Genesis'),
      ),
      currentTimeSeconds,
    },
    applySkillBoost,
  );
}

export function createLiveGenesisEffectFromParameters(
  input: Readonly<{
    effectId: string;
    effectBaseNum: bigint;
    displayTimeType: bigint;
    displayTime: bigint;
    currentTimeSeconds: number;
  }>,
  applySkillBoost: (value: number) => number,
): LiveGenesisEffect | null {
  if (
    !isInt64(input.effectBaseNum) ||
    !isInt64(input.displayTimeType) ||
    !isInt64(input.displayTime)
  )
    throw new Error('Live Genesis skill parameters are invalid');
  const displayTimeType = Number(BigInt.asIntN(32, input.displayTimeType));
  const displayTime = Number(BigInt.asIntN(32, input.displayTime));
  if (displayTimeType !== 3 && displayTime < 1) return null;
  const baseValue = Math.fround(
    Math.fround(Number(BigInt.asIntN(32, input.effectBaseNum))) / 10_000,
  );
  const effectValue = baseValue > 0 ? Math.fround(applySkillBoost(baseValue)) : baseValue;
  if (!Number.isFinite(effectValue)) {
    throw new Error('Live Genesis skill effect value is invalid');
  }
  return {
    effectId: input.effectId,
    effectValue,
    duration: createLiveSkillEffectDuration(
      displayTimeType === 1 || displayTimeType === 2 ? displayTimeType : 3,
      displayTimeType === 3 ? 0 : displayTime,
      'Genesis',
    ),
  };
}

export function calculateLiveInitialGenesisGauge(input: {
  currentAp: number;
  currentMental: number;
  currentVoltageLevel: number;
}): number {
  if (
    !Number.isSafeInteger(input.currentAp) ||
    input.currentAp < 0 ||
    !Number.isSafeInteger(input.currentMental) ||
    input.currentMental < 0 ||
    !Number.isSafeInteger(input.currentVoltageLevel) ||
    input.currentVoltageLevel < 0
  ) {
    throw new Error('Live initial Genesis gauge input is invalid');
  }
  // APK5.1.0の初期値はceil(メンタル × 0.25 + (ボルテージLv. + AP) × 5)。
  return Math.ceil(
    Math.fround(
      Math.fround(input.currentMental * 0.25) +
        Math.fround((input.currentVoltageLevel + input.currentAp) * 5),
    ),
  );
}

export function calculateLiveGenesisGaugeDelta(input: {
  actionType: number;
  gaugeType: 0 | 1 | 2 | 3;
  effectValue: number;
  currentGenesisEffectValue: number;
}): number | null {
  if (
    !Number.isSafeInteger(input.actionType) ||
    !Number.isFinite(input.effectValue) ||
    !Number.isFinite(input.currentGenesisEffectValue)
  ) {
    throw new Error('Live Genesis gauge input is invalid');
  }
  // APK5.1.0の増減量はsign(v) × ceil(|v| / √(|v| × 係数) × ジェネシス効果倍率)。
  // 係数はボルテージ1、メンタル0.25、AP 0.02。無限ゲージ(39)だけはtrunc(|v|)。
  const effectValue = Math.fround(input.effectValue);
  if (!Number.isFinite(effectValue)) throw new Error('Live Genesis effect exceeds float range');
  if (effectValue === 0) return null;
  const sign = effectValue < 0 ? -1 : 1;
  const magnitude = Math.abs(effectValue);
  if (input.actionType === 39) {
    return Math.trunc(magnitude);
  }
  const scale = genesisGaugeScale(input.gaugeType);
  if (scale === null) return 0;
  const denominator = Math.fround(Math.sqrt(Math.fround(magnitude * Math.fround(scale))));
  const delta = Math.fround(
    Math.fround(magnitude / denominator) * Math.fround(input.currentGenesisEffectValue),
  );
  if (!Number.isFinite(delta)) throw new Error('Live Genesis gauge delta is invalid');
  return Math.ceil(delta) * sign;
}

function genesisGaugeScale(gaugeType: 0 | 1 | 2 | 3): number | null {
  switch (gaugeType) {
    case 0:
      return null;
    case 1:
      return 1;
    case 2:
      return 0.25;
    case 3:
      return 0.02;
  }
}

function validateGenesisState(state: LiveGenesisState): void {
  if (
    state.currentGauge < 0n ||
    (state.effects.length === 0) !== (state.rollback === null) ||
    state.effects.some(
      (effect, index) =>
        !Number.isFinite(effect.effectValue) ||
        (index > 0 &&
          (state.effects[index - 1]?.effectValue ?? effect.effectValue) < effect.effectValue),
    )
  ) {
    throw new Error('Live Genesis state is invalid');
  }
}

function validateRollback(rollback: LiveGenesisRollback): void {
  if (
    !Number.isSafeInteger(rollback.currentAp) ||
    rollback.currentAp < 0 ||
    !Number.isSafeInteger(rollback.currentMental) ||
    rollback.currentMental < 0 ||
    rollback.currentVoltage < 0n ||
    !Number.isSafeInteger(rollback.currentVoltageLevel) ||
    rollback.currentVoltageLevel < 0
  ) {
    throw new Error('Live Genesis rollback is invalid');
  }
}
