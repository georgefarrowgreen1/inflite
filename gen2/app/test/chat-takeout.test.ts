// Somebody in a group whom nobody in it added: whoever runs it can take them out, and everyone's list is right again.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ADA, MAYA, NAN, TOM, phone, until, world } from './chat-world.ts'; import { spread } from '../../services/chat/src/feed.ts';

test('somebody nobody added is taken out by whoever runs the group, and by nobody else', async () => {
  const w = await world([MAYA, TOM, ADA, NAN]); await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.pair(TOM, ADA); const m = await phone(w, MAYA), t = await phone(w, TOM);
  try {
    await m.look(); const id = await m.h.group('Riders', [TOM, ADA]); await t.look();
    // (put in on the server, with no note of it from anyone)
    await w.DB.prepare('INSERT INTO members (chat, account, joined, "read") VALUES (?1, ?2, 1, 1)').bind(id, NAN).run(); await w.DB.batch([...spread(w.DB, 'person', NAN, null, { accounts: [MAYA, TOM] }), ...spread(w.DB, 'chat', id, id, { accounts: [MAYA, TOM] })]);
    for (const d of [m, t]) { await d.look(); await until(() => d.h.groups.who(id).state === 'wrong', 'it to be found'); }
    await assert.rejects(t.h.takeOut(id, NAN)); await assert.rejects(m.h.takeOut(id, TOM), /isn’t the group’s own/, 'nor anything else done until they’re out');
    await m.h.takeOut(id, NAN); for (const d of [m, t]) { await d.look(); await until(() => d.h.groups.who(id).state === 'right', 'it to be right again'); assert.deepEqual(Object.keys((await d.h.groups.toward(id) as { to: object }).to).sort(), [ADA, MAYA, TOM].sort()); }
    await m.h.say(id, { t: 'Just us' }); await m.gone(); await t.look(); assert.deepEqual(await t.words(id), ['(joined)', '(out)', 'Just us']);
  } finally { for (const p of [...w.pages]) p.hear = () => {}; }
});
