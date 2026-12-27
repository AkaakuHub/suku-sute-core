import { expect, test } from 'vite-plus/test';
import { calculateLiveBeatHeart, liveMusicBeatPoint } from '../../src/runtime/live/beatHeart.ts';
import { calculateLiveSkillHeartCreateCount } from '../../src/runtime/live/heartCreation.ts';

test('Live Beat Heartはカードごとに切り上げて平均しbuffとratioを順番どおり適用する', () => {
  const calls: Array<readonly [string, number]> = [];
  const result = calculateLiveBeatHeart(
    {
      cards: [
        { beatPoint: 150, goodMood: 3 },
        { beatPoint: 250, goodMood: 3 },
      ],
      musicBeatPoint: 1,
      moodValue: 100,
      heartAppearRatio: 0.75,
    },
    {
      applyBeatPointBuff: (value) => {
        calls.push(['beat-point', value]);
        return value * 2;
      },
      applyBeatHeartBuff: (value) => {
        calls.push(['beat-heart', value]);
        return value + 0.75;
      },
    },
  );

  expect(calls).toEqual([
    ['beat-point', 2.5],
    ['beat-heart', 4],
  ]);
  expect(result).toEqual({ value: 4.75, createCount: 5 });
});

test('Live Beat HeartはBeat Heart buffが空ならratio適用後の整数をcountにする', () => {
  expect(
    calculateLiveBeatHeart(
      {
        cards: [{ beatPoint: 120, goodMood: 1 }],
        musicBeatPoint: 100,
        moodValue: 50,
        heartAppearRatio: 0.5,
      },
      {
        applyBeatPointBuff: (value) => value,
        applyBeatHeartBuff: null,
      },
    ),
  ).toEqual({ value: 90, createCount: 90 });
});

test('Live Beat Heartはruntimeと同じGoodMood分岐でmood倍率を決める', () => {
  const createCount = (moodValue: number, goodMood: 1 | 2 | 3) =>
    calculateLiveBeatHeart(
      {
        cards: [{ beatPoint: 100, goodMood }],
        musicBeatPoint: 100,
        moodValue,
        heartAppearRatio: 1,
      },
      {
        applyBeatPointBuff: (value) => value,
        applyBeatHeartBuff: null,
      },
    ).createCount;

  expect([createCount(40, 1), createCount(40, 2), createCount(40, 3)]).toEqual([140, 121, 100]);
  expect([createCount(-40, 1), createCount(-40, 2), createCount(-40, 3)]).toEqual([100, 121, 140]);
});

test('スキルハートはビートハート加算後の個数に回数を掛ける', () => {
  const beatCount = () =>
    calculateLiveBeatHeart(
      {
        cards: [{ beatPoint: 100, goodMood: 1 }],
        musicBeatPoint: 1,
        moodValue: 0,
        heartAppearRatio: 1,
      },
      { applyBeatPointBuff: (value) => value, applyBeatHeartBuff: (value) => value + 2 },
    ).createCount;

  expect(calculateLiveSkillHeartCreateCount({ kind: 'beat-ratio', value: 10 }, 1, beatCount)).toBe(
    30,
  );
});

test('楽曲のBP係数を単精度倍率へ変換してからハート数を切り上げる', () => {
  const musicBeatPoint = liveMusicBeatPoint(10_112);
  expect(musicBeatPoint).toBe(Math.fround(1.0112));
  expect(liveMusicBeatPoint(0)).toBe(0);
  expect(
    calculateLiveBeatHeart(
      {
        cards: [{ beatPoint: 100, goodMood: 1 }],
        musicBeatPoint,
        moodValue: 0,
        heartAppearRatio: 1,
      },
      { applyBeatPointBuff: (value) => value, applyBeatHeartBuff: null },
    ).createCount,
  ).toBe(2);
});
