import test from 'node:test';
import assert from 'node:assert/strict';
import { sketchPath } from './sketchPath.js';

const points = d => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

test('a straight line is cut into short wobbly pieces that stay close to it', () => {
  const d = sketchPath('M0 0L100 0', { amount: 2, step: 5 });
  const list = points(d);
  assert.equal(list.length, 21);
  assert.ok(list.every(([, y]) => Math.abs(y) <= 2.05));
  assert.ok(list.some(([, y]) => Math.abs(y) > 0.2), 'the line should not stay perfectly straight');
  assert.ok(Math.abs(list.at(-1)[0] - 100) <= 2.05);
});

test('the same spot always moves the same way, so both edges of a street line up', () => {
  assert.equal(sketchPath('M10 10L60 40'), sketchPath('M10 10L60 40'));
  const long = points(sketchPath('M0 0L100 0'));
  const short = points(sketchPath('M0 0L50 0'));
  assert.deepEqual(short.at(-1), long[10]);
});

test('closed shapes and several lines keep their structure', () => {
  const d = sketchPath('M0 0L20 0L20 20Z M50 50L60 50');
  assert.equal(d.match(/M/g).length, 2);
  assert.equal(d.match(/Z/g).length, 1);
  assert.ok(!/NaN/.test(d));
});
