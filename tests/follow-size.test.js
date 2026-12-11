import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FOLLOW_SIZE_MAX, FOLLOW_SIZE_MIN, followSize } from '../src/data/followStyle.ts';
import { SPECIES } from '../src/data/monsters.ts';

test('Pokémon đi theo to nhỏ theo chiều cao thật: con nhỏ nhỏ hơn, con to to hơn, trong giới hạn', () => {
  for (const id of Object.keys(SPECIES)) {
    const k = followSize(id);
    assert.ok(k >= FOLLOW_SIZE_MIN && k <= FOLLOW_SIZE_MAX, `${id}: ${k}`);
  }
  assert.ok(followSize('pikachu') < followSize('charmander'));
  assert.ok(followSize('charmander') < followSize('charmeleon'));
  assert.ok(followSize('charmeleon') < followSize('charizard'));
  assert.ok(followSize('snorlax') >= 1.6, 'Snorlax 2,1 m: gần cỡ lớn nhất');
  assert.equal(followSize('onix'), FOLLOW_SIZE_MAX);
  assert.equal(followSize('diglett'), FOLLOW_SIZE_MIN);
});
