import { heartCollectionCooldownStages, stageHeartEffects } from '../../master/stageHeartRules.ts';
import type { LiveLoveUpBuffState } from '../skills/loveUpBuff.ts';
import { liveHeartLimitValue, type LiveHeartLimitState } from './heartLimit.ts';
import { changeLiveHeartLimit } from './heartRuntime.ts';
import type { LiveHeartRuntimeState } from './heartTypes.ts';

export function startHeartCollection<
  T extends {
    liveStagesId: number;
    currentTimeSeconds: number;
    baseSkillCooldownSeconds: number;
    heartCollectionReadyAt: number;
  },
>(state: T): T | null {
  if (!heartCollectionCooldownStages.has(state.liveStagesId)) return state;
  if (state.currentTimeSeconds < state.heartCollectionReadyAt) return null;
  // QuestLiveHeartController.CollectHeartもスキルの基準時間と同じPlayTime÷256ミリ秒を使用する。
  return {
    ...state,
    heartCollectionReadyAt: state.currentTimeSeconds + state.baseSkillCooldownSeconds,
  };
}

export function applyStageHeartEffects<
  T extends {
    liveStagesId: number;
    hearts: LiveHeartRuntimeState;
    heartLimit: LiveHeartLimitState;
    loveUpBuffs: LiveLoveUpBuffState;
  },
>(
  state: T,
  skillCount: number,
  applyLimit: (state: T, hearts: T['hearts'], lapsed: number, overflow: number) => T,
): T {
  let next = state;
  for (const rule of stageHeartEffects) {
    if (!rule.stages.has(state.liveStagesId)) continue;
    if (rule.every === 0 ? skillCount !== 0 : skillCount === 0 || skillCount % rule.every !== 0)
      continue;
    const effect = { effectId: rule.effectId, duration: { kind: 'full-end' } as const };
    const value = Math.fround(rule.value / 10000);
    if (rule.kind === 'limit') {
      const heartLimit: LiveHeartLimitState = {
        ...next.heartLimit,
        effects: [...next.heartLimit.effects, { ...effect, calculation: 'add', value }],
      };
      const changed = changeLiveHeartLimit(next.hearts, liveHeartLimitValue(heartLimit));
      next = applyLimit({ ...next, heartLimit }, changed.state, changed.lapsedCount, 0);
    } else {
      const loveUpBuffs: LiveLoveUpBuffState = {
        ...next.loveUpBuffs,
        effects: [
          ...next.loveUpBuffs.effects,
          { ...effect, disabledType: 0, bonusScoreValue: Math.ceil(value) },
        ],
      };
      next = { ...next, loveUpBuffs };
    }
  }
  return next;
}
