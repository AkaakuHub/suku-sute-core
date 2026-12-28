import { drawHeartPosition, startCollection, waitStartSeconds } from './heartDisplay.ts';
import type { LiveHeartShowState } from './heartTypes.ts';
import type { LiveHeartRandomRange } from './heartTypes.ts';
import type { LiveStageHeart } from './heartTypes.ts';
import type { LiveHeartRuntimeState } from './heartTypes.ts';
import type { LiveHeartSpawnResult } from './heartTypes.ts';
import type { LiveHeartAdvanceResult } from './heartTypes.ts';
import type { LiveHeartCollectResult } from './heartTypes.ts';
import type { LiveHeartLimitChangeResult } from './heartTypes.ts';
import { validateState, randomValue } from './heartState.ts';

const defaultHeartLimit = 100;
const defaultShowLimit = 50;
const defaultShowPercentage = 50;
const flashThresholdSeconds = 3;
export const spawnDurationSeconds = 0.5;

export function calculateLiveHeartBaseLifeTimeSeconds(musicFinishTimeSeconds: number): number {
  return liveHeartLifeSeconds(musicFinishTimeSeconds, 10_000);
}

function liveHeartLifeSeconds(musicFinishTimeSeconds: number, factor: 10_000 | 1_000): number {
  if (!Number.isFinite(musicFinishTimeSeconds) || musicFinishTimeSeconds < 0) {
    throw new Error('Live Heart music finish time is invalid');
  }
  const finishMilliseconds = Math.fround(Math.fround(musicFinishTimeSeconds) * Math.fround(1000));
  const scaled = Math.fround(Math.fround(finishMilliseconds * factor) / Math.fround(120_000));
  return Math.ceil(scaled) / 1000;
}

export function createLiveHeartRuntimeState(musicFinishTimeSeconds: number): LiveHeartRuntimeState {
  return {
    heartLimit: defaultHeartLimit,
    showLimit: defaultShowLimit,
    throwLimit: defaultShowLimit,
    showPercentage: defaultShowPercentage,
    baseLifeTimeSeconds: calculateLiveHeartBaseLifeTimeSeconds(musicFinishTimeSeconds),
    skillLifeTimeSeconds: liveHeartLifeSeconds(musicFinishTimeSeconds, 1_000),
    availablePositions: [],
    stageHearts: [],
    hiddenHeartBatches: [],
  };
}

export function extendLiveHeartLifeForSkill<State extends LiveHeartRuntimeState>(
  state: State,
): State {
  const extra = Math.fround(state.skillLifeTimeSeconds);
  function extend<T extends { lifeTimeSeconds: number }>(heart: T): T {
    return { ...heart, lifeTimeSeconds: Math.fround(Math.fround(heart.lifeTimeSeconds) + extra) };
  }
  return {
    ...state,
    stageHearts: state.stageHearts.map(extend),
    hiddenHeartBatches: state.hiddenHeartBatches.map(extend),
  };
}

export function spawnLiveBeatHearts<State extends LiveHeartRuntimeState>(
  state: State,
  requestedCount: number,
  randomRange: LiveHeartRandomRange,
): LiveHeartSpawnResult<State> {
  return spawnLiveHearts(state, requestedCount, state.baseLifeTimeSeconds, randomRange);
}

export function spawnLiveHearts<State extends LiveHeartRuntimeState>(
  state: State,
  requestedCount: number,
  lifeTimeSeconds: number,
  randomRange: LiveHeartRandomRange,
): LiveHeartSpawnResult<State> {
  return spawnHearts(state, requestedCount, lifeTimeSeconds, randomRange, false);
}

export function spawnLiveSkillHearts<State extends LiveHeartRuntimeState>(
  state: State,
  requestedCount: number,
  lifeTimeSeconds: number,
  randomRange: LiveHeartRandomRange,
): LiveHeartSpawnResult<State> {
  return spawnHearts(state, requestedCount, lifeTimeSeconds, randomRange, true);
}

function spawnHearts<State extends LiveHeartRuntimeState>(
  state: State,
  requestedCount: number,
  lifeTimeSeconds: number,
  randomRange: LiveHeartRandomRange,
  thrown: boolean,
): LiveHeartSpawnResult<State> {
  validateState(state);
  if (
    !Number.isSafeInteger(requestedCount) ||
    requestedCount < 0 ||
    !Number.isFinite(lifeTimeSeconds) ||
    lifeTimeSeconds < 0
  ) {
    throw new Error('Live Heart spawn count is invalid');
  }
  const createdCount = Math.min(
    requestedCount,
    Math.max(state.heartLimit - liveHeartCount(state), 0),
  );
  const displayCount = Math.ceil(
    Math.fround(Math.fround(createdCount * state.showPercentage) * Math.fround(0.01)),
  );
  const currentShowCount = state.stageHearts.filter(
    (heart) => heart.phase !== 'collect' && heart.showState === 'show',
  ).length;
  const showCount = Math.min(displayCount, Math.max(state.showLimit - currentShowCount, 0));
  const throwCount = Math.min(displayCount, state.throwLimit);
  const hideAfterThrowCount = throwCount - showCount;
  const hiddenCount = createdCount - throwCount;
  let positionIndex = 0;
  const createStageHeart = (showState: LiveHeartShowState): LiveStageHeart => {
    const waitPosition =
      state.availablePositions[positionIndex++] ?? drawHeartPosition(randomRange);
    const { x } = waitPosition;
    const spawnStartPosition = thrown
      ? {
          x: Math.fround(x + randomValue(randomRange, -1, 1)),
          y: Math.fround(-5 + randomValue(randomRange, -1, 1)),
          z: -30,
        }
      : {
          ...waitPosition,
          y: Math.fround(waitPosition.y - randomValue(randomRange, 0.8, 1.2)),
        };
    return {
      lifeTimeSeconds,
      phase: 'throw',
      showState,
      spawnElapsedSeconds: 0,
      spawnDurationSeconds: Math.fround(
        randomValue(randomRange, 0.9, 1.1) * (thrown ? Math.fround(0.8) : spawnDurationSeconds),
      ),
      fadeStartedAt: null,
      waitDurationSeconds: Math.fround(2 * lifeTimeSeconds),
      throwJumpHeight: thrown ? randomValue(randomRange, 1, 3) : 0,
      spawnStartPosition,
      waitPosition,
      flashElapsedSeconds: 0,
      collectElapsedSeconds: 0,
      collectMoveDurationSeconds: 1,
      collectJumpHeight: 0.5,
    };
  };
  return {
    state: {
      ...state,
      availablePositions: state.availablePositions.slice(throwCount),
      stageHearts: [
        ...state.stageHearts.map((heart) =>
          heart.showState === 'hide-after-throw' &&
          heart.fadeStartedAt === null &&
          heart.spawnElapsedSeconds < waitStartSeconds(heart)
            ? { ...heart, fadeStartedAt: heart.spawnElapsedSeconds }
            : heart,
        ),
        ...Array.from({ length: showCount }, () => createStageHeart('show')),
        ...Array.from({ length: hideAfterThrowCount }, () => createStageHeart('hide-after-throw')),
      ],
      hiddenHeartBatches:
        hiddenCount === 0
          ? state.hiddenHeartBatches
          : [
              ...state.hiddenHeartBatches,
              {
                count: hiddenCount,
                lifeTimeSeconds,
              },
            ],
    },
    overflowCount: requestedCount - createdCount,
  };
}

export function changeLiveHeartLimit<State extends LiveHeartRuntimeState>(
  state: State,
  heartLimit: number,
): LiveHeartLimitChangeResult<State> {
  validateState(state);
  if (!Number.isSafeInteger(heartLimit) || heartLimit < 0) {
    throw new Error('Live Heart limit is invalid');
  }
  let remainingRemovalCount = Math.max(liveHeartCount(state) - heartLimit, 0);
  const stageRemovalIndices = new Set(
    state.stageHearts
      .map((heart, index) => ({ heart, index }))
      .filter(({ heart }) => heart.phase !== 'collect')
      .sort(
        (left, right) =>
          right.heart.lifeTimeSeconds - left.heart.lifeTimeSeconds || right.index - left.index,
      )
      .slice(0, remainingRemovalCount)
      .map(({ index }) => index),
  );
  remainingRemovalCount -= stageRemovalIndices.size;
  let hiddenRemovalCount = 0;
  const hiddenHeartBatches = [...state.hiddenHeartBatches]
    .reverse()
    .flatMap((batch) => {
      if (remainingRemovalCount === 0) return [batch];
      const removedCount = Math.min(batch.count, remainingRemovalCount);
      remainingRemovalCount -= removedCount;
      hiddenRemovalCount += removedCount;
      const count = batch.count - removedCount;
      return count === 0 ? [] : [{ ...batch, count }];
    })
    .reverse();
  if (remainingRemovalCount !== 0) {
    throw new Error('Live Heart limit removal count differs');
  }
  return {
    state: {
      ...state,
      heartLimit,
      availablePositions: [
        ...state.availablePositions,
        ...state.stageHearts
          .filter((heart, index) => stageRemovalIndices.has(index) && heart.showState !== 'hidden')
          .map((heart) => heart.waitPosition),
      ],
      stageHearts: state.stageHearts.filter((_, index) => !stageRemovalIndices.has(index)),
      hiddenHeartBatches,
    },
    lapsedCount: stageRemovalIndices.size + hiddenRemovalCount,
  };
}

export function advanceLiveHeartRuntime<State extends LiveHeartRuntimeState>(
  state: State,
  deltaTimeSeconds: number,
  autoPlay: boolean,
  collectionStarted = false,
  newBeatHearts = 0,
): LiveHeartAdvanceResult<State> {
  validateState(state);
  if (!Number.isFinite(deltaTimeSeconds) || deltaTimeSeconds < 0) {
    throw new Error('Live Heart delta time is invalid');
  }
  const expiredBatches: number[] = [];
  const released: LiveStageHeart[] = [];
  const stageHearts = state.stageHearts.flatMap((heart, index) => {
    const spawnElapsedSeconds = Math.fround(
      Math.fround(heart.spawnElapsedSeconds) +
        (index >= state.stageHearts.length - newBeatHearts ? 0 : Math.fround(deltaTimeSeconds)),
    );
    if (heart.phase === 'collect') {
      if (collectionStarted) return [{ ...heart, spawnElapsedSeconds }];
      const collectElapsedSeconds = Math.fround(
        Math.fround(heart.collectElapsedSeconds) + Math.fround(deltaTimeSeconds),
      );
      if (collectElapsedSeconds + Number.EPSILON >= heart.collectMoveDurationSeconds) {
        released.push(heart);
        return [];
      }
      return [{ ...heart, collectElapsedSeconds }];
    }
    const lifeTimeSeconds = Math.fround(
      Math.fround(heart.lifeTimeSeconds) - Math.fround(deltaTimeSeconds),
    );
    if (heart.phase === 'flash' && lifeTimeSeconds < 0) {
      if (heart.showState !== 'hidden') released.push(heart);
      expiredBatches.push(1);
      return [];
    }
    const fadeComplete =
      heart.showState === 'hide-after-throw' &&
      Math.fround(spawnElapsedSeconds - (heart.fadeStartedAt ?? waitStartSeconds(heart))) >=
        Math.fround(0.2);
    if (fadeComplete) released.push(heart);
    const entersFlash = heart.phase !== 'flash' && lifeTimeSeconds < flashThresholdSeconds;
    return [
      {
        ...heart,
        lifeTimeSeconds,
        spawnElapsedSeconds,
        showState: fadeComplete ? ('hidden' as const) : heart.showState,
        phase: entersFlash
          ? ('flash' as const)
          : heart.phase === 'throw' && spawnElapsedSeconds >= waitStartSeconds(heart)
            ? ('wait' as const)
            : heart.phase,
        flashElapsedSeconds:
          heart.phase === 'flash'
            ? Math.fround(Math.fround(heart.flashElapsedSeconds) + Math.fround(deltaTimeSeconds))
            : 0,
      },
    ];
  });

  const hiddenHeartBatches = state.hiddenHeartBatches.flatMap((batch) => {
    const lifeTimeSeconds = Math.fround(
      Math.fround(batch.lifeTimeSeconds) - Math.fround(deltaTimeSeconds),
    );
    if (lifeTimeSeconds < 0) {
      expiredBatches.push(batch.count);
      return [];
    }
    return [{ ...batch, lifeTimeSeconds }];
  });
  const expiredCount = expiredBatches.reduce((sum, count) => sum + count, 0);
  return {
    state: {
      ...state,
      stageHearts,
      hiddenHeartBatches,
      availablePositions: released.length
        ? [...state.availablePositions, ...released.map((heart) => heart.waitPosition)]
        : state.availablePositions,
    },
    lapsedCount: autoPlay ? 0 : expiredCount,
    lapsedBatches: autoPlay ? [] : expiredBatches,
    autoCollectCount: autoPlay ? expiredCount : 0,
  };
}

export function liveHeartCount(state: LiveHeartRuntimeState): number {
  validateState(state);
  return (
    state.stageHearts.filter((heart) => heart.phase !== 'collect').length +
    state.hiddenHeartBatches.reduce((total, batch) => total + batch.count, 0)
  );
}

export function collectLiveHeartRuntime<State extends LiveHeartRuntimeState>(
  state: State,
  randomRange: LiveHeartRandomRange,
): LiveHeartCollectResult<State> {
  validateState(state);
  const collectCount = liveHeartCount(state);
  const collectingHearts = state.stageHearts.filter(
    (heart) => heart.phase !== 'collect' && heart.showState === 'show',
  );
  const soundDelays: number[] = [];
  const animations = collectingHearts.reverse().map((heart) => {
    const collectMoveDurationSeconds = randomValue(randomRange, 0.9, 1.1);
    const collectJumpHeight = randomValue(randomRange, 0.5, 1);
    soundDelays.push(Math.fround(collectMoveDurationSeconds * randomValue(randomRange, 0.7, 1)));
    return startCollection(heart, collectMoveDurationSeconds, collectJumpHeight);
  });
  return {
    state: {
      ...state,
      availablePositions: [
        ...state.availablePositions,
        ...state.stageHearts
          .filter((heart) => heart.showState === 'hide-after-throw')
          .map((heart) => heart.waitPosition),
      ],
      stageHearts: [
        ...state.stageHearts.filter((heart) => heart.phase === 'collect'),
        ...animations,
      ],
      hiddenHeartBatches: [],
    },
    collectCount,
    animationHeartCount: collectingHearts.length,
    soundDelays,
  };
}
