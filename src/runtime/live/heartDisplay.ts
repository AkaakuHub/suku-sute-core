import type { LiveHeartRandomRange, LiveHeartRuntimeState, LiveStageHeart } from './heartTypes.ts';
import { randomValue } from './heartState.ts';

export function drawHeartPosition(randomRange: LiveHeartRandomRange) {
  const x = randomValue(randomRange, -5.5, 5.5);
  const y = randomValue(randomRange, -1.5, 0.5);
  const ratio = Math.fround(Math.abs(x) / 5.5);
  return {
    x,
    y: Math.fround(y + Math.fround(ratio * (ratio + ratio))),
    z: Math.fround(Math.fround(ratio * Math.fround(ratio * 10)) - 15),
  };
}

export function initializeLiveHeartDisplay<State extends LiveHeartRuntimeState>(
  state: State,
  showPercentage: number,
  randomRange: LiveHeartRandomRange,
): State {
  const limit = Math.ceil(Math.fround(100 * showPercentage * Math.fround(0.01)));
  return {
    ...state,
    showPercentage,
    showLimit: limit,
    throwLimit: limit,
    availablePositions: Array.from({ length: showPercentage }, () =>
      drawHeartPosition(randomRange),
    ),
  };
}

export function startCollection(
  heart: LiveStageHeart,
  collectMoveDurationSeconds: number,
  collectJumpHeight: number,
): LiveStageHeart {
  return {
    ...heart,
    phase: 'collect',
    collectElapsedSeconds: 0,
    collectMoveDurationSeconds,
    collectJumpHeight,
  };
}

export const heartFadeSeconds = 0.5;

export function waitStartSeconds(heart: LiveStageHeart) {
  return heart.spawnDurationSeconds + (heart.throwJumpHeight > 0 ? 0 : heartFadeSeconds);
}

export function waitingScale(seconds: number, duration: number) {
  if (duration <= 0) return 1;
  const flashes = Math.trunc(Math.fround(2 * duration));
  const cycle = (Math.min(seconds / duration, 1) * flashes) % 2;
  const t = Math.min(cycle, 2 - cycle);
  const weight = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
  return 1 + (Math.fround(0.9) - 1) * weight;
}
