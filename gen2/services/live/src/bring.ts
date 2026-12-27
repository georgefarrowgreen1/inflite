// A calendar or an address book brought in from a file: said first, and kept once they've seen what's in it. Nothing's
// remembered between the two: the file comes with both.
import { readFile } from '@inflite/connectors';
import { Refused, TryLater, type Found } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { apply, sound } from './apply.ts';
import { tellAll } from './tell.ts';
import { broke, type Deps, type Env } from './types.ts';

/** A few they'd know it by: what's nearest to today, or whoever's first. */
function sample(items: Found[], zone: string, now: number): { title: string; detail: string }[] {
  const at = (f: Found) => Date.parse(f.starts ?? `${f.allDay ?? '1970-01-01'}T12:00:00Z`), some = items[0]?.type === 'event' ? items.toSorted((a, b) => Math.abs(at(a) - now) - Math.abs(at(b) - now)).slice(0, 5).sort((a, b) => at(a) - at(b)) : items.slice(0, 5);
  const year = (t: number, z: string) => new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: z }).format(t);
  return some.map((f) => {
    if (f.type === 'person') return { title: f.title, detail: f.data.emails?.[0] ?? f.data.phones?.[0] ?? '' }; const t = at(f), z = f.starts ? zone : 'UTC', parts = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: z, ...o }).format(t).replaceAll(',', '');
    return { title: f.title, detail: [parts({ weekday: 'long', day: 'numeric', month: 'long', ...(year(t, z) === year(now, zone) ? {} : { year: 'numeric' }) }), ...(f.starts ? [parts({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })] : []), ...(f.type === 'event' && f.data.repeat ? ['and repeats'] : [])].join(', ') };
  });
}

export const bringViews = (d: Deps): Pick<Handlers<'live', Env>, 'import.file'> => ({
  /** `found`: how many there are to bring in, and once they're saved, how many weren't here already. */
  'import.file': async (c) => {
    const { name, text, save } = c.body, zone = c.actor.zone, file = await readFile(text, zone, new Date(d.now())), from = (file.name ?? name.replace(/\.(ics|ical|ifb|vcf|vcard)$/i, '')).trim().slice(0, 80) || 'a file';
    const items = file.items.map((f) => ({ ...f, from })).filter((f) => sound(f)), skipped = file.missed + file.items.length - items.length, said = { kind: file.type, skipped, sample: sample(items, zone, d.now()) }; if (!save) return { ...said, found: items.length };
    const batch = crypto.randomUUID().replaceAll('-', '');
    try {
      const r = await apply(c.env, { connector: 'file', actor: { ...c.actor, via: 'connector' }, items, batch }); for (const t of r.touched) c.touch(t.space, t.kind, t.seq);
      return { ...said, found: r.added, skipped: skipped + r.hurt, ...(r.added ? { journal: `jrn_${batch}` } : {}) };
    } catch (e) {
      // (what went in before it stopped is here, with its line of history, and the same file again adds only the rest. A refusal carries no news with it, so their devices and their reminders are told from here)
      if (e instanceof TryLater || (e instanceof Refused && ['source_down', 'busy', 'slow_down', 'broken'].includes(e.code))) { await tellAll(c.env, [{ space: c.mine, kind: 'items' }], [], { now: d.now() }).catch((x) => broke('bring', x)); throw new Refused('busy', 'Not all of it could be added just now. Try again in a moment: only what’s missing will be added.'); } throw e;
    }
  },
});
