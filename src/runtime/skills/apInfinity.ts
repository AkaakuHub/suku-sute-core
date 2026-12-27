import type { LiveAutomaticGaugeRuntimeState } from '../live/automaticGaugeRuntime.ts';
import { addLiveGenesisGauge, type LiveGenesisState } from './genesisSkill.ts';
import type { LiveSkillEffect } from './skillTypes.ts';
import {
  requireLiveSkillEffectDetails,
  requireLiveSkillEffectDetailValue,
} from './skillEffectValue.ts';

const apInfinityEffectDetails = [
  'INFINITY_GAUGE_TYPE',
  'INFINITY_GAUGE_DISPLAY_TIME_TYPE',
  'INFINITY_GAUGE_DISPLAY_TIME',
] as const;

export function activateLiveApInfinitySkillEffect(
  state: Readonly<{ gauges: LiveAutomaticGaugeRuntimeState; genesis: LiveGenesisState }>,
  effect: LiveSkillEffect,
): Readonly<{ gauges: LiveAutomaticGaugeRuntimeState; genesis: LiveGenesisState }> {
  if (effect.actionType !== 39) {
    throw new Error('Live AP Infinity effect action type differs');
  }
  const details = requireLiveSkillEffectDetails(
    effect.details,
    apInfinityEffectDetails,
    'AP Infinity',
  );
  const gaugeType = requireLiveSkillEffectDetailValue(
    details,
    'INFINITY_GAUGE_TYPE',
    'AP Infinity',
  );
  const displayTimeType = requireLiveSkillEffectDetailValue(
    details,
    'INFINITY_GAUGE_DISPLAY_TIME_TYPE',
    'AP Infinity',
  );
  const displayTime = requireLiveSkillEffectDetailValue(
    details,
    'INFINITY_GAUGE_DISPLAY_TIME',
    'AP Infinity',
  );
  if (gaugeType !== 1 || displayTimeType !== 3 || displayTime !== 0) {
    throw new Error('Live AP Infinity effect values differ');
  }
  if (state.genesis.effects.length > 0) {
    return {
      gauges: { ...state.gauges, apInfinity: true },
      genesis: addLiveGenesisGauge(state.genesis, {
        actionType: effect.actionType,
        gaugeType: 3,
        effectValue: 500,
      }),
    };
  }
  if (state.gauges.apInfinity) return state;
  return {
    ...state,
    gauges: {
      ...state.gauges,
      ap: { ...state.gauges.ap, currentAp: state.gauges.ap.maxAp },
      apInfinity: true,
    },
  };
}
