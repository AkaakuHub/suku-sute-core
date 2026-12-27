import type {
  LiveAutomaticGaugeRuntimeInput,
  LiveAutomaticGaugeRuntimeState,
} from './automaticGaugeRuntime.ts';
import {
  convertLiveVoltageUp,
  type LiveConvertVoltageUpState,
  type LiveVoltageConversion,
} from '../skills/convertVoltageUp.ts';
import {
  addLiveGenesisGauge,
  advanceLiveGenesisState,
  type LiveGenesisState,
} from '../skills/genesisSkill.ts';
import type { LiveSkillEffectClock } from '../skills/skillEffectDuration.ts';
export function advanceLiveGenesisRuntime(
  state: LiveGenesisState,
  gauges: LiveAutomaticGaugeRuntimeState,
  input: LiveSkillEffectClock,
): Readonly<{
  genesis: LiveGenesisState;
  gauges: LiveAutomaticGaugeRuntimeState;
  rollbackApplied: boolean;
}> {
  const frame = advanceLiveGenesisState(state, input);
  if (frame.finishedRollback === null) {
    return { genesis: frame.state, gauges, rollbackApplied: false };
  }
  return {
    genesis: frame.state,
    gauges: {
      ap: {
        ...gauges.ap,
        currentAp: gauges.apInfinity ? gauges.ap.maxAp : frame.finishedRollback.currentAp,
      },
      apInfinity: gauges.apInfinity,
      mental: {
        ...gauges.mental,
        currentMental: frame.finishedRollback.currentMental,
        mentalDown: false,
      },
      voltage: {
        ...gauges.voltage,
        currentVoltage: frame.finishedRollback.currentVoltage,
      },
    },
    rollbackApplied: true,
  };
}

export function applyLiveGaugeChange(
  state: Readonly<{
    genesis: LiveGenesisState;
    gauges: LiveAutomaticGaugeRuntimeState;
  }>,
  change: Readonly<{
    actionType: number;
    gaugeType: 0 | 1 | 2 | 3;
    effectValue: number;
  }>,
  applyGaugeChange: (gauges: LiveAutomaticGaugeRuntimeState) => LiveAutomaticGaugeRuntimeState,
): Readonly<{
  genesis: LiveGenesisState;
  gauges: LiveAutomaticGaugeRuntimeState;
}> {
  if (state.genesis.effects.length === 0) {
    return { ...state, gauges: applyGaugeChange(state.gauges) };
  }
  return {
    ...state,
    genesis: addLiveGenesisGauge(state.genesis, change),
  };
}

export type LiveGaugeEffectApplication = Readonly<{
  actionType: number;
  gauge: 'mental' | 'voltage';
  amount: number;
}>;

type LiveGaugeEffectState = Readonly<{
  gauges: LiveAutomaticGaugeRuntimeState;
  genesis: LiveGenesisState;
  convertVoltageUpEffects: LiveConvertVoltageUpState;
  currentTimeSeconds: number;
}>;

export function applyLiveGaugeEffectApplications(
  state: LiveGaugeEffectState,
  applications: readonly LiveGaugeEffectApplication[],
  input: LiveAutomaticGaugeRuntimeInput,
) {
  let current = state;
  const voltageConversions: LiveVoltageConversion[] = [];
  const mentalRecoveries: number[] = [];
  for (const application of applications) {
    const effectAmount = Math.trunc(application.amount);
    if (application.gauge === 'voltage' && effectAmount > 0) {
      const converted = convertLiveVoltageUp(
        current.convertVoltageUpEffects,
        effectAmount,
        current.currentTimeSeconds,
      );
      if (converted.conversion !== null) {
        current = { ...current, convertVoltageUpEffects: converted.state };
        voltageConversions.push(converted.conversion);
        continue;
      }
    }
    const applied = applyLiveGaugeEffectApplication(current, application, input);
    mentalRecoveries.push(...applied.mentalRecoveries);
    current = applied;
  }
  return { ...current, voltageConversions, mentalRecoveries };
}

export function applyLiveGaugeEffectApplication(
  state: LiveGaugeEffectState,
  application: LiveGaugeEffectApplication,
  input: LiveAutomaticGaugeRuntimeInput,
) {
  const effectAmount = Math.trunc(application.amount);
  const changedVoltage = state.gauges.voltage.currentVoltage + BigInt(effectAmount);
  const changedGauges =
    application.gauge === 'mental'
      ? {
          ...state.gauges,
          mental: {
            ...state.gauges.mental,
            currentMental: Math.min(
              Math.max(state.gauges.mental.currentMental + effectAmount, 0),
              input.maximumMental,
            ),
          },
        }
      : {
          ...state.gauges,
          voltage: {
            ...state.gauges.voltage,
            currentVoltage: changedVoltage < 0n ? 0n : changedVoltage,
          },
        };
  const applied = applyLiveGaugeChange(
    state,
    {
      actionType: application.actionType,
      gaugeType: application.gauge === 'mental' ? 2 : 1,
      effectValue: effectAmount,
    },
    () => changedGauges,
  );
  const recoveredMental =
    application.gauge === 'mental'
      ? Math.trunc(applied.gauges.mental.currentMental) -
        Math.trunc(state.gauges.mental.currentMental)
      : 0;
  return {
    ...state,
    gauges: applied.gauges,
    genesis: applied.genesis,
    voltageConversions: [],
    mentalRecoveries: recoveredMental > 0 ? [recoveredMental] : [],
  };
}
