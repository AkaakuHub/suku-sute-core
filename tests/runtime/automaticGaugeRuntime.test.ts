import { applyLiveGaugeEffectApplications } from '../../src/runtime/live/gaugeEffect.ts';
import { createLiveGenesisState } from '../../src/runtime/skills/genesisSkill.ts';
import { createLiveConvertVoltageUpState } from '../../src/runtime/skills/convertVoltageUp.ts';
import { expect, test } from 'vite-plus/test';
import {
  advanceLiveAutomaticGaugeRuntime,
  createLiveAutomaticGaugeRuntimeState,
  type LiveAutomaticGaugeRuntimeInput,
} from '../../src/runtime/live/automaticGaugeRuntime.ts';
import { projectLiveVoltageLevel } from '../../src/runtime/live/voltageThresholds.ts';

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
    { voltageLevel: 3, requiredVoltagePoint: 61n },
  ],
  maximumVoltageLevel: 3,
};

const defaultControl = {
  setVoltage: (value: bigint) => value,
  setAp: (requestedAp: number) => Math.min(20, Math.max(0, requestedAp)),
  addAp: (currentAp: number, amount: 1) => Math.min(20, currentAp + amount),
  genesisSkillActive: false,
  stopVoltageIncreaseRequestCount: 0,
  disableMentalDown: false,
  mentalDecreaseIntervalFactor: 1,
  subMentalOne: (currentMental: number) => Math.max(currentMental - 1, 0),
  addVoltage: (currentVoltage: bigint) => currentVoltage + 1n,
} as const;

test('Live自動gaugeはruntimeのAP、Voltage、Mental順でframe更新する', () => {
  const initial = createLiveAutomaticGaugeRuntimeState(input);
  const first = advanceLiveAutomaticGaugeRuntime(initial, 1.1, input, defaultControl);
  expect(first.state).toEqual({
    ap: { currentAp: 1, maxAp: 20, timerSeconds: expect.closeTo(0.1) },
    apInfinity: false,
    voltage: { currentVoltage: 1n, timerSeconds: expect.closeTo(0.1) },
    mental: {
      currentMental: 1,
      timerSeconds: expect.closeTo(0.1),
      mentalDown: false,
    },
  });

  const mentalDown = advanceLiveAutomaticGaugeRuntime(first.state, 1, input, defaultControl);
  expect(mentalDown.state.ap.currentAp).toBe(2);
  expect(mentalDown.state.mental).toMatchObject({
    currentMental: 0,
    mentalDown: true,
  });

  const recovery = advanceLiveAutomaticGaugeRuntime(mentalDown.state, 1, input, defaultControl);
  expect(recovery.state.ap).toEqual(mentalDown.state.ap);
  expect(recovery.state.mental).toMatchObject({
    currentMental: 1,
    mentalDown: false,
  });
});

test('メンタルダウン開始時だけボルテージを3レベル下げ、最低レベルを1とする', () => {
  const settings = {
    ...input,
    maximumVoltageLevel: 5,
    voltageThresholds: [
      ...input.voltageThresholds,
      { voltageLevel: 4, requiredVoltagePoint: 91n },
      { voltageLevel: 5, requiredVoltagePoint: 121n },
    ],
  };
  for (const [points, expected] of [
    [128n, 31n],
    [36n, 1n],
    [10n, 1n],
  ] as const) {
    const initial = createLiveAutomaticGaugeRuntimeState(settings);
    const down = advanceLiveAutomaticGaugeRuntime(
      { ...initial, voltage: { ...initial.voltage, currentVoltage: points } },
      2.1,
      settings,
      defaultControl,
    );
    expect(down.state.mental.mentalDown).toBe(true);
    expect(down.state.voltage.currentVoltage).toBe(expected);
    expect(down.state.voltage.timerSeconds).toBe(0);
    expect(down.voltage.gaugeDisplayValue).toBe(expected);
    const during = advanceLiveAutomaticGaugeRuntime(down.state, 0.1, settings, defaultControl);
    expect(during.state.voltage.currentVoltage).toBe(expected);
  }
});

test('Voltage停止要求中は自動増加値とtimerを更新しない', () => {
  const state = createLiveAutomaticGaugeRuntimeState(input);
  const frame = advanceLiveAutomaticGaugeRuntime(state, 2, input, {
    ...defaultControl,
    stopVoltageIncreaseRequestCount: 2,
  });

  expect(frame.state.voltage).toEqual(state.voltage);
  expect(frame.voltage.gaugeDisplayValue).toBeNull();
});

test('GenesisとDisableMentalDownの併用中はMentalのtimer、値、Down状態を更新しない', () => {
  const state = {
    ...createLiveAutomaticGaugeRuntimeState(input),
    mental: {
      currentMental: 1,
      timerSeconds: 0.75,
      mentalDown: false,
    },
  };

  const frame = advanceLiveAutomaticGaugeRuntime(state, 2, input, {
    ...defaultControl,
    genesisSkillActive: true,
    disableMentalDown: true,
  });

  expect(frame.state.mental).toEqual(state.mental);
  expect(frame.mental.gaugeDisplayValue).toBe(1);
  expect(frame.state.ap.currentAp).toBe(1);
  expect(frame.state.voltage.currentVoltage).toBe(1n);
});

test('Live Voltage levelは現在point以下の最大thresholdから投影する', () => {
  expect(projectLiveVoltageLevel(input.voltageThresholds, 45n, input.maximumVoltageLevel)).toEqual({
    currentLevel: 2,
    currentLevelVoltage: 31n,
    nextLevelVoltage: 61n,
    maximumBaseLevel: 3,
  });
  expect(projectLiveVoltageLevel(input.voltageThresholds, 0n, input.maximumVoltageLevel)).toEqual({
    currentLevel: 1,
    currentLevelVoltage: 1n,
    nextLevelVoltage: 31n,
    maximumBaseLevel: 3,
  });
});

test('メンタルダウンからの復帰中に上限を超えて回復すると実際の回復量だけを整数で通知する', () => {
  const gauges = createLiveAutomaticGaugeRuntimeState(input);
  const state = {
    gauges: { ...gauges, mental: { ...gauges.mental, currentMental: 0.75 } },
    genesis: createLiveGenesisState(),
    convertVoltageUpEffects: createLiveConvertVoltageUpState(),
    currentTimeSeconds: 1,
  };
  const result = applyLiveGaugeEffectApplications(
    state,
    [
      { actionType: 3, gauge: 'mental', amount: 5 },
      { actionType: 3, gauge: 'mental', amount: 1 },
    ],
    input,
  );
  expect(result.gauges.mental.currentMental).toBe(2);
  expect(result.mentalRecoveries).toEqual([2]);
});
