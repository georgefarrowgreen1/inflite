// The emails InFlite sends about someone's account: where their links lead.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { linkTo } from '../src/notices.ts';
test('a link in one leads to InFlite, wherever this InFlite is', () => { assert.equal(linkTo({ ORIGIN: 'https://2-next.inflite.ai' }, '/undo?t=a'), 'https://2-next.inflite.ai/undo?t=a'); assert.equal(linkTo({}, '/'), 'https://2.inflite.ai/'); });
