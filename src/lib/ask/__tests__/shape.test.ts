import test from 'node:test';
import assert from 'node:assert/strict';
import { neat, shape } from '../shape';

test('a full answer comes apart into the answer, the reason and labelled steps', () => {
  assert.deepEqual(shape('"Carmilla" is ready for its first Short.\nIt\'s still picking up views.\n- Make the Short: open on the part people replay.\n- Link it up: set Related video to the full one.'), {
    head: '“Carmilla” is ready for its first Short',
    body: ['It’s still picking up views.', [{ name: 'Make the Short', text: 'Open on the part people replay.' }, { name: 'Link it up', text: 'Set Related video to the full one.' }]],
  });
});

test('one line on its own, or a long first line, stays ordinary text', () => {
  assert.deepEqual(shape('Post it on Friday.'), { body: ['Post it on Friday.'] });
  assert.equal(shape(`${'word '.repeat(30)}\nMore`).head, undefined);
});

test('a colon deep in a sentence isn’t a label, and markdown is dropped', () => {
  assert.deepEqual(shape('Hello\n- **Film it live** at the show in Leeds, then add this caption: loud').body, [[{ text: 'Film it live at the show in Leeds, then add this caption: loud' }]]);
  assert.equal(neat('## The "Big" one, don\'t'), 'The “Big” one, don’t');
});
