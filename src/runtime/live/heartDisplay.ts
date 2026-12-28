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
