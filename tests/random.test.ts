import { expect, it } from 'vitest';
import { forkRandom, seededRandom } from '../src/simulation/math';

it('mixes reproducible model streams without sharing adjacent parent draws', () => {
  const parent = seededRandom(47);
  const repeat = seededRandom(47);
  const first = forkRandom(parent, 1);
  const same = forkRandom(repeat, 1);
  const second = forkRandom(parent, 2);
  const firstSamples = Array.from({ length: 12 }, first);
  expect(firstSamples).toEqual(Array.from({ length: 12 }, same));
  expect(firstSamples).not.toEqual(Array.from({ length: 12 }, second));
  const unMixedParent = seededRandom(47);
  unMixedParent();
  expect(firstSamples).not.toEqual(Array.from({ length: 12 }, unMixedParent));
  // Arbitrarily many draws in a model do not consume more parent state.
  for (let i = 0; i < 100; i++) first();
  const control = seededRandom(47);
  control();
  control();
  expect(parent()).toBe(control());
});
