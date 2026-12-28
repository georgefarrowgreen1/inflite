// What an app has done, for whoever let it in: what identity kept of each time, with the names those things go by today.
// Everything's looked up as the person, so a thing that isn't theirs to see any more isn't named here either.
import { type AnswerOf } from '@inflite/contract';
import { asSystem, say, send } from './calls.ts';
import type { Special } from './env.ts';
type Row = AnswerOf<'access.done'>['did'][number]; type Change = AnswerOf<'titles'>['plans'][number];

/** What's a thing of theirs, that can be removed: someone they share with, or a friend, has an id of another kind. */
const THING = /^(itm|plc|per)_(?!gen1-)/;
const GONE = 'something that’s since been removed', count = (n: number, one: string, many = `${one}s`) => n === 1 ? `1 ${one}` : `${n} ${many}`, on = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(day));
const CHANGE: Record<Change['state'], string> = { proposed: 'Asked for a change, and it’s waiting for you', done: 'Made a change', 'part-done': 'Made part of a change', undone: 'Made a change, and it’s been undone', dismissed: 'Asked for a change, and you said no', expired: 'Asked for a change, and it wasn’t answered' };
function saidOf(r: Row, plan?: Change): string {
  const { from, to, n } = r.about; if (r.route === 'plans.make') return plan?.withdrawn ? 'Asked for a change, and took it back' : plan ? CHANGE[plan.state] : 'Asked for a change';
  const days = !from ? '' : to && to !== from ? `, ${on(from)} to ${on(to)}` : `, ${on(from)}`; return r.route === 'search' && n !== undefined ? `Searched, and found ${n ? count(n, 'thing') : 'nothing'}` : r.route === 'mail.list' && n !== undefined ? `Looked through ${count(n, 'conversation')} in your mail` : `${r.say}${days}`;
}
export const did: Special = {
  'access.did': async (w, a, i) => {
    const by = asSystem(a), { did: rows } = await send(w, 'access.done', by, { params: i.params }), mail = (r: Row) => r.route.startsWith('mail.'), change = (r: Row) => r.route === 'plans.make' || r.route === 'journal.undo', of = (which: (r: Row) => boolean) => [...new Set(rows.filter(which).flatMap((r) => r.about.ids ?? []))], some = <T>(of: T[], n: number) => Array.from({ length: Math.ceil(of.length / n) }, (_, i) => of.slice(i * n, (i + 1) * n)); if (!rows.length) return { did: [] };
    const items = of((r) => !mail(r) && !change(r)), plans = of(change), letters = of(mail), [here, post] = await Promise.all([
      Promise.all([...some(items, 10000).map((x) => send(w, 'titles', by, { body: { items: x, plans: [] } })), ...some(plans, 1000).map((x) => send(w, 'titles', by, { body: { items: [], plans: x } }))]).then((all) => ({ items: all.flatMap((x) => x.items), plans: all.flatMap((x) => x.plans) })),
      // (Mail can be off for them by now, or not answer: what was opened there is still told, without its name)
      letters.length ? Promise.all(some(letters, 10000).map((ids) => send(w, 'mail.titles', by, { body: { ids } }))).then((all) => ({ titles: all.flatMap((x) => x.titles) })).catch((e: unknown) => { say('letters weren’t named', { request: w.request, code: (e as { code?: string }).code ?? 'broken' }); return null; }) : null]);
    const names = new Map([...here.items, ...post?.titles ?? []].map((x) => [x.id, x.title])), changes = new Map(here.plans.map((p) => [p.id, p])), first = new Map([...rows].reverse().filter((r) => r.route === 'plans.make').flatMap((r) => (r.about.ids ?? []).map((id) => [id, r] as const)).reverse()), shown = new Map<string, Row>();
    // (one put forward in another's place, and that other, are one change: it's told where the newest was asked for)
    for (const r of rows) { const id = r.about.ids?.[0], now = id && (changes.get(id)?.now ?? id); if (now && first.get(id) === r && !shown.has(now)) shown.set(now, r); }
    return { did: rows.flatMap((r) => {
      const ids = r.about.ids ?? []; if (!change(r)) return [{ at: r.at, say: saidOf(r), titles: mail(r) && !post ? [] : ids.flatMap((id) => names.get(id) ?? (mail(r) || THING.test(id) ? GONE : [])) }];
      // (asked for again when a connection dropped, it's still the one change)
      const plan = ids[0] ? changes.get(ids[0]) : undefined; if (r.route === 'plans.make' && ids[0] && shown.get(plan?.now ?? ids[0]) !== r) return [];
      return [{ at: r.at, say: saidOf(r, plan), titles: plan?.title === '' || !ids.length ? [] : [plan?.title ?? GONE], ...(r.route === 'plans.make' && plan?.title && (plan.state === 'done' || plan.state === 'part-done') ? { undo: plan.now } : {}) }];
    }) };
  },
};
