// StageVoltageLevelSettingsの連続区間。先頭Lv、末尾Lv、最小・最大ランク、先頭倍率、1Lvごとの差。
const ranges = [
  [1, 2, 0, 1, 0, 0],
  [3, 4, 0, 2, 0, 0],
  [5, 7, 1, 3, 0, 0],
  [8, 9, 1, 4, 0, 0],
  [10, 19, 2, 4, 0, 70000],
  [20, 40, 3, 4, 700000, 15000],
  [41, 100, 3, 4, 1007500, 7500],
  [101, 200, 3, 4, 1455500, 5500],
  [201, 2000, 3, 4, 2005000, 5000],
] as const;

export function voltageLevelSettings(level: number) {
  const row = ranges.find(([first, last]) => level >= first && level <= last);
  if (!row || !Number.isInteger(level)) throw Error('StageVoltageLevelSettings.VoltageLevel');
  const [first, , minimum, maximum, base, step] = row;
  return { minimum, maximum, multiplier: BigInt(base + (level - first) * step) };
}
