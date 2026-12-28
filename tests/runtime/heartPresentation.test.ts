import { expect, test } from 'vite-plus/test';
import {
  projectLiveHeartPresentations,
  liveHeartShowLimitSettings,
  resolveLiveHeartDrawCount,
} from '../../src/runtime/live/heartPresentation.ts';
import type { LiveStageHeart } from '../../src/runtime/live/heartTypes.ts';

const heart = (overrides: Partial<LiveStageHeart> = {}): LiveStageHeart => ({
  lifeTimeSeconds: 10,
  phase: 'throw',
  showState: 'show',
  spawnElapsedSeconds: 0,
  spawnDurationSeconds: 0.5,
  waitDurationSeconds: 20,
  throwJumpHeight: 0,
  fadeStartedAt: null,
  spawnStartPosition: { x: 1, y: -1, z: -15 },
  waitPosition: { x: 1, y: 0, z: -15 },
  flashElapsedSeconds: 0,
  collectElapsedSeconds: 0,
  collectMoveDurationSeconds: 1,
  collectJumpHeight: 0.5,
  ...overrides,
});

test('公式設定範囲でHeart event順の先頭から描画数だけを制限する', () => {
  expect(liveHeartShowLimitSettings).toEqual({
    minimum: 10,
    maximum: 100,
    step: 10,
    defaultValue: 50,
  });
  expect(resolveLiveHeartDrawCount(100, 50)).toBe(50);
  expect(resolveLiveHeartDrawCount(8, 50)).toBe(8);
  expect(() => resolveLiveHeartDrawCount(100, 55)).toThrow('Live Heart show limit is invalid');
});

test('通常ハートは移動後にフェードインする', () => {
  const [presentation] = projectLiveHeartPresentations(
    [heart({ spawnElapsedSeconds: 0.25 })],
    2,
    null,
  );
  expect(presentation).toBeDefined();
  expect(presentation?.rank).toBe(2);
  expect(presentation?.position.x).toBe(1);
  expect(presentation?.position.y).toBeCloseTo(-0.03125);
  expect(presentation?.alpha).toBe(0);
  const [fade] = projectLiveHeartPresentations([heart({ spawnElapsedSeconds: 0.75 })], 2, null);
  expect(fade?.alpha).toBe(0.75);
  expect(fade?.position.y).toBe(0);
});

test('Wait中は毎秒0.2の速度で落下する', () => {
  const [presentation] = projectLiveHeartPresentations(
    [
      heart({
        phase: 'wait',
        spawnElapsedSeconds: 2.5,
      }),
    ],
    0,
    null,
  );
  expect(presentation?.position.y).toBeCloseTo(-0.3);
  expect(presentation?.scale).toBeCloseTo(0.9);
  expect(presentation?.alpha).toBe(1);
});

test('HideAfterThrowはThrow後0.2秒で消えてFlashは0.2秒ごとに明滅する', () => {
  const fading = projectLiveHeartPresentations(
    [
      heart({
        phase: 'wait',
        showState: 'hide-after-throw',
        spawnElapsedSeconds: 1.1,
      }),
    ],
    0,
    null,
  );
  expect(fading[0]?.alpha).toBeCloseTo(0.5);
  expect(
    projectLiveHeartPresentations(
      [
        heart({
          phase: 'wait',
          showState: 'hide-after-throw',
          spawnElapsedSeconds: 1.2,
        }),
      ],
      0,
      null,
    ),
  ).toEqual([]);
  expect(
    projectLiveHeartPresentations(
      [
        heart({
          phase: 'flash',
          spawnElapsedSeconds: 1,
          flashElapsedSeconds: 0.1,
        }),
      ],
      4,
      null,
    )[0]?.alpha,
  ).toBe(0.5);
});

test('Collectは収束中に1回跳躍し後半だけ0.5倍まで縮小する', () => {
  const [presentation] = projectLiveHeartPresentations(
    [
      heart({
        phase: 'collect',
        collectElapsedSeconds: 0.5,
        collectJumpHeight: 0.75,
      }),
    ],
    2,
    4,
  );
  expect(presentation?.rank).toBe(4);
  expect(presentation?.collectionProgress).toBe(0.75);
  expect(presentation?.collectionVerticalProgress).toBe(0.9375);
  expect(presentation?.collectionJumpHeight).toBeCloseTo(0.5625);
  expect(presentation?.collectionScale).toBe(1);
  const [shrinking] = projectLiveHeartPresentations(
    [heart({ phase: 'collect', collectElapsedSeconds: 0.75 })],
    2,
    4,
  );
  expect(shrinking?.collectionScale).toBe(0.625);
});

test('スキルハートは手前から跳ねて待機位置で等倍になる', () => {
  const at = (spawnElapsedSeconds: number) =>
    projectLiveHeartPresentations(
      [
        heart({
          spawnElapsedSeconds,
          spawnDurationSeconds: 0.8,
          throwJumpHeight: 2,
          spawnStartPosition: { x: 0, y: -5, z: -30 },
        }),
      ],
      4,
      null,
    )[0];
  expect(at(0)?.scale).toBe(3);
  expect(at(0.4)?.scale).toBe(1.5);
  expect(at(0.4)?.position.z).toBe(-18.75);
  expect(at(0.4)?.position.y).toBeCloseTo(1.1875);
  expect(at(0.8)?.scale).toBe(1);
  expect(at(0.8)?.position).toEqual({ x: 1, y: 0, z: -15 });
});
