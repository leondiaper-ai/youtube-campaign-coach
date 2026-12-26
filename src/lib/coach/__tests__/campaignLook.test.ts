import test from 'node:test';
import assert from 'node:assert/strict';
import { lookFrom } from '../campaignLook';
import { contrast } from '../../deepdive/look';

test('a campaign lights up in the artist’s colour, and black type can be read on it', () => {
  for (const colour of ['#1d2a6b', '#b01030', '#2f7d4f', '#f0c419']) {
    const look = lookFrom([colour]);
    assert.ok(look, colour);
    assert.ok(contrast(look.lit, '#111111') >= 4.5, `${colour} became ${look.lit}`);
  }
});

test('a black and white picture gives no colour, so the page keeps its own', () => {
  assert.equal(lookFrom(['#101010', '#8a8a88', '#f4f4f0']), null);
  assert.equal(lookFrom([]), null);
});
