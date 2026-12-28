import { expect, test } from 'vite-plus/test';
import { resolveLiveApIncreaseIntervalSeconds } from '../../src/runtime/skills/apIncreaseSpeed.ts';
import {
  calculateLiveBaseApIntervalSeconds,
  calculateLiveBaseGaugeIntervalSeconds,
  calculateLiveMentalDownRecovery,
  calculateLiveShortMemberCount,
  liveCeilAtFirstDecimalPlace,
} from '../../src/runtime/live/gaugeTiming.ts';

test('Live共通interval処理はfloat32の小数部をruntimeと同じ閾値で丸める', () => {
  expect(liveCeilAtFirstDecimalPlace(51.09)).toBe(51);
  expect(liveCeilAtFirstDecimalPlace(51.1)).toBe(51);
  expect(liveCeilAtFirstDecimalPlace(51.11)).toBe(52);
  expect(liveCeilAtFirstDecimalPlace(51.16)).toBe(52);
});

test('Live AP intervalは欠員数による上限95%の倍率を適用する', () => {
  expect(
    resolveLiveApIncreaseIntervalSeconds(calculateLiveBaseApIntervalSeconds(914, 0), []),
  ).toBeCloseTo(0.914);
  expect(
    resolveLiveApIncreaseIntervalSeconds(calculateLiveBaseApIntervalSeconds(914, 3), []),
  ).toBeCloseTo(1.306);
  expect(
    resolveLiveApIncreaseIntervalSeconds(calculateLiveBaseApIntervalSeconds(914, 33), []),
  ).toBeCloseTo(18.281);
});

test('欠員補正後のAP回復間隔は速度変更を適用してからミリ秒単位に丸める', () => {
  const base = calculateLiveBaseApIntervalSeconds(1160, 4);
  expect(resolveLiveApIncreaseIntervalSeconds(base, [])).toBe(Math.fround(1.934));
  expect(
    resolveLiveApIncreaseIntervalSeconds(base, [
      { calculation: { kind: 'multiply', factor: 0.8 } },
    ]),
  ).toBe(Math.fround(1.547));
});

test('Live AP欠員数はdeckの最大カード数と登録済みカード数から算出する', () => {
  expect(calculateLiveShortMemberCount(33, 33)).toBe(0);
  expect(calculateLiveShortMemberCount(33, 30)).toBe(3);
  expect(() => calculateLiveShortMemberCount(33, 34)).toThrow('Live filled card count is invalid');
});

test('Live MentalとVoltageの基準intervalはLiveStages値とSongTimeから算出する', () => {
  expect(calculateLiveBaseGaugeIntervalSeconds(56, 9_136)).toBeCloseTo(0.052);
  expect(calculateLiveBaseGaugeIntervalSeconds(6, 9_136)).toBeCloseTo(0.006);
});

test('Live Mental Downは回復閾値を切り上げ、回復時間はミリ秒未満を切り捨てる', () => {
  expect(calculateLiveMentalDownRecovery(503, 109.63)).toEqual({
    recoveryTimeSeconds: expect.closeTo(5.481),
    recoveryMental: 302,
  });
});
