import { expect, test } from 'vitest';
import {
  countSetsPerMuscle,
  getDefaultMuscleWeights,
  getEffectiveMuscleWeights,
  normalizeGoalKey,
} from '../../convex/lib/muscleWeights';

const lift = (exerciseName: string, category: string, subcategory: string, sets: number) =>
  ({ exerciseName, category, subcategory, sets });

test('presses and pulls add partial arm sets on top of direct work', () => {
  const totals = countSetsPerMuscle(
    [
      lift('Bench Press', 'Push', 'Chest', 4),
      lift('Tricep Pushdown', 'Push', 'Triceps', 3),
      lift('Pull-Up', 'Pull', 'Back', 4),
      lift('Bicep Curl', 'Pull', 'Biceps', 3),
    ],
    [
      { name: 'Bench Press', category: 'Push', subcategory: 'Chest', muscleWeights: { chest: 1 } },
      { name: 'Tricep Pushdown', category: 'Push', subcategory: 'Triceps', muscleWeights: { triceps: 1 } },
      { name: 'Pull-Up', category: 'Pull', subcategory: 'Back', muscleWeights: { back: 1, biceps: 0.25 } },
      { name: 'Bicep Curl', category: 'Pull', subcategory: 'Biceps', muscleWeights: { biceps: 1 } },
    ],
  );
  expect(totals).toEqual({ chest: 4, triceps: 5, back: 4, biceps: 4 });
});

test('a weight the user set to 0 stays 0', () => {
  const weights = getEffectiveMuscleWeights({
    name: 'Bench Press', category: 'Push', subcategory: 'Chest', muscleWeights: { chest: 1, triceps: 0 },
  });
  expect(weights.triceps).toBe(0);
});

test.each(['Chest Fly', 'Ring Flys', 'Lateral Raise', 'Cable crossover', 'Face Pull'])(
  '%s earns no triceps',
  (name) => {
    expect(getDefaultMuscleWeights('Push', 'Shoulders', name).triceps).toBe(0);
  },
);

test.each(['Shrugs', 'Lat Pullover', 'Dead Hang', 'Rear Delt Fly'])('%s earns no biceps', (name) => {
  expect(getDefaultMuscleWeights('Pull', 'Back', name).biceps).toBe(0);
});

test('lifts whose exercise is gone still count', () => {
  expect(countSetsPerMuscle([lift('Pike Push-ups', 'Push', 'Shoulders', 4)], [])).toEqual({
    shoulders: 4, triceps: 2,
  });
});

test('legacy goal labels map to schema keys', () => {
  expect(['Triceps - Isolation', 'Glute', 'Upper Traps', 'biceps'].map(normalizeGoalKey)).toEqual([
    'triceps', 'glutes', 'upperTraps', 'biceps',
  ]);
});
