// Bikes and shoes, for the app to draw, all of them and opened at one. It asks for what the web's own page does (../screens/fitness/gear.tsx), changes them as it does, and opens its sheets.
import { useState } from 'preact/hooks'; import type { Gear, Sport } from '@inflite/contract'; import { say as pass } from '@inflite/ui';
import { call, failed, me, newId, online, useRoute } from '../data.ts'; import { ideasFor, wholeOf } from '../parts/fit/gear.ts'; import { nowHere, useNow } from '../parts/now.ts'; import { go } from '../router.ts';
import { Edit, EditLook, again, put, wholeBack } from '../screens/fitness/gear.tsx';
import { older } from './bits.ts'; import { LIST, gearHref, gearPaper, sportMoved, type Press } from './gear-paper.ts'; import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <All key={p.id ?? ''} {...p} />;
export default Page;
const notBack = (e: unknown) => pass(`It couldn’t be put back. ${failed(e).message}`);
function All({ at, id, say }: MakerProps) {
  const r = useRoute('gear.list', {}), clock = useNow(), shell = useShellSaid(at), [on, turn] = useState<string>(), all = r.data?.gear, base = all && { all, ...(id === undefined ? {} : { at: id }), ...(on === undefined ? {} : { on }), today: clock.today, off: !online.value, notes: [...shell, ...older(r, online.value, clock)] }, first = base && gearPaper(base).shown;
  const late = useRoute('fitness.activities', first?.count ? { query: { gear: first.id, limit: 5 } } : null).data?.activities, got = base && gearPaper({ ...base, ...(first && late ? { lately: { id: first.id, activities: late } } : {}) }), up = { href: id === undefined ? '/fitness' : LIST, label: id === undefined ? 'Fitness' : 'Bikes and shoes' };
  const press = (p: Press) => (value?: string) => {
    const g = all?.find((x) => x.id === p.gear); if (!g || !all) return; const change = (x: Partial<Gear>, said: string) => tried(() => put(g, x, all, said)), look = p.is === undefined ? undefined : g.look.find((l) => l.id === p.is);
    switch (p.does) {
      case 'change': return sheet((shut) => <Edit was={g} all={all} onClose={shut} onDone={(n) => { shut(); pass(`${n.name} is changed`, () => { void put(n, wholeBack(g), all).catch(notBack); }); }} />);
      case 'retire': return change({ retired: nowHere().today }, `${g.name} is retired. Its distance is kept.`); case 'again': return change({ retired: null }, `${g.name} is back in use`);
      case 'remove': return tried(async () => { await call('gear.remove', { params: { id: g.id } }); await again(); }).then((x) => { if (!x.ok) return; if (id !== undefined) go(LIST, { replace: true }); pass(`${g.name} is removed`, () => { void call('gear.set', { params: { id: g.id }, body: wholeOf(g) }).then(again, notBack); }); });
      case 'done': return look && change({ look: g.look.map((x) => x.id === look.id ? { ...x, done: g.distance } : x) }, `${look.name}: done today`);
      case 'idea': { const i = ideasFor(g.kind).find((x) => x.name === p.is); return i && change({ look: [...g.look, { id: newId('key'), done: 0, ...i }] }, `${i.name} is added`); }
      case 'use': { if (value === (g.usual.includes(p.is as Sport) ? 'on' : 'off')) return; const { usual, said } = sportMoved(g, p.is as Sport, all); return change({ usual }, said); }
      case 'look': return sheet((shut) => <EditLook g={g} onClose={shut} onSave={(l) => put(g, { look: [...g.look, l] }, all, `${l.name} is added`)} />);
      case 'open': return look && sheet((shut) => <EditLook g={g} was={look} onClose={shut} onSave={(l) => put(g, { look: g.look.map((x) => x.id === l.id ? l : x) }, all, `${l.name} is changed`)} onRemove={() => put(g, { look: g.look.filter((x) => x.id !== look.id) }, all, `${look.name} is gone from here`)} />);
    }
  };
  usePaper(say, got ? got.paper === 'gone' ? lost('That bike or pair of shoes', { code: 'not_found', message: '' }, online.value, { up }) : got.paper : r.error && !r.waiting ? lost(id === undefined ? 'Your bikes and shoes' : 'This', r.error, online.value, { up }) : undefined,
    { [AGAIN]: () => r.refresh(), bike: (x) => { if (x) turn(x); }, add: () => all && sheet((shut) => <Edit all={all} onClose={shut} onDone={(g) => { shut(); pass(`${g.name} is added`); go(gearHref(g)); }} />), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([k, p]) => [k, press(p)])) }); return null;
}
