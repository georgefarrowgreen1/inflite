// The first generation's Notes: a title, plain words and a checklist, both ways.
import { connector, Refused, type Api, type Change, type Found, type ItemOf } from '@inflite/contract';
import { ask, fit, linksOf, longTitle, pullAll, read, save, short, updatedOf, type Rec } from './lib/gen1.ts';
import { clean, hash, htmlOf, splitExtras, textOf, withExtras } from './lib/text.ts';

type Check = { id: string; text: string; done: boolean };
const HEX = /^[a-f0-9]{32}$/, plain = (html: string | undefined) => textOf(html ?? ''), same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();
/** (its checklist items have ids of one shape; one made here gets the same one each time) */
const checksOf = (all: Check[] | undefined) => Promise.all((all ?? []).map(async (c) => ({ id: HEX.test(c.id) ? c.id : await hash(c.id), text: clean(c.text).replace(/\n+/g, ' ').slice(0, 500), done: c.done })));
const note = (r: Rec | null) => { const { notes, extras } = splitExtras(String(r?.text ?? ''), ['Title']), title = longTitle(r?.title ?? '', extras.Title?.[0]); return { title, text: title === r?.title ? String(r?.text ?? '') : notes, checks: (r?.checklist ?? []) as Check[] }; };
async function document(r: Rec, mark: string | undefined): Promise<{ found: Found; mark: string }> {
  const n = note(r), m = await hash(n.text, 8);
  // (its words are plain. When they haven't changed, the note here keeps whatever it has in bold)
  return { mark: m, found: { type: 'document', ref: r.id, title: n.title, data: { kind: n.checks.length && !n.text.trim() ? 'list' : 'note', ...(mark === m ? {} : { body: htmlOf(n.text) }), checks: n.checks }, links: linksOf(r), updated: updatedOf(r) } };
}
/** What was ticked, added or taken away here, done to the list as it is there now. */
export function merged(before: Check[], after: Check[], theirs: Check[]): Check[] {
  const was = new Map(before.map((c) => [c.id, c])), there = new Map(theirs.map((c) => [c.id, c])), here = new Set(after.map((c) => c.id));
  const out = after.flatMap((c) => { const w = was.get(c.id), t = there.get(c.id); if (!t) return w && w.text === c.text && w.done === c.done ? [] : [c]; return [{ id: c.id, text: w && w.text === c.text ? t.text : c.text, done: w && w.done === c.done ? t.done : c.done }]; });
  for (const t of theirs) if (!here.has(t.id) && !was.has(t.id)) out.push(t);
  return out;
}
/** Their words, kept as a note of their own before ours take their place. Its id comes from what it holds, so it's only ever one. */
async function keepTheirs(api: Api, now: Rec, title: string) {
  const id = await hash(`${now.id}:${now.version}:other copy`), body = { kind: 'notes', id, version: 0, value: { title: short(`${title.slice(0, 145)} (other copy)`).title, text: now.text, checklist: [], links: [] }, deleted: false };
  const r = await ask(api, '/api/account/today/organise/record', { method: 'PUT', body: { ...body, operationId: await hash(JSON.stringify(body)) }, take: [409, 410] });
  if (r.status === 409 && !await read(api, 'notes', id)) throw new Refused('cannot', 'This note was also changed in Notes, which has no room for a copy of it. Remove something there first.');
}
async function write(api: Api, c: Change, i: ItemOf<'document'>) {
  const b = c.did === 'changed' && c.before?.type === 'document' && !c.before.sealed ? c.before : undefined, mine = plain(i.data.body), was = b ? plain(b.data.body) : null, checks = await checksOf(i.data.checks), had = await checksOf(b?.data.checks);
  return save(api, 'notes', c, async (now) => {
    const n = note(now), title = short(!now || !b || b.title !== i.title ? i.title : n.title), words = !now || was === null || !same(was, mine);
    // (someone wrote in it there meanwhile: neither is thrown away)
    if (words && now && was !== null && !same(plain(htmlOf(n.text)), was) && !same(plain(htmlOf(n.text)), mine) && n.text.trim()) await keepTheirs(api, now, n.title);
    const checklist = now && b ? merged(had, checks, await checksOf(n.checks)) : checks; if (checklist.length > 200) throw new Refused('cannot', 'A note in Notes holds up to 200 ticks. Split it in two.');
    return { title: title.title, text: fit(!words && now && title.title === now.title ? String(now.text ?? '') : withExtras(words ? mine : n.text, title.extra), 64000, 'A note in Notes'), checklist };
  });
}

export default connector({
  id: 'gen1-notes', name: 'InFlite Notes', kind: 'inflite', gives: 'Your notes and lists', label: 'Notes',
  signIn: { how: 'none' }, reads: ['document'], writes: ['document'], hosts: [], every: 10,
  async pull({ since, api }) { return pullAll(api, 'notes', since, document); },
  async push({ change: c, api }) {
    const i = c.item; if (i.type !== 'document' || (c.did === 'made' && (i.sealed || !['note', 'list'].includes(i.data.kind)))) return;
    if (c.did === 'removed') return save(api, 'notes', c, async () => ({}));
    // (sealed since: nothing readable stays there)
    if (i.sealed) { await save(api, 'notes', { ...c, did: 'removed' }, async () => ({})); return; }
    return write(api, c, i);
  },
});
