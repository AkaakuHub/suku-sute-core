import { heartFadeSeconds, waitStartSeconds, waitingScale } from './heartDisplay.ts';
import type { LiveHeartPosition, LiveStageHeart } from './heartTypes.ts';

export type LiveHeartPresentation = Readonly<{
  rank: 0 | 1 | 2 | 3 | 4;
  position: LiveHeartPosition;
  spawnStartPosition: LiveHeartPosition;
  spawnElapsedSeconds: number;
  collectElapsedSeconds: number;
  thrown: boolean;
  scale: number;
  alpha: number;
  collectionProgress: number;
  collectionVerticalProgress: number;
  collectionScale: number;
  collectionJumpHeight: number;
}>;

export const liveHeartShowLimitSettings = {
  minimum: 10,
  maximum: 100,
  step: 10,
  defaultValue: 50,
} as const;

const waitFallSpeed = -0.2;
const hideAfterThrowDurationSeconds = 0.2;
const flashHalfCycleSeconds = 0.2;

export function resolveLiveHeartDrawCount(
  heartCount: number,
  maximumVisibleHeartCount: number,
): number {
  if (!Number.isSafeInteger(heartCount) || heartCount < 0) {
    throw new Error('Live Heart draw count is invalid');
  }
  const { minimum, maximum, step } = liveHeartShowLimitSettings;
  if (
    !Number.isSafeInteger(maximumVisibleHeartCount) ||
    maximumVisibleHeartCount < minimum ||
    maximumVisibleHeartCount > maximum ||
    (maximumVisibleHeartCount - minimum) % step !== 0
  ) {
    throw new Error('Live Heart show limit is invalid');
  }
  return Math.min(heartCount, maximumVisibleHeartCount);
}

export function projectLiveHeartPresentations(
  hearts: readonly LiveStageHeart[],
  currentRank: number,
  collectionRank: number | null,
): readonly LiveHeartPresentation[] {
  return hearts.flatMap((heart) => {
    if (heart.showState === 'hidden') return [];
    const rank = heart.phase === 'collect' ? collectionRank : currentRank;
    if (rank !== 0 && rank !== 1 && rank !== 2 && rank !== 3 && rank !== 4)
      throw new Error('Live Heart rank is invalid');
    const spawnProgress = Math.min(heart.spawnElapsedSeconds / heart.spawnDurationSeconds, 1);
    const waitElapsedSeconds = Math.max(heart.spawnElapsedSeconds - waitStartSeconds(heart), 0);
    const fadeElapsed = Math.max(
      0,
      heart.spawnElapsedSeconds - (heart.fadeStartedAt ?? waitStartSeconds(heart)),
    );
    if (
      heart.showState === 'hide-after-throw' &&
      fadeElapsed + Number.EPSILON >= hideAfterThrowDurationSeconds
    ) {
      return [];
    }
    const thrown = heart.throwJumpHeight > 0;
    const easedSpawnProgress = thrown
      ? outQuad(spawnProgress)
      : spawnProgress === 1
        ? 1
        : 1 - 2 ** (-10 * spawnProgress);
    const jumpProgress = 2 * Math.min(easedSpawnProgress, 1 - easedSpawnProgress);
    const verticalProgress = thrown ? outQuad(easedSpawnProgress) : easedSpawnProgress;
    const position = {
      z:
        heart.spawnStartPosition.z +
        (heart.waitPosition.z - heart.spawnStartPosition.z) * easedSpawnProgress,
      x:
        heart.spawnStartPosition.x +
        (heart.waitPosition.x - heart.spawnStartPosition.x) * easedSpawnProgress,
      y:
        heart.spawnStartPosition.y +
        (heart.waitPosition.y - heart.spawnStartPosition.y) * verticalProgress +
        heart.throwJumpHeight * outQuad(jumpProgress) +
        waitFallSpeed * waitElapsedSeconds,
    };
    const fadeTime = heart.spawnElapsedSeconds - (thrown ? 0 : heart.spawnDurationSeconds);
    const spawnAlpha = outQuad(Math.min(Math.max(fadeTime / heartFadeSeconds, 0), 1));
    const hideAlpha =
      heart.showState === 'hide-after-throw' ? 1 - fadeElapsed / hideAfterThrowDurationSeconds : 1;
    const flashCycle = (heart.flashElapsedSeconds / flashHalfCycleSeconds) % 2;
    const flashAlpha =
      heart.phase !== 'flash' ? 1 : flashCycle <= 1 ? 1 - flashCycle : flashCycle - 1;
    const collectProgress = collectionProgress(heart);
    return [
      {
        rank,
        thrown,
        spawnStartPosition: heart.spawnStartPosition,
        spawnElapsedSeconds: heart.spawnElapsedSeconds,
        collectElapsedSeconds: heart.collectElapsedSeconds,
        position,
        scale:
          thrown && spawnProgress < 1
            ? 3 - 2 * easedSpawnProgress
            : waitingScale(waitElapsedSeconds, heart.waitDurationSeconds),
        alpha: Math.max(Math.min(spawnAlpha, hideAlpha, flashAlpha, 1), 0),
        collectionProgress: collectProgress.position,
        collectionVerticalProgress: outQuad(collectProgress.position),
        collectionScale: collectProgress.scale,
        collectionJumpHeight:
          heart.phase === 'collect'
            ? outQuad(2 * Math.min(collectProgress.position, 1 - collectProgress.position)) *
              heart.collectJumpHeight
            : 0,
      },
    ];
  });
}

function collectionProgress(heart: LiveStageHeart): Readonly<{ position: number; scale: number }> {
  if (heart.phase !== 'collect') return { position: 0, scale: 1 };
  const progress = Math.min(heart.collectElapsedSeconds / heart.collectMoveDurationSeconds, 1);
  return {
    position: outQuad(progress),
    scale: 1 - 0.5 * outQuad(Math.max(0, 2 * progress - 1)),
  };
}

function outQuad(progress: number) {
  return 1 - (1 - progress) ** 2;
}
