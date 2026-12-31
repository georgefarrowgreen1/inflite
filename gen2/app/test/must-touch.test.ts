import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mustTouch } from '../src/parts/must-touch.ts';

test('an app from before 3.78.1 wants its own page touched, and nothing else does', () => {
  const on = (v: string) => mustTouch(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)${v}`);
  for (const v of ['3.77.1', '3.61.4', '2.0.1', '3.9.3']) assert.equal(on(` InFliteApp/${v}`), true, v);
  for (const v of ['3.78.1', '3.79.1', '3.100.1', '4.0.1']) assert.equal(on(` InFliteApp/${v}`), false, v);
  assert.equal(on(''), false); assert.equal(on(' Version/27.0 Safari/604.1'), false);
});
