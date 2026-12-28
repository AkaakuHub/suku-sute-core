import { expect, test } from 'vite-plus/test';
import { resolveLiveMoodValue } from '../../src/runtime/live/moodValue.ts';
test('譜面、セクション、カードの順にムードを計算し、区間終了後は補正を残さない', () => {
  expect(resolveLiveMoodValue(0, [], 25)).toBe(25);
  expect(resolveLiveMoodValue(0, [], 0)).toBe(0);
  expect(resolveLiveMoodValue(80, [], 25)).toBe(100);
  expect(resolveLiveMoodValue(-80, [], -25)).toBe(-100);
  expect(resolveLiveMoodValue(null, [], 25)).toBeNull();
  expect(
    resolveLiveMoodValue(
      80,
      [
        {
          effectId: '1',
          startTimeSeconds: 0,
          calculation: 'fixed',
          value: 10,
          duration: { kind: 'full-end' },
        },
      ],
      25,
    ),
  ).toBe(10);
});
