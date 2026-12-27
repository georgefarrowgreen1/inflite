// What's done on a device whose account is to be deleted, or was done before: none of it's taken, none of it's lost, and all of it goes if they stay.
import test from 'node:test'; import assert from 'node:assert/strict';
import { CallFailed } from '../src/call.ts'; import { memoryDb } from '../src/db.ts'; import { browser, core, person, until } from './core.ts';
const dinner = { type: 'event' as const, title: 'Dinner', starts: '2026-12-21T19:00:00Z', ends: '2026-12-21T21:00:00Z', data: {} };

test('what hasn’t been sent when an account’s to be deleted waits as it is, and is sent in order once it’s kept', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); server.net = 'down'; const made = t.items.make(dinner); t.items.make({ ...dinner, title: 'Tea' }); await until(async () => t.waiting.value === 2);
  server.net = 'up'; server.refuse = (n) => n.startsWith('items.') ? new CallFailed('not_allowed', 'Your account is going to be deleted. Keep it to go on using InFlite.', { field: 'leaving' }) : undefined;
  await t.signedIn({ ...person(), leaves: '2027-01-05T09:00:00.000Z' }); await t.flush(); assert.equal(t.waiting.value, 2, 'both still wait'); assert.deepEqual(t.problems.value, [], 'and there’s nothing to decide'); assert.equal(await t.unsent(), 2); assert.equal(server.items.size, 0); assert.equal(t.item(made.id).item.value?.title, 'Dinner');
  server.refuse = null; await t.signedIn(person()); await until(async () => t.waiting.value === 0); assert.deepEqual([...server.items.values()].map((i) => i.title), ['Dinner', 'Tea']);
});
test('one that’s kept on another device, or whose date has moved, is so here the next time this looks', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(), going = (leaves: string) => ({ ...person(), leaves }); server.who = going('2027-01-05T09:00:00.000Z'); await t.signedIn(server.who); server.refuse = (n) => n.startsWith('items.') ? new CallFailed('not_allowed', undefined, { field: 'leaving' }) : undefined; t.items.make(dinner);
  // (nothing tells it: an account that's on its way out has no stream)
  server.who = going('2027-01-19T09:00:00.000Z'); await t.catchUp(); await until(() => t.me.value?.leaves?.startsWith('2027-01-19')); server.who = person(); server.refuse = null; await t.catchUp(); await until(() => t.me.value && !t.me.value.leaves); await until(() => server.items.size === 1);
});
test('anything else that isn’t allowed is still something to decide', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); server.refuse = (n) => n === 'items.make' ? new CallFailed('not_allowed') : undefined; void t.items.make(dinner).saved.catch(() => {}); await until(async () => t.problems.value.length === 1); assert.equal(t.problems.value[0]!.loses, 'it');
  // (something that couldn't be removed is still there, so nothing's lost with that)
  await t.problems.value[0]!.answer('drop'); server.refuse = null; const { id } = await t.items.make(dinner).saved; server.refuse = (n) => n === 'items.remove' ? new CallFailed('not_allowed') : undefined; void t.items.remove(id).saved.catch(() => {}); await until(() => t.problems.value.length === 1); assert.equal(t.problems.value[0]!.loses, null);
});
test('what someone chose on another device while this one was away is here when it’s back', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(), units = { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' } as const; server.who = person(); await t.signedIn(server.who); assert.equal(t.me.value?.units ?? null, null);
  server.who = { ...person(), units }; await t.catchUp(); await until(() => t.me.value?.units); assert.deepEqual(t.me.value?.units, units);
});
test('what someone wants from Weather, chosen on another device, is asked for again here', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); const asked: string[] = []; server.refuse = (n) => { asked.push(n); return n === 'weather.choices' ? new CallFailed('broken') : undefined; };
  const off = t.route('weather.choices').use(), times = () => asked.filter((n) => n === 'weather.choices').length; await until(() => times() === 1); t.heard({ t: 'changed', kind: 'account' }); await until(() => times() === 2); off();
});
test('a new report from a chat shows on the owner’s page while it’s open', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); let n = 0; server.refuse = (name) => { if (name !== 'chat.reports') return undefined; n++; return new CallFailed('broken'); };
  const off = t.route('chat.reports').use(); await until(() => n === 1); t.heard({ t: 'changed', kind: 'account' }); await until(() => n === 2); off();
});
test('what the older InFlite sends each morning is asked for again when it changes hands, and not at every turn of a connection', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); let n = 0, devices = 0; server.refuse = (name) => { if (name === 'push.list') devices++; else if (name === 'notices.older') n++; else return undefined; return new CallFailed('broken'); };
  const offs = [t.route('notices.older').use(), t.route('push.list').use()]; await until(() => n === 1 && devices === 1); t.heard({ t: 'changed', kind: 'connections' }); await until(() => devices === 2); assert.equal(n, 1); t.heard({ t: 'changed', kind: 'account' }); await until(() => n === 2); for (const off of offs) off();
});
