import { expect, test } from 'vite-plus/test';
import { activateLiveApInfinitySkillEffect } from '../../src/runtime/skills/apInfinity.ts';
import {
  advanceLiveAutomaticGaugeRuntime,
  createLiveAutomaticGaugeRuntimeState,
  type LiveAutomaticGaugeRuntimeInput,
} from '../../src/runtime/live/automaticGaugeRuntime.ts';
import type { LiveSkillEffect } from '../../src/runtime/skills/skillTypes.ts';
import { advanceLiveGenesisRuntime } from '../../src/runtime/live/gaugeEffect.ts';
import { createLiveGenesisState } from '../../src/runtime/skills/genesisSkill.ts';

const input: LiveAutomaticGaugeRuntimeInput = {
  maximumAp: 20,
  apIncreaseIntervalSeconds: 1,
  maximumMental: 2,
  mentalDecreaseIntervalSeconds: 1,
  mentalRecoveryTimeSeconds: 1,
  mentalRecoveryValue: 1,
  voltageIncreaseIntervalSeconds: 1,
  voltageThresholds: [
    { voltageLevel: 1, requiredVoltagePoint: 1n },
    { voltageLevel: 2, requiredVoltagePoint: 31n },
  ],
  maximumVoltageLevel: 2,
};

const apInfinityEffect: LiveSkillEffect = {
  id: '10215230010',
  actionType: 39,
  orderId: 1,
  details: [
    {
      id: '102152300100',
      detailType: 'INFINITY_GAUGE_TYPE',
      targetMood: 0,
      effectValue: 1,
      params: [],
    },
    {
      id: '102152300101',
      detailType: 'INFINITY_GAUGE_DISPLAY_TIME_TYPE',
      targetMood: 0,
      effectValue: 3,
      params: [],
    },
    {
      id: '102152300102',
      detailType: 'INFINITY_GAUGE_DISPLAY_TIME',
      targetMood: 0,
      effectValue: 0,
      params: [],
    },
  ],
};

test('通常時のAP無限化はAPを最大まで満たし、表示値を隠す', () => {
  const initial = createLiveAutomaticGaugeRuntimeState(input);
  const state = {
    gauges: { ...initial, ap: { ...initial.ap, currentAp: 4, timerSeconds: 0.5 } },
    genesis: createLiveGenesisState(),
  };
  const infinityState = activateLiveApInfinitySkillEffect(state, apInfinityEffect);
  const frame = advanceLiveAutomaticGaugeRuntime(infinityState.gauges, 2, input, {
    setVoltage: (value: bigint) => value,
    setAp: (value) => value,
    addAp: (value, amount) => value + amount,
    genesisSkillActive: false,
    stopVoltageIncreaseRequestCount: 0,
    disableMentalDown: false,
    mentalDecreaseIntervalFactor: 1,
    subMentalOne: (currentMental) => Math.max(currentMental - 1, 0),
    addVoltage: (currentVoltage) => currentVoltage + 1n,
  });

  expect(frame.state.apInfinity).toBe(true);
  expect(frame.state.ap).toEqual({
    currentAp: 20,
    maxAp: 20,
    timerSeconds: 0.5,
  });
  expect(frame.ap.gaugeDisplayValue).toBeNull();
});

test('ジェネシス中のAP無限化は毎回500加算し、ジェネシス終了時にAPを満たす', () => {
  const initial = createLiveAutomaticGaugeRuntimeState(input);
  const state = {
    gauges: { ...initial, ap: { ...initial.ap, currentAp: 4 } },
    genesis: {
      effects: [{ effectId: '1', effectValue: 2, duration: { kind: 'full-end' } }] as const,
      currentGauge: 10n,
      rollback: { currentAp: 4, currentMental: 2, currentVoltage: 0n, currentVoltageLevel: 1 },
    },
  };

  const first = activateLiveApInfinitySkillEffect(state, apInfinityEffect);
  const second = activateLiveApInfinitySkillEffect(first, apInfinityEffect);
  const finished = advanceLiveGenesisRuntime(second.genesis, second.gauges, {
    deltaTimeSeconds: 0,
    sectionChangeCount: 0,
    musicEnded: true,
  });

  expect(first.genesis.currentGauge).toBe(510n);
  expect(second.genesis.currentGauge).toBe(1010n);
  expect(second.gauges.ap.currentAp).toBe(4);
  expect(finished.gauges.apInfinity).toBe(true);
  expect(finished.gauges.ap.currentAp).toBe(20);
});

test('AP以外のInfinity GaugeはAP runtimeへ適用しない', () => {
  const voltageEffect: LiveSkillEffect = {
    ...apInfinityEffect,
    details: apInfinityEffect.details.map((detail) =>
      detail.detailType === 'INFINITY_GAUGE_TYPE' ? { ...detail, effectValue: 2 } : detail,
    ),
  };

  expect(() =>
    activateLiveApInfinitySkillEffect(
      { gauges: createLiveAutomaticGaugeRuntimeState(input), genesis: createLiveGenesisState() },
      voltageEffect,
    ),
  ).toThrow('Live AP Infinity effect values differ');
});
