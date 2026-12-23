import { expect, test } from 'vitest';
import { averageRest, finishRest, finishSet, NO_SETS, undoSet } from '../../src/utils/setTracker';

test('counts sets and averages only the rests between them', () => {
  let t = finishRest(NO_SETS, 300); // walking over to the bench
  t = finishRest(finishSet(t), 100);
  t = finishRest(finishSet(t), 120);
  t = finishRest(finishSet(t), 400); // started a set 4 that never got finished
  expect(t.sets).toBe(3);
  expect(averageRest(t)).toBe(110);
});

test('one set has no rest to save', () => {
  expect(averageRest(finishSet(NO_SETS))).toBeUndefined();
});

test('undo returns to the middle of the set, keeping the rest before it', () => {
  const beforeSet2 = finishRest(finishSet(NO_SETS), 90);
  expect(undoSet(finishSet(beforeSet2))).toEqual(beforeSet2);
  expect(undoSet(NO_SETS)).toEqual(NO_SETS);
});
