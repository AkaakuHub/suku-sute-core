// LiveStages.IsHeartCollectCTAvailable
export const heartCollectionCooldownStages = new Set<number>([
  806011, 806012, 806013, 806014, 806021, 806022, 806023, 806024, 806031, 806032, 806033, 806034,
  806041, 806042, 806043, 806044, 806051, 806052, 806053, 806054, 806061, 806062, 806063, 806064,
]);

// StageSkillSetsの開始時・スキル使用回数による曲末までの加算。回数0は開始時。
export const stageHeartEffects = [
  {
    stages: new Set<number>([806061, 806062, 806063, 806064]),
    every: 0,
    effectId: '400601',
    kind: 'limit',
    value: 10000000000,
  },
  {
    stages: new Set<number>([806061, 806062, 806063, 806064]),
    every: 5,
    effectId: '400602',
    kind: 'limit',
    value: -1000000000,
  },
  {
    stages: new Set<number>([806061, 806062, 806063, 806064]),
    every: 5,
    effectId: '400603',
    kind: 'love',
    value: 2000000000,
  },
] as const;
