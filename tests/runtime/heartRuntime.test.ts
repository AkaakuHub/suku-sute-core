import { initializeLiveHeartDisplay } from '../../src/runtime/live/heartDisplay.ts';
import { expect, test } from 'vite-plus/test';
import {
  advanceLiveHeartRuntime,
  calculateLiveHeartBaseLifeTimeSeconds,
  changeLiveHeartLimit,
  collectLiveHeartRuntime,
  createLiveHeartRuntimeState,
  extendLiveHeartLifeForSkill,
  liveHeartCount,
  spawnLiveBeatHearts,
  spawnLiveHearts,
} from '../../src/runtime/live/heartRuntime.ts';

const midpointRandom = (minimum: number, maximum: number) => (minimum + maximum) / 2;

test('Music finish timeからbinary32演算順でHeart寿命を算出する', () => {
  expect(calculateLiveHeartBaseLifeTimeSeconds(139.259)).toBe(11.605);
  expect(createLiveHeartRuntimeState(139.259)).toMatchObject({
    heartLimit: 100,
    showLimit: 50,
    throwLimit: 50,
    showPercentage: 50,
    baseLifeTimeSeconds: 11.605,
  });
});

test('スキル発動前からある表示・非表示ハートの残り時間だけを毎回延長する', () => {
  const initial = createLiveHeartRuntimeState(139.259);
  expect(initial.skillLifeTimeSeconds).toBe(1.161);
  const first = spawnLiveBeatHearts(initial, 2, midpointRandom).state;
  const elapsed = advanceLiveHeartRuntime(first, 1, false).state;
  const extended = extendLiveHeartLifeForSkill(extendLiveHeartLifeForSkill(elapsed));
  const next = spawnLiveBeatHearts(extended, 2, midpointRandom).state;
  const life = [expect.closeTo(12.927, 5), 11.605];
  expect(next.stageHearts.map((h) => h.lifeTimeSeconds)).toEqual(life);
  expect(next.hiddenHeartBatches.map((h) => h.lifeTimeSeconds)).toEqual(life);
});

test('Beat Heartを表示率50%でstageとhidden batchへ分けて上限超過数を返す', () => {
  const initial = createLiveHeartRuntimeState(139.259);
  const first = spawnLiveBeatHearts(initial, 98, midpointRandom);
  const second = spawnLiveBeatHearts(first.state, 5, midpointRandom);
  expect(liveHeartCount(second.state)).toBe(100);
  expect(second.state.stageHearts).toHaveLength(50);
  expect(
    second.state.stageHearts.every(
      (heart) => heart.phase === 'throw' && heart.showState === 'show',
    ),
  ).toBe(true);
  expect(second.state.hiddenHeartBatches).toEqual([
    { count: 49, lifeTimeSeconds: 11.605 },
    { count: 1, lifeTimeSeconds: 11.605 },
  ]);
  expect(second.overflowCount).toBe(3);
});

test('Skill HeartはBeat Heartと同じ生成経路で指定寿命を使う', () => {
  const spawned = spawnLiveHearts(createLiveHeartRuntimeState(120), 3, 2.5, midpointRandom);
  expect(spawned.state.stageHearts.map((heart) => heart.lifeTimeSeconds)).toEqual([2.5, 2.5]);
  expect(spawned.state.hiddenHeartBatches).toEqual([{ count: 1, lifeTimeSeconds: 2.5 }]);
});

test('Heart上限低下時は残存寿命が長いstage Heartからlapseする', () => {
  const shortLived = spawnLiveHearts(
    {
      ...createLiveHeartRuntimeState(120),
      showPercentage: 100,
    },
    2,
    2,
    midpointRandom,
  ).state;
  const all = spawnLiveHearts(shortLived, 2, 9, midpointRandom).state;
  const changed = changeLiveHeartLimit(all, 2);

  expect(changed.lapsedCount).toBe(2);
  expect(changed.state.stageHearts.map(({ lifeTimeSeconds }) => lifeTimeSeconds)).toEqual([2, 2]);
});

test('Heart上限低下時は後から追加したhidden batchも上限へ収める', () => {
  const shortLived = spawnLiveHearts(
    {
      ...createLiveHeartRuntimeState(120),
      showPercentage: 0,
    },
    2,
    2,
    midpointRandom,
  ).state;
  const all = spawnLiveHearts(shortLived, 3, 9, midpointRandom).state;
  const changed = changeLiveHeartLimit(all, 2);

  expect(changed.lapsedCount).toBe(3);
  expect(changed.state.hiddenHeartBatches).toEqual([{ count: 2, lifeTimeSeconds: 2 }]);
});

test('表示枠を超えたThrow HeartをHideAfterThrowへ分類する', () => {
  const state = {
    ...createLiveHeartRuntimeState(120),
    showLimit: 2,
    showPercentage: 100,
  };
  const spawned = spawnLiveBeatHearts(state, 5, midpointRandom);
  expect(spawned.state.stageHearts.map((heart) => heart.showState)).toEqual([
    'show',
    'show',
    'hide-after-throw',
    'hide-after-throw',
    'hide-after-throw',
  ]);
  expect(spawned.state.hiddenHeartBatches).toEqual([]);
});

test('残り3秒未満でFlashへ移り次の更新で通常lapseする', () => {
  const spawned = spawnLiveBeatHearts(
    {
      ...createLiveHeartRuntimeState(12),
      showPercentage: 100,
    },
    2,
    midpointRandom,
  ).state;
  const flashing = advanceLiveHeartRuntime(spawned, 0.8, false);
  expect(
    flashing.state.stageHearts.map(({ phase, showState }) => ({
      phase,
      showState,
    })),
  ).toEqual([
    { phase: 'flash', showState: 'show' },
    { phase: 'flash', showState: 'show' },
  ]);
  const lapsed = advanceLiveHeartRuntime(flashing.state, 3, false);
  expect(liveHeartCount(lapsed.state)).toBe(0);
  expect(lapsed.lapsedCount).toBe(2);
  expect(lapsed.autoCollectCount).toBe(0);
});

test('Auto Playでは寿命切れHeartをlapseせず回収数へ渡す', () => {
  const spawned = spawnLiveBeatHearts(
    {
      ...createLiveHeartRuntimeState(12),
      showPercentage: 100,
    },
    3,
    midpointRandom,
  ).state;
  const flashing = advanceLiveHeartRuntime(spawned, 0.8, true);
  const collected = advanceLiveHeartRuntime(flashing.state, 3, true);
  expect(collected.lapsedCount).toBe(0);
  expect(collected.autoCollectCount).toBe(3);
});

test('hidden batchも寿命切れ時に全件をlapseへ渡す', () => {
  const spawned = spawnLiveBeatHearts(createLiveHeartRuntimeState(12), 3, midpointRandom).state;
  expect(spawned.stageHearts).toHaveLength(2);
  expect(spawned.hiddenHeartBatches).toEqual([{ count: 1, lifeTimeSeconds: 1 }]);
  const flashing = advanceLiveHeartRuntime(spawned, 0.8, false);
  const lapsed = advanceLiveHeartRuntime(flashing.state, 3, false);
  expect(liveHeartCount(lapsed.state)).toBe(0);
  expect(lapsed.lapsedCount).toBe(3);
});

test('Heart回収は表示中とhiddenを一括消費し表示中のanimation件数を分離する', () => {
  const spawned = spawnLiveBeatHearts(createLiveHeartRuntimeState(120), 5, midpointRandom).state;
  const collected = collectLiveHeartRuntime(spawned, midpointRandom);

  expect(collected.collectCount).toBe(5);
  expect(collected.animationHeartCount).toBe(3);
  expect(liveHeartCount(collected.state)).toBe(0);
  expect(collected.state.stageHearts).toHaveLength(3);
  expect(collected.state.stageHearts.every((heart) => heart.phase === 'collect')).toBe(true);

  const started = advanceLiveHeartRuntime(collected.state, 0.33, false, true);
  expect(started.state.stageHearts[0]?.collectElapsedSeconds).toBe(0);
  expect(started.state.stageHearts[0]?.spawnElapsedSeconds).toBe(Math.fround(0.33));
  const during = advanceLiveHeartRuntime(started.state, 0.999, false);
  expect(during.state.stageHearts[0]?.spawnElapsedSeconds).toBe(Math.fround(0.33));
  expect(during.state.stageHearts).toHaveLength(3);
  expect(during.lapsedCount).toBe(0);
  expect(during.autoCollectCount).toBe(0);

  const completed = advanceLiveHeartRuntime(during.state, 0.001, false);
  expect(completed.state.stageHearts).toHaveLength(0);
});

test('Heartごとに保存済み範囲から出現位置と移動時間を生成する', () => {
  const values = [-5.5, 0.5, 1.2, 1.1];
  const spawned = spawnLiveBeatHearts(
    {
      ...createLiveHeartRuntimeState(120),
      showPercentage: 100,
    },
    1,
    (minimum, maximum) => {
      const value = values.shift();
      if (value === undefined || value < minimum || value > maximum) {
        throw new Error('deterministic random value is invalid');
      }
      return value;
    },
  );
  expect(spawned.state.stageHearts[0]).toMatchObject({
    waitPosition: { x: -5.5, y: 2.5, z: -5 },
    spawnElapsedSeconds: 0,
    phase: 'throw',
  });
  expect(spawned.state.stageHearts[0]?.spawnStartPosition.y).toBeCloseTo(1.3);
  expect(spawned.state.stageHearts[0]?.spawnDurationSeconds).toBeCloseTo(0.55);

  const waiting = advanceLiveHeartRuntime(spawned.state, 0.55, false);
  expect(waiting.state.stageHearts[0]?.spawnElapsedSeconds).toBeCloseTo(0.55);
  expect(advanceLiveHeartRuntime(waiting.state, 0.51, false).state.stageHearts[0]?.phase).toBe(
    'wait',
  );
});

test('中央から左右への距離の二乗に応じて高さと奥行きを変える', () => {
  for (const x of [-2.75, 0, 2.75]) {
    const { stageHearts } = spawnLiveBeatHearts(createLiveHeartRuntimeState(120), 1, (min, max) =>
      min === -5.5 ? x : midpointRandom(min, max),
    ).state;
    const target = x === 0 ? { x, y: -0.5, z: -15 } : { x, y: 0, z: -12.5 };
    expect(stageHearts[0]?.waitPosition).toEqual(target);
    expect(stageHearts[0]?.spawnStartPosition).toEqual({ ...target, y: target.y - 1 });
  }
});

test('表示率の上限を超えたハートを非表示にし、回収完了順に位置を再利用する', () => {
  let x = -5;
  const draw = (low: number, high: number) => (low === -5.5 ? x++ / 10 : midpointRandom(low, high));
  const initial = initializeLiveHeartDisplay(createLiveHeartRuntimeState(120), 10, draw);
  const first = spawnLiveBeatHearts({ ...initial, heartLimit: 200 }, 120, draw).state;
  expect(first.stageHearts).toHaveLength(10);
  expect(first.hiddenHeartBatches[0]?.count).toBe(110);
  const collected = collectLiveHeartRuntime(first, draw).state;
  const second = spawnLiveBeatHearts(collected, 1, draw).state;
  expect(second.stageHearts.at(-1)?.waitPosition.x).toBe(0.5);
  const after = advanceLiveHeartRuntime(second, 1.1, false).state;
  const third = spawnLiveBeatHearts(after, 1, draw).state;
  expect(third.stageHearts.at(-1)?.waitPosition).toEqual(first.stageHearts.at(-1)?.waitPosition);
  expect(x).toBe(6);
});

test('フェード終了時は表示位置だけを返し、回収時に二重に返さない', () => {
  const initial = { ...createLiveHeartRuntimeState(120), showLimit: 1, showPercentage: 100 };
  const first = spawnLiveBeatHearts(initial, 2, midpointRandom).state;
  const faded = advanceLiveHeartRuntime(first, 1.21, false).state;
  expect(liveHeartCount(faded)).toBe(2);
  expect(faded.availablePositions).toHaveLength(1);
  const collected = collectLiveHeartRuntime(faded, midpointRandom);
  expect(collected.collectCount).toBe(2);
  expect(collected.animationHeartCount).toBe(1);
  expect(collected.state.availablePositions).toHaveLength(1);
});

test('回収の時間、高さ、効果音の順で1個ずつ抽選する', () => {
  const first = spawnLiveBeatHearts(createLiveHeartRuntimeState(120), 4, midpointRandom).state;
  const draws: number[][] = [];
  const collected = collectLiveHeartRuntime(first, (min, max) => {
    draws.push([min, max]);
    return midpointRandom(min, max);
  });
  const one = [
    [0.9, 1.1],
    [0.5, 1],
    [0.7, 1],
  ];
  expect(draws).toEqual([...one, ...one]);
  expect(collected.soundDelays).toEqual([Math.fround(0.85), Math.fround(0.85)]);
});

test('譜面で出たフレームには寿命だけを減らし、回収は末尾のハートから始める', () => {
  const first = spawnLiveBeatHearts(createLiveHeartRuntimeState(120), 2, midpointRandom).state;
  const second = spawnLiveBeatHearts(first, 2, midpointRandom).state;
  const frame = advanceLiveHeartRuntime(second, 0.25, false, false, 1).state;
  expect(frame.stageHearts.map((h) => h.spawnElapsedSeconds)).toEqual([0.25, 0]);
  expect(frame.stageHearts.map((h) => h.lifeTimeSeconds)).toEqual([9.75, 9.75]);
  const collected = collectLiveHeartRuntime(frame, midpointRandom);
  expect(collected.state.stageHearts.map((h) => h.spawnElapsedSeconds)).toEqual([0, 0.25]);
});
